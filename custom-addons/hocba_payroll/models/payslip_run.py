"""
Payslip Run (Batch) — standalone replacement for hr.payslip.run (Enterprise).
Groups payslips for a salary period.
"""
from odoo.addons.hocba_attendance.workflow_access import permissions, payroll_allowed
from odoo import api, fields, models, _
from odoo.exceptions import UserError


class HbPayslipRun(models.Model):
    _name = 'hb.payslip.run'
    _description = 'Payslip Batch'
    _order = 'date_start desc'
    _inherit = ['mail.thread']

    name = fields.Char(string='Tên batch', required=True, tracking=True)
    date_start = fields.Date(string='Từ ngày', required=True)
    date_end = fields.Date(string='Đến ngày', required=True)
    state = fields.Selection([
        ('draft', 'Nháp'),
        ('verify', 'Chờ duyệt'),
        ('approved', 'Đã duyệt'),
        ('close', 'Hoàn tất'),
    ], string='Trạng thái', default='draft', tracking=True, index=True)
    slip_ids = fields.One2many(
        'hb.payslip', 'payslip_run_id', string='Payslips',
    )
    company_id = fields.Many2one(
        'res.company', string='Công ty',
        default=lambda self: self.env.company,
    )
    payslip_count = fields.Integer(
        string='Số phiếu lương', compute='_compute_payslip_count',
    )
    compute_status = fields.Selection([
        ('idle', 'Chờ tính'),
        ('processing', 'Đang tính ngầm'),
        ('completed', 'Đã tính xong'),
        ('failed', 'Lỗi tính'),
    ], string='Trạng thái tính lương', default='idle')
    computed_count = fields.Integer(string='Số phiếu đã tính', default=0)
    total_count = fields.Integer(string='Tổng số phiếu cần tính', default=0)
    compute_error = fields.Text(string='Lỗi tính toán')

    @api.depends('slip_ids')
    def _compute_payslip_count(self):
        for rec in self:
            rec.payslip_count = len(rec.slip_ids)

    @api.model
    def _locked_period(self, month, year):
        return self.env['hb.attendance.period'].sudo().search([
            ('month', '=', month), ('year', '=', year), ('state', '=', 'locked'),
        ], limit=1)

    @api.model
    def _can_approve(self):
        return permissions(self.env)['payroll']=='approve'

    def _submitted_by_me(self):
        self.ensure_one()
        uid = self.env['ir.config_parameter'].sudo().get_param(
            'hocba_payroll.submitted_by.%s' % self.id)
        return str(self.env.uid) == str(uid or self.write_uid.id)

    def _check_ready(self):
        self.ensure_one()
        if not self._locked_period(self.date_start.month, self.date_start.year):
            raise UserError('Cần khóa bảng công trước khi chốt lương.')
        if self.compute_status in ('processing', 'failed'):
            raise UserError('Kỳ lương chưa tính xong hoặc có lỗi.')
        slips = self.slip_ids.filtered(lambda s: s.state != 'cancel')
        if not slips or len(slips.employee_id) != len(slips):
            raise UserError('Kỳ chưa có phiếu hoặc có phiếu trùng nhân viên.')
        for slip in slips:
            net = slip.line_ids.filtered(lambda l: l.code == 'thuc_lanh')
            if not slip.x_teaching_computed or len(net) != 1 or net.amount < 0:
                raise UserError('Cần kiểm tra phiếu của %s trước khi chốt.' % slip.employee_id.name)
            if slip.x_employee_confirm != 'confirmed' or not slip.x_email_sent:
                raise UserError('Còn phiếu chưa gửi, chưa xác nhận hoặc đang khiếu nại.')

    def _transition(self, step):
        self.ensure_one()
        self.env.cr.execute('SELECT id FROM hb_payslip_run WHERE id=%s FOR UPDATE',[self.id])
        self.invalidate_recordset()
        if not payroll_allowed(permissions(self.env)['payroll'],'review_period',step):
            raise UserError('Chức danh không được phép thực hiện bước này.')
        actions = {
            'submit': ('draft', 'verify', 'Trình duyệt'),
            'approve': ('verify', 'approved', 'Phê duyệt'),
            'close': ('approved', 'close', 'Khóa kỳ lương'),
        }
        if step == 'return' and self.state in ('verify', 'approved'):
            self.state = 'draft'
            self.message_post(body='Trả lại kỳ lương để điều chỉnh.')
            return
        if step not in actions or actions[step][0] != self.state:
            raise UserError('Trạng thái kỳ lương đã thay đổi. Hãy tải lại.')
        if step == 'approve' and (not self._can_approve() or self._submitted_by_me()):
            raise UserError('Cần người duyệt được chỉ định, khác người trình.')
        self._check_ready()
        if step == 'submit':
            self.env['ir.config_parameter'].sudo().set_param(
                'hocba_payroll.submitted_by.%s' % self.id, str(self.env.uid))
        if step == 'close':
            self.slip_ids.filtered(lambda s: s.state in ('draft', 'verify')).action_payslip_done()
        self.state = actions[step][1]
        self.message_post(body=actions[step][2])

    def action_verify(self):
        for rec in self:
            rec._transition('submit')

    def action_close(self):
        for rec in self:
            rec._transition('close')

    def action_reset_draft(self):
        for rec in self:
            rec._transition('return')

    def action_open_payslips(self):
        self.ensure_one()
        return {
            'type': 'ir.actions.act_window',
            'name': _('Phiếu lương — %s') % self.name,
            'res_model': 'hb.payslip',
            'view_mode': 'list,form',
            'domain': [('payslip_run_id', '=', self.id)],
            'context': {'default_payslip_run_id': self.id},
        }

    def action_open_bank_file_wizard(self):
        """Open the bank file generation wizard for this batch."""
        self.ensure_one()
        return {
            'type': 'ir.actions.act_window',
            'name': _('Tạo file Ngân hàng'),
            'res_model': 'hb.bank.file.wizard',
            'view_mode': 'form',
            'target': 'new',
            'context': {'default_payslip_batch_id': self.id},
        }
