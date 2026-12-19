"""Lọc CV 2 lớp, Chống trùng SĐT/Email, Danh sách đen (Blacklist) & Audit Log thao tác hộ.

Spec: docs/PRD_RECRUITMENT_v3.0.md (FR-REC-008 → FR-REC-013).
"""
import json

from odoo.tests import HttpCase, tagged

PWD = 'Hocba@2026'
BASE = '/hocba-hrm/api/recruitment'


@tagged('post_install', '-at_install')
class TestCv2LayerDuplicateBlacklist(HttpCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        Users = cls.env['res.users']
        cls.dept = cls.env['hr.department'].create({'name': 'Phòng Test 2Lớp'})
        cls.u_hru = Users.create({
            'name': 'HR User (2l)', 'login': 'test_2l_hru', 'password': PWD,
            'group_ids': [(4, cls.env.ref('hr.group_hr_user').id),
                          (4, cls.env.ref('hr_recruitment.group_hr_recruitment_user').id)],
        })
        cls.u_hrm = Users.create({
            'name': 'HR Manager (2l)', 'login': 'test_2l_hrm', 'password': PWD,
            'group_ids': [(4, cls.env.ref('hr.group_hr_manager').id)],
        })
        cls.u_tp = Users.create({
            'name': 'TP (2l)', 'login': 'test_2l_tp', 'password': PWD,
        })
        cls.emp_tp = cls.env['hr.employee'].create({
            'name': 'TP (2l)', 'user_id': cls.u_tp.id, 'department_id': cls.dept.id,
        })
        cls.dept.manager_id = cls.emp_tp
        cls.job = cls.env['hr.job'].create({'name': 'Vị trí 2Lớp', 'department_id': cls.dept.id})

    def _post(self, path, payload, login):
        self.authenticate(login, PWD)
        return self.url_open('%s/%s' % (BASE, path), data=json.dumps(payload),
                             headers={'Content-Type': 'application/json'})

    def _get(self, path, login):
        self.authenticate(login, PWD)
        return self.url_open('%s/%s' % (BASE, path))

    def test_01_phone_normalization_and_duplicate_detection(self):
        a1 = self.env['hr.applicant'].create({
            'partner_name': 'UV Trùng 1', 'partner_phone': '0901-234-567',
            'email_from': 'dup_test@example.com', 'job_id': self.job.id,
        })
        a2 = self.env['hr.applicant'].create({
            'partner_name': 'UV Trùng 2', 'partner_phone': '+84 901 234 567',
            'email_from': 'other@example.com', 'job_id': self.job.id,
        })
        self.assertEqual(a1.partner_phone_norm, '0901234567')
        self.assertEqual(a2.partner_phone_norm, '0901234567')
        res = self._get('applicant/%s' % a2.id, 'test_2l_hru')
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body['duplicateCount'], 1)
        self.assertEqual(body['previousApplications'][0]['id'], a1.id)

    def test_02_blacklist_hr_manager_only_and_propagates_warning(self):
        a1 = self.env['hr.applicant'].create({
            'partner_name': 'UV Vi Pham', 'partner_phone': '0988777666',
            'job_id': self.job.id,
        })
        # HR User không được gắn Blacklist
        self.assertEqual(
            self._post('applicant/%s/blacklist' % a1.id,
                       {'isBlacklisted': True, 'reason': 'Bùng việc'}, 'test_2l_hru').status_code,
            403)
        # Thiếu lý do → 400
        self.assertEqual(
            self._post('applicant/%s/blacklist' % a1.id,
                       {'isBlacklisted': True, 'reason': ''}, 'test_2l_hrm').status_code,
            400)
        # HR Manager gắn Blacklist có lý do → 200
        self.assertEqual(
            self._post('applicant/%s/blacklist' % a1.id,
                       {'isBlacklisted': True, 'reason': 'Bỏ lớp giữa chừng'}, 'test_2l_hrm').status_code,
            200)
        # Ứng viên nộp lại bằng +84 → tự hiện cảnh báo đỏ matchedBlacklist
        a2 = self.env['hr.applicant'].create({
            'partner_name': 'UV Vi Pham Nop Lai', 'partner_phone': '+84988777666',
            'job_id': self.job.id,
        })
        body = self._get('applicant/%s' % a2.id, 'test_2l_hru').json()
        self.assertTrue(body['matchedBlacklist'])
        self.assertIn('Bỏ lớp giữa chừng', body['matchedBlacklistReason'])

    def test_03_two_layer_screening_handoff_and_proxy_guard(self):
        ICP = self.env['ir.config_parameter'].sudo()
        ICP.set_param('hocba_recruitments.cv_routing_mode', 'hr_first')
        a = self.env['hr.applicant'].create({
            'partner_name': 'UV 2 Lớp', 'job_id': self.job.id,
            'department_id': self.dept.id,
        })
        # HR User sơ lọc Đạt → bắn chuông cho TP
        res = self._post('applicant/%s' % a.id, {'hrScreenResult': 'pass'}, 'test_2l_hru')
        self.assertEqual(res.status_code, 200)
        notifs = self.env['hb.notification'].sudo().search([
            ('dedup_key', '=', 'rec_cv_review_%s' % a.id),
            ('recipient_id', '=', self.u_tp.id),
        ])
        self.assertEqual(len(notifs), 1)

        # Khi tắt allow_hr_proxy → HR User không được duyệt CV hộ
        ICP.set_param('hocba_recruitments.allow_hr_proxy', '0')
        self.assertEqual(
            self._post('applicant/%s' % a.id, {'cvResult': 'pass'}, 'test_2l_hru').status_code,
            403)
        # Bật lại allow_hr_proxy → HR User duyệt hộ thành công & ghi Audit Log
        ICP.set_param('hocba_recruitments.allow_hr_proxy', '1')
        before_msg = len(a.message_ids)
        self.assertEqual(
            self._post('applicant/%s' % a.id, {'cvResult': 'pass', 'proxyReason': 'TP đi công tác'}, 'test_2l_hru').status_code,
            200)
        self.assertGreater(len(a.message_ids), before_msg)

    def test_04_summary_and_blacklist_endpoints(self):
        a = self.env['hr.applicant'].create({
            'partner_name': 'UV Blacklist Archived', 'partner_phone': '0911222333',
            'job_id': self.job.id, 'hb_is_blacklisted': True, 'blacklist_reason': 'Vi phạm nghiêm trọng',
            'active': False,
        })
        # TP không được xem danh sách đen
        self.assertEqual(self._get('blacklist', 'test_2l_tp').status_code, 403)
        # HR User xem được kể cả hồ sơ đã lưu trữ
        res_bl = self._get('blacklist', 'test_2l_hru')
        self.assertEqual(res_bl.status_code, 200)
        ids = [r['id'] for r in res_bl.json()['rows']]
        self.assertIn(a.id, ids)
        # Summary KPI trả về counts & capabilities
        res_sum = self._get('summary', 'test_2l_hru')
        self.assertEqual(res_sum.status_code, 200)
        self.assertIn('counts', res_sum.json())
        self.assertIn('capabilities', res_sum.json())
