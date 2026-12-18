from odoo.tests.common import TransactionCase
from odoo.tests import tagged
from odoo.addons.hocba_attendance.workflow_access import permissions, payroll_allowed, in_scope


def assign(env,user,title,department):
    job=env['hr.job'].sudo().search([('name','=',title)],limit=1) or env['hr.job'].sudo().create({'name':title})
    dept=env['hr.department'].sudo().create({'name':department,'company_id':env.company.id})
    emp=user.sudo().employee_id or env['hr.employee'].sudo().create({'user_id':user.id,'name':user.name})
    emp.write({'job_id':job.id,'department_id':dept.id})
    return emp


@tagged('post_install','-at_install')
class TestWorkflowAccess(TransactionCase):
    def setUp(self):
        super().setUp()
        self.user=self.env['res.users'].with_context(no_reset_password=True).create({
            'login':'qa_job_roles','name':'QA Job'})
        self.actor=self.env(user=self.user.id)

    def test_only_listed_titles(self):
        for title,dept,expected in [
            ('Trưởng phòng nhân sự','Phòng nhân sự','prepare'),
            ('Kế toán trưởng','Kế toán','approve'),
            ('Nhân viên kế toán','Kế toán','transfer'),
            ('Chuyên viên kế toán','Kế toán','transfer'),
            ('Nhân viên HCNS','Nhân sự','self'),
            ('Trưởng phòng nhân sự','Phòng R&D','self'),
            ('Sale Admin','Phòng kinh doanh','self'),
            ('Admin','Kế toán','self')]:
            assign(self.env,self.user,title,dept)
            self.assertEqual(permissions(self.actor)['payroll'],expected)
            self.assertEqual(permissions(self.actor)['lock'],expected=='prepare')

    def test_separate_steps(self):
        for mode in ['prepare','approve','transfer','self']:
            for method,owner in [('create_transfer_file','transfer'),('mark_bank_file_uploaded','transfer'),
                    ('mark_bank_file_confirmed','approve'),('compute_all_payslips','prepare')]:
                self.assertEqual(payroll_allowed(mode,method),mode==owner)
            for step,owner in [('approve','approve'),('submit','prepare'),('close','prepare')]:
                self.assertEqual(payroll_allowed(mode,'review_period',step),mode==owner)

    def test_scope(self):
        boss=assign(self.env,self.user,'Trưởng nhóm kinh doanh','Phòng kinh doanh')
        emp=self.env['hr.employee']
        report=emp.create({'name':'Direct','parent_id':boss.id})
        outside=emp.create({'name':'Other'})
        self.assertTrue(in_scope(self.actor,report))
        self.assertFalse(in_scope(self.actor,outside))
        dept=self.env['hr.department'].create({'name':'Sub','parent_id':boss.department_id.id})
        boss.department_id.manager_id=boss
        child=emp.create({'name':'In sub','department_id':dept.id})
        self.assertTrue(in_scope(self.actor,child))
        self.assertFalse(in_scope(self.actor,outside))

    def test_training(self):
        assign(self.env,self.user,'Chuyên viên giáo vụ','Phòng Vận hành Đào tạo')
        job=self.env['hr.job'].create({'name':'Giáo viên'})
        teacher=self.env['hr.employee'].create({'name':'QA teacher','job_id':job.id})
        other=self.env['hr.employee'].create({'name':'Other'})
        self.assertTrue(in_scope(self.actor,teacher))
        self.assertFalse(in_scope(self.actor,other))
