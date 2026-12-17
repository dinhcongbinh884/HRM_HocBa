# -*- coding: utf-8 -*-
"""Kỳ chốt & khóa bảng công hàng tháng (Bước 1 bắt buộc trước Tính lương).

Spec: Tài Liệu Nghiệp vụ Chấm công + Tính lương — Chương 5.
"""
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

    def action_send(self, deadline=None):
        """Gửi bảng công cho nhân sự đối soát (Bước 1 → Bước 2)."""
        for rec in self:
            vals = {'state': 'confirming'}
            if deadline:
                vals['deadline'] = deadline
            rec.write(vals)

    def action_lock(self):
        """Khóa bảng công tháng — chặn nếu chưa gửi hoặc còn khiếu nại mở."""
        for rec in self:
            if rec.state == 'draft':
                raise UserError(
                    'Vui lòng gửi bảng công cho nhân sự đối soát trước khi khóa bảng công tháng.'
                )
            disputed = rec.confirmation_ids.filtered(lambda c: c.state == 'disputed')
            if disputed:
                raise UserError(
                    f'Không thể khóa bảng công: vẫn còn {len(disputed)} nhân sự đang báo sai sót chưa xử lý.'
                )
            pending = rec.confirmation_ids.filtered(lambda c: c.state == 'pending')
            if pending:
                pending.write({
                    'state': 'auto_confirmed',
                    'confirmed_at': fields.Datetime.now(),
                })
            rec.write({
                'state': 'locked',
                'locked_by': self.env.user.id,
                'locked_at': fields.Datetime.now(),
            })

    def action_unlock(self, reason):
        """Mở khóa bảng công — bắt buộc nhập lý do."""
        if not reason or not reason.strip():
            raise UserError('Bắt buộc nhập lý do khi mở khóa bảng công tháng.')
        for rec in self:
            rec.write({
                'state': 'confirming',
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

    _period_emp_unique = models.Constraint(
        'UNIQUE(period_id, employee_id)',
        'Mỗi nhân sự chỉ có 1 dòng xác nhận trong mỗi kỳ công.',
    )
