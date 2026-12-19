import logging
import re

from markupsafe import Markup

from odoo import api, fields, models
from odoo.exceptions import UserError, ValidationError

_logger = logging.getLogger(__name__)


def _normalize_phone(phone):
    """Chuẩn hóa SĐT để phát hiện trùng lặp CV & Blacklist (PRD FR-REC-011).

    Bỏ mọi ký tự không phải số; quy đầu +84 / 84 (>= 10 số) về 0 để
    `0901 234 567` và `+84901234567` khớp nhau 100%.
    """
    digits = re.sub(r'\D+', '', phone or '')
    if not digits:
        return ''
    if digits.startswith('84') and len(digits) >= 10:
        digits = '0' + digits[2:]
    return digits


def _normalize_email(email):
    return (email or '').strip().lower()


class HrApplicantHocBaExt(models.Model):
    _inherit = 'hr.applicant'

    # ── Đợt tuyển (phiếu yêu cầu) mà CV này thuộc về ─────────────────────────
    # Trước đây số liệu theo dõi phải bắc cầu qua JD (job_id) vì ứng viên không
    # biết mình thuộc phiếu nào ⇒ hai đợt tuyển cùng một vị trí thấy CÙNG bộ số.
    # Gắn thẳng vào phiếu để mỗi đợt có sổ riêng.
    hb_request_id = fields.Many2one(
        'hb.recruitment.request', string='Phiếu yêu cầu tuyển dụng',
        index=True, ondelete='set null', tracking=True,
        help='Đợt tuyển mà CV này thuộc về. Tự điền theo phiếu đang tuyển của '
             'vị trí lúc nhận CV; sửa tay được khi cần gán sang đợt khác.')

    # ── Sheet 7.4 — Danh sách CV ─────────────────────────────────────────────
    date_received = fields.Date(string='Thời gian nhận CV', index=True,
                                default=fields.Date.context_today)
    ctv_tuyen_dung = fields.Char(string='CTV tuyển dụng')
    cv_link = fields.Char(string='Link CV / Tên file')
    # ── PRD v3.0 — Lọc CV 2 lớp (HR User sơ lọc → Trưởng phòng/Giáo vụ duyệt) ─
    hr_screen_result = fields.Selection([
        ('pending', 'Chờ sơ lọc'),
        ('pass',    'Đạt sơ lọc'),
        ('fail',    'Loại sơ bộ'),
    ], string='Sơ lọc HR', default='pending', tracking=True)
    cv_filter_result = fields.Selection([
        ('pass',          'Pass'),
        ('fail',          'Fail'),
        ('potential',     'Tiềm năng'),
        ('contact_later', 'Liên hệ sau'),
    ], string='Lọc CV', tracking=True)
    # ── PRD v3.0 — Chuẩn hóa liên hệ (chống trùng CV) & Blacklist ────────────
    partner_phone_norm = fields.Char(
        string='SĐT chuẩn hóa', compute='_compute_contact_norm',
        store=True, index=True)
    email_norm = fields.Char(
        string='Email chuẩn hóa', compute='_compute_contact_norm',
        store=True, index=True)
    hb_is_blacklisted = fields.Boolean(
        string='Danh sách đen (Blacklist)', default=False, index=True, tracking=True)
    blacklist_reason = fields.Text(string='Lý do Blacklist', tracking=True)
    blacklisted_by = fields.Many2one('res.users', string='Người gắn Blacklist', readonly=True)
    blacklisted_at = fields.Datetime(string='Thời điểm gắn Blacklist', readonly=True)
    cv_note = fields.Text(string='Ghi chú CV')
    call_status = fields.Selection([
        ('agree',          'Đồng ý PV'),
        ('refuse',         'Từ chối PV'),
        ('potential',      'Tiềm năng'),
        ('contact_later',  'Liên hệ sau'),
    ], string='Trạng thái gọi điện', tracking=True)
    interview_date = fields.Date(string='Ngày hẹn PV')
    interview_time = fields.Char(string='Giờ hẹn PV', help='VD: 10h, 10h30, 14h00')
    interviewer_name = fields.Char(string='Người PV')

    # ── Sheet 7.5 — Danh sách phỏng vấn ─────────────────────────────────────
    attendance_status = fields.Selection([
        ('present', 'Đã đến'),
        ('absent',  'Không đến'),
    ], string='Tham gia PV', tracking=True)
    interview_result = fields.Selection([
        ('pass',      'Pass'),
        ('fail',      'Fail'),
        ('potential', 'Tiềm năng'),
    ], string='Kết quả PV', tracking=True)
    offer_content = fields.Text(string='Offer')
    start_date = fields.Date(string='Ngày nhận việc')
    offer_note = fields.Text(string='Ghi chú offer')
    candidate_confirmed = fields.Char(string='UV xác nhận mail', help='VD: Đã xác nhận, Đã phản hồi')
    # Cột "Kết quả nhận việc" của sheet 7.6. Bỏ trống = CHƯA XÁC ĐỊNH (đã gửi thư
    # mời, đang chờ tới ngày hẹn) — đó là trạng thái mặc định nên không cần giá
    # trị riêng. Thiếu ô này thì ứng viên bùng nằm lẫn với người đang chờ, và
    # không đo được tỷ lệ nhận offer rồi bùng.
    onboard_result = fields.Selection([
        ('arrived', 'Đã đến'),
        ('no_show', 'Không nhận việc'),
    ], string='Kết quả nhận việc', tracking=True)

    # ── PRD v3.0 — Offer Order (Trưởng phòng/Giáo vụ đề xuất → HR Manager duyệt → HR User thực thi)
    offer_order_state = fields.Selection([
        ('none',      'Chưa tạo'),
        ('submitted', 'Chờ HR Manager duyệt'),
        ('approved',  'Đã duyệt — Chuyển HR User'),
        ('returned',  'Trả lại chỉnh sửa'),
    ], string='Trạng thái Đề xuất Offer', default='none', index=True, tracking=True)
    offer_order_job_title = fields.Char(string='Vị trí đề xuất (Offer Order)')
    offer_order_level = fields.Selection([
        ('intern',  'Thực tập sinh'),
        ('fresher', 'Fresher (dưới 1 năm)'),
        ('junior',  'Junior (1–3 năm)'),
        ('mid',     'Middle (3–5 năm)'),
        ('senior',  'Senior (5+ năm)'),
        ('lead',    'Lead / Trưởng nhóm'),
        ('manager', 'Manager / Trưởng phòng'),
    ], string='Cấp bậc đề xuất')
    offer_order_employment_type = fields.Selection([
        ('fulltime',         'Full-time (Thử việc → Chính thức)'),
        ('teacher_parttime', 'GV Thỉnh giảng / CTV'),
        ('office_ctv',       'CTV / Part-time văn phòng'),
        ('intern',           'Thực tập sinh'),
    ], string='Loại hình nhân sự đề xuất', default='fulltime', tracking=True)
    offer_order_salary = fields.Float(
        string='Mức lương / Đơn giá đề xuất (VNĐ)', digits=(15, 0), tracking=True)
    offer_order_salary_detail = fields.Text(
        string='Chi tiết chế độ đề xuất (Phụ cấp / COM / Đơn giá ca)')
    offer_order_probation_months = fields.Integer(
        string='Số tháng thử việc đề xuất', default=2)
    offer_order_start_date = fields.Date(string='Ngày mong muốn nhận việc')
    offer_order_note = fields.Text(string='Ghi chú bàn giao / Thiết bị / Cơ sở')
    offer_order_return_reason = fields.Text(string='Lý do trả lại Đề xuất Offer')
    offer_order_submitted_by = fields.Many2one('res.users', string='Người gửi Offer Order')
    offer_order_approved_by = fields.Many2one('res.users', string='Người duyệt Offer Order')

    # Tách phản hồi Offer khỏi bùng ngày đi làm (PRD FR-REC-017)
    offer_status = fields.Selection([
        ('pending',     'Chưa gửi Offer'),
        ('sent',        'Đã gửi Offer'),
        ('negotiating', 'Đang thương lượng'),
        ('accepted',    'Đồng ý Offer'),
        ('declined',    'Từ chối Offer'),
        ('withdrawn',   'Công ty thu hồi'),
    ], string='Phản hồi Offer', tracking=True)
    offer_decline_reason = fields.Text(string='Lý do từ chối / thu hồi Offer')

    # Kết quả thử việc đồng bộ ngược từ hocba_employees (PRD FR-REC-021)
    probation_result = fields.Selection([
        ('in_progress', 'Đang thử việc'),
        ('passed',      'Đạt thử việc'),
        ('failed',      'Rớt thử việc / Nghỉ sớm'),
    ], string='Kết quả thử việc', tracking=True)

    # ── Cấu hình vận hành PRD v3.0 ──────────────────────────────────────────

    CV_ROUTING_MODES = ('hr_first', 'direct_to_manager')
    OFFER_ORDER_APPROVAL_MODES = ('over_budget_only', 'always')

    @api.model
    def _hb_cv_routing_mode(self):
        mode = self.env['ir.config_parameter'].sudo().get_param(
            'hocba_recruitments.cv_routing_mode', 'hr_first')
        return mode if mode in self.CV_ROUTING_MODES else 'hr_first'

    @api.model
    def _hb_offer_order_approval_mode(self):
        mode = self.env['ir.config_parameter'].sudo().get_param(
            'hocba_recruitments.offer_order_approval_mode', 'over_budget_only')
        return mode if mode in self.OFFER_ORDER_APPROVAL_MODES else 'over_budget_only'

    @api.model
    def _hb_allow_hr_proxy(self):
        raw = self.env['ir.config_parameter'].sudo().get_param(
            'hocba_recruitments.allow_hr_proxy', '0')
        return str(raw).strip().lower() not in ('0', 'false', 'no', 'off')

    # ── Chuẩn hóa SĐT/Email & Phát hiện trùng lặp / Blacklist ───────────────

    @api.depends('partner_phone', 'email_from')
    def _compute_contact_norm(self):
        for a in self:
            a.partner_phone_norm = _normalize_phone(a.partner_phone) or False
            a.email_norm = _normalize_email(a.email_from) or False

    @api.model
    def _hb_duplicate_map(self, applicants):
        """Gom thông tin trùng lặp & Blacklist cho tập ứng viên trong 1 query duy nhất.

        Trả về `{app_id: {'duplicateCount': int, 'matchedBlacklist': bool, 'blacklistReason': str}}`.
        Không chạy search từng dòng để giữ p95 < 500ms trên danh sách lớn.
        """
        if not applicants:
            return {}
        phones = {a.partner_phone_norm for a in applicants if a.partner_phone_norm}
        emails = {a.email_norm for a in applicants if a.email_norm}
        if not phones and not emails:
            return {a.id: {'duplicateCount': 0, 'matchedBlacklist': bool(a.hb_is_blacklisted),
                           'blacklistReason': a.blacklist_reason or ''}
                    for a in applicants}
        dom = []
        if phones and emails:
            dom = ['|', ('partner_phone_norm', 'in', list(phones)),
                   ('email_norm', 'in', list(emails))]
        elif phones:
            dom = [('partner_phone_norm', 'in', list(phones))]
        else:
            dom = [('email_norm', 'in', list(emails))]

        matches = self.sudo().with_context(active_test=False).search_read(
            dom, ['id', 'partner_phone_norm', 'email_norm',
                  'hb_is_blacklisted', 'blacklist_reason'])
        by_phone, by_email = {}, {}
        for m in matches:
            if m['partner_phone_norm']:
                by_phone.setdefault(m['partner_phone_norm'], []).append(m)
            if m['email_norm']:
                by_email.setdefault(m['email_norm'], []).append(m)

        out = {}
        for a in applicants:
            seen = {}
            if a.partner_phone_norm:
                for m in by_phone.get(a.partner_phone_norm, ()):
                    if m['id'] != a.id:
                        seen[m['id']] = m
            if a.email_norm:
                for m in by_email.get(a.email_norm, ()):
                    if m['id'] != a.id:
                        seen[m['id']] = m
            bl = bool(a.hb_is_blacklisted)
            bl_reason = a.blacklist_reason or ''
            if not bl:
                for m in seen.values():
                    if m['hb_is_blacklisted']:
                        bl = True
                        bl_reason = m['blacklist_reason'] or ''
                        break
            out[a.id] = {
                'duplicateCount': len(seen),
                'matchedBlacklist': bl,
                'blacklistReason': bl_reason,
            }
        return out

    def _hb_previous_applications(self):
        """Chi tiết các hồ sơ trùng SĐT/Email trước đó (dùng cho drawer chi tiết)."""
        self.ensure_one()
        clauses = []
        if self.partner_phone_norm:
            clauses.append(('partner_phone_norm', '=', self.partner_phone_norm))
        if self.email_norm:
            clauses.append(('email_norm', '=', self.email_norm))
        if not clauses:
            return []
        dom = [('id', '!=', self.id)]
        if len(clauses) == 2:
            dom += ['|', clauses[0], clauses[1]]
        else:
            dom += clauses
        others = self.sudo().with_context(active_test=False).search(
            dom, order='date_received desc, id desc', limit=20)
        return [{
            'id': o.id,
            'name': o.partner_name or '',
            'jobName': o.job_id.name or '',
            'dateReceived': (o.date_received.isoformat() if o.date_received
                             else (o.create_date.date().isoformat() if o.create_date else None)),
            'stage': o.stage_id.name or '',
            'cvResult': o.cv_filter_result or '',
            'interviewResult': o.interview_result or '',
            'isBlacklisted': bool(o.hb_is_blacklisted),
            'blacklistReason': o.blacklist_reason or '',
        } for o in others]

    # ── Người nhận chuông theo vai trò 3 cấp (PRD v3.0) ─────────────────────

    def _hb_hr_manager_users(self):
        Users = self.env['res.users'].sudo()
        grp = self.env.ref('hr.group_hr_manager', raise_if_not_found=False)
        if not grp:
            return Users.browse()
        return Users.search([('all_group_ids', 'in', [grp.id]), ('active', '=', True)])

    def _hb_hr_user_users(self):
        Users = self.env['res.users'].sudo()
        gids = [g.id for g in (
            self.env.ref('hr_recruitment.group_hr_recruitment_user', raise_if_not_found=False),
            self.env.ref('hr.group_hr_user', raise_if_not_found=False),
        ) if g]
        if not gids:
            return Users.browse()
        return Users.search([('all_group_ids', 'in', gids), ('active', '=', True)])

    def _hb_is_teaching_applicant(self):
        self.ensure_one()
        dept = self.sudo().department_id or self.sudo().job_id.department_id
        txt = ' '.join(filter(None, [
            dept.name if dept else '',
            getattr(dept, 'x_function_desc', '') or '',
            self.sudo().job_id.name or '',
        ])).lower()
        return bool(
            self.sudo().job_id.x_teaching_level
            or (self.sudo().job_id.x_required_sessions_per_week or 0) > 0
            or self.offer_order_employment_type == 'teacher_parttime'
            or any(k in txt for k in ('giảng viên', 'giáo viên', 'trợ giảng', 'đào tạo', 'học thuật'))
        )

    def _hb_line_manager_users(self):
        """Trưởng phòng (+ Giáo vụ nếu thuộc khối Giảng viên). Fallback HR Manager nếu trống."""
        self.ensure_one()
        Users = self.env['res.users'].sudo()
        users = Users.browse()
        dept = self.sudo().department_id or self.sudo().job_id.department_id
        if dept and dept.manager_id and dept.manager_id.user_id and dept.manager_id.user_id.active:
            users |= dept.manager_id.user_id.sudo()
        if self._hb_is_teaching_applicant():
            grp_gv = self.env.ref('hocba_employees.group_hocba_giaovu', raise_if_not_found=False)
            if grp_gv:
                users |= Users.search([('all_group_ids', 'in', [grp_gv.id]), ('active', '=', True)])
        if not users:
            users = self._hb_hr_manager_users()
        return users

    def _hb_probation_fail_recipients(self):
        self.ensure_one()
        return self._hb_hr_user_users() | self._hb_hr_manager_users() | self._hb_line_manager_users()

    def _hb_notify(self, users, kind, level, title, body, target_tab='cv', dedup_suffix=None):
        """Gửi chuông qua hocba_notify, luôn tự loại bỏ người vừa thao tác."""
        self.ensure_one()
        targets = users.filtered(lambda u: u.id != self.env.uid and u.active)
        if not targets:
            return self.env['hb.notification']
        key = 'rec_%s_%s' % (dedup_suffix or kind, self.id)
        return self.env['hb.notification'].sudo()._notify(
            targets, category='recruitment', kind=kind, level=level,
            title=title, body=body,
            target_view='recruitment', target_tab=target_tab,
            target_ref=self.id, dedup_key=key)

    # ── Offer Order 3 điểm chạm & 3 điều kiện ngoại lệ (PRD FR-REC-015) ──────

    def _hb_offer_order_flags(self):
        """Kiểm tra 3 điều kiện ngoại lệ quyết định có bắt buộc HR Manager duyệt không."""
        self.ensure_one()
        req = self.sudo().hb_request_id
        cap = (req.salary_to or 0.0) if req else 0.0
        sal = self.offer_order_salary or 0.0
        over_budget = bool(cap > 0 and sal > cap)
        missing_cap = bool(cap <= 0)
        scope_mismatch = bool(
            req and req.level and self.offer_order_level
            and self.offer_order_level != req.level
        )
        reasons = []
        if over_budget:
            reasons.append('Mức đề xuất (%sđ) vượt trần lương phiếu Order (%sđ).'
                           % (f'{sal:,.0f}', f'{cap:,.0f}'))
        if missing_cap:
            reasons.append('Phiếu Order chưa thiết lập trần lương (salary_to) — cần HR Manager duyệt.')
        if scope_mismatch:
            reasons.append('Cấp bậc đề xuất khác với cấp bậc trên Phiếu Order ban đầu.')
        mode = self._hb_offer_order_approval_mode()
        needs_mgr = (mode == 'always') or over_budget or missing_cap or scope_mismatch
        return {
            'overBudget': over_budget,
            'missingCap': missing_cap,
            'scopeMismatch': scope_mismatch,
            'needsManagerApproval': needs_mgr,
            'reasons': reasons,
            'salaryCap': cap,
        }

    def action_submit_offer_order(self, is_hr_manager=False):
        """Gửi Offer Order (Trưởng phòng/Giáo vụ → HR Manager duyệt hoặc thẳng HR User)."""
        self.ensure_one()
        if self.interview_result != 'pass':
            raise UserError('Chỉ được gửi Đề xuất Offer khi kết quả phỏng vấn là Đạt (Pass).')
        flags = self._hb_offer_order_flags()
        vals = {
            'offer_order_submitted_by': self.env.uid,
            'offer_order_return_reason': False,
        }
        if not self.offer_order_job_title and self.job_id:
            vals['offer_order_job_title'] = self.job_id.name

        if not is_hr_manager and flags['needsManagerApproval']:
            vals['offer_order_state'] = 'submitted'
            self.write(vals)
            reason_txt = ' · '.join(flags['reasons']) if flags['reasons'] else 'Chế độ duyệt bắt buộc'
            self.message_post(body=Markup(
                '<p>📋 Đã gửi <b>Đề xuất Offer (Offer Order)</b> chờ HR Manager duyệt.<br/>%s</p>'
            ) % reason_txt)
            self._hb_notify(
                self._hb_hr_manager_users(), 'offer_order_submitted', 'warning',
                'Đề xuất Offer chờ HR Manager duyệt',
                '%s · %s · %s' % (
                    self.partner_name or self.display_name,
                    self.offer_order_job_title or self.job_id.name or '',
                    reason_txt),
                target_tab='offers', dedup_suffix='offer_order_sub')
        else:
            vals['offer_order_state'] = 'approved'
            if is_hr_manager:
                vals['offer_order_approved_by'] = self.env.uid
            self.write(vals)
            mode_note = ('được HR Manager gửi trực tiếp' if is_hr_manager
                         else 'đúng khung lương đã duyệt — tự động chuyển sang HR User')
            self.message_post(body=Markup(
                '<p>✅ <b>Đề xuất Offer (Offer Order)</b> đã chuyển HR User triển khai (%s).</p>'
            ) % mode_note)
            self._hb_notify(
                self._hb_hr_user_users(), 'offer_order_approved', 'success',
                'Có Đề xuất Offer sẵn sàng gửi ứng viên',
                '%s · %s · vui lòng chốt & gửi Thư mời nhận việc' % (
                    self.partner_name or self.display_name,
                    self.offer_order_job_title or self.job_id.name or ''),
                target_tab='offers', dedup_suffix='offer_order_app')
            # Khi tự thông qua đúng khung (không phải HRM tự gửi), bắn FYI nhẹ cho HRM nắm.
            if not is_hr_manager:
                self._hb_notify(
                    self._hb_hr_manager_users(), 'offer_order_fyi', 'info',
                    'FYI: Đề xuất Offer trong khung lương đã chuyển HR User',
                    '%s · %s · mức đề xuất %sđ' % (
                        self.partner_name or self.display_name,
                        self.offer_order_job_title or self.job_id.name or '',
                        f'{(self.offer_order_salary or 0):,.0f}'),
                    target_tab='offers', dedup_suffix='offer_order_fyi')
        return flags

    def action_approve_offer_order(self):
        """HR Manager phê duyệt Offer Order đang chờ → chuyển sang HR User."""
        self.ensure_one()
        if self.offer_order_state != 'submitted':
            raise UserError('Chỉ duyệt được Đề xuất Offer đang ở trạng thái Chờ HR Manager duyệt.')
        self.write({
            'offer_order_state': 'approved',
            'offer_order_approved_by': self.env.uid,
            'offer_order_return_reason': False,
        })
        self.message_post(body=Markup(
            '<p>✅ <b>%s</b> đã phê duyệt Đề xuất Offer — chuyển HR User gửi Thư mời nhận việc.</p>'
        ) % self.env.user.name)
        recipients = self._hb_hr_user_users() | (self.offer_order_submitted_by or self.env['res.users'])
        self._hb_notify(
            recipients, 'offer_order_approved', 'success',
            'Đề xuất Offer đã được HR Manager phê duyệt',
            '%s · %s · duyệt bởi %s' % (
                self.partner_name or self.display_name,
                self.offer_order_job_title or self.job_id.name or '',
                self.env.user.name),
            target_tab='offers', dedup_suffix='offer_order_app')

    def action_return_offer_order(self, reason):
        """HR Manager / HR User trả lại Offer Order để Trưởng phòng chỉnh sửa."""
        self.ensure_one()
        reason = (reason or '').strip()
        if not reason:
            raise UserError('Vui lòng nhập lý do trả lại Đề xuất Offer.')
        if self.offer_order_state not in ('submitted', 'approved'):
            raise UserError('Chưa có Đề xuất Offer nào để trả lại.')
        self.write({
            'offer_order_state': 'returned',
            'offer_order_return_reason': reason,
        })
        self.message_post(body=Markup(
            '<p>↩ <b>%s</b> trả lại Đề xuất Offer.<br/>Lý do: %s</p>'
        ) % (self.env.user.name, reason))
        targets = (self.offer_order_submitted_by or self.env['res.users']) | self._hb_line_manager_users()
        self._hb_notify(
            targets, 'offer_order_returned', 'warning',
            'Đề xuất Offer được trả lại để điều chỉnh',
            '%s · %s · Lý do: %s' % (
                self.partner_name or self.display_name,
                self.offer_order_job_title or self.job_id.name or '',
                reason),
            target_tab='interviews', dedup_suffix='offer_order_ret')

    # ── SLA theo bước (cấu hình sla_days trên hr.recruitment.stage) ──────────

    def _hb_sla_state(self):
        """(số ngày ở bước hiện tại, sla_days của bước, có trễ SLA không).
        Mốc vào bước = date_last_stage_update (core cập nhật mỗi lần đổi stage),
        fallback create_date. Bước hired / sla_days=0 → không tính trễ."""
        self.ensure_one()
        anchor = self.date_last_stage_update or self.create_date
        days = (fields.Datetime.now() - anchor).days if anchor else 0
        sla = self.stage_id.sla_days or 0
        overdue = bool(sla and not self.stage_id.hired_stage and days > sla)
        return days, sla, overdue

    # ── Tự chuyển bước theo hành động của HR ─────────────────────────────────
    # Bám xmlid chứ KHÔNG bám tên bước: admin đổi tên bước trên màn Cấu hình là
    # chuyện bình thường, bám tên thì tự động hoá chết ngay lúc đó.

    def _hb_stage(self, ref):
        return self.env.ref('hocba_recruitments.' + ref, raise_if_not_found=False)

    def _hb_advance_stage(self, from_ref, to_ref, reason):
        """Chuyển các bản ghi ĐANG ở một trong các bước `from_ref` sang `to_ref`.

        `from_ref` nhận 1 mã hoặc list mã — vd Kết quả PV có thể được điền lúc
        ứng viên còn ở bước "Phỏng vấn" hoặc đã sang "Kết quả phỏng vấn".

        Chỉ đẩy tới, không kéo lùi: ứng viên đã đi xa hơn thì bỏ qua. Bước bị
        admin xoá/ẩn ⇒ không làm gì (im lặng, không chặn thao tác của HR).
        Ghi chatter để còn lần được ai/khi nào bị máy đổi bước.
        """
        refs = [from_ref] if isinstance(from_ref, str) else list(from_ref)
        src_ids = [s.id for s in (self._hb_stage(r) for r in refs) if s]
        dst = self._hb_stage(to_ref)
        if not src_ids or not dst or not dst.active:
            return
        todo = self.filtered(lambda a: a.stage_id.id in src_ids)
        if not todo:
            return
        for a in todo:
            src_name = a.stage_id.name
            a.write({'stage_id': dst.id})
            a.message_post(body=Markup(
                '<p>⚙ Tự chuyển bước <b>%s</b> → <b>%s</b><br/>%s</p>'
            ) % (src_name, dst.name, reason))

    # ── Nhắc CV quá hạn xử lý (CRON-REC-001) ─────────────────────────────────
    # Spec: docs/superpowers/specs/2026-08-03-recruitment-overdue-notification-design.md

    # Ai nhận nhắc quá hạn — cấu hình trên màn Cấu hình tuyển dụng, tab Thông báo.
    # both (mặc định) = HR + Trưởng phòng · hr_only · manager_only · off = tắt.
    OVERDUE_NOTIFY_MODES = ('both', 'hr_only', 'manager_only', 'off')

    @api.model
    def _hb_overdue_notify_mode(self):
        mode = self.env['ir.config_parameter'].sudo().get_param(
            'hocba_recruitments.overdue_notify_mode', 'both')
        return mode if mode in self.OVERDUE_NOTIFY_MODES else 'both'

    def _hb_overdue_recipients(self):
        """HR nhóm tuyển dụng + Trưởng phòng của phòng ban vị trí này.

        Phạm vi cắt theo _hb_overdue_notify_mode(): phòng Giảng viên có 169 NV,
        ngày gán Trưởng phòng cho phòng đó thì người này nhận chuông cho MỌI CV
        giáo viên quá hạn — phải tắt được mà không cần sửa code.

        Ghi nhận lệch có chủ ý (giống hocba_service._notif_handlers): user chỉ
        có base.group_system mà không thuộc nhóm tuyển dụng thì KHÔNG nhận
        chuông — sysadmin không phải người xử lý nghiệp vụ.
        """
        self.ensure_one()
        mode = self._hb_overdue_notify_mode()
        Users = self.env['res.users'].sudo()
        users = Users.browse()
        if mode == 'off':
            return users
        if mode in ('both', 'hr_only'):
            # group_hr_recruitment_manager kế thừa group user ⇒ all_group_ids bắt cả hai.
            grp = self.env.ref('hr_recruitment.group_hr_recruitment_user',
                               raise_if_not_found=False)
            if grp:
                users |= Users.search([('all_group_ids', 'in', grp.id),
                                       ('active', '=', True)])
        if mode in ('both', 'manager_only'):
            mgr_user = self.sudo().department_id.manager_id.user_id
            if mgr_user:
                users |= mgr_user.sudo()
        return users

    @api.model
    def _cron_overdue_reminder(self):
        """Nhắc ứng viên đứng ở một bước lâu hơn hạn xử lý của bước đó.

        4 điều kiện loại trừ khớp 1-1 với quy tắc hiện badge trên card kanban
        (SPA CvList) — cố ý, để "có badge" ⇔ "có thông báo".

        interview_result != 'fail' KHÔNG loại mất ứng viên chưa PV: ORM quy về
        `not in ['fail']` và tự sinh `... OR interview_result IS NULL`
        (odoo/orm/fields.py). Test BR-4b khoá hành vi này.

        dedup_key='rec_overdue_<id>': _notify bỏ qua khi người nhận còn một
        dòng CHƯA ĐỌC cùng khoá ⇒ chạy 30 ngày liền vẫn 1 dòng, đọc rồi mà
        chưa xử lý thì hôm sau nhắc lại.
        """
        if self._hb_overdue_notify_mode() == 'off':
            _logger.info('CRON-REC-001: đang tắt (overdue_notify_mode=off).')
            return True
        candidates = self.sudo().search([
            ('active', '=', True),
            ('stage_id.sla_days', '>', 0),
            ('stage_id.hired_stage', '=', False),
            ('interview_result', '!=', 'fail'),
        ])
        Notification = self.env['hb.notification'].sudo()
        sent = 0
        overdue_count = 0
        for app in candidates:
            days, sla, overdue = app._hb_sla_state()
            if not overdue:
                continue
            overdue_count += 1
            sent += len(Notification._notify(
                app._hb_overdue_recipients(),
                category='recruitment', kind='recruitment_overdue',
                level='warning', title='CV quá hạn xử lý',
                body='%s · %s · bước "%s" · quá hạn %s ngày' % (
                    app.partner_name or app.display_name,
                    app.job_id.name or 'Chưa gán vị trí',
                    app.stage_id.name, days - sla),
                target_view='recruitment', target_tab='cv', target_ref=app.id,
                dedup_key='rec_overdue_%s' % app.id))
        _logger.info('CRON-REC-001: %d CV quá hạn, gửi %d thông báo.',
                     overdue_count, sent)
        return True

    # ── Tự động ngừng đăng khi tuyển đủ chỉ tiêu ─────────────────────────────
    # Ứng viên vào stage "Đã tuyển" (hired_stage) qua bất kỳ đường nào (kéo
    # kanban SPA, backend Odoo, import) đều đi qua write/create → kiểm chỉ tiêu.
    # Hành vi cấu hình được qua ir.config_parameter hocba_recruitments.auto_close_mode:
    #   full (mặc định) = ngừng đăng + đóng phiếu · stop = chỉ ngừng đăng ·
    #   warn = chỉ cảnh báo trên chatter · off = không làm gì.

    AUTO_CLOSE_MODES = ('full', 'stop', 'warn', 'off')

    @api.model
    def _hb_auto_close_mode(self):
        mode = self.env['ir.config_parameter'].sudo().get_param(
            'hocba_recruitments.auto_close_mode', 'full')
        return mode if mode in self.AUTO_CLOSE_MODES else 'full'

    # ── Gắn CV vào đợt tuyển ─────────────────────────────────────────────────

    def _hb_open_request(self):
        """Phiếu ĐANG TUYỂN mới nhất của vị trí này, không có thì trả rỗng.

        Cố ý KHÔNG lùi về phiếu đã đóng/nháp/từ chối: CV nộp lúc vị trí không mở
        đợt nào thì nó thật sự không thuộc đợt nào — gắn bừa vào phiếu cũ làm
        hỏng số liệu của đợt đã chốt.
        """
        self.ensure_one()
        if not self.job_id:
            return self.env['hb.recruitment.request']
        return self.env['hb.recruitment.request'].sudo().search(
            [('job_id', '=', self.job_id.id), ('state', '=', 'recruiting')],
            order='id desc', limit=1)

    def _hb_fill_request(self):
        """Điền phiếu cho các CV còn trống ô này. KHÔNG bao giờ ghi đè.

        HR gán tay là quyết định của người, máy không được đạp lên — kể cả khi
        sau đó đổi vị trí ứng tuyển.
        """
        for a in self.filtered(lambda x: not x.hb_request_id and x.job_id):
            req = a._hb_open_request()
            if req:
                a.hb_request_id = req.id

    @api.constrains('onboard_result', 'stage_id')
    def _check_onboard_result_vs_stage(self):
        """Đã bàn giao nhân sự thì không thể "không nhận việc".

        Vừa là mâu thuẫn dữ liệu, vừa phá bất biến của phễu theo dõi: ô "Nhận
        việc" loại người bùng ra, nên nếu để trạng thái này tồn tại thì
        "Đã tuyển" sẽ lớn hơn "Nhận việc" — người xem tưởng số liệu sai.
        """
        for a in self:
            if a.onboard_result == 'no_show' and a.stage_id.hired_stage:
                raise ValidationError(
                    'Ứng viên "%s" đã ở bước "%s" (đã bàn giao nhân sự) nên '
                    'không đánh "Không nhận việc" được. Nếu người này thực sự '
                    'không đi làm, hãy kéo hồ sơ về bước trước rồi đánh lại.'
                    % (a.partner_name or a.display_name, a.stage_id.name))

    def _check_hired_regression(self, new_stage_id):
        """Chặn kéo hồ sơ RA KHỎI bước Bàn giao khi NV đã lên chính thức.

        Kiểm ở write chứ không phải @api.constrains: constrains chỉ thấy trạng
        thái SAU khi ghi, không phân biệt được "kéo lùi khỏi Bàn giao" với "đang
        đứng ở bước sớm hơn". Ứng viên còn ở Gửi Offer mà NV đã chính thức (dữ
        liệu cũ, tuyển thẳng) là chuyện có thật — bắt theo trạng thái thì HR
        không kéo hồ sơ đó đi đâu được nữa, kể cả kéo TỚI cho đúng.

        Chỉ chặn khi NV đã `official`: kéo nhầm vào Bàn giao lúc còn thử việc thì
        vẫn phải sửa được. Hook đẩy bước chỉ chạy một lần lúc lên chính thức, nên
        kéo lùi sau đó là hỏng vĩnh viễn — không có gì đưa hồ sơ về lại, mà chỉ
        tiêu tuyển thì được cộng lại và tin tuyển đã tự đóng có thể mở lại.
        """
        new_stage = self.env['hr.recruitment.stage'].browse(new_stage_id)
        if new_stage.hired_stage:
            return
        for a in self:
            if not a.stage_id.hired_stage:
                continue
            if a.employee_id.x_employment_status != 'official':
                continue
            raise ValidationError(
                'Nhân viên "%s" đã lên chính thức nên không đưa hồ sơ tuyển '
                'dụng của "%s" từ bước "%s" về "%s" được. Bước này là mốc trừ '
                'chỉ tiêu tuyển — kéo ra khỏi đây sẽ cộng lại chỉ tiêu và có '
                'thể mở lại tin tuyển đã đóng.'
                % (a.employee_id.name, a.partner_name or a.display_name,
                   a.stage_id.name, new_stage.name or '(không rõ)'))

    def write(self, vals):
        if vals.get('stage_id'):
            self._check_hired_regression(vals['stage_id'])
        # Lưu trạng thái cũ trước super().write() để chỉ bắn chuông khi giá trị THỰC SỰ đổi.
        prev_screen = {a.id: a.hr_screen_result for a in self} if 'hr_screen_result' in vals else {}
        prev_cv_res = {a.id: a.cv_filter_result for a in self} if 'cv_filter_result' in vals else {}
        prev_job = {a.id: a.job_id.id for a in self} if 'job_id' in vals else {}
        res = super().write(vals)
        # Đổi vị trí ứng tuyển: nếu phiếu hiện tại thuộc job cũ thì đồng bộ sang
        # phiếu đang tuyển của job mới (PRD FR-REC-024); nếu chưa có phiếu thì thử điền.
        if 'job_id' in vals and 'hb_request_id' not in vals:
            for a in self:
                if (a.hb_request_id and a.hb_request_id.job_id
                        and a.job_id and a.hb_request_id.job_id.id != a.job_id.id
                        and prev_job.get(a.id) != a.job_id.id):
                    old_code = a.hb_request_id.name or ''
                    new_req = a._hb_open_request()
                    a.hb_request_id = new_req.id if new_req else False
                    a.message_post(body=Markup(
                        '<p>⚙ Đổi vị trí sang <b>%s</b> — tự đồng bộ phiếu yêu cầu từ <b>%s</b> sang <b>%s</b>.</p>'
                    ) % (a.job_id.name or '', old_code, new_req.name if new_req else 'Trống'))
            self._hb_fill_request()
        if vals.get('stage_id'):
            stage = self.env['hr.recruitment.stage'].browse(vals['stage_id'])
            if stage.hired_stage:
                self._hb_auto_close_if_filled()
            elif self._hb_is_onboard_stage(stage):
                self._hb_auto_pause_publish_if_onboarded()
        if vals.get('onboard_result') == 'arrived':
            arrived_onb = self.filtered(
                lambda a: not a.stage_id.hired_stage and a._hb_is_onboard_stage(a.stage_id)
            )
            if arrived_onb:
                arrived_onb._hb_auto_pause_publish_if_onboarded()
        # ── Handoff chuông Lọc CV 2 lớp (PRD FR-REC-009, FR-REC-010) ─────────
        if vals.get('hr_screen_result') == 'pass':
            for a in self:
                if prev_screen.get(a.id) != 'pass':
                    a._hb_notify(
                        a._hb_line_manager_users(), 'cv_pending_review', 'warning',
                        'Có CV mới chờ Trưởng phòng duyệt',
                        '%s · %s · đã qua sơ lọc HR' % (
                            a.partner_name or a.display_name,
                            a.job_id.name or 'Chưa gán vị trí'),
                        target_tab='cv', dedup_suffix='cv_review')
        if vals.get('cv_filter_result') in ('pass', 'fail'):
            new_res = vals['cv_filter_result']
            for a in self:
                if prev_cv_res.get(a.id) != new_res:
                    lbl = 'Đạt (Duyệt PV)' if new_res == 'pass' else 'Không đạt (Loại)'
                    a._hb_notify(
                        a._hb_hr_user_users(), 'cv_reviewed',
                        'success' if new_res == 'pass' else 'info',
                        'Trưởng phòng đã duyệt CV: %s' % lbl,
                        '%s · %s · %s' % (
                            a.partner_name or a.display_name,
                            a.job_id.name or 'Chưa gán vị trí',
                            'vui lòng liên hệ hẹn lịch PV' if new_res == 'pass' else 'xử lý đóng hồ sơ'),
                        target_tab='cv', dedup_suffix='cv_reviewed')
        # ── Tự chuyển bước theo kết quả HR/Quản lý vừa nhập ──────────────────
        # Đều chỉ xét khi GÁN giá trị; xoá trắng không kéo ngược bước.
        if vals.get('hr_screen_result') == 'pass':
            self._hb_advance_stage(
                ['hb_stage_request', 'hb_stage_sourcing'], 'hb_stage_screening',
                'Do đã đạt sơ lọc HR — chuyển Trưởng phòng duyệt CV.')
        if vals.get('cv_filter_result') == 'pass':
            self._hb_advance_stage(
                ['hb_stage_request', 'hb_stage_sourcing', 'hb_stage_screening'],
                'hb_stage_schedule',
                'Do kết quả duyệt CV là Pass.')
        if vals.get('interview_date'):
            self._hb_advance_stage(
                'hb_stage_schedule', 'hb_stage_invite',
                'Do đã đặt Ngày hẹn phỏng vấn.')
        # Có kết quả PV (Pass / Fail / Tiềm năng) = phỏng vấn đã xong ⇒ về bước
        # "Kết quả phỏng vấn" (hỗ trợ cả trường hợp hẹn PV qua Zalo vẫn đang ở hb_stage_invite).
        if vals.get('interview_result'):
            labels = dict(self._fields['interview_result'].selection)
            self._hb_advance_stage(
                ['hb_stage_invite', 'hb_stage_interview'], 'hb_stage_result',
                'Do đã có Kết quả phỏng vấn: %s.'
                % labels.get(vals['interview_result'], vals['interview_result']))
        # Cập nhật trạng thái Offer (khi trao đổi qua Zalo/điện thoại ngoài hệ thống) → Gửi Offer.
        if vals.get('offer_status') in ('sent', 'negotiating', 'accepted'):
            offer_labels = dict(self._fields['offer_status'].selection)
            self._hb_advance_stage(
                ['hb_stage_interview', 'hb_stage_result'], 'hb_stage_offer',
                'Do đã cập nhật trạng thái Offer: %s.'
                % offer_labels.get(vals['offer_status'], vals['offer_status']))
        return res

    @api.model_create_multi
    def create(self, vals_list):
        direct = self._hb_cv_routing_mode() == 'direct_to_manager'
        default_stage = (
            (self._hb_stage('hb_stage_screening') or self._hb_stage('hb_stage_sourcing'))
            if direct
            else (self._hb_stage('hb_stage_sourcing') or self._hb_stage('hb_stage_screening'))
        )
        for vals in vals_list:
            if not vals.get('stage_id') and default_stage:
                vals['stage_id'] = default_stage.id
            if direct:
                vals.setdefault('hr_screen_result', 'pass')
        recs = super().create(vals_list)
        recs._hb_fill_request()
        if direct:
            for a in recs:
                if a.hr_screen_result == 'pass' and not a.cv_filter_result:
                    a._hb_notify(
                        a._hb_line_manager_users(), 'cv_pending_review', 'warning',
                        'Có CV mới đổ trực tiếp chờ duyệt',
                        '%s · %s' % (a.partner_name or a.display_name,
                                     a.job_id.name or 'Chưa gán vị trí'),
                        target_tab='cv', dedup_suffix='cv_review')
        hired = recs.filtered(lambda a: a.stage_id.hired_stage)
        if hired:
            hired._hb_auto_close_if_filled()
        onboarded = recs.filtered(
            lambda a: not a.stage_id.hired_stage and a._hb_is_onboard_stage(a.stage_id)
        )
        if onboarded:
            onboarded._hb_auto_pause_publish_if_onboarded()
        return recs

    def _hb_is_onboard_stage(self, stage):
        """Stage thuộc nhóm đã nhận việc / đang thử việc (Mốc 1 PA 1)."""
        if not stage:
            return False
        onb = self._hb_stage('hb_stage_onboarding')
        prob = self._hb_stage('hb_stage_probation')
        return stage.id in {s.id for s in (onb, prob) if s}

    def _hb_auto_pause_publish_if_onboarded(self):
        """Mốc 1 (PA 1): Đủ người nhận việc / đang thử việc → tự Tạm tắt tin web.

        Tách khỏi Mốc 2 (_hb_auto_close_if_filled — Đóng phiếu khi lên Chính thức):
        khi TẤT CẢ các phiếu đang mở (`recruiting`) của vị trí đã đủ người giữ ghế
        (`_occupied_count() >= qty_expected`), hệ thống tạm tắt tin trên `/jobs`
        để ngừng nhận CV thừa trong 2 tháng thử việc, nhưng VẪN GIỮ PHIẾU MỞ để
        bảo hành thử việc (nếu rớt thử việc chỉ cần bấm Bật đăng tuyển lại ngay).
        """
        mode = self._hb_auto_close_mode()
        if mode == 'off':
            return
        Request = self.env['hb.recruitment.request'].sudo()
        for job in self.sudo().mapped('job_id'):
            if not job:
                continue
            if job.recruitment_status == 'stopped' and not job.x_published:
                continue
            open_reqs = Request.search([
                ('job_id', '=', job.id),
                ('state', '=', 'recruiting'),
            ])
            if not open_reqs:
                continue
            unfilled = open_reqs.filtered(
                lambda r: not r.qty_expected or r._occupied_count() < r.qty_expected
            )
            if unfilled:
                continue
            total_occupied = sum(r._occupied_count() for r in open_reqs)
            total_qty = sum(r.qty_expected for r in open_reqs)
            if mode == 'warn':
                job.sudo().message_post(body=Markup(
                    '<p>Đã đủ người đến nhận việc / đang thử việc (<b>%s/%s</b>). '
                    'Tin vẫn đang đăng — cân nhắc <b>Tạm tắt tin</b> '
                    '(chế độ tự đóng đang đặt "Chỉ cảnh báo").</p>'
                ) % (total_occupied, total_qty))
                continue
            if job.sudo()._hb_stop_recruiting():
                job.sudo().message_post(body=Markup(
                    '<p>⚙ Đã đủ người đến nhận việc / đang thử việc (<b>%s/%s</b>) — hệ thống tự '
                    '<b>Tạm tắt tin đăng tuyển</b> để ngừng nhận CV thừa trong thời gian thử việc. '
                    'Phiếu yêu cầu vẫn giữ mở để theo dõi bảo hành thử việc.</p>'
                ) % (total_occupied, total_qty))
                for req in open_reqs:
                    req.message_post(body=Markup(
                        '<p>⚙ Đã đủ <b>%s/%s</b> người nhận việc / đang thử việc — hệ thống tự '
                        '<b>Tạm tắt tin đăng web</b>. Phiếu vẫn giữ mở đến khi hoàn thành thử việc '
                        '(nếu nhân sự rớt thử việc có thể bấm <b>Bật đăng tuyển</b> lại ngay).</p>'
                    ) % (req._occupied_count(), req.qty_expected))

    def _hb_auto_close_if_filled(self):
        """Tuyển đủ → tự đóng phiếu (theo số của phiếu) + Ngừng đăng vị trí.

        Hai mức: VỊ TRÍ ngừng đăng khi hết chỉ tiêu TỔNG; PHIẾU chốt khi đủ
        `qty_expected` của CHÍNH NÓ. Xét vị trí trước để chatter ghi đúng câu
        "đã tuyển đủ chỉ tiêu"; phiếu đóng sau đó, và nếu đó là phiếu mở cuối
        cùng thì vị trí cũng bị hạ về Dừng tuyển (xem
        hb_recruitment_request._stop_job_if_no_open_request).

        Core Odoo 19 coi no_of_recruitment là số CÒN THIẾU: tự trừ 1 khi
        applicant vào stage hired, cộng lại khi kéo ra (hr_recruitment,
        hr_applicant.write). Vì hook này chạy SAU super().write() nên
        no_of_recruitment đã được core trừ → đủ chỉ tiêu ⇔ còn thiếu <= 0."""
        mode = self._hb_auto_close_mode()
        if mode == 'off':
            return
        Applicant = self.env['hr.applicant'].sudo().with_context(active_test=False)
        Request = self.env['hb.recruitment.request'].sudo()
        for job in self.sudo().mapped('job_id'):
            if not job or job.no_of_recruitment > 0:
                continue
            if job.recruitment_status == 'stopped':
                continue
            hired = Applicant.search_count([
                ('job_id', '=', job.id),
                ('stage_id.hired_stage', '=', True),
            ])
            if mode == 'warn':
                job.sudo().message_post(body=Markup(
                    '<p>Đã tuyển đủ chỉ tiêu (<b>%s</b> ứng viên nhận việc). '
                    'Tin vẫn đang đăng — cân nhắc Ngừng đăng tuyển (chế độ tự '
                    'đóng đang đặt "Chỉ cảnh báo").</p>') % hired)
                continue
            job.sudo()._hb_stop_recruiting()
            reqs = Request.browse()
            if mode == 'full':
                reqs = Request.search([
                    ('job_id', '=', job.id), ('state', '=', 'recruiting')])
                if reqs:
                    reqs.write({'state': 'closed'})
            job.sudo().message_post(body=Markup(
                '<p>Đã tuyển đủ chỉ tiêu (<b>%s</b> ứng viên nhận việc) — hệ thống '
                'tự <b>Ngừng đăng tuyển</b>%s.</p>') % (
                    hired,
                    (' và đóng %s phiếu yêu cầu' % len(reqs)) if reqs else ''))

        # Rồi mới xét TỪNG PHIẾU theo SỐ CỦA CHÍNH NÓ. Chỉ tiêu trên hr.job là
        # TỔNG (số có sẵn trên JD + mọi phiếu đã duyệt), nên nếu chỉ trông vào
        # vòng lặp vị trí ở trên thì một phiếu đã tuyển đủ người vẫn treo "Đang
        # tuyển" chỉ vì vị trí còn chỉ tiêu của phiếu khác / của JD. Phiếu đóng
        # ở đây mà là phiếu mở CUỐI CÙNG của vị trí thì
        # hb_recruitment_request._stop_job_if_no_open_request() hạ luôn vị trí
        # về Dừng tuyển. Chỉ chế độ full mới đụng tới phiếu — stop chỉ ngừng
        # đăng, warn chỉ nhắc, off tắt hẳn.
        if mode != 'full':
            return
        for req in self.sudo().mapped('hb_request_id'):
            if req.state != 'recruiting' or not req.qty_expected:
                continue
            done = req._hired_count()
            if done < req.qty_expected:
                continue
            req.write({'state': 'closed'})
            req.message_post(body=Markup(
                '<p>Đã tuyển đủ <b>%s/%s</b> người của phiếu — hệ thống tự '
                '<b>đóng phiếu</b>.</p>') % (done, req.qty_expected))

    # ── Sheet 7.7 — Mail mẫu ─────────────────────────────────────────────────
    def _open_mail_compose_with_template(self, template_xmlid):
        self.ensure_one()
        template = self.env.ref(template_xmlid)
        return {
            'type': 'ir.actions.act_window',
            'res_model': 'mail.compose.message',
            'view_mode': 'form',
            'views': [(False, 'form')],
            'target': 'new',
            'context': {
                'default_model': self._name,
                'default_res_ids': self.ids,
                'default_use_template': True,
                'default_template_id': template.id,
                'default_composition_mode': 'comment',
                'active_id': self.id,
                'active_ids': self.ids,
                'active_model': self._name,
            },
        }

    def action_send_interview_invite(self):
        return self._open_mail_compose_with_template(
            'hocba_recruitments.email_template_interview_invite'
        )

    def action_send_interview_result(self):
        return self._open_mail_compose_with_template(
            'hocba_recruitments.email_template_interview_result'
        )

    def action_send_job_offer(self):
        return self._open_mail_compose_with_template(
            'hocba_recruitments.email_template_job_offer'
        )

    def action_send_welcome(self):
        return self._open_mail_compose_with_template(
            'hocba_recruitments.email_template_welcome'
        )
