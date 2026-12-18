"""
Bank File history model.
FUNC-PR-003: Log mỗi lần sinh file thanh toán ngân hàng.
"""
from odoo import api, fields, models, _
from odoo.exceptions import UserError


class BankFile(models.Model):
    _name = 'hb.bank.file'
    _description = 'Bank Payment File'
    _order = 'generated_at desc'
    _inherit = ['mail.thread']

    name = fields.Char(
        string='Tên file',
        required=True,
        readonly=True,
    )
    batch_id = fields.Many2one(
        'hb.payslip.run',
        string='Payslip Batch',
        required=True,
        ondelete='restrict',
        readonly=True,
    )
    bank_format_id = fields.Many2one(
        'hb.bank.format',
        string='Ngân hàng',
        required=False,
        ondelete='restrict',
        readonly=True,
    )
    bank_codes = fields.Char(
        string='Mã ngân hàng',
        readonly=True,
        help='Comma-separated bank format codes, e.g. "MB,VCB" or "ALL".',
    )
    attachment_id = fields.Many2one(
        'ir.attachment',
        string='File đính kèm',
        ondelete='set null',
        readonly=True,
    )
    payment_date = fields.Date(
        string='Ngày chi',
        required=True,
        readonly=True,
    )
    total_amount = fields.Float(
        string='Tổng số tiền',
        digits=(16, 0),
        readonly=True,
    )
    failed_slips = fields.Json(copy=False,readonly=True)
    transfer_rows = fields.Json(readonly=True,copy=False,groups='hr.group_hr_manager,base.group_system')
    record_count = fields.Integer(
        string='Số dòng',
        readonly=True,
    )
    generated_by = fields.Many2one(
        'res.users',
        string='Người tạo',
        required=True,
        readonly=True,
        default=lambda self: self.env.uid,
    )
    generated_at = fields.Datetime(
        string='Thời gian tạo',
        required=True,
        readonly=True,
        default=fields.Datetime.now,
    )
    state = fields.Selection([
        ('generated', 'Đã tạo'),
        ('uploaded', 'Đã upload'),
        ('confirmed', 'Ngân hàng xác nhận'),
    ], string='Trạng thái', default='generated', tracking=True)

    def action_mark_uploaded(self):
        for rec in self:
            if rec.state != 'generated':
                raise UserError(_('Chỉ đánh dấu uploaded khi state = generated.'))
            rec.state = 'uploaded'

    def _settle(self, failed):
        self.ensure_one()
        if self.state != 'uploaded' or not self.transfer_rows:
            raise UserError('Chỉ ghi nhận kết quả sau khi gửi ngân hàng.')
        ids={r['slip_id'] for r in self.transfer_rows}
        if not isinstance(failed,list) or any(type(i)!=int or i not in ids for i in failed):
            raise UserError('Danh sách chuyển không thành công không hợp lệ.')
        self.failed_slips=sorted(set(failed))
        self.action_mark_confirmed()
        self.message_post(body='Đã đối chiếu ngân hàng. Số khoản chưa chi: %d.' % len(set(failed)))

    def _paid_rows(self):
        return [r for r in self.transfer_rows or [] if self.state=='confirmed' and r['slip_id'] not in (self.failed_slips or [])]

    def action_mark_confirmed(self):
        for rec in self:
            if rec.state != 'uploaded':
                raise UserError(_('Chỉ xác nhận khi state = uploaded.'))
            rec.state = 'confirmed'

    def _to_api_dict(self):
        self.ensure_one()
        ds = self.batch_id.date_start
        return {
            'id': self.id,
            'name': self.name,
            'batch_id': self.batch_id.id,
            'batch_name': self.batch_id.name,
            'batch_month': ds.month if ds else None,
            'batch_year': ds.year if ds else None,
            'bank_code': self.bank_format_id.code if self.bank_format_id else None,
            'bank_name': self.bank_format_id.name if self.bank_format_id else None,
            'bank_codes': self.bank_codes or '',
            'format_name': self.bank_format_id.name if self.bank_format_id else None,
            'payment_date': str(self.payment_date),
            'total_amount': self.total_amount,
            'record_count': self.record_count,
            'state': self.state, 'fixed_list':bool(self.transfer_rows),
            'failed_count':len(self.failed_slips or []),
            'paid_amount':sum(r['net_amount'] for r in self._paid_rows()),
            'generated_by': self.generated_by.name,
            'generated_at': str(self.generated_at),
            'download_url': f'/web/content/{self.attachment_id.id}' if self.attachment_id else None,
        }
