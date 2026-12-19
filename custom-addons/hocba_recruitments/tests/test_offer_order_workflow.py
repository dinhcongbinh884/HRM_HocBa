"""Luồng Đề xuất Offer (Offer Order) 3 điểm chạm & 3 điều kiện ngoại lệ + Mẫu Mail Offer GV.

Spec: docs/PRD_RECRUITMENT_v3.0.md (FR-REC-014 → FR-REC-019).
"""
import json

from odoo.tests import HttpCase, tagged

PWD = 'Hocba@2026'
BASE = '/hocba-hrm/api/recruitment'


@tagged('post_install', '-at_install')
class TestOfferOrderWorkflow(HttpCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        Users = cls.env['res.users']
        cls.dept = cls.env['hr.department'].create({'name': 'Phòng Test OfferOrder'})
        cls.u_hru = Users.create({
            'name': 'HR User (oo)', 'login': 'test_oo_hru', 'password': PWD,
            'group_ids': [(4, cls.env.ref('hr.group_hr_user').id),
                          (4, cls.env.ref('hr_recruitment.group_hr_recruitment_user').id)],
        })
        cls.u_hrm = Users.create({
            'name': 'HR Manager (oo)', 'login': 'test_oo_hrm', 'password': PWD,
            'group_ids': [(4, cls.env.ref('hr.group_hr_manager').id)],
        })
        cls.u_tp = Users.create({
            'name': 'TP (oo)', 'login': 'test_oo_tp', 'password': PWD,
        })
        cls.emp_tp = cls.env['hr.employee'].create({
            'name': 'TP (oo)', 'user_id': cls.u_tp.id, 'department_id': cls.dept.id,
        })
        cls.dept.manager_id = cls.emp_tp
        cls.job = cls.env['hr.job'].create({'name': 'GV Tiếng Trung (oo)', 'department_id': cls.dept.id})
        cls.req = cls.env['hb.recruitment.request'].create({
            'department_id': cls.dept.id, 'job_id': cls.job.id,
            'job_title': cls.job.name, 'qty_expected': 2,
            'level': 'junior', 'salary_from': 10000000, 'salary_to': 15000000,
        })
        cls.req.action_submit()
        cls.req.action_approve()

    def _post(self, path, payload, login):
        self.authenticate(login, PWD)
        return self.url_open('%s/%s' % (BASE, path), data=json.dumps(payload),
                             headers={'Content-Type': 'application/json'})

    def _app(self, name='UV OO', interview_result='pass', req=None):
        return self.env['hr.applicant'].create({
            'partner_name': name, 'job_id': self.job.id,
            'department_id': self.dept.id,
            'hb_request_id': (req or self.req).id,
            'interview_result': interview_result,
            'email_from': 'gv_oo@example.com',
        })

    def test_01_cannot_submit_without_interview_pass(self):
        a = self._app('UV chua pass', interview_result=False)
        res = self._post('applicant/%s/offer-order/submit' % a.id,
                         {'offerOrderSalary': 12000000}, 'test_oo_tp')
        self.assertEqual(res.status_code, 400)

    def test_02_over_budget_only_auto_approves_within_cap_and_sends_fyi(self):
        self.env['ir.config_parameter'].sudo().set_param(
            'hocba_recruitments.offer_order_approval_mode', 'over_budget_only')
        a = self._app('UV dung khung')
        res = self._post('applicant/%s/offer-order/submit' % a.id, {
            'offerOrderLevel': 'junior',
            'offerOrderEmploymentType': 'fulltime',
            'offerOrderSalary': 14000000,
        }, 'test_oo_tp')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['offerOrderState'], 'approved')
        # HR Manager vẫn nhận chuông FYI
        fyi = self.env['hb.notification'].sudo().search([
            ('dedup_key', '=', 'rec_offer_order_fyi_%s' % a.id),
            ('recipient_id', '=', self.u_hrm.id),
        ])
        self.assertEqual(len(fyi), 1)

    def test_03_over_budget_requires_hr_manager_approval(self):
        self.env['ir.config_parameter'].sudo().set_param(
            'hocba_recruitments.offer_order_approval_mode', 'over_budget_only')
        a = self._app('UV vuot khung')
        res = self._post('applicant/%s/offer-order/submit' % a.id, {
            'offerOrderLevel': 'junior',
            'offerOrderSalary': 20000000,   # > 15,000,000
        }, 'test_oo_tp')
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body['offerOrderState'], 'submitted')
        self.assertTrue(body['offerOrderFlags']['overBudget'])
        # HR User không duyệt được
        self.assertEqual(
            self._post('applicant/%s/offer-order/approve' % a.id, {}, 'test_oo_hru').status_code,
            403)
        # HR Manager duyệt → approved
        res_app = self._post('applicant/%s/offer-order/approve' % a.id, {}, 'test_oo_hrm')
        self.assertEqual(res_app.status_code, 200)
        self.assertEqual(res_app.json()['offerOrderState'], 'approved')

    def test_04_missing_cap_or_level_mismatch_forces_manager_approval(self):
        self.env['ir.config_parameter'].sudo().set_param(
            'hocba_recruitments.offer_order_approval_mode', 'over_budget_only')
        req_nocap = self.env['hb.recruitment.request'].create({
            'department_id': self.dept.id, 'job_id': self.job.id,
            'job_title': 'No Cap', 'qty_expected': 1,
        })
        a1 = self._app('UV thieu tran', req=req_nocap)
        r1 = self._post('applicant/%s/offer-order/submit' % a1.id, {'offerOrderSalary': 10000000}, 'test_oo_tp')
        self.assertEqual(r1.json()['offerOrderState'], 'submitted')
        self.assertTrue(r1.json()['offerOrderFlags']['missingCap'])

        a2 = self._app('UV lech cap bac')
        r2 = self._post('applicant/%s/offer-order/submit' % a2.id, {
            'offerOrderLevel': 'senior',    # phiếu là junior
            'offerOrderSalary': 12000000,
        }, 'test_oo_tp')
        self.assertEqual(r2.json()['offerOrderState'], 'submitted')
        self.assertTrue(r2.json()['offerOrderFlags']['scopeMismatch'])

    def test_05_return_offer_order_and_teaching_offer_template(self):
        a = self._app('UV return')
        self._post('applicant/%s/offer-order/submit' % a.id, {'offerOrderSalary': 20000000}, 'test_oo_tp')
        # Thiếu lý do → 400
        self.assertEqual(
            self._post('applicant/%s/offer-order/return' % a.id, {'reason': ''}, 'test_oo_hrm').status_code,
            400)
        res = self._post('applicant/%s/offer-order/return' % a.id,
                         {'reason': 'Điều chỉnh về 15tr'}, 'test_oo_hrm')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['offerOrderState'], 'returned')
        # Preview mẫu mail Offer Giảng dạy không chứa COM doanh số Sales và trả warning khi returned
        tmpl = self.env.ref('hocba_recruitments.email_template_job_offer_teaching')
        prev = self._post('mail-template/%s/preview' % tmpl.id, {'applicantId': a.id}, 'test_oo_hru')
        self.assertEqual(prev.status_code, 200)
        self.assertNotIn('COM thử việc: 1% doanh thu', prev.json()['bodyHtml'])
        self.assertTrue(prev.json().get('warning'))

    def test_06_block_offer_mail_while_offer_order_not_approved(self):
        """PRD FR-REC-018: chặn gửi / log-sent Thư mời nhận việc khi Offer Order đang submitted/returned."""
        a = self._app('UV cho duyet offer')
        a.email_from = 'uv_offer@example.com'
        self._post('applicant/%s/offer-order/submit' % a.id, {'offerOrderSalary': 20000000}, 'test_oo_tp')
        tmpl = self.env.ref('hocba_recruitments.email_template_job_offer')
        # Chặn ở /send
        res_send = self._post('mail-template/%s/send' % tmpl.id, {'applicantIds': [a.id]}, 'test_oo_hru')
        self.assertEqual(res_send.status_code, 400)
        # Chặn ở /mail/log-sent
        res_log = self._post('mail/log-sent', {
            'logs': [{'applicantId': a.id, 'subject': 'Offer', 'templateId': tmpl.id}],
        }, 'test_oo_hru')
        self.assertEqual(res_log.status_code, 400)
        # HR Manager duyệt xong → gửi được (200)
        self.assertEqual(
            self._post('applicant/%s/offer-order/approve' % a.id, {}, 'test_oo_hrm').status_code,
            200)
        res_ok = self._post('mail/log-sent', {
            'logs': [{'applicantId': a.id, 'subject': 'Offer', 'templateId': tmpl.id}],
        }, 'test_oo_hru')
        self.assertEqual(res_ok.status_code, 200)
