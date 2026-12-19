"""Vòng đời Onboarding → Đang thử việc (không báo trễ SLA giả), Rớt thử việc,
GV Thỉnh giảng/CTV hoàn tất bàn giao & Đồng bộ phiếu khi đổi vị trí.

Spec: docs/PRD_RECRUITMENT_v3.0.md (FR-REC-020 → FR-REC-025).
"""
import json
from datetime import timedelta

from odoo import fields
from odoo.tests import HttpCase, tagged

PWD = 'Hocba@2026'
BASE = '/hocba-hrm/api/recruitment'


@tagged('post_install', '-at_install')
class TestProbationAndCtvLifecycle(HttpCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.dept = cls.env['hr.department'].create({'name': 'Phòng Giảng viên (lifecycle)'})
        cls.u_hru = cls.env['res.users'].create({
            'name': 'HR User (lc)', 'login': 'test_lc_hru', 'password': PWD,
            'group_ids': [(4, cls.env.ref('hr.group_hr_user').id),
                          (4, cls.env.ref('hr_recruitment.group_hr_recruitment_user').id)],
        })
        cls.job_gv = cls.env['hr.job'].create({
            'name': 'GV Thỉnh giảng HSK3 (lc)', 'department_id': cls.dept.id,
            'no_of_recruitment': 0,
        })
        cls.job_ta = cls.env['hr.job'].create({
            'name': 'Trợ giảng HSK (lc)', 'department_id': cls.dept.id,
            'no_of_recruitment': 0,
        })
        cls.st_onb = cls.env.ref('hocba_recruitments.hb_stage_onboarding')
        cls.st_prob = cls.env.ref('hocba_recruitments.hb_stage_probation')
        cls.st_hired = cls.env.ref('hocba_recruitments.hb_stage_hired')

    def _post(self, path, payload, login='test_lc_hru'):
        self.authenticate(login, PWD)
        return self.url_open('%s/%s' % (BASE, path), data=json.dumps(payload),
                             headers={'Content-Type': 'application/json'})

    def test_01_probation_stage_no_false_sla_overdue(self):
        a = self.env['hr.applicant'].create({
            'partner_name': 'UV đang thử việc 15 ngày',
            'job_id': self.job_gv.id,
            'stage_id': self.st_prob.id,
        })
        past = fields.Datetime.now() - timedelta(days=15)
        self.env.cr.execute(
            "UPDATE hr_applicant SET date_last_stage_update = %s WHERE id = %s",
            (past, a.id))
        a.invalidate_recordset()
        _days, sla, overdue = a._hb_sla_state()
        self.assertEqual(sla, 0)
        self.assertFalse(overdue, 'Bước Đang thử việc không được báo quá hạn SLA giả')

    def test_02_probation_failure_reverse_hook(self):
        emp = self.env['hr.employee'].create({
            'name': 'NV Rớt thử việc', 'job_id': self.job_gv.id,
            'department_id': self.dept.id, 'x_employment_status': 'probation',
        })
        a = self.env['hr.applicant'].create({
            'partner_name': 'NV Rớt thử việc', 'job_id': self.job_gv.id,
            'department_id': self.dept.id, 'stage_id': self.st_prob.id,
            'employee_id': emp.id, 'probation_result': 'in_progress',
        })
        emp.write({'x_employment_status': 'resigned'})
        self.assertEqual(a.probation_result, 'failed')
        notifs = self.env['hb.notification'].sudo().search([
            ('dedup_key', '=', 'rec_prob_fail_%s' % a.id),
        ])
        self.assertTrue(notifs, 'Phải bắn chuông cảnh báo khi nhân sự mới nghỉ trong thử việc')

    def test_03_ctv_teacher_onboard_copies_cv_and_completes_handover(self):
        req = self.env['hb.recruitment.request'].create({
            'department_id': self.dept.id, 'job_id': self.job_gv.id,
            'job_title': self.job_gv.name, 'qty_expected': 1,
        })
        req.action_submit()
        req.action_approve()
        a = self.env['hr.applicant'].create({
            'partner_name': 'Cô Minh (Thỉnh giảng)', 'job_id': self.job_gv.id,
            'department_id': self.dept.id, 'hb_request_id': req.id,
            'stage_id': self.env.ref('hocba_recruitments.hb_stage_offer').id,
            'offer_order_employment_type': 'teacher_parttime',
            'onboard_result': 'arrived',
        })
        self.env['ir.attachment'].create({
            'name': 'CV_CoMinh.pdf', 'raw': b'%PDF-1.4 test',
            'res_model': 'hr.applicant', 'res_id': a.id, 'description': 'hb_cv',
        })
        res = self._post('applicant/%s/create-employee' % a.id, {})
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body['employeeStatus'], 'ctv')
        # File CV PDF được copy sang hr.employee
        copied = self.env['ir.attachment'].sudo().search([
            ('res_model', '=', 'hr.employee'), ('res_id', '=', body['employeeId']),
            ('description', '=', 'hb_cv_from_recruitment'),
        ])
        self.assertEqual(len(copied), 1)
        # Hoàn tất bàn giao cho CTV → sang hired_stage và tự đóng phiếu 1/1
        res_h = self._post('applicant/%s/complete-handover' % a.id, {})
        self.assertEqual(res_h.status_code, 200)
        self.assertEqual(a.stage_id, self.st_hired)
        self.assertEqual(req.state, 'closed')

    def test_04_cross_job_transfer_resyncs_request(self):
        r1 = self.env['hb.recruitment.request'].create({
            'department_id': self.dept.id, 'job_id': self.job_gv.id,
            'job_title': self.job_gv.name, 'qty_expected': 2,
        })
        r1.action_submit(); r1.action_approve()
        r2 = self.env['hb.recruitment.request'].create({
            'department_id': self.dept.id, 'job_id': self.job_ta.id,
            'job_title': self.job_ta.name, 'qty_expected': 2,
        })
        r2.action_submit(); r2.action_approve()
        a = self.env['hr.applicant'].create({
            'partner_name': 'UV chuyển vị trí', 'job_id': self.job_gv.id,
        })
        self.assertEqual(a.hb_request_id, r1)
        a.write({'job_id': self.job_ta.id})
        self.assertEqual(a.hb_request_id, r2, 'Đổi vị trí phải đồng bộ sang phiếu đang mở của vị trí mới')
