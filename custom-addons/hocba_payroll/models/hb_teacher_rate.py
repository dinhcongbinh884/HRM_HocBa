# -*- coding: utf-8 -*-
"""Bảng đơn giá Giảng viên (9 khóa học Học Bá) & Cấu hình lương linh hoạt theo từng cá nhân.

Spec: Tài Liệu Nghiệp vụ Chấm công + Tính lương — Phần II, Chương 2 & 3.
"""
from odoo import fields, models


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


class HbTeacherRateTable(models.Model):
    _name = 'hb.teacher.rate.table'
    _description = 'Khung đơn giá chuẩn Giảng viên theo khóa học'
    _order = 'course_level, role_type, pay_mode'

    course_level = fields.Selection(COURSE_LEVELS, string='Cấp khóa học', required=True)
    role_type = fields.Selection([
        ('main_teacher', 'Giảng viên chính'),
        ('ta', 'Trợ giảng (TA)'),
        ('native_teacher', 'Giảng viên bản xứ'),
    ], string='Vai trò', default='main_teacher', required=True)
    pay_mode = fields.Selection([
        ('class', 'Theo lớp / buổi dạy'),
        ('hour', 'Theo giờ dạy'),
    ], string='Cơ cấu tính', default='class', required=True)
    rate_amount = fields.Float(string='Đơn giá chuẩn (VNĐ)', required=True, default=0.0)
    active = fields.Boolean(default=True)

    _rate_unique = models.Constraint(
        'UNIQUE(course_level, role_type, pay_mode)',
        'Đã tồn tại khung đơn giá cho khóa học, vai trò và cơ cấu này.',
    )


class HbEmployeeSalaryOverride(models.Model):
    _name = 'hb.employee.salary.override'
    _description = 'Cấu hình lương linh hoạt theo từng cá nhân'
    _order = 'employee_id, effective_date desc'

    employee_id = fields.Many2one('hr.employee', string='Nhân sự', required=True, ondelete='cascade')
    effective_date = fields.Date(string='Ngày hiệu lực', required=True, default=fields.Date.context_today)
    structure_mode = fields.Selection([
        ('office', 'Lương Nhân viên hành chính'),
        ('teacher_class', 'Lương Giảng viên theo lớp/buổi'),
        ('teacher_hour', 'Lương Giảng viên theo giờ'),
        ('hybrid', 'Lương Hỗn hợp (Kiêm nhiệm)'),
    ], string='Cơ cấu lương', default='office', required=True)
    base_salary = fields.Float(string='Lương cơ bản thỏa thuận (VNĐ)', default=0.0)
    pay_ratio = fields.Float(string='Tỷ lệ hưởng (%)', default=100.0)
    enable_insurance = fields.Boolean(string='Đóng BHXH/BHYT/BHTN', default=True)
    insurance_base = fields.Float(string='Mức lương đóng BHXH (VNĐ)', default=0.0)
    pit_mode = fields.Selection([
        ('progressive', 'Biểu thuế lũy tiến (HĐLĐ ≥ 3 tháng)'),
        ('flat_10', 'Khấu trừ 10% (Thỉnh giảng / CTV)'),
        ('exempt_08', 'Miễn khấu trừ (Cam kết 08/CK-TNCN)'),
    ], string='Chế độ thuế TNCN', default='progressive', required=True)
    custom_allowance = fields.Float(string='Phụ cấp thỏa thuận riêng (VNĐ)', default=0.0)
    teacher_rate_json = fields.Text(string='Ghi đè đơn giá theo 9 khóa học (JSON)')
    note = fields.Char(string='Ghi chú')
    active = fields.Boolean(default=True)
