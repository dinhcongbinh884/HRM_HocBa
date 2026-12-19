# -*- coding: utf-8 -*-
"""Kỳ chốt & khóa bảng công hàng tháng (Bước 1 bắt buộc trước Tính lương).

Spec: Tài Liệu Nghiệp vụ Chấm công + Tính lương — Chương 5.
"""
from datetime import timedelta
from markupsafe import Markup
from odoo import api, fields, models
from odoo.exceptions import UserError


COURSE_LEVELS = [
    ('hsk_0_2', 'HSK 0–2'),
    ('hsk_3', 'HSK 3'),
    ('hsk_4', 'HSK 4'),
    ('hsk_5', 'HSK 5'),
    ('hsk_6', 'HSK 6'),
    ('gt_basic', 'Tiếng Trung Giao Tiếp Cơ Bản'),
    ('office_chinese', 'Tiếng Trung Văn Phòng & Công Sở'),
    ('business_chinese', 'Tiếng Trung Thương Mại'),
    ('logistics_chinese', 'Tiếng Trung Logistics'),
]


class HbAttendancePeriod(models.Model):
    _name = 'hb.attendance.period'
    _description = 'Kỳ xác nhận & khóa bảng công tháng'
    _order = 'year desc, month desc'

    name = fields.Char(string='Tên kỳ công', compute='_compute_name', store=True)
    month = fields.Integer(string='Tháng', required=True)
    year = fields.Integer(string='Năm', required=True)
    state = fields.Selection([
        ('draft', 'Chưa gửi'),
        ('confirming', 'Đang đối soát'),
        ('locked', 'Đã khóa'),
    ], string='Trạng thái', default='draft', required=True)
    deadline = fields.Datetime(string='Hạn xác nhận')
    locked_by = fields.Many2one('res.users', string='Người khóa', readonly=True)
    locked_at = fields.Datetime(string='Thời điểm khóa', readonly=True)
    unlock_reason = fields.Text(string='Lý do mở khóa gần nhất')
    unlock_request_log = fields.Text(string='Nhật ký yêu cầu mở khóa', readonly=True)
    unlock_requested = fields.Boolean(string='Đang chờ TPNS mở khóa', readonly=True)
    confirmation_ids = fields.One2many(
        'hb.attendance.confirmation', 'period_id', string='Danh sách xác nhận'
    )

    _period_unique = models.Constraint(
        'UNIQUE(month, year)',
        'Kỳ bảng công cho tháng/năm này đã tồn tại!',
    )

    @api.depends('month', 'year')
    def _compute_name(self):
        for rec in self:
            rec.name = f'Tháng {rec.month:02d}/{rec.year}' if rec.month and rec.year else 'Kỳ công mới'

    def _serialize(self):
        self.ensure_one()
        self.env.cr.execute('SELECT id FROM hb_attendance_period WHERE id=%s FOR UPDATE', [self.id])
        self.invalidate_recordset()
        self.confirmation_ids.invalidate_recordset()

    def action_send(self, deadline=None, remind=False):
        self.ensure_one()
        self._serialize()
        if self.state == 'locked' or not self.confirmation_ids:
            raise UserError('Kỳ đã khóa hoặc chưa có nhân sự.')
        sent = failed = 0
        for c in self.confirmation_ids.filtered(lambda x: x.state == 'pending'):
            if bool(c.sent_at) != remind:
                continue
            if remind and c.reply_by and c.reply_by <= fields.Datetime.now():
                continue
            try:
                with self.env.cr.savepoint():
                    c._deliver(remind)
                sent += 1
            except UserError as exc:
                if not remind:
                    c.delivery_error = str(exc)
                failed += 1
        if sent and not remind:
            self.write({'state':'confirming', 'deadline':max(filter(None,self.confirmation_ids.mapped('reply_by')))})
        return sent, failed

    @api.model
    def _expire_sent(self):
        for period in self.sudo().search([('state','=','confirming')]):
            period._serialize()
            if period.state == 'confirming':
                period._expire_pending()

    def _expire_pending(self):
        now = fields.Datetime.now()
        self.confirmation_ids.filtered(lambda c: c.state == 'pending' and c.sent_at
            and not c.delivery_error and c.reply_by and c.sent_at < c.reply_by <= now
            ).write({'state':'auto_confirmed','confirmed_at':now})

    def action_lock(self):
        """Khóa bảng công tháng — chặn nếu chưa gửi hoặc còn khiếu nại mở."""
        for rec in self:
            rec._serialize()
            if rec.state != 'confirming' or not rec.confirmation_ids:
                raise UserError(
                    'Vui lòng gửi bảng công cho nhân sự đối soát trước khi khóa bảng công tháng.'
                )
            disputed = rec.confirmation_ids.filtered(lambda c: c.state == 'disputed')
            if disputed:
                raise UserError(
                    f'Không thể khóa bảng công: vẫn còn {len(disputed)} nhân sự đang báo sai sót chưa xử lý.'
                )
            rec._expire_pending()
            if rec.confirmation_ids.filtered(lambda c: c.state == 'pending'):
                raise UserError('Còn người chưa nhận được email hoặc chưa hết hạn phản hồi.')
            rec.write({
                'state': 'locked',
                'locked_by': self.env.user.id,
                'locked_at': fields.Datetime.now(),
            })

    def action_request_unlock(self, reason):
        """R07 — HCNS chỉ được gửi yêu cầu TPNS mở khóa (bắt buộc lý do, lưu log)."""
        if not reason or not reason.strip():
            raise UserError('Bắt buộc nhập lý do khi yêu cầu mở khóa bảng công.')
        for rec in self:
            if rec.state != 'locked':
                raise UserError('Kỳ công chưa khóa.')
            line = f'[{fields.Datetime.now()} - {self.env.user.name}] {reason.strip()}'
            rec.sudo().write({
                'unlock_requested': True,
                'unlock_request_log': ((rec.unlock_request_log or '') + '\n' + line).strip(),
            })

    def action_unlock(self, reason):
        """Mở khóa bảng công — bắt buộc nhập lý do."""
        if not reason or not reason.strip():
            raise UserError('Bắt buộc nhập lý do khi mở khóa bảng công tháng.')
        for rec in self:
            rec._serialize()
            if rec.state != 'locked':
                raise UserError('Kỳ công chưa khóa.')
            if 'hb.payslip.run' in self.env:
                first = fields.Date.to_date('%04d-%02d-01' % (rec.year,rec.month))
                runs = self.env['hb.payslip.run'].sudo().search([
                    ('date_start','>=',first),('date_start','<=',fields.Date.end_of(first,'month'))])
                if runs.filtered(lambda r:r.state != 'draft' or r.compute_status == 'processing'):
                    raise UserError('Kỳ lương đang tính, đang duyệt hoặc đã khóa. Không thể mở công.')
                runs.mapped('slip_ids').filtered(lambda s:s.state != 'cancel').write({
                    'x_teaching_computed':False,'x_email_sent':False,'x_confirm_deadline':False,
                    'x_employee_confirm':'pending','x_auto_confirm':False,'x_confirmed_date':False})
            rec.confirmation_ids.write({'state':'pending','sent_at':False,'reply_by':False,
                                        'confirmed_at':False,'delivery_error':False})
            rec.write({
                'state': 'draft', 'deadline':False, 'unlock_requested': False,
                'unlock_reason': f'[{fields.Datetime.now()} - {self.env.user.name}] {reason.strip()}',
            })


class HbAttendanceConfirmation(models.Model):
    _name = 'hb.attendance.confirmation'
    _description = 'Xác nhận bảng công cá nhân theo tháng'
    _order = 'employee_id asc'

    period_id = fields.Many2one(
        'hb.attendance.period', string='Kỳ công', required=True, ondelete='cascade'
    )
    employee_id = fields.Many2one(
        'hr.employee', string='Nhân sự', required=True, ondelete='cascade'
    )
    work_group = fields.Selection([
        ('office', 'Khối Hành chính'),
        ('teacher', 'Khối Giảng viên'),
        ('hybrid', 'Kiêm nhiệm'),
    ], string='Khối', default='office')
    summary_text = fields.Char(string='Tóm tắt công tháng')
    state = fields.Selection([
        ('pending', 'Chờ phản hồi'),
        ('confirmed', 'Đã xác nhận đúng'),
        ('disputed', 'Báo sai sót'),
        ('auto_confirmed', 'Tự động xác nhận'),
    ], string='Trạng thái xác nhận', default='pending', required=True)
    dispute_note = fields.Text(string='Nội dung báo sai sót')
    confirmed_at = fields.Datetime(string='Cập nhật lần cuối')

    sent_at = fields.Datetime()
    reply_by = fields.Datetime()
    delivery_error = fields.Char()
    sent_summary = fields.Text()

    def _deliver(self, remind=False):
        self.ensure_one()
        address = (self.employee_id.work_email or '').strip()
        if not address or '@' not in address or any(x in address for x in ',;\r\n'):
            raise UserError('Thiếu hoặc sai email công việc.')
        now = fields.Datetime.now()
        hours = int(self.env['ir.config_parameter'].sudo().get_param('hocba_attendance.confirm_hours','48'))
        deadline = self.reply_by if remind else now + timedelta(hours=max(1,hours))
        title = ('Nhắc xác nhận ' if remind else 'Đối soát ') + self.period_id.name
        body = Markup('<p>%s</p><p>%s</p><p>Vào Học Bá HRM → Chấm công để xác nhận hoặc báo sai trước %s (giờ Việt Nam).</p>') % (
            self.employee_id.name, self.sent_summary if remind else self.summary_text,
            (deadline+timedelta(hours=7)).strftime('%d/%m/%Y %H:%M'))
        try:
            mail = self.env['mail.mail'].sudo().create({'subject':title,'email_to':address,
                'body_html':body,'auto_delete':False})
            mail.send(raise_exception=True)
            if mail.state != 'sent':
                raise UserError('Chưa gửi được email.')
        except Exception as exc:
            raise UserError('Gửi không thành công. Kiểm tra email rồi gửi lại.') from exc
        if not remind:
            self.write({'sent_at':now,'reply_by':deadline,'delivery_error':False,'sent_summary':self.summary_text})

    _period_emp_unique = models.Constraint(
        'UNIQUE(period_id, employee_id)',
        'Mỗi nhân sự chỉ có 1 dòng xác nhận trong mỗi kỳ công.',
    )
