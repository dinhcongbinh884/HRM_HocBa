"""Phân quyền 3 vai trò (Trưởng phòng/Giáo vụ ↔ HR Manager ↔ HR User) & Bảo mật PII.

Spec: docs/PRD_RECRUITMENT_v3.0.md (FR-REC-001 → FR-REC-007).
"""
import json

from odoo.exceptions import ValidationError
from odoo.tests import HttpCase, tagged

PWD = 'Hocba@2026'
BASE = '/hocba-hrm/api/recruitment'


@tagged('post_install', '-at_install')
class TestRbac3Roles(HttpCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        Users = cls.env['res.users']
        Dept = cls.env['hr.department']
        Emp = cls.env['hr.employee']

        cls.dept_sale = Dept.create({'name': 'Phòng Kinh Doanh (test rbac3)'})
        cls.dept_teach = Dept.create({'name': 'Phòng Giảng viên (test rbac3)'})
        cls.dept_acc = Dept.create({'name': 'Phòng Kế toán (test rbac3)'})

        cls.u_plain = Users.create({
            'name': 'NV thường (rbac3)', 'login': 'test_rbac3_plain', 'password': PWD,
        })
        cls.u_hru = Users.create({
            'name': 'HR User (rbac3)', 'login': 'test_rbac3_hru', 'password': PWD,
            'group_ids': [(4, cls.env.ref('hr.group_hr_user').id),
                          (4, cls.env.ref('hr_recruitment.group_hr_recruitment_user').id)],
        })
        cls.u_hrm = Users.create({
            'name': 'HR Manager (rbac3)', 'login': 'test_rbac3_hrm', 'password': PWD,
            'group_ids': [(4, cls.env.ref('hr.group_hr_manager').id)],
        })
        cls.u_tp = Users.create({
            'name': 'Trưởng phòng KD (rbac3)', 'login': 'test_rbac3_tp', 'password': PWD,
        })
        cls.emp_tp = Emp.create({
            'name': 'Trưởng phòng KD (rbac3)', 'user_id': cls.u_tp.id,
            'department_id': cls.dept_sale.id,
        })
        cls.dept_sale.manager_id = cls.emp_tp

        cls.u_gv = Users.create({
            'name': 'Giáo vụ (rbac3)', 'login': 'test_rbac3_gv', 'password': PWD,
            'group_ids': [(4, cls.env.ref('hocba_employees.group_hocba_giaovu').id)],
        })

        Job = cls.env['hr.job']
        cls.job_sale = Job.create({'name': 'NV Tư vấn (rbac3)', 'department_id': cls.dept_sale.id})
        cls.job_teach = Job.create({'name': 'GV HSK4 (rbac3)', 'department_id': cls.dept_teach.id})
        cls.job_acc = Job.create({'name': 'Kế toán viên (rbac3)', 'department_id': cls.dept_acc.id})

        App = cls.env['hr.applicant']
        cls.app_sale = App.create({
            'partner_name': 'UV Sale RBAC3', 'partner_phone': '0911000111',
            'email_from': 'uv_sale_rbac3@example.com',
            'job_id': cls.job_sale.id, 'department_id': cls.dept_sale.id,
            'onboard_result': 'arrived',
        })
        cls.app_teach = App.create({
            'partner_name': 'UV GV RBAC3', 'partner_phone': '0911000222',
            'email_from': 'uv_gv_rbac3@example.com',
            'job_id': cls.job_teach.id, 'department_id': cls.dept_teach.id,
        })
        cls.app_acc = App.create({
            'partner_name': 'UV KT RBAC3', 'partner_phone': '0911000333',
            'email_from': 'uv_kt_rbac3@example.com',
            'job_id': cls.job_acc.id, 'department_id': cls.dept_acc.id,
        })

    def _get(self, path, login):
        self.authenticate(login, PWD)
        return self.url_open('%s/%s' % (BASE, path))

    def _post(self, path, payload, login):
        self.authenticate(login, PWD)
        return self.url_open('%s/%s' % (BASE, path), data=json.dumps(payload),
                             headers={'Content-Type': 'application/json'})

    def test_01_plain_user_blocked_from_cv_pii(self):
        res = self._get('cv', 'test_rbac3_plain')
        self.assertEqual(res.status_code, 403)
        self.assertNotIn('0911000111', res.text)
        res2 = self._get('applicant/%s' % self.app_sale.id, 'test_rbac3_plain')
        self.assertEqual(res2.status_code, 403)

    def test_02_line_manager_cannot_do_hr_only_actions(self):
        # Kho JD
        self.assertEqual(
            self._post('jobs', {'name': 'JD TP tao', 'depId': self.dept_sale.id}, 'test_rbac3_tp').status_code,
            403)
        # Tạo CV thủ công
        self.assertEqual(
            self._post('cv', {'name': 'CV TP tao', 'jobId': self.job_sale.id}, 'test_rbac3_tp').status_code,
            403)
        # Kéo thả stage (Cách A: Kanban Read-Only — chặn cả TP lẫn HR User)
        st = self.env.ref('hocba_recruitments.hb_stage_offer')
        self.assertEqual(
            self._post('applicant/%s/stage' % self.app_sale.id, {'stageId': st.id}, 'test_rbac3_tp').status_code,
            403)
        self.assertEqual(
            self._post('applicant/%s/stage' % self.app_sale.id, {'stageId': st.id}, 'test_rbac3_hru').status_code,
            403)
        # Sửa Offer chính thức
        self.assertEqual(
            self._post('applicant/%s' % self.app_sale.id, {'offerContent': 'TP tu sua'}, 'test_rbac3_tp').status_code,
            403)
        # Tạo hồ sơ NV
        self.assertEqual(
            self._post('applicant/%s/create-employee' % self.app_sale.id, {}, 'test_rbac3_tp').status_code,
            403)
        # Mail mẫu & Lịch sử mail
        self.assertEqual(self._get('mail-templates', 'test_rbac3_tp').status_code, 403)
        self.assertEqual(self._get('mail-logs', 'test_rbac3_tp').status_code, 403)

    def test_03_request_approval_only_hr_manager_and_no_edit_after_submit(self):
        req = self.env['hb.recruitment.request'].with_user(self.u_tp).sudo().create({
            'department_id': self.dept_sale.id, 'job_id': self.job_sale.id,
            'job_title': 'NV Sale', 'qty_expected': 2,
            'salary_from': 8000000, 'salary_to': 15000000,
        })
        # TP gửi duyệt OK
        self.assertEqual(
            self._post('request/%s/action' % req.id, {'action': 'submit'}, 'test_rbac3_tp').status_code,
            200)
        # Sau khi submitted, TP không được sửa phiếu nữa
        self.assertEqual(
            self._post('request/%s' % req.id, {'qty': 5}, 'test_rbac3_tp').status_code,
            403)
        # HR User không được duyệt phiếu (chỉ HR Manager)
        self.assertEqual(
            self._post('request/%s/action' % req.id, {'action': 'approve'}, 'test_rbac3_hru').status_code,
            403)
        # HR Manager duyệt phiếu → 200
        self.assertEqual(
            self._post('request/%s/action' % req.id, {'action': 'approve'}, 'test_rbac3_hrm').status_code,
            200)
        self.assertEqual(req.state, 'recruiting')

    def test_04_giaovu_scope_teaching_only(self):
        # Giáo vụ duyệt CV khối Giảng viên → 200
        res_ok = self._post('applicant/%s' % self.app_teach.id, {'cvResult': 'pass'}, 'test_rbac3_gv')
        self.assertEqual(res_ok.status_code, 200)
        # Giáo vụ xem CV phòng Kế toán → 403
        res_no = self._get('applicant/%s' % self.app_acc.id, 'test_rbac3_gv')
        self.assertEqual(res_no.status_code, 403)

    def test_05_request_validation_qty_and_salary_range(self):
        with self.assertRaises(ValidationError):
            self.env['hb.recruitment.request'].create({
                'department_id': self.dept_sale.id, 'job_title': 'Test qty 0', 'qty_expected': 0,
            })
        with self.assertRaises(ValidationError):
            self.env['hb.recruitment.request'].create({
                'department_id': self.dept_sale.id, 'job_title': 'Test sal invalid',
                'qty_expected': 1, 'salary_from': 20000000, 'salary_to': 10000000,
            })

    def test_06_salary_display_and_legacy_fallback(self):
        Req = self.env['hb.recruitment.request']
        r_both = Req.create({
            'department_id': self.dept_sale.id, 'job_title': 'Sal both',
            'qty_expected': 1, 'salary_from': 12000000, 'salary_to': 18000000,
            'salary_range': 'Chữ cũ bị bỏ qua',
        })
        self.assertEqual(r_both._format_salary_display(), '12.000.000 – 18.000.000 VNĐ')

        r_from = Req.create({
            'department_id': self.dept_sale.id, 'job_title': 'Sal from',
            'qty_expected': 1, 'salary_from': 10000000,
        })
        self.assertEqual(r_from._format_salary_display(), 'Từ 10.000.000 VNĐ')

        r_to = Req.create({
            'department_id': self.dept_sale.id, 'job_title': 'Sal to',
            'qty_expected': 1, 'salary_to': 20000000,
        })
        self.assertEqual(r_to._format_salary_display(), 'Đến 20.000.000 VNĐ')

        r_legacy = Req.create({
            'department_id': self.dept_sale.id, 'job_title': 'Sal legacy',
            'qty_expected': 1, 'salary_range': '10–15 triệu+',
        })
        self.assertEqual(r_legacy._format_salary_display(), '10–15 triệu+')

        r_empty = Req.create({
            'department_id': self.dept_sale.id, 'job_title': 'Sal empty',
            'qty_expected': 1,
        })
        self.assertEqual(r_empty._format_salary_display(), '')
        self.assertEqual(r_empty._format_salary_display(fallback_negotiable=True), 'Thoả thuận')

    def test_07_hr_manager_can_publish_job(self):
        res = self._post('job/%s' % self.job_sale.id, {'published': True}, 'test_rbac3_hrm')
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body.get('published'))
        self.assertIn('websiteUrl', body)
