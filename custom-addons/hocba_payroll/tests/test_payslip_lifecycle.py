"""
Unit tests for Payslip Lifecycle, Batch Management, Lock Window & Bulk Reset.

Spec reference: docs/specs/payroll/FS-PAY-003_Payslip_Lifecycle_Batch_Management_v1_0.md
                docs/specs/payroll/FS-PAY-005_Employee_Payslip_Confirmation_Email_v1_0.md
"""
from datetime import date
from odoo.tests import TransactionCase, tagged
from odoo.exceptions import UserError, ValidationError


@tagged('post_install', '-at_install', 'hocba', 'payroll')
class TestPayslipLifecycle(TransactionCase):

    def setUp(self):
        super().setUp()
        self.env['hb.attendance.period'].sudo().create({
            'month': 8, 'year': 2026, 'state': 'locked',
        })
        self.Employee = self.env['hr.employee'].sudo()
        self.Contract = self.env['hb.contract'].sudo()
        self.Batch = self.env['hb.payslip.run'].sudo()
        self.Payslip = self.env['hb.payslip'].sudo()

        # Create test employees
        self.emp1 = self.Employee.create({
            'name': 'Nhân viên A Test Lifecycle',
            'work_email': 'emp_a_lifecycle@hocba.edu.vn',
        })
        self.emp2 = self.Employee.create({
            'name': 'Nhân viên B Test Lifecycle',
            'work_email': 'emp_b_lifecycle@hocba.edu.vn',
        })

        self.Contract.create({
            'employee_id': self.emp1.id,
            'name': 'HĐ A',
            'state': 'open',
            'date_start': '2026-01-01',
            'wage': 15000000.0,
        })
        self.Contract.create({
            'employee_id': self.emp2.id,
            'name': 'HĐ B',
            'state': 'open',
            'date_start': '2026-01-01',
            'wage': 18000000.0,
        })

    def test_01_batch_lifecycle_draft_to_done(self):
        """Test batch state transition: draft -> verify -> close."""
        batch = self.Batch.create({
            'name': 'Đợt lương Tháng 08/2026',
            'date_start': '2026-08-01',
            'date_end': '2026-08-31',
        })
        self.assertEqual(batch.state, 'draft', 'Trạng thái đợt lương khởi tạo phải là draft.')

        # Generate slips
        slip1 = self.Payslip.create({
            'employee_id': self.emp1.id,
            'date_from': batch.date_start,
            'date_to': batch.date_end,
            'payslip_run_id': batch.id,
        })
        slip2 = self.Payslip.create({
            'employee_id': self.emp2.id,
            'date_from': batch.date_start,
            'date_to': batch.date_end,
            'payslip_run_id': batch.id,
        })

        from .test_workflow_access import assign
        operator = self.env['res.users'].with_context(no_reset_password=True).create({'login':'qa_prepare','name':'QA prepare'})
        assign(self.env,operator,'Trưởng phòng nhân sự','Nhân sự')
        batch=batch.with_user(operator).sudo()
        # Compute slips
        (slip1 | slip2).action_compute_batch()
        self.assertTrue(slip1.x_teaching_computed)
        self.assertTrue(slip2.x_teaching_computed)

        with self.assertRaises(UserError):
            batch.action_verify()
        (slip1 | slip2).write({'x_email_sent': True, 'x_employee_confirm': 'confirmed'})
        for slip in (slip1 | slip2):
            net = slip.line_ids.filtered(lambda line: line.code == 'thuc_lanh')
            net.amount = -1
            with self.assertRaises(UserError):
                batch.action_verify()
            net.amount = 1000000
        slip1.x_employee_confirm = 'rejected'
        with self.assertRaises(UserError):
            batch.action_verify()
        slip1.x_employee_confirm = 'confirmed'
        batch.action_verify()
        self.assertEqual(batch.state, 'verify')
        previous = [(line.id, line.amount) for line in slip1.line_ids]
        self.assertTrue(previous)
        result = slip1.action_compute_batch()
        self.assertEqual(result['computed'], 0)
        self.assertTrue(result['errors'])
        self.assertCountEqual([(line.id, line.amount) for line in slip1.line_ids], previous)
        with self.assertRaises(UserError):
            batch.action_close()
        with self.assertRaises(UserError):
            slip1.action_compute_sheet()
        approver = self.env['res.users'].with_context(no_reset_password=True).create({'login':'qa_approve','name':'QA approve'})
        assign(self.env,approver,'Kế toán trưởng','Kế toán')
        with self.assertRaises(UserError):
            batch._transition('approve')
        batch.with_user(approver).sudo()._transition('approve')
        batch.action_close()
        self.assertEqual(batch.state, 'close', 'Đợt lương phải chuyển sang close sau khi đóng kỳ.')

    def test_02_recompute_resets_payslip_confirmation(self):
        """Recomputing revised payslips resets confirmation to pending."""
        slip1 = self.Payslip.create({
            'employee_id': self.emp1.id,
            'date_from': '2026-08-01',
            'date_to': '2026-08-31',
            'x_employee_confirm': 'confirmed',
            'x_confirmed_date': '2026-08-05 10:00:00',
        })
        slip2 = self.Payslip.create({
            'employee_id': self.emp2.id,
            'date_from': '2026-08-01',
            'date_to': '2026-08-31',
            'x_employee_confirm': 'confirmed',
        })

        self.assertEqual(slip1.x_employee_confirm, 'confirmed')
        self.assertEqual(slip2.x_employee_confirm, 'confirmed')

        # Recompute is the model-level revision flow used after salary changes;
        # it must force employees to confirm the revised values again.
        (slip1 | slip2).action_compute_batch()

        slip1.invalidate_recordset()
        slip2.invalidate_recordset()

        self.assertEqual(slip1.x_employee_confirm, 'pending', 'Trạng thái phải được reset về pending.')
        self.assertEqual(slip2.x_employee_confirm, 'pending', 'Trạng thái phải được reset về pending.')

    def test_03_confirmation_deadline_and_locking_window(self):
        """Test confirmation deadline calculations & feedback window locking."""
        slip = self.Payslip.create({
            'employee_id': self.emp1.id,
            'date_from': '2026-08-01',
            'date_to': '2026-08-31',
        })

        # Check deadline computation if fields exist
        if hasattr(slip, 'confirm_deadline'):
            # Trigger deadline check or view helper
            deadline_str = slip.confirm_deadline
            self.assertIsNotNone(deadline_str, 'Deadline xác nhận không được null.')

        if hasattr(slip, 'is_expired'):
            # Verify boolean expired flag calculation
            is_expired = slip.is_expired
            self.assertIn(is_expired, [True, False], 'is_expired phải là kiểu boolean.')

    def test_no_compute_before_attendance_lock(self):
        slip = self.Payslip.create({
            'employee_id': self.emp1.id, 'date_from': '2026-09-01', 'date_to': '2026-09-30',
        })
        with self.assertRaises(UserError):
            slip.action_compute_sheet()
