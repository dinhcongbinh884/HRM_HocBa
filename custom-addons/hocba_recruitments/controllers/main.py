import pytz
import re
from datetime import date, datetime, time as dt_time
from markupsafe import Markup, escape
from psycopg2 import IntegrityError

from odoo import http, fields
from odoo.exceptions import AccessError, UserError, ValidationError
from odoo.http import request
from odoo.tools.mail import html2plaintext, is_html_empty, plaintext2html

from ..models.hr_job import HB_TEACHING_LEVELS
from ..models.hb_interview_slot import (
    P_SLOT_CLOSE, P_SLOT_OPEN, P_SLOT_STEP, SLOT_STEPS_ALLOWED, _hour_label,
)


# Nhận diện "chuỗi này đã là HTML chưa". Cố ý CHẶT: phải là `<` + chữ cái (hoặc
# `/`, `!`) rồi mới tới `>`, để câu text thuần kiểu "Lương < 10 triệu" không bị
# nhầm là thẻ và bỏ qua escape.
_HTML_TAG_RE = re.compile(r'<[a-zA-Z!/][^>]*>')


def _d(v):
    """date/datetime → chuỗi ISO (None-safe)."""
    return v.isoformat() if v else None


# Map key payload (camelCase) -> field hr.applicant cho form Thêm/Sửa CV.
# 'int' đánh dấu field many2one cần ép kiểu id.
APP_FORM_FIELDS = {
    'name': ('partner_name', 'str'),
    'phone': ('partner_phone', 'str'),
    'email': ('email_from', 'str'),
    'jobId': ('job_id', 'int'),
    # Đợt tuyển: bỏ trống ở payload thì BE tự điền theo phiếu đang tuyển của vị
    # trí (hr_applicant._hb_fill_request); gửi lên = HR chọn tay, máy không đè.
    'requestId': ('hb_request_id', 'int'),
    'dateReceived': ('date_received', 'str'),
    'ctv': ('ctv_tuyen_dung', 'str'),
    'cvLink': ('cv_link', 'str'),
    # Lọc CV 2 lớp (PRD FR-REC-008): HR User sơ lọc -> Trưởng phòng duyệt
    'hrScreenResult': ('hr_screen_result', 'str'),
    'cvResult': ('cv_filter_result', 'str'),
    'cvNote': ('cv_note', 'str'),
    'callStatus': ('call_status', 'str'),
    'interviewDate': ('interview_date', 'str'),
    'interviewTime': ('interview_time', 'str'),
    'interviewer': ('interviewer_name', 'str'),
    'stageId': ('stage_id', 'int'),
    # Sheet 7.5/7.6 — Phỏng vấn & Offer
    'attendanceStatus': ('attendance_status', 'str'),
    'interviewResult': ('interview_result', 'str'),
    # Offer Order (PRD FR-REC-014)
    'offerOrderJobTitle': ('offer_order_job_title', 'str'),
    'offerOrderLevel': ('offer_order_level', 'str'),
    'offerOrderEmploymentType': ('offer_order_employment_type', 'str'),
    'offerOrderSalary': ('offer_order_salary', 'float'),
    'offerOrderSalaryDetail': ('offer_order_salary_detail', 'str'),
    'offerOrderProbationMonths': ('offer_order_probation_months', 'num'),
    'offerOrderStartDate': ('offer_order_start_date', 'str'),
    'offerOrderNote': ('offer_order_note', 'str'),
    # Offer chính thức (chỉ HR User / HR Manager)
    'offerContent': ('offer_content', 'str'),
    'startDate': ('start_date', 'str'),
    'offerNote': ('offer_note', 'str'),
    'candidateConfirmed': ('candidate_confirmed', 'str'),
    'offerStatus': ('offer_status', 'str'),
    'offerDeclineReason': ('offer_decline_reason', 'str'),
    'onboardResult': ('onboard_result', 'str'),
}

# Các trường Trưởng phòng / Giáo vụ được phép ghi trên hr.applicant (PRD FR-REC-002).
LINE_MANAGER_APP_FIELDS = frozenset({
    'cv_filter_result', 'cv_note',
    'attendance_status', 'interview_result',
    'offer_order_job_title', 'offer_order_level', 'offer_order_employment_type',
    'offer_order_salary', 'offer_order_salary_detail',
    'offer_order_probation_months', 'offer_order_start_date', 'offer_order_note',
})

OFFER_ORDER_EDIT_FIELDS = frozenset({
    'offer_order_job_title', 'offer_order_level', 'offer_order_employment_type',
    'offer_order_salary', 'offer_order_salary_detail',
    'offer_order_probation_months', 'offer_order_start_date', 'offer_order_note',
})

# Các trường thuộc trách nhiệm chuyên môn của Trưởng phòng (HR User sửa hộ cần allow_hr_proxy + Audit Log).
PROXY_GUARDED_FIELDS = frozenset({
    'cv_filter_result', 'interview_result',
}) | OFFER_ORDER_EDIT_FIELDS

# Map key payload (camelCase) -> field hr.job cho form Thêm/Sửa vị trí.
JOB_FORM_FIELDS = {
    'name': ('name', 'str'),
    'depId': ('department_id', 'int'),
    'status': ('recruitment_status', 'str'),
    'published': ('x_published', 'bool'),
    'jdLink': ('jd_google_link', 'str'),
    'expected': ('no_of_recruitment', 'num'),
    'teachingLevel': ('x_teaching_level', 'str'),
    'sessionsPerWeek': ('x_required_sessions_per_week', 'num'),
    'description': ('description', 'str'),
}

# Map key payload (camelCase) -> field hb.recruitment.request cho form Thêm/Sửa.
REQUEST_FORM_FIELDS = {
    'dateRequest': ('date_request', 'str'),
    'depId': ('department_id', 'int'),
    'jobId': ('job_id', 'int'),
    'jobTitle': ('job_title', 'str'),
    'jdLink': ('jd_link', 'str'),
    'qty': ('qty_expected', 'num'),
    'reason': ('reason', 'str'),
    'level': ('level', 'str'),
    'education': ('education', 'str'),
    'experienceYears': ('experience_years', 'float'),
    'skillDescription': ('skill_description', 'str'),
    'languageRequirement': ('language_requirement', 'str'),
    'expectedStartDate': ('expected_start_date', 'str'),
    'salaryRange': ('salary_range', 'str'),
    'salaryFrom': ('salary_from', 'float'),
    'salaryTo': ('salary_to', 'float'),
    'workType': ('work_type', 'str'),
    'note': ('note', 'str'),
}

# action SPA -> method workflow trên hb.recruitment.request
REQUEST_ACTIONS = {
    'submit': 'action_submit',
    'approve': 'action_approve',
    'close': 'action_close',
    'refuse': 'action_refuse',
    'reset': 'action_reset_draft',
}

# Phân tách hành động Phiếu Order theo mô hình 3 vai trò (PRD FR-REC-004):
# - submit : Trưởng phòng / Giáo vụ / HR tạo & gửi duyệt
# - approve / refuse / reset : CHỈ HR Manager / Admin (kiểm soát định biên & chỉ tiêu)
# - close  : HR User / HR Manager / Admin
REQUEST_HR_MANAGER_ACTIONS = frozenset({'approve', 'refuse', 'reset'})
REQUEST_HR_ACTIONS = frozenset({'approve', 'refuse', 'close', 'reset'})


def _conv(typ, v):
    """Ép kiểu giá trị payload theo loại field."""
    if typ == 'int':
        return int(v) if v else False
    if typ == 'num':
        return int(v) if v not in ('', None) else 0
    if typ == 'float':
        return float(v) if v not in ('', None) else 0.0
    if typ == 'bool':
        return bool(v)
    return v if v not in ('', None) else False


class HocBaTuyenDung(http.Controller):

    # ------------------------------------------------------------------
    # JSON API cho SPA Học Bá HRM (features/recruitment).
    # Spec: docs/SPEC_API_RECRUITMENT.md · Owner FE: Việt.
    # Quy ước: docs/QUY_UOC_FRONTEND.md (camelCase, ngày ISO, lỗi {error}).
    # Đọc: mọi user đăng nhập. Ghi (thêm/sửa/đổi stage): chỉ nhóm tuyển dụng.
    # ------------------------------------------------------------------

    # ------------------------------------------------------------------
    # Phân quyền tuyển dụng (theo họp phân quyền):
    #   - HR toàn quyền = Admin (group_system) / HR Manager / nhóm tuyển dụng
    #     → xem & thao tác MỌI phòng ban.
    #   - Trưởng phòng = người đứng manager_id của phòng ban (gồm phòng con)
    #     → chỉ thao tác dữ liệu tuyển dụng THUỘC phòng mình.
    # ------------------------------------------------------------------

    def _stage_refs(self):
        """map stage_id -> mã xmlid ngắn (vd 'hb_stage_invite'), cache 1 lần/request.

        Frontend cần mã ổn định để lọc theo bước: tên bước sửa được trên màn
        Cấu hình nên so tên là hỏng ngay khi admin đổi chữ.
        """
        cache = getattr(self, '_stage_ref_cache', None)
        if cache is None:
            rows = request.env['ir.model.data'].sudo().search_read(
                [('model', '=', 'hr.recruitment.stage'),
                 ('module', '=', 'hocba_recruitments')], ['res_id', 'name'])
            cache = {r['res_id']: r['name'] for r in rows}
            self._stage_ref_cache = cache
        return cache

    # Gửi mẫu mail nào thì đẩy bước nào: {xmlid template: (bước nguồn, bước đích,
    # lý do ghi chatter)}. Gửi mail LÀ hành động nghiệp vụ của bước đó, nên bước
    # tự chạy theo — mẫu không có trong bảng này thì gửi đi không đổi bước.
    # Áp cho cả 2 đường gửi: /send (SMTP) và /log-sent (gửi qua Gmail rồi xác
    # nhận) — SPA đang dùng đường Gmail, đừng chỉ vá một chỗ.
    MAIL_STAGE_RULES = {
        'email_template_interview_invite': (
            ['hb_stage_invite'], 'hb_stage_interview',
            'Do đã gửi thư mời tham gia phỏng vấn.'),
        'email_template_job_offer': (
            ['hb_stage_interview', 'hb_stage_result'], 'hb_stage_offer',
            'Do đã gửi thư mời nhận việc.'),
        'email_template_job_offer_teaching': (
            ['hb_stage_interview', 'hb_stage_result'], 'hb_stage_offer',
            'Do đã gửi thư mời nhận việc (Khối Giảng dạy).'),
    }

    OFFER_MAIL_XMLIDS = (
        'email_template_job_offer',
        'email_template_job_offer_teaching',
    )

    def _is_offer_mail_template(self, tmpl):
        if not tmpl:
            return False
        for xmlid in self.OFFER_MAIL_XMLIDS:
            ref = request.env.ref(f'hocba_recruitments.{xmlid}', raise_if_not_found=False)
            if ref and ref.id == tmpl.id:
                return True
        return False

    def _offer_mail_blocked_reason(self, tmpl, applicant):
        """PRD FR-REC-018: chặn gửi Thư mời nhận việc khi Đề xuất Offer đang chờ duyệt / bị trả lại."""
        if not self._is_offer_mail_template(tmpl) or not applicant:
            return ''
        st = applicant.offer_order_state or 'none'
        if st in ('submitted', 'returned'):
            label = 'chờ HR Manager phê duyệt' if st == 'submitted' else 'bị trả lại chỉnh sửa'
            return (
                'Đề xuất Offer của ứng viên "%s" đang ở trạng thái %s — '
                'cần được HR Manager duyệt trước khi gửi Thư mời nhận việc.'
                % (applicant.partner_name or applicant.display_name, label)
            )
        return ''

    def _apply_mail_stage_rule(self, tmpl, applicants):
        """Đẩy bước cho các ứng viên vừa nhận `tmpl` (nếu mẫu có luật).

        Không nổ lỗi khi template/bước bị xoá: đổi bước là hệ quả phụ của việc
        gửi mail, hỏng nó không được phép làm hỏng thao tác gửi.
        """
        if not tmpl or not applicants:
            return
        for xmlid, (src, dst, reason) in self.MAIL_STAGE_RULES.items():
            ref = request.env.ref('hocba_recruitments.' + xmlid,
                                  raise_if_not_found=False)
            if ref and ref.id == tmpl.id:
                applicants._hb_advance_stage(src, dst, reason)
                if xmlid == 'email_template_interview_invite':
                    for a in applicants:
                        a._hb_notify(
                            a._hb_line_manager_users(), 'interview_scheduled', 'info',
                            'Đã gửi thư mời phỏng vấn cho ứng viên',
                            '%s · %s · %s %s' % (
                                a.partner_name or a.display_name,
                                a.job_id.name or '',
                                a.interview_time or '',
                                _d(a.interview_date) or ''),
                            target_tab='interviews', dedup_suffix='pv_sched')
                elif xmlid in ('email_template_job_offer', 'email_template_job_offer_teaching'):
                    for a in applicants:
                        if not a.offer_status or a.offer_status == 'pending':
                            a.write({'offer_status': 'sent'})
                return

    def _has_recruit_group(self):
        u = request.env.user
        return (u.has_group('hr_recruitment.group_hr_recruitment_user')
                or u.has_group('hr_recruitment.group_hr_recruitment_manager'))

    def _is_admin(self):
        """Chỉ Admin hệ thống."""
        return request.env.user.has_group('base.group_system')

    def _is_hr_manager(self):
        """HR Manager hoặc Admin — duyệt phiếu Order, duyệt Offer Order, Blacklist, Cấu hình."""
        u = request.env.user
        return u.has_group('base.group_system') or u.has_group('hr.group_hr_manager')

    def _is_hr_user(self):
        """HR User / Chuyên viên tuyển dụng (gồm cả HR Manager/Admin) — phạm vi toàn công ty."""
        u = request.env.user
        return (self._is_hr_manager()
                or u.has_group('hr.group_hr_user')
                or self._has_recruit_group())

    def _is_hr(self):
        """Alias tương thích ngược cho nhóm phòng Nhân sự (toàn công ty)."""
        return self._is_hr_user()

    def _can_config(self):
        """Sửa được màn Cấu hình tuyển dụng — Admin hoặc HR Manager."""
        return self._is_hr_manager()

    def _is_giaovu(self):
        """Giáo vụ (hocba_employees.group_hocba_giaovu) — quản lý khối Giảng viên."""
        return request.env.user.has_group('hocba_employees.group_hocba_giaovu')

    def _teaching_department_ids(self):
        """Các phòng ban khối Giảng viên / Đào tạo mà Giáo vụ phụ trách."""
        Dept = request.env['hr.department'].sudo()
        all_depts = Dept.search([])
        matched = all_depts.filtered(lambda d: any(
            k in (' '.join(filter(None, [d.name, getattr(d, 'x_function_desc', '')])).lower())
            for k in ('giảng viên', 'giáo viên', 'đào tạo', 'sản phẩm', 'r&d', 'học thuật')
        ))
        return matched.ids

    def _managed_department_ids(self):
        """Phòng ban (gồm phòng con) mà user làm trưởng phòng (manager_id) hoặc Giáo vụ."""
        Dept = request.env['hr.department'].sudo()
        seed_ids = set()
        emp = request.env.user.employee_id
        if emp:
            managed = Dept.search([('manager_id', '=', emp.id)])
            seed_ids.update(managed.ids)
        if self._is_giaovu():
            seed_ids.update(self._teaching_department_ids())
        if not seed_ids:
            return []
        result = set(seed_ids)
        frontier = Dept.browse(list(seed_ids))
        while frontier:
            children = Dept.search([('parent_id', 'in', frontier.ids)])
            frontier = children.filtered(lambda d: d.id not in result)
            result.update(frontier.ids)
        return list(result)

    def _is_dept_manager(self):
        return bool(self._managed_department_ids())

    def _is_line_manager(self):
        """Trưởng phòng / Giáo vụ (không thuộc nhóm phòng Nhân sự)."""
        return (not self._is_hr_user()) and self._is_dept_manager()

    def _is_recruiter(self):
        """Có quyền truy cập phân hệ Tuyển dụng (HR toàn công ty hoặc TP/Giáo vụ phòng mình)."""
        return self._is_hr_user() or self._is_dept_manager()

    def _can_access_recruitment(self):
        """Chốt chặn PII (PRD FR-REC-005): chỉ HR User/Manager hoặc TP/Giáo vụ được đọc dữ liệu UV."""
        return self._is_hr_user() or self._is_dept_manager()

    def _capabilities(self):
        """Bộ cờ quyền chi tiết cho SPA (PRD FR-REC-007)."""
        is_hrm = self._is_hr_manager()
        is_hru = self._is_hr_user()
        is_lm = self._is_line_manager()
        allow_proxy = request.env['hr.applicant']._hb_allow_hr_proxy()
        return {
            'isAdmin': self._is_admin(),
            'isHrManager': is_hrm,
            'isHrUser': is_hru,
            'isLineManager': is_lm,
            'isGiaovu': self._is_giaovu(),
            'canManageJd': is_hru,
            'canCreateRequest': is_hru or is_lm,
            'canApproveRequest': is_hrm,
            'canCloseRequest': is_hru,
            'canUploadCv': is_hru,
            'canChangeStage': False,
            'canScreenCv': is_hru,
            'canReviewCv': is_lm or is_hrm or (is_hru and allow_proxy),
            'canBlacklist': is_hrm,
            'canManageSlots': self._can_manage_slots(),
            'canBookSlot': is_hru,
            'canEvaluateInterview': is_lm or is_hrm or (is_hru and allow_proxy),
            'canSubmitOfferOrder': is_lm or is_hrm or (is_hru and allow_proxy),
            'canApproveOfferOrder': is_hrm,
            'canReturnOfferOrder': is_hru,
            'canManageOffer': is_hru,
            'canCreateEmployee': is_hru,
            'canManageMail': is_hru,
            'canConfig': self._can_config(),
            'allowHrProxy': allow_proxy,
        }

    def _dept_scope_ids(self):
        """Phạm vi phòng ban được phép thao tác.
        None = không giới hạn (HR); list = chỉ các phòng này (trưởng phòng);
        [] = không có quyền nào."""
        if self._is_hr():
            return None
        return self._managed_department_ids()

    def _dep_in_scope(self, dep_id):
        """dep_id (int/False) có nằm trong phạm vi cho phép không."""
        scope = self._dept_scope_ids()
        if scope is None:
            return True
        return bool(dep_id) and dep_id in scope

    def _applicant_dep_id(self, a):
        """Phòng ban của ứng viên: ưu tiên field department_id, fallback theo vị trí."""
        return a.department_id.id or a.job_id.department_id.id or False

    def _forbidden(self, message='Bạn không có quyền với phòng ban này.'):
        return request.make_json_response(
            {'error': 'forbidden', 'message': message}, status=403)

    def _sel_labels(self, model, fname):
        """Dict {key: label} của field Selection (theo ngôn ngữ context)."""
        env = request.env
        return dict(env[model]._fields[fname]._description_selection(env))

    def _cv_row(self, a, dup_map=None, detail=False):
        """Một dòng CV cho SPA (wire format camelCase) — dùng cho cả list & detail."""
        Att = request.env['ir.attachment'].sudo()
        att = Att.search(
            [('res_model', '=', 'hr.applicant'), ('res_id', '=', a.id),
             ('description', '=', 'hb_cv')], order='id desc', limit=1)
        if not att:
            # CV nộp từ form công khai /jobs/apply: website form lưu attachment
            # thường (không nhãn hb_cv) → fallback file mới nhất của ứng viên.
            att = Att.search(
                [('res_model', '=', 'hr.applicant'), ('res_id', '=', a.id)],
                order='id desc', limit=1)
        dup = (dup_map.get(a.id) if dup_map is not None
               else a._hb_duplicate_map(a).get(a.id)) or {}
        oo_flags = a._hb_offer_order_flags()
        row = {
            'id': a.id,
            'dateReceived': _d(a.date_received or (a.create_date and a.create_date.date())),
            'ctv': a.ctv_tuyen_dung or '',
            'name': a.partner_name or '',
            'phone': a.partner_phone or '',
            'email': a.email_from or '',
            'jobId': a.job_id.id or False,
            'jobName': a.job_id.name or '',
            'requestId': a.hb_request_id.id or False,
            'requestCode': a.hb_request_id.name or '',
            'cvLink': a.cv_link or '',
            'cvFileId': att.id or False,
            'cvFileName': att.name or '',
            'cvFileUrl': ('/web/content/%s?download=false' % att.id) if att else '',
            # Lọc CV 2 lớp + Trùng lặp + Blacklist (PRD v3.0)
            'hrScreenResult': a.hr_screen_result or 'pending',
            'cvResult': a.cv_filter_result or '',
            'cvNote': a.cv_note or '',
            'isBlacklisted': bool(a.hb_is_blacklisted),
            'blacklistReason': a.blacklist_reason or '',
            'blacklistedBy': a.blacklisted_by.name or '',
            'blacklistedAt': self._fmt_dt(a.blacklisted_at),
            'duplicateCount': dup.get('duplicateCount', 0),
            'matchedBlacklist': bool(dup.get('matchedBlacklist')),
            'matchedBlacklistReason': dup.get('blacklistReason', ''),
            'callStatus': a.call_status or '',
            'interviewDate': _d(a.interview_date),
            'interviewTime': a.interview_time or '',
            'interviewer': a.interviewer_name or '',
            'stageId': a.stage_id.id or False,
            'stage': a.stage_id.name or '',
            'stageRef': self._stage_refs().get(a.stage_id.id, ''),
            # Phỏng vấn & Offer Order (PRD v3.0)
            'attendanceStatus': a.attendance_status or '',
            'interviewResult': a.interview_result or '',
            'offerOrderState': a.offer_order_state or 'none',
            'offerOrderJobTitle': a.offer_order_job_title or '',
            'offerOrderLevel': a.offer_order_level or '',
            'offerOrderEmploymentType': a.offer_order_employment_type or 'fulltime',
            'offerOrderSalary': a.offer_order_salary or 0,
            'offerOrderSalaryDetail': a.offer_order_salary_detail or '',
            'offerOrderProbationMonths': a.offer_order_probation_months or 0,
            'offerOrderStartDate': _d(a.offer_order_start_date),
            'offerOrderNote': a.offer_order_note or '',
            'offerOrderReturnReason': a.offer_order_return_reason or '',
            'offerOrderSubmittedBy': a.offer_order_submitted_by.name or '',
            'offerOrderApprovedBy': a.offer_order_approved_by.name or '',
            'offerOrderFlags': oo_flags,
            # Offer chính thức & Nhận việc
            'offerContent': a.offer_content or '',
            'startDate': _d(a.start_date),
            'offerNote': a.offer_note or '',
            'candidateConfirmed': a.candidate_confirmed or '',
            'offerStatus': a.offer_status or '',
            'offerDeclineReason': a.offer_decline_reason or '',
            'onboardResult': a.onboard_result or '',
            'probationResult': a.probation_result or '',
            # Liên kết hồ sơ nhân viên (sau khi nhận việc)
            'employeeId': a.employee_id.id or False,
            'employeeName': a.employee_id.name or '',
            'employeeCode': a.employee_id.x_employee_code or '',
            'employeeStatus': a.employee_id.x_employment_status or '',
        }
        if detail:
            row['previousApplications'] = a._hb_previous_applications()
            row['auditLogs'] = self._applicant_audit_logs(a)
        # SLA theo bước (spec 2026-07-23-recruitment-config-design.md)
        days, sla, overdue = a._hb_sla_state()
        row.update({'daysInStage': days, 'slaDays': sla, 'slaOverdue': overdue})
        return row

    def _meta(self):
        """Stages + jobs + nhãn select + capabilities — cho kanban và form Thêm/Sửa."""
        env = request.env
        scope = self._dept_scope_ids()
        job_domain = [] if scope is None else [('department_id', 'in', scope)]
        stages = env['hr.recruitment.stage'].sudo().search([], order='sequence, id')
        jobs = env['hr.job'].sudo().search(job_domain, order='name')
        req_domain = [('state', '=', 'recruiting')]
        if scope is not None:
            req_domain.append(('department_id', 'in', scope))
        reqs = env['hb.recruitment.request'].sudo().search(
            req_domain, order='id desc')
        Applicant = env['hr.applicant']
        return {
            'capabilities': self._capabilities(),
            'cvRoutingMode': Applicant._hb_cv_routing_mode(),
            'offerOrderApprovalMode': Applicant._hb_offer_order_approval_mode(),
            'stages': [{'id': s.id, 'name': s.name, 'sequence': s.sequence,
                        'hiredStage': bool(s.hired_stage), 'slaDays': s.sla_days or 0,
                        'ref': self._stage_refs().get(s.id, '')}
                       for s in stages],
            'jobs': [{'id': j.id, 'name': j.name} for j in jobs],
            'requests': [{'id': q.id, 'code': q.name or '',
                          'jobId': q.job_id.id or False,
                          'jobTitle': q.job_title or '',
                          'qty': q.qty_expected or 0,
                          'salaryTo': q.salary_to or 0,
                          'level': q.level or '',
                          'deadline': _d(q.expected_start_date)} for q in reqs],
            'hrScreenLabels': self._sel_labels('hr.applicant', 'hr_screen_result'),
            'cvResultLabels': self._sel_labels('hr.applicant', 'cv_filter_result'),
            'callStatusLabels': self._sel_labels('hr.applicant', 'call_status'),
            'attendanceLabels': self._sel_labels('hr.applicant', 'attendance_status'),
            'interviewResultLabels': self._sel_labels('hr.applicant', 'interview_result'),
            'offerOrderStateLabels': self._sel_labels('hr.applicant', 'offer_order_state'),
            'offerOrderEmploymentTypeLabels': self._sel_labels('hr.applicant', 'offer_order_employment_type'),
            'offerOrderLevelLabels': self._sel_labels('hr.applicant', 'offer_order_level'),
            'offerStatusLabels': self._sel_labels('hr.applicant', 'offer_status'),
            'onboardResultLabels': self._sel_labels('hr.applicant', 'onboard_result'),
            'probationResultLabels': self._sel_labels('hr.applicant', 'probation_result'),
        }

    def _app_vals(self, payload):
        """Lọc payload -> vals hr.applicant (whitelist + ép kiểu)."""
        model_fields = request.env['hr.applicant']._fields
        vals = {}
        for key, (field, typ) in APP_FORM_FIELDS.items():
            if key not in payload:
                continue
            vals[field] = _conv(typ, payload[key])
            f = model_fields.get(field)
            if f and f.type == 'selection' and vals[field]:
                allowed = [k for k, _l in (f.selection or [])]
                if vals[field] not in allowed:
                    raise UserError('Giá trị không hợp lệ cho "%s": %s (chấp nhận: %s).'
                                    % (key, vals[field], ', '.join(allowed)))
        return vals

    @http.route('/hocba-hrm/api/recruitment/cv', auth='user',
                type='http', methods=['GET'])
    def api_recruitment_cv(self, **kw):
        """Danh sách CV ứng viên (PRD FR-REC-005: chặn PII user ngoài phạm vi)."""
        if not self._can_access_recruitment():
            return self._forbidden('Bạn không có quyền xem dữ liệu hồ sơ ứng viên.')
        env = request.env
        scope = self._dept_scope_ids()
        domain = []
        if scope is not None:
            domain = ['|', ('department_id', 'in', scope),
                      ('job_id.department_id', 'in', scope)]
        applicants = env['hr.applicant'].sudo().search(domain).sorted(
            key=lambda a: (a.date_received
                           or (a.create_date and a.create_date.date())
                           or date.min, a.id),
            reverse=True)
        dup_map = env['hr.applicant']._hb_duplicate_map(applicants)
        data = {'isRecruiter': self._is_recruiter(),
                'rows': [self._cv_row(a, dup_map=dup_map) for a in applicants]}
        data.update(self._meta())
        return request.make_json_response(data)

    @http.route('/hocba-hrm/api/recruitment/applicant/<int:app_id>', auth='user',
                type='http', methods=['GET'])
    def api_recruitment_applicant(self, app_id, **kw):
        """Chi tiết một CV/ứng viên (kèm lịch sử hồ sơ trùng SĐT/Email)."""
        if not self._can_access_recruitment():
            return self._forbidden('Bạn không có quyền xem dữ liệu hồ sơ ứng viên.')
        a = request.env['hr.applicant'].sudo().browse(app_id)
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if not self._dep_in_scope(self._applicant_dep_id(a)):
            return self._forbidden()
        return request.make_json_response(self._cv_row(a, detail=True))

    @http.route('/hocba-hrm/api/recruitment/cv', auth='user',
                type='http', methods=['POST'], csrf=False)
    def api_recruitment_cv_create(self, **kw):
        """Thêm CV thủ công — chỉ HR User / HR Manager (PRD FR-REC-002)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS (HR User / HR Manager) mới được tạo hồ sơ CV.')
        payload = request.get_json_data()
        try:
            vals = self._app_vals(payload)
        except UserError as ex:
            return request.make_json_response(
                {'error': 'bad_request', 'message': str(ex)}, status=400)
        if not (vals.get('partner_name') or '').strip():
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Vui lòng nhập họ tên ứng viên.'},
                status=400)
        Applicant = request.env['hr.applicant'].sudo()
        if 'name' in Applicant._fields:
            vals.setdefault('name', vals['partner_name'])
        try:
            a = Applicant.create(vals)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._cv_row(a, detail=True))

    @http.route('/hocba-hrm/api/recruitment/applicant/<int:app_id>', auth='user',
                type='http', methods=['POST'], csrf=False)
    def api_recruitment_applicant_update(self, app_id, **kw):
        """Cập nhật CV/ứng viên theo ma trận 3 vai trò (PRD FR-REC-002, FR-REC-013)."""
        if not self._can_access_recruitment():
            return self._forbidden('Bạn không có quyền cập nhật hồ sơ ứng viên.')
        a = request.env['hr.applicant'].sudo().browse(app_id)
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if not self._dep_in_scope(self._applicant_dep_id(a)):
            return self._forbidden()
        payload = request.get_json_data() or {}
        try:
            vals = self._app_vals(payload)
        except UserError as ex:
            return request.make_json_response(
                {'error': 'bad_request', 'message': str(ex)}, status=400)
        # Cách A (Kanban Read-Only): không cho đổi stage_id thủ công qua form sửa CV (trừ Admin).
        if 'stage_id' in vals and not self._is_admin():
            if vals['stage_id'] == (a.stage_id.id or False):
                vals.pop('stage_id', None)
            else:
                return self._forbidden(
                    'Bước quy trình tự động chuyển theo thao tác nghiệp vụ — không tự đổi bước thủ công.')
        if self._is_line_manager():
            disallowed = set(vals.keys()) - LINE_MANAGER_APP_FIELDS
            if disallowed:
                return self._forbidden(
                    'Trưởng phòng / Giáo vụ chỉ được cập nhật duyệt CV, kết quả phỏng vấn '
                    'và Đề xuất Offer (không được chỉnh thông tin nghiệp vụ của HR).')
            if (set(vals.keys()) & OFFER_ORDER_EDIT_FIELDS) and a.offer_order_state in ('submitted', 'approved'):
                return request.make_json_response(
                    {'error': 'rejected',
                     'message': 'Đề xuất Offer đã gửi / đã duyệt — không thể tự chỉnh sửa.'},
                    status=400)
        elif not self._is_hr_manager():
            # HR User thao tác hộ bước chuyên môn của Trưởng phòng:
            # Chỉ tính là thao tác proxy khi giá trị trường THỰC SỰ thay đổi,
            # tránh chặn nhầm khi HR User mở form Chỉnh sửa CV để sửa SĐT/Email.
            changed_proxy = set()
            for fname in list(vals.keys()):
                if fname not in PROXY_GUARDED_FIELDS:
                    continue
                cur = a[fname]
                new = vals[fname]
                cur_norm = '' if cur in (False, None) else str(cur)
                new_norm = '' if new in (False, None) else str(new)
                if cur_norm == new_norm:
                    vals.pop(fname, None)
                else:
                    changed_proxy.add(fname)
            if changed_proxy:
                if not request.env['hr.applicant']._hb_allow_hr_proxy():
                    return self._forbidden(
                        'Hệ thống đang tắt chế độ cho HR User thao tác hộ bước duyệt CV / đánh giá PV '
                        'của Trưởng phòng (allow_hr_proxy = Off).')
                dept = a.department_id or a.job_id.department_id
                if dept and dept.manager_id and dept.manager_id.user_id.id != request.env.uid:
                    proxy_reason = (payload.get('proxyReason') or '').strip()
                    a.message_post(body=Markup(
                        '<p>📝 <b>Audit Log (Thao tác hộ):</b> HR User <b>%s</b> cập nhật thay Trưởng phòng '
                        '(%s)%s.</p>'
                    ) % (request.env.user.name, ', '.join(sorted(changed_proxy)),
                         ' — Lý do: %s' % proxy_reason if proxy_reason else ''))
        try:
            if vals:
                a.write(vals)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._cv_row(a, detail=True))

    @http.route('/hocba-hrm/api/recruitment/applicant/<int:app_id>/cv-file',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_applicant_cv_upload(self, app_id, **kw):
        """Tải lên file CV (PDF…) — chỉ HR User / HR Manager (PRD FR-REC-002)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS (HR User / HR Manager) mới được tải lên file CV.')
        a = request.env['hr.applicant'].sudo().browse(app_id)
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        f = request.httprequest.files.get('file')
        if not f:
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Thiếu file.'}, status=400)
        data = f.read()
        if not data:
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'File rỗng.'}, status=400)
        if len(data) > 15 * 1024 * 1024:
            return request.make_json_response(
                {'error': 'too_large', 'message': 'File vượt quá 15MB.'}, status=400)
        try:
            request.env['ir.attachment'].sudo().search([
                ('res_model', '=', 'hr.applicant'), ('res_id', '=', a.id),
                ('description', '=', 'hb_cv')]).unlink()
            request.env['ir.attachment'].sudo().create({
                'name': f.filename or 'cv.pdf',
                'raw': data,
                'res_model': 'hr.applicant',
                'res_id': a.id,
                'mimetype': f.mimetype or 'application/pdf',
                'description': 'hb_cv',
            })
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._cv_row(a, detail=True))

    @http.route('/hocba-hrm/api/recruitment/applicant/<int:app_id>/stage',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_applicant_stage(self, app_id, **kw):
        """Đổi stage thủ công — khóa với người dùng thường/HR (Cách A: Kanban Read-Only,
        bước tự chuyển 100% theo thao tác nghiệp vụ; chỉ Admin được ghi đè khẩn cấp)."""
        if not self._is_admin():
            return self._forbidden(
                'Kanban chỉ hiển thị theo dõi trực quan — bước tự động chuyển theo thao tác nghiệp vụ '
                '(Sơ lọc → Duyệt CV → Xếp lịch → Gửi mail → Chấm PV → Offer → Onboard).')
        a = request.env['hr.applicant'].sudo().browse(app_id)
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        stage_id = (request.get_json_data() or {}).get('stageId')
        if not stage_id:
            return request.make_json_response({'error': 'bad_request'}, status=400)
        try:
            a.write({'stage_id': int(stage_id)})
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._cv_row(a, detail=True))

    @http.route('/hocba-hrm/api/recruitment/applicant/<int:app_id>/blacklist',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_applicant_blacklist(self, app_id, **kw):
        """Gắn / gỡ Danh sách đen (Blacklist) — CHỈ HR Manager / Admin (PRD FR-REC-012)."""
        if not self._is_hr_manager():
            return self._forbidden('Chỉ HR Manager / Admin mới được gắn hoặc gỡ Danh sách đen.')
        a = request.env['hr.applicant'].sudo().browse(app_id)
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        payload = request.get_json_data() or {}
        flag = bool(payload.get('isBlacklisted'))
        reason = (payload.get('reason') or '').strip()
        if flag and not reason:
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Vui lòng nhập lý do gắn Danh sách đen.'},
                status=400)
        vals = {
            'hb_is_blacklisted': flag,
            'blacklist_reason': reason if flag else False,
            'blacklisted_by': request.env.uid if flag else False,
            'blacklisted_at': fields.Datetime.now() if flag else False,
        }
        a.write(vals)
        a.message_post(body=Markup(
            '<p>%s <b>%s</b> %s.%s</p>'
        ) % ('🚫' if flag else '✅', request.env.user.name,
             'gắn cờ Danh sách đen (Blacklist)' if flag else 'gỡ khỏi Danh sách đen',
             ' Lý do: %s' % reason if flag else ''))
        return request.make_json_response(self._cv_row(a, detail=True))

    def _fmt_dt(self, dt):
        """Datetime UTC -> chuỗi ISO theo múi giờ user (fallback Asia/Ho_Chi_Minh)."""
        if not dt:
            return ''
        tz = self._user_tz()
        return pytz.UTC.localize(dt).astimezone(tz).isoformat()

    def _applicant_audit_logs(self, a, limit=25):
        """Lấy lịch sử trao đổi/Audit Log (Chatter) của hồ sơ ứng viên."""
        msgs = request.env['mail.message'].sudo().search([
            ('model', '=', 'hr.applicant'),
            ('res_id', '=', a.id),
            ('message_type', 'in', ('comment', 'notification')),
        ], order='date desc, id desc', limit=limit)
        out = []
        for m in msgs:
            text = (html2plaintext(m.body or '') or '').strip()
            if not text and m.tracking_value_ids:
                parts = []
                for tv in m.tracking_value_ids:
                    fname = tv.field_id.field_description or tv.field_id.name or ''
                    old_v = tv.old_value_char or tv.old_value_text or tv.old_value_integer or ''
                    new_v = tv.new_value_char or tv.new_value_text or tv.new_value_integer or ''
                    if fname:
                        parts.append('%s: %s → %s' % (fname, old_v or '—', new_v or '—'))
                text = '; '.join(parts)
            if not text:
                continue
            out.append({
                'id': m.id,
                'date': self._fmt_dt(m.date),
                'author': m.author_id.name or 'Hệ thống',
                'text': text,
            })
        return out

    @http.route('/hocba-hrm/api/recruitment/summary', auth='user',
                type='http', methods=['GET'])
    def api_recruitment_summary(self, **kw):
        """Tổng hợp số việc cần xử lý theo vai trò (Action Queue & badge tab)."""
        if not self._can_access_recruitment():
            return self._forbidden('Bạn không có quyền xem dữ liệu tuyển dụng.')
        env = request.env
        scope = self._dept_scope_ids()
        req_domain = [] if scope is None else [('department_id', 'in', scope)]
        reqs = env['hb.recruitment.request'].sudo().search(req_domain)
        recruiting_reqs = reqs.filtered(lambda r: r.state == 'recruiting')
        req_stats = self._request_stats(recruiting_reqs) if recruiting_reqs else {}
        today = fields.Date.context_today(env.user)
        late_requests = 0
        for r in recruiting_reqs:
            if r.expected_start_date and r.expected_start_date < today:
                hired = (req_stats.get(r.id) or {}).get('hired', 0)
                if hired < (r.qty_expected or 0):
                    late_requests += 1

        app_domain = [] if scope is None else [
            '|', ('department_id', 'in', scope), ('job_id.department_id', 'in', scope)
        ]
        apps = env['hr.applicant'].sudo().search(app_domain)
        stage_refs = self._stage_refs()
        wait_screen = 0
        wait_review = 0
        wait_schedule = 0
        wait_eval = 0
        wait_create_oo = 0
        wait_approve_oo = 0
        wait_send_offer = 0
        sla_overdue = 0
        for a in apps:
            if not a.hb_is_blacklisted:
                if (a.hr_screen_result or 'pending') == 'pending':
                    wait_screen += 1
                elif a.hr_screen_result == 'pass' and not a.cv_filter_result:
                    wait_review += 1
                if a.cv_filter_result == 'pass' and not a.interview_date and not a.interview_result:
                    wait_schedule += 1
                if (a.interview_date or a.attendance_status) and not a.interview_result:
                    wait_eval += 1
            if a.interview_result == 'pass':
                oo = a.offer_order_state or 'none'
                if oo in ('none', 'returned'):
                    wait_create_oo += 1
                elif oo == 'submitted':
                    wait_approve_oo += 1
                elif oo == 'approved' and not a.employee_id:
                    st_ref = stage_refs.get(a.stage_id.id, '')
                    if st_ref in ('', 'hb_stage_result', 'hb_stage_offer') and not a.offer_status:
                        wait_send_offer += 1
            if a._hb_sla_state()[2] > 0:
                sla_overdue += 1

        bl_count = 0
        if self._is_hr_user():
            bl_count = self._applicant_env().search_count([('hb_is_blacklisted', '=', True)])

        return request.make_json_response({
            'capabilities': self._capabilities(),
            'counts': {
                'pendingRequests': len(reqs.filtered(lambda r: r.state == 'submitted')),
                'recruitingRequests': len(recruiting_reqs),
                'lateRequests': late_requests,
                'waitScreen': wait_screen,
                'waitReview': wait_review,
                'waitSchedule': wait_schedule,
                'waitEval': wait_eval,
                'waitCreateOfferOrder': wait_create_oo,
                'waitApproveOfferOrder': wait_approve_oo,
                'waitSendOffer': wait_send_offer,
                'slaOverdue': sla_overdue,
                'blacklistCount': bl_count,
            },
        })

    @http.route('/hocba-hrm/api/recruitment/blacklist', auth='user',
                type='http', methods=['GET'])
    def api_recruitment_blacklist(self, **kw):
        """Danh sách đen (Blacklist) — gồm cả hồ sơ đã lưu trữ. Chỉ HR User / HR Manager."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận Nhân sự mới được tra cứu Danh sách đen.')
        apps = self._applicant_env().search(
            [('hb_is_blacklisted', '=', True)], order='blacklisted_at desc, id desc')
        rows = [{
            'id': a.id,
            'name': a.partner_name or '',
            'phone': a.partner_phone or '',
            'email': a.email_from or '',
            'jobName': a.job_id.name or '',
            'depName': (a.department_id or a.job_id.department_id).name or '',
            'active': bool(a.active),
            'blacklistReason': a.blacklist_reason or '',
            'blacklistedBy': a.blacklisted_by.name or '',
            'blacklistedAt': self._fmt_dt(a.blacklisted_at),
        } for a in apps]
        return request.make_json_response({
            'capabilities': self._capabilities(),
            'rows': rows,
        })

    @http.route('/hocba-hrm/api/recruitment/applicant/<int:app_id>/offer-order/submit',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_offer_order_submit(self, app_id, **kw):
        """Gửi Offer Order (Trưởng phòng/Giáo vụ → HR Manager duyệt hoặc thẳng HR User)."""
        if not self._can_access_recruitment():
            return self._forbidden()
        a = request.env['hr.applicant'].sudo().browse(app_id)
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if not self._dep_in_scope(self._applicant_dep_id(a)):
            return self._forbidden()
        if not self._is_line_manager() and not self._is_hr_manager():
            if not request.env['hr.applicant']._hb_allow_hr_proxy():
                return self._forbidden('HR User không được gửi Đề xuất Offer thay Trưởng phòng khi allow_hr_proxy đang tắt.')
        payload = request.get_json_data() or {}
        try:
            vals = self._app_vals(payload)
            oo_vals = {k: v for k, v in vals.items() if k in OFFER_ORDER_EDIT_FIELDS}
            if oo_vals:
                a.write(oo_vals)
            a.action_submit_offer_order(is_hr_manager=self._is_hr_manager())
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._cv_row(a, detail=True))

    @http.route('/hocba-hrm/api/recruitment/applicant/<int:app_id>/offer-order/approve',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_offer_order_approve(self, app_id, **kw):
        """HR Manager duyệt Đề xuất Offer → chuyển HR User (PRD FR-REC-016)."""
        if not self._is_hr_manager():
            return self._forbidden('Chỉ HR Manager / Admin mới được phê duyệt Đề xuất Offer.')
        a = request.env['hr.applicant'].sudo().browse(app_id)
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        try:
            a.action_approve_offer_order()
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._cv_row(a, detail=True))

    @http.route('/hocba-hrm/api/recruitment/applicant/<int:app_id>/offer-order/return',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_offer_order_return(self, app_id, **kw):
        """HR Manager / HR User trả lại Offer Order để Trưởng phòng điều chỉnh."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận Nhân sự (HR User / HR Manager) mới được trả lại Đề xuất Offer.')
        a = request.env['hr.applicant'].sudo().browse(app_id)
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        reason = ((request.get_json_data() or {}).get('reason') or '').strip()
        try:
            a.action_return_offer_order(reason)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._cv_row(a, detail=True))

    @http.route('/hocba-hrm/api/recruitment/applicant/<int:app_id>/to-probation',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_to_probation(self, app_id, **kw):
        """Chuyển ứng viên từ Onboarding → Đang thử việc (không bị báo trễ SLA 2 ngày)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS mới được chuyển bước Đang thử việc.')
        a = request.env['hr.applicant'].sudo().browse(app_id)
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if not a.employee_id:
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Cần tạo hồ sơ nhân viên trước khi chuyển Đang thử việc.'},
                status=400)
        a.write({'probation_result': 'in_progress'})
        a._hb_advance_stage(
            'hb_stage_onboarding', 'hb_stage_probation',
            'Đã hoàn tất hội nhập 1–2 ngày đầu — chuyển sang theo dõi Đang thử việc.')
        return request.make_json_response(self._cv_row(a, detail=True))

    @http.route('/hocba-hrm/api/recruitment/applicant/<int:app_id>/complete-handover',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_complete_handover(self, app_id, **kw):
        """Hoàn tất bàn giao (Hired) cho nhóm GV Thỉnh giảng / CTV / Part-time / TTS (PRD FR-REC-022)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS mới được hoàn tất bàn giao nhân sự.')
        a = request.env['hr.applicant'].sudo().browse(app_id)
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if not a.employee_id:
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Cần tạo hồ sơ nhân viên trước khi hoàn tất bàn giao.'},
                status=400)
        is_non_probation = (
            a.offer_order_employment_type in ('teacher_parttime', 'office_ctv', 'intern')
            or a.employee_id.x_employment_status in ('ctv', 'parttime', 'intern', 'advisor', 'official')
        )
        if not is_non_probation:
            return request.make_json_response(
                {'error': 'rejected',
                 'message': 'Nhân viên Full-time đang thử việc sẽ tự động sang Bàn giao nhân sự khi lên Chính thức bên module Nhân sự.'},
                status=400)
        a.write({'probation_result': 'passed'})
        a._hb_advance_stage(
            ['hb_stage_result', 'hb_stage_offer', 'hb_stage_onboarding', 'hb_stage_probation'],
            'hb_stage_hired',
            'Hoàn tất bàn giao nhân sự (nhóm CTV / Thỉnh giảng / Part-time / TTS).')
        return request.make_json_response(self._cv_row(a, detail=True))

    def _sync_employee_code_sequence(self):
        """Đẩy sequence mã NV (hocba.employee.code) vượt qua mã lớn nhất đang có.
        Cần thiết khi dữ liệu được import với mã HB.xx cố định mà không nâng sequence,
        khiến next_by_code trả về mã đã tồn tại → trùng khoá."""
        env = request.env
        seq = env['ir.sequence'].sudo().search(
            [('code', '=', 'hocba.employee.code')], limit=1)
        if not seq:
            return
        env.cr.execute(r"""
            SELECT COALESCE(MAX(CAST(substring(x_employee_code FROM '[0-9]+$') AS INTEGER)), 0)
            FROM hr_employee
            WHERE x_employee_code ~ '^HB\.[0-9]+$'
        """)
        max_num = env.cr.fetchone()[0] or 0
        if seq.number_next_actual <= max_num:
            seq.number_next_actual = max_num + 1

    @http.route('/hocba-hrm/api/recruitment/applicant/<int:app_id>/create-employee',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_create_employee(self, app_id, **kw):
        """Tạo hồ sơ nhân viên từ ứng viên đã nhận việc — chỉ HR User / HR Manager (PRD FR-REC-002, FR-REC-022, FR-REC-023)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS (HR User / HR Manager) mới được tạo hồ sơ nhân viên.')
        a = request.env['hr.applicant'].sudo().browse(app_id)
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        # BR-OB-02: chỉ tạo hồ sơ nhân viên khi ứng viên đã xác nhận "Đã đến"
        if a.onboard_result != 'arrived':
            return request.make_json_response({
                'error': 'bad_request',
                'message': 'Chỉ tạo được hồ sơ nhân viên khi kết quả nhận việc '
                           'của ứng viên là "Đã đến".',
            }, status=400)
        # Đã tạo rồi → trả về hồ sơ hiện có (không tạo trùng).
        if a.employee_id:
            return request.make_json_response({
                'created': False, 'employeeId': a.employee_id.id,
                'employeeName': a.employee_id.name or '',
                'employeeCode': a.employee_id.x_employee_code or '',
                'message': 'Ứng viên này đã có hồ sơ nhân viên.',
            })
        if not (a.partner_name or '').strip():
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Ứng viên chưa có họ tên.'}, status=400)
        # Đồng bộ sequence mã NV để tránh trùng mã đã tồn tại (DB import lệch sequence).
        self._sync_employee_code_sequence()
        # Ánh xạ loại hình nhân sự từ Offer Order (PRD FR-REC-022)
        emp_type_map = {
            'fulltime': 'probation',
            'teacher_parttime': 'ctv',
            'office_ctv': 'ctv',
            'intern': 'intern',
        }
        emp_status = emp_type_map.get(a.offer_order_employment_type or 'fulltime', 'probation')
        try:
            emp_vals = {
                'name': a.partner_name,
                'job_id': a.job_id.id or False,
                'job_title': a.offer_order_job_title or a.job_id.name or False,
                'department_id': self._applicant_dep_id(a) or False,
                'work_email': a.email_from or False,
                'work_phone': a.partner_phone or False,
                'private_email': a.email_from or False,
                'private_phone': a.partner_phone or False,
                'x_employment_status': emp_status,
                'applicant_ids': [(6, 0, [a.id])],
            }
            # Gán loại nhân sự Giáo viên nếu thuộc khối Giảng viên
            if a._hb_is_teaching_applicant():
                teacher_type = request.env.ref(
                    'hocba_employees.employee_type_teacher', raise_if_not_found=False)
                if teacher_type and 'x_employee_type_id' in request.env['hr.employee']._fields:
                    emp_vals['x_employee_type_id'] = teacher_type.id
            if emp_status == 'probation' and a.start_date:
                emp_vals['x_probation_start'] = a.start_date
            emp = request.env['hr.employee'].sudo().create(emp_vals)
            if not a.employee_id:
                a.write({'employee_id': emp.id})
            if emp_status == 'probation':
                a.write({'probation_result': 'in_progress'})
            # Copy file CV PDF sang hồ sơ nhân viên (PRD FR-REC-023)
            Att = request.env['ir.attachment'].sudo()
            cv_att = Att.search([
                ('res_model', '=', 'hr.applicant'), ('res_id', '=', a.id),
                ('description', '=', 'hb_cv')], order='id desc', limit=1)
            if not cv_att:
                cv_att = Att.search([
                    ('res_model', '=', 'hr.applicant'), ('res_id', '=', a.id)],
                    order='id desc', limit=1)
            if cv_att:
                cv_att.copy({
                    'res_model': 'hr.employee',
                    'res_id': emp.id,
                    'description': 'hb_cv_from_recruitment',
                })
        except IntegrityError:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected',
                 'message': 'Mã nhân sự bị trùng, vui lòng thử lại. Nếu vẫn lỗi, '
                            'kiểm tra dãy số mã nhân sự (sequence hocba.employee.code).'},
                status=400)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        a._hb_advance_stage(
            ['hb_stage_interview', 'hb_stage_result', 'hb_stage_offer'], 'hb_stage_onboarding',
            'Do đã tạo hồ sơ nhân viên (Onboard).')
        self._notify_profile_incomplete(emp)
        return request.make_json_response({
            'created': True, 'employeeId': emp.id,
            'employeeName': emp.name or '',
            'employeeCode': emp.x_employee_code or '',
            'employeeStatus': emp.x_employment_status or '',
        })

    def _notify_profile_incomplete(self, emp):
        """Chuông "cần hoàn thiện hồ sơ" cho hồ sơ vừa sinh từ ứng viên.

        Hồ sơ tạo từ tuyển dụng luôn thiếu CCCD / MST / BHXH — tuyển dụng không
        nắm mấy thông tin đó. Thiếu thì BR-010 chặn lên chính thức, mà người
        phát hiện lại là HR ở tận cuối kỳ thử việc. Báo ngay lúc tạo.

        Người nhận: HR Manager (người điền) + chính người vừa bấm Onboard (họ
        biết hồ sơ này vừa sinh ra, và thường là người đi nhắc). dedup theo
        employee để bấm lại nút không sinh thêm chuông.
        """
        missing = emp._hocba_missing_official_fields()
        if not missing:
            return
        env = request.env
        recipients = env['res.users'].sudo().browse(env.user.id)
        grp = env.ref('hr.group_hr_manager', raise_if_not_found=False)
        if grp:
            recipients |= env['res.users'].sudo().search(
                [('all_group_ids', 'in', grp.id), ('active', '=', True)])
        code = emp.x_employee_code or ''
        env['hb.notification'].sudo()._notify(
            recipients, category='onboarding', kind='profile_incomplete',
            level='warning',
            title='Cần hoàn thiện hồ sơ: %s' % (emp.name or ''),
            body='Hồ sơ %s%s vừa tạo từ ứng viên, còn thiếu: %s. Thiếu các mục '
                 'này thì không chuyển sang Chính thức được khi hết thử việc.'
                 % (emp.name or '', ' (%s)' % code if code else '',
                    ', '.join(missing)),
            target_view='employees', target_ref=emp.id,
            dedup_key='profile_incomplete_%s' % emp.id)

    # ------------------------------------------------------------------
    # Vị trí tuyển dụng (hr.job) — dùng chung cho 2 tab SPA:
    # "Theo dõi tuyển dụng" (tên cũ: Vị trí tuyển dụng / JD) và "Kho quản lý JD".
    # ------------------------------------------------------------------

    def _job_published(self, job):
        """Vị trí này có đang đăng tuyển công khai không.

        is_published (website_hr_recruitment) là nguồn sự thật khi có website;
        DB không cài module đó thì lùi về cờ nội bộ x_published. Cả ba chỗ trả
        payload cho SPA phải dùng CHUNG hàm này — trước đây mỗi chỗ getattr một
        kiểu nên tab Theo dõi luôn báo "chưa đăng" và nút Chép link không hiện.
        """
        if not job:
            return False
        if 'is_published' in job._fields:
            return bool(job.is_published)
        return bool(job.x_published)

    def _job_row(self, j, detail=False):
        """Một vị trí tuyển dụng (wire format camelCase)."""
        data = {
            'id': j.id,
            'name': j.name or '',
            'depId': j.department_id.id or False,
            'depName': j.department_id.name or 'Chưa gán',
            'status': j.recruitment_status or '',
            # published = trạng thái hiển thị trên WEBSITE công khai (is_published) — nguồn sự thật.
            # x_published (badge nội bộ kanban) được giữ đồng bộ khi ghi.
            'published': self._job_published(j),
            # Link trang tuyển dụng công khai (/jobs/detail/<slug>) — để copy đi truyền thông.
            'websiteUrl': getattr(j, 'website_url', '') or '',
            'jdLink': j.jd_google_link or '',
            'expected': j.no_of_recruitment or 0,
            'hired': j.no_of_hired_employee or 0,
            'applications': j.application_count or 0,
            'newApplications': j.new_application_count or 0,
            'location': j.address_id.name or '',
            # Không còn 'requiresTeaching': Trình độ là ô tuỳ chọn, khách không
            # thu thập dữ liệu này ở khâu tuyển dụng (xem models/hr_job.py).
            'teachingLevel': j.x_teaching_level or '',
            'sessionsPerWeek': j.x_required_sessions_per_week or 0,
        }
        if detail:
            data['description'] = j.description or ''
        return data

    def _as_html(self, value):
        """Đưa giá trị về HTML để nhúng vào trang tuyển dụng công khai.

        `hr.job.description` là field **Html** (ORM đã sanitize lúc ghi) nên nội
        dung vốn là thẻ thật. `escape()` nó thì trang /jobs in ra đúng chữ
        "<p>…</p>" cho ứng viên đọc — lỗi đã gặp 2026-08-29. Chỉ giá trị TEXT
        THUẦN mới cần escape + đổi xuống dòng thành <br/>.
        """
        v = value or ''
        if _HTML_TAG_RE.search(v):
            return Markup(v)
        return Markup('<p>%s</p>') % escape(v).replace('\n', Markup('<br/>'))

    def _build_website_description(self, j):
        """Tổng hợp TOÀN BỘ thông tin vị trí + phiếu yêu cầu tuyển dụng gắn với nó
        thành nội dung JD công khai (website_description) cho trang /jobs.
        Ưu tiên phiếu ĐANG TUYỂN mới nhất; không có thì lấy phiếu mới nhất bất kỳ.
        Trả về Markup an toàn (đã escape)."""
        env = request.env

        def sel_label(rec, fname):
            val = rec[fname]
            if not val:
                return ''
            return dict(rec._fields[fname]._description_selection(env)).get(val, val)

        def money(v):
            return '{:,.0f}'.format(v).replace(',', '.')

        Req = env['hb.recruitment.request'].sudo()
        req = Req.search([('job_id', '=', j.id), ('state', '=', 'recruiting')],
                         order='id desc', limit=1)
        if not req:
            req = Req.search([('job_id', '=', j.id)], order='id desc', limit=1)

        # ── Thông tin tuyển dụng ─────────────────────────────────────────────
        info = []
        if j.department_id:
            info.append(('Phòng ban', j.department_id.name or ''))
        if req and req.level:
            info.append(('Cấp bậc', sel_label(req, 'level')))
        if j.no_of_recruitment:
            info.append(('Số lượng cần tuyển', str(int(j.no_of_recruitment))))
        if req and req.work_type:
            info.append(('Hình thức làm việc', sel_label(req, 'work_type')))
        if req:
            # Mức lương: ưu tiên mô tả chữ, fallback khoảng số, trống → Thoả thuận
            if req.salary_range:
                info.append(('Mức lương', req.salary_range))
            elif req.salary_from or req.salary_to:
                if req.salary_from and req.salary_to:
                    sal = '%s – %s VNĐ' % (money(req.salary_from), money(req.salary_to))
                else:
                    sal = 'Từ %s VNĐ' % money(req.salary_from or req.salary_to)
                info.append(('Mức lương', sal))
            else:
                info.append(('Mức lương', 'Thoả thuận'))
            if req.expected_start_date:
                info.append(('Thời gian nhận việc dự kiến',
                             req.expected_start_date.strftime('%d/%m/%Y')))
        # x_teaching_level là Char (nhập tự do) — giá trị chính là nhãn hiển thị.
        if (j.x_teaching_level or '').strip().lower() not in ('', 'na', 'n/a'):
            info.append(('Trình độ', j.x_teaching_level.strip()))
        if j.x_required_sessions_per_week:
            info.append(('Số buổi/tuần tối thiểu', str(int(j.x_required_sessions_per_week))))

        # ── Yêu cầu ứng viên (từ phiếu yêu cầu) ──────────────────────────────
        require = []
        if req:
            if req.education and req.education != 'none':
                require.append(('Bằng cấp tối thiểu', sel_label(req, 'education')))
            if req.experience_years:
                require.append(('Kinh nghiệm tối thiểu', '%g năm' % req.experience_years))
            if req.language_requirement:
                require.append(('Yêu cầu ngoại ngữ', req.language_requirement))
            if req.skill_description:
                require.append(('Kỹ năng yêu cầu', req.skill_description))

        def ul(rows):
            items = Markup('').join(
                Markup('<li class="mb-1"><strong>%s:</strong> %s</li>')
                % (k, escape(v).replace('\n', Markup('<br/>'))) for k, v in rows)
            return Markup('<ul>%s</ul>') % items

        parts = []
        if info:
            parts.append(Markup('<h4>Thông tin tuyển dụng</h4>%s') % ul(info))
        if require:
            parts.append(Markup('<h4 class="mt-4">Yêu cầu ứng viên</h4>%s') % ul(require))
        if not is_html_empty(j.description):
            parts.append(Markup('<h4 class="mt-4">Mô tả công việc</h4>%s')
                         % self._as_html(j.description))
        if j.jd_google_link:
            link = j.jd_google_link
            parts.append(Markup('<p class="mt-3"><strong>JD chi tiết:</strong> '
                                '<a href="%s" target="_blank" rel="noreferrer">%s</a></p>') % (link, link))
        if not parts:
            return False
        body = Markup('').join(parts)
        return Markup('<section class="oe_structure"><div class="container my-3">%s</div></section>') % body

    def _sync_website_description(self, j):
        """Ghi lại website_description theo thông tin vị trí hiện tại (None-safe)."""
        if 'website_description' in j._fields:
            j.website_description = self._build_website_description(j) or False

    def _job_meta(self):
        env = request.env
        # Danh sách phòng ban cho ô chọn ở form Thêm/Sửa vị trí: HR thấy tất cả,
        # trưởng phòng chỉ thấy phòng mình quản lý (gồm phòng con). Trước đây trả
        # hết mọi phòng nên TBP chọn được phòng ngoài phạm vi rồi mới ăn 403 lúc
        # lưu (guard ở api_recruitment_job_create) — chặn ngay từ ô chọn cho gọn.
        scope = self._dept_scope_ids()
        dep_domain = [] if scope is None else [('id', 'in', scope)]
        deps = env['hr.department'].sudo().search(dep_domain, order='name')
        return {
            'departments': [{'id': d.id, 'name': d.name} for d in deps],
            # Danh sách GỢI Ý cho ô Trình độ (Char) — SPA đổ vào <datalist>,
            # người dùng vẫn gõ được giá trị ngoài danh sách.
            'teachingLevels': list(HB_TEACHING_LEVELS),
            'statusLabels': self._sel_labels('hr.job', 'recruitment_status'),
        }

    def _job_vals(self, payload):
        vals = {}
        for key, (field, typ) in JOB_FORM_FIELDS.items():
            if key not in payload:
                continue
            v = payload[key]
            if typ == 'int':
                vals[field] = int(v) if v else False
            elif typ == 'num':
                vals[field] = int(v) if v not in ('', None) else 0
            elif typ == 'bool':
                vals[field] = bool(v)
            else:
                vals[field] = v if v not in ('', None) else False
        # "published" CHỈ ghi x_published (cờ nội bộ, luôn tồn tại) — hr_job.write()
        # tự soi gương sang is_published khi website_hr_recruitment có cài. Ghi
        # thẳng is_published ở đây thì DB không cài module đó ném ValueError →
        # HTTP 500, nút Đăng tuyển chết (xem tests/test_job_publish.py).
        # Đồng thời gắn trạng thái tuyển: bật -> Đang tuyển, tắt -> Dừng tuyển.
        # Người gửi `published` giờ chỉ còn nút toggle nhanh ở tab Theo dõi
        # tuyển dụng (RequestTracking) vốn chỉ gửi đúng {published} — form
        # Thêm/Sửa vị trí đã bỏ ô tích và drawer Kho JD đã bỏ nút toggle
        # (2026-08-29), cả hai KHÔNG gửi khoá `published` nữa.
        # Vẫn giữ setdefault chứ KHÔNG gán đè, phòng payload gửi cả hai: gán đè
        # thì lựa chọn ở ô "Trạng thái tuyển" bị vứt đi — người dùng đổi sang
        # Đang tuyển, bấm Lưu, trạng thái âm thầm quay về Dừng tuyển, trông y
        # như "lưu không được".
        # Cùng luật với hr_job.write() — xem tests/test_job_publish.py.
        if 'published' in payload:
            pub = bool(payload['published'])
            vals['x_published'] = pub
            vals.setdefault('recruitment_status',
                            'recruiting' if pub else 'stopped')
        # Ô "Mô tả công việc (JD)" trên SPA là textarea TEXT THUẦN (JobForm hiện
        # text để HR khỏi phải nhìn thẻ), trong khi hr.job.description là field
        # Html. Lưu thẳng text vào field Html thì mọi xuống dòng biến mất lúc
        # render ⇒ hoá HTML ngay tại đây. Giá trị đã có thẻ (nhập từ form
        # backend Odoo) thì giữ nguyên, không bọc thêm.
        if vals.get('description') and not _HTML_TAG_RE.search(vals['description']):
            vals['description'] = plaintext2html(vals['description'])
        return vals

    @http.route('/hocba-hrm/api/recruitment/jobs', auth='user',
                type='http', methods=['GET'])
    def api_recruitment_jobs(self, **kw):
        """Danh sách vị trí tuyển dụng / JD & tiến độ theo phiếu."""
        if not self._can_access_recruitment():
            return self._forbidden('Bạn không có quyền xem dữ liệu tuyển dụng.')
        env = request.env
        scope = self._dept_scope_ids()
        job_domain = [] if scope is None else [('department_id', 'in', scope)]
        jobs = env['hr.job'].sudo().search(job_domain, order='name')
        data = {'isRecruiter': self._is_recruiter(),
                'isHr': self._is_hr_user(),
                'capabilities': self._capabilities(),
                'rows': [self._job_row(j) for j in jobs]}
        data.update(self._job_meta())
        # Nguồn tab "Theo dõi tuyển dụng". Lấy cả phiếu ĐÃ ĐÓNG chứ không chỉ
        # phiếu đang tuyển: tuyển đủ chỉ tiêu thì hệ thống tự đóng phiếu, chỉ trả
        # 'recruiting' thì dòng BIẾN MẤT khỏi bảng đúng lúc người ta muốn thấy nó
        # chuyển sang "Dừng tuyển". Phiếu nháp/chờ duyệt/từ chối chưa vào guồng
        # tuyển nên vẫn đứng ngoài (xem tab Phiếu yêu cầu).
        req_domain = [('state', 'in', ['recruiting', 'closed'])]
        if scope is not None:
            req_domain.append(('department_id', 'in', scope))
        reqs = env['hb.recruitment.request'].sudo().search(
            req_domain, order='department_id, job_title')
        level_labels = self._sel_labels('hb.recruitment.request', 'level')
        state_labels = self._sel_labels('hb.recruitment.request', 'state')
        stats = self._request_stats(reqs)
        data['requests'] = [dict({
            'id': r.id,
            'code': r.name or '',
            'jobTitle': r.job_title or '',
            'depId': r.department_id.id or False,
            'depName': r.department_id.name or 'Chưa gán phòng ban',
            'qty': r.qty_expected or 0,
            'jobId': r.job_id.id or False,
            'jobName': r.job_id.name or '',
            'published': self._job_published(r.job_id),
            'websiteUrl': (getattr(r.job_id, 'website_url', '') or '') if r.job_id else '',
            'levelLabel': level_labels.get(r.level, '') if r.level else '',
            'state': r.state or '',
            'stateLabel': state_labels.get(r.state, ''),
            # Trạng thái TUYỂN của JD gắn với phiếu — nút Đăng tuyển/Ngừng đăng
            # lật trường này (xem _job_vals). SPA ghép nó với state của phiếu
            # thành cột "Trạng thái": đóng phiếu > dừng tuyển > đang tuyển.
            'jobStatus': (r.job_id.recruitment_status or '') if r.job_id else '',
            'deadline': _d(r.expected_start_date),
            'jdLink': r.jd_link or '',
        }, **stats[r.id]) for r in reqs]
        return request.make_json_response(data)

    # ------------------------------------------------------------------
    # Theo dõi tiến độ theo phiếu yêu cầu — tab "Theo dõi tuyển dụng".
    # ------------------------------------------------------------------

    # Ứng viên gắn thẳng vào đợt tuyển qua hr.applicant.hb_request_id (tự điền
    # khi nhận CV — xem hr_applicant._hb_fill_request). Nhờ vậy hai phiếu cùng
    # một vị trí có sổ riêng, không còn dùng chung số như hồi phải bắc cầu job_id.
    # active_test=False: hồ sơ ứng viên hay bị lưu trữ sau khi nhận việc, bỏ đi
    # thì "đã tuyển" tụt số.

    def _applicant_env(self):
        return request.env['hr.applicant'].sudo().with_context(active_test=False)

    # Phễu tuyển dụng của một phiếu — thứ tự đúng bằng thứ tự khách đọc bảng:
    #   Tổng CV → CV pass → CV fail → PV → PV pass → PV fail → Nhận việc → Đã tuyển
    #
    # Hai mốc "PV" và "Nhận việc" KHÔNG có trường riêng nên phải suy ra, và suy
    # theo kiểu HỢP (OR) để phễu không bao giờ hụt: nhóm sau luôn nằm trong nhóm
    # trước. Nếu chỉ lấy stage thì ứng viên đã có kết quả PV mà chưa ai kéo thẻ
    # sang bước sau sẽ rơi ra ngoài "PV", thành ra "PV fail" nhiều hơn "PV" —
    # người xem sẽ nghĩ số liệu sai.
    #   PV        = đã sang bước Phỏng vấn (sequence 60) trở đi, HOẶC đã có lịch
    #               hẹn / tình trạng tham gia / kết quả PV.
    #   Nhận việc = đã sang bước Onboarding (sequence 90) trở đi, HOẶC đã điền
    #               ngày nhận việc.
    #   Đã tuyển  = ở bước có cờ hired_stage (Bàn giao nhân sự) — nhân sự đã
    #               hoàn thiện thử việc, cùng con số với cột "Đã tuyển" ngoài bảng.
    # Mốc seed (data/hr_recruitment_stages.xml) — CHỈ dùng làm dự phòng khi bước
    # bị xoá; số thật đọc theo xmlid lúc chạy, xem _stage_seq().
    _STAGE_INTERVIEW_SEQ = 60
    _STAGE_ONBOARD_SEQ = 90

    def _stage_seq(self, ref, fallback):
        """Vị trí (sequence) HIỆN HÀNH của một bước, tra theo xmlid.

        Màn Cấu hình cho thêm bước và kéo-thả, mà action_reorder ghi lại
        sequence 10/20/30… — chèn một bước trước "Phỏng vấn" là mọi bước sau đó
        dịch lên một nấc. Hằng số cứng khi đó đếm nhầm phễu mà không báo gì.

        .sudo() vì trưởng phòng không có ACL đọc `hr.recruitment.stage` — quyền
        của họ đến từ `manager_id`, không phải nhóm tuyển dụng. Thiếu sudo là
        AccessError bay ra thành trang lỗi HTML 403 giữa lúc xem phễu.
        """
        stage = request.env.ref('hocba_recruitments.' + ref,
                                raise_if_not_found=False)
        return stage.sudo().sequence if stage else fallback

    # Nhóm ứng viên khi bấm vào con số ở dòng chi tiết → domain tương ứng.
    # Dùng chung cho cả đếm (_request_stats) và popup danh sách, để con số bấm
    # vào và danh sách hiện ra không bao giờ lệch nhau.
    def _applicant_groups(self):
        """{tên nhóm: domain} — dựng lại mỗi request vì mốc bước đọc lúc chạy."""
        seq_interview = self._stage_seq('hb_stage_interview',
                                        self._STAGE_INTERVIEW_SEQ)
        seq_onboard = self._stage_seq('hb_stage_onboarding',
                                      self._STAGE_ONBOARD_SEQ)
        return {
            'cv':      [],
            'cv_pass': [('cv_filter_result', '=', 'pass')],
            'fail_cv': [('cv_filter_result', '=', 'fail')],
            'pv':      ['|', '|', '|',
                        ('stage_id.sequence', '>=', seq_interview),
                        ('interview_date', '!=', False),
                        ('attendance_status', '!=', False),
                        ('interview_result', '!=', False)],
            'pv_pass': [('interview_result', '=', 'pass')],
            'fail_pv': [('interview_result', '=', 'fail')],
            # Trừ hẳn người đã đánh "Không nhận việc": ngày nhận việc vẫn nằm trên
            # hồ sơ sau khi ứng viên bùng, để nguyên luật cũ là đếm nhầm họ vào đây.
            'onboard': ['&', '&',
                        ('onboard_result', '!=', 'no_show'),
                        ('probation_result', '!=', 'failed'),
                        '|', '|',
                        ('stage_id.sequence', '>=', seq_onboard),
                        ('start_date', '!=', False),
                        ('onboard_result', '=', 'arrived')],
            'probation_failed': [('probation_result', '=', 'failed')],
            'hired':   [('stage_id.hired_stage', '=', True)],
        }

    # Khoá đếm trả về SPA cho từng nhóm. Tách khỏi APPLICANT_GROUPS vì tên khoá
    # JSON theo lối camelCase của SPA, còn khoá nhóm là tham số ?group= của API.
    _STAT_KEYS = {
        'cv': 'cvCount', 'cv_pass': 'cvPass', 'fail_cv': 'failCv',
        'pv': 'pvCount', 'pv_pass': 'pvPass', 'fail_pv': 'failPv',
        'onboard': 'onboard', 'probation_failed': 'probationFailed', 'hired': 'hired',
    }

    def _request_stats(self, reqs):
        """{req_id: {cvCount, cvPass, failCv, pvCount, pvPass, failPv, onboard, hired}}.

        Đếm rời từng phiếu là 8×N query; danh sách phiếu đang tuyển của khách đã
        vài chục dòng nên gom một lượt theo phiếu bằng _read_group rồi tra dict.
        """
        if not reqs:
            return {}

        Applicant = self._applicant_env()
        base = [('hb_request_id', 'in', reqs.ids)]

        def by_req(extra):
            return {q.id: n for q, n in Applicant._read_group(
                base + extra, ['hb_request_id'], ['__count'])}

        counts = {g: by_req(dom)
                  for g, dom in self._applicant_groups().items()}
        return {r.id: {key: counts[g].get(r.id, 0)
                       for g, key in self._STAT_KEYS.items()} for r in reqs}

    @http.route('/hocba-hrm/api/recruitment/request/<int:req_id>/applicants',
                auth='user', type='http', methods=['GET'])
    def api_recruitment_request_applicants(self, req_id, group='cv', **kw):
        """Danh sách ứng viên của một phiếu theo nhóm + thông tin JD kèm theo."""
        if not self._can_access_recruitment():
            return self._forbidden('Bạn không có quyền xem danh sách ứng viên.')
        r = request.env['hb.recruitment.request'].sudo().browse(req_id)
        if not r.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if not self._dep_in_scope(r.department_id.id):
            return self._forbidden()
        groups = self._applicant_groups()
        if group not in groups:
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Nhóm ứng viên không hợp lệ.'},
                status=400)

        apps = self._applicant_env().search(
            [('hb_request_id', '=', r.id)] + groups[group],
            order='date_received desc, id desc')
        dup_map = request.env['hr.applicant']._hb_duplicate_map(apps)
        rows = [self._cv_row(a, dup_map=dup_map) for a in apps]
        return request.make_json_response({
            'group': group,
            'jd': self._request_jd(r),
            'rows': rows,
            # Nhãn kết quả lọc CV / phỏng vấn: popup này không gọi /cv nên phải
            # tự mang nhãn theo, đừng bắt SPA hard-code lại chuỗi tiếng Việt.
            'cvResultLabels': self._sel_labels('hr.applicant', 'cv_filter_result'),
            'interviewResultLabels': self._sel_labels('hr.applicant', 'interview_result'),
        })

    def _request_jd(self, r):
        """Thông tin phiếu + JD hiển thị trên đầu popup ứng viên."""
        labels = {f: self._sel_labels('hb.recruitment.request', f)
                  for f in ('level', 'state', 'education', 'work_type', 'reason')}

        def money(v):
            return '{:,.0f}'.format(v).replace(',', '.') if v else ''

        salary = r.salary_range or ''
        if not salary and (r.salary_from or r.salary_to):
            salary = ('%s – %s VNĐ' % (money(r.salary_from), money(r.salary_to))
                      if r.salary_from and r.salary_to
                      else 'Từ %s VNĐ' % money(r.salary_from or r.salary_to))
        return {
            'id': r.id,
            'code': r.name or '',
            'jobTitle': r.job_title or '',
            'jobId': r.job_id.id or False,
            'jobName': r.job_id.name or '',
            'depName': r.department_id.name or '',
            'state': r.state or '',
            'stateLabel': labels['state'].get(r.state, ''),
            'qty': r.qty_expected or 0,
            'deadline': _d(r.expected_start_date),
            'dateRequest': _d(r.date_request),
            'requester': r.requester_id.name or '',
            'levelLabel': labels['level'].get(r.level, ''),
            'reasonLabel': labels['reason'].get(r.reason, ''),
            'educationLabel': (labels['education'].get(r.education, '')
                               if r.education and r.education != 'none' else ''),
            'workTypeLabel': labels['work_type'].get(r.work_type, ''),
            'experienceYears': r.experience_years or 0,
            'languageRequirement': r.language_requirement or '',
            'skillDescription': r.skill_description or '',
            'salary': salary,
            'jdLink': r.jd_link or '',
            'jdDescription': (r.job_id.description or '') if r.job_id else '',
            'published': self._job_published(r.job_id),
            'websiteUrl': (getattr(r.job_id, 'website_url', '') or '') if r.job_id else '',
        }

    @http.route('/hocba-hrm/api/recruitment/job/<int:job_id>', auth='user',
                type='http', methods=['GET'])
    def api_recruitment_job(self, job_id, **kw):
        """Chi tiết vị trí (kèm mô tả JD)."""
        if not self._can_access_recruitment():
            return self._forbidden()
        j = request.env['hr.job'].sudo().browse(job_id)
        if not j.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if not self._dep_in_scope(j.department_id.id):
            return self._forbidden()
        return request.make_json_response(self._job_row(j, detail=True))

    @http.route('/hocba-hrm/api/recruitment/jobs', auth='user',
                type='http', methods=['POST'], csrf=False)
    def api_recruitment_job_create(self, **kw):
        """Thêm vị trí tuyển dụng — chỉ HR User / HR Manager (PRD FR-REC-002)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS (HR User / HR Manager) mới được tạo vị trí trong Kho JD.')
        vals = self._job_vals(request.get_json_data())
        if not (vals.get('name') or '').strip():
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Vui lòng nhập tên vị trí.'},
                status=400)
        vals.setdefault('no_of_recruitment', 0)
        try:
            j = request.env['hr.job'].sudo().create(vals)
            self._sync_website_description(j)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._job_row(j, detail=True))

    @http.route('/hocba-hrm/api/recruitment/job/<int:job_id>', auth='user',
                type='http', methods=['POST'], csrf=False)
    def api_recruitment_job_update(self, job_id, **kw):
        """Cập nhật vị trí / toggle đăng tuyển — chỉ HR User / HR Manager (PRD FR-REC-002)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS (HR User / HR Manager) mới được sửa Kho JD hoặc bật/tắt đăng tuyển.')
        j = request.env['hr.job'].sudo().browse(job_id)
        if not j.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        vals = self._job_vals(request.get_json_data())
        try:
            if vals:
                j.write(vals)
            self._sync_website_description(j)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._job_row(j, detail=True))

    # ------------------------------------------------------------------
    # Phiếu yêu cầu tuyển dụng (hb.recruitment.request) — tab "Phiếu yêu cầu".
    # Workflow: draft -> submitted -> recruiting -> closed | refused.
    # ------------------------------------------------------------------

    def _req_row(self, r, detail=False, stat=None):
        st = stat or {}
        data = {
            'id': r.id,
            'name': r.name or '',
            'code': r.name or '',
            'dateRequest': _d(r.date_request),
            'deadline': _d(r.expected_start_date),
            'requester': r.requester_id.name or '',
            'depId': r.department_id.id or False,
            'depName': r.department_id.name or '',
            'jobId': r.job_id.id or False,
            'jobName': r.job_id.name or '',
            'jobTitle': r.job_title or '',
            'jdLink': r.jd_link or '',
            'qty': r.qty_expected or 0,
            'reason': r.reason or '',
            'level': r.level or '',
            'state': r.state or '',
            'salaryRange': r.salary_range or '',
            'salaryFrom': r.salary_from or 0,
            'salaryTo': r.salary_to or 0,
            'published': self._job_published(r.job_id),
            'jobStatus': (r.job_id.recruitment_status or '') if r.job_id else '',
            'websiteUrl': (getattr(r.job_id, 'website_url', '') or '') if r.job_id else '',
            'cvCount': st.get('cvCount', 0),
            'cvPass': st.get('cvPass', 0),
            'failCv': st.get('failCv', 0),
            'pvCount': st.get('pvCount', 0),
            'pvPass': st.get('pvPass', 0),
            'failPv': st.get('failPv', 0),
            'onboard': st.get('onboard', 0),
            'probationFailed': st.get('probationFailed', 0),
            'hired': st.get('hired', 0),
        }
        if detail:
            data.update({
                'education': r.education or '',
                'experienceYears': r.experience_years or 0,
                'skillDescription': r.skill_description or '',
                'languageRequirement': r.language_requirement or '',
                'expectedStartDate': _d(r.expected_start_date),
                'workType': r.work_type or '',
                'manager': r.manager_id.name or '',
                'hrManager': r.hr_manager_id.name or '',
                'director': r.director_id.name or '',
                'refuseReason': r.refuse_reason or '',
                'note': r.note or '',
            })
        return data

    def _req_meta(self):
        env = request.env
        # Cùng luật với _job_meta(): HR thấy mọi phòng, trưởng phòng chỉ thấy
        # phòng mình quản lý (gồm phòng con) và vị trí thuộc các phòng đó.
        # api_recruitment_request_create đã chặn 403 khi lưu phiếu ngoài phạm
        # vi, nhưng liệt kê hết ở ô chọn thì TBP chọn xong mới ăn lỗi — chặn
        # ngay từ ô chọn cho gọn.
        scope = self._dept_scope_ids()
        dep_domain = [] if scope is None else [('id', 'in', scope)]
        job_domain = [] if scope is None else [('department_id', 'in', scope)]
        deps = env['hr.department'].sudo().search(dep_domain, order='name')
        jobs = env['hr.job'].sudo().search(job_domain, order='name')
        return {
            'departments': [{'id': d.id, 'name': d.name} for d in deps],
            # jdLink/status để form phiếu yêu cầu chọn JD thẳng từ kho: chọn xong
            # tự điền tên vị trí + link JD, khỏi copy tay từ tab Kho quản lý JD.
            'jobs': [{'id': j.id, 'name': j.name, 'dep': j.department_id.id,
                      'jdLink': j.jd_google_link or '',
                      'status': j.recruitment_status or ''} for j in jobs],
            'reasonLabels': self._sel_labels('hb.recruitment.request', 'reason'),
            'levelLabels': self._sel_labels('hb.recruitment.request', 'level'),
            'educationLabels': self._sel_labels('hb.recruitment.request', 'education'),
            'workTypeLabels': self._sel_labels('hb.recruitment.request', 'work_type'),
            'stateLabels': self._sel_labels('hb.recruitment.request', 'state'),
        }

    def _req_vals(self, payload):
        vals = {}
        for key, (field, typ) in REQUEST_FORM_FIELDS.items():
            if key in payload:
                vals[field] = _conv(typ, payload[key])
        return vals

    @http.route('/hocba-hrm/api/recruitment/requests/pending-count',
                auth='user', type='http', methods=['GET'])
    def api_recruitment_requests_pending_count(self, **kw):
        """Số phiếu yêu cầu đang chờ duyệt — chỉ đếm cho HR Manager / Admin (người duyệt)."""
        count = 0
        if self._is_hr_manager():
            count = request.env['hb.recruitment.request'].sudo().search_count(
                [('state', '=', 'submitted')])
        return request.make_json_response({'count': count})

    @http.route('/hocba-hrm/api/recruitment/requests', auth='user',
                type='http', methods=['GET'])
    def api_recruitment_requests(self, **kw):
        """Danh sách phiếu yêu cầu tuyển dụng."""
        if not self._can_access_recruitment():
            return self._forbidden('Bạn không có quyền xem phiếu yêu cầu tuyển dụng.')
        env = request.env
        scope = self._dept_scope_ids()
        domain = [] if scope is None else [('department_id', 'in', scope)]
        reqs = env['hb.recruitment.request'].sudo().search(
            domain, order='create_date desc')
        stats = self._request_stats(reqs)
        data = {'isRecruiter': self._is_recruiter(),
                'canApprove': self._is_hr_manager(),
                'canClose': self._is_hr_user(),
                'capabilities': self._capabilities(),
                'rows': [self._req_row(r, stat=stats.get(r.id)) for r in reqs]}
        data.update(self._req_meta())
        return request.make_json_response(data)

    @http.route('/hocba-hrm/api/recruitment/request/<int:req_id>', auth='user',
                type='http', methods=['GET'])
    def api_recruitment_request(self, req_id, **kw):
        if not self._can_access_recruitment():
            return self._forbidden()
        r = request.env['hb.recruitment.request'].sudo().browse(req_id)
        if not r.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if not self._dep_in_scope(r.department_id.id):
            return self._forbidden()
        return request.make_json_response(self._req_row(r, detail=True))

    @http.route('/hocba-hrm/api/recruitment/requests', auth='user',
                type='http', methods=['POST'], csrf=False)
    def api_recruitment_request_create(self, **kw):
        """Thêm phiếu yêu cầu (Trưởng phòng / Giáo vụ / HR)."""
        if not self._can_access_recruitment():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        payload = request.get_json_data()
        vals = self._req_vals(payload)
        if not (vals.get('job_title') or '').strip():
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Vui lòng nhập tên vị trí.'}, status=400)
        if not vals.get('department_id'):
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Vui lòng chọn phòng ban.'}, status=400)
        if not self._is_hr_user() and not self._dep_in_scope(vals.get('department_id')):
            return self._forbidden('Phiếu phải thuộc phòng ban bạn quản lý.')
        try:
            r = request.env['hb.recruitment.request'].sudo().create(vals)
            if r.job_id:
                self._sync_website_description(r.job_id)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._req_row(r, detail=True))

    @http.route('/hocba-hrm/api/recruitment/request/<int:req_id>', auth='user',
                type='http', methods=['POST'], csrf=False)
    def api_recruitment_request_update(self, req_id, **kw):
        if not self._can_access_recruitment():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        r = request.env['hb.recruitment.request'].sudo().browse(req_id)
        if not r.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if not self._dep_in_scope(r.department_id.id):
            return self._forbidden()
        # PRD FR-REC-003: Trưởng phòng / Giáo vụ chỉ được sửa phiếu khi đang Nháp.
        if self._is_line_manager() and r.state != 'draft':
            return self._forbidden('Chỉ được chỉnh sửa phiếu yêu cầu khi đang ở trạng thái Nháp.')
        vals = self._req_vals(request.get_json_data())
        if (not self._is_hr_user() and 'department_id' in vals
                and not self._dep_in_scope(vals['department_id'])):
            return self._forbidden('Phiếu phải thuộc phòng ban bạn quản lý.')
        try:
            if vals:
                r.write(vals)
            if r.job_id:
                self._sync_website_description(r.job_id)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._req_row(r, detail=True))

    @http.route('/hocba-hrm/api/recruitment/request/<int:req_id>/action',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_request_action(self, req_id, **kw):
        """Chuyển trạng thái phiếu (PRD FR-REC-004: approve/refuse/reset = HR Manager; close = HR User)."""
        if not self._can_access_recruitment():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        r = request.env['hb.recruitment.request'].sudo().browse(req_id)
        if not r.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if not self._dep_in_scope(r.department_id.id):
            return self._forbidden()
        payload = request.get_json_data() or {}
        action = payload.get('action')
        method = REQUEST_ACTIONS.get(action)
        if not method:
            return request.make_json_response({'error': 'bad_request'}, status=400)
        if action in REQUEST_HR_MANAGER_ACTIONS and not self._is_hr_manager():
            return self._forbidden(
                'Chỉ HR Manager / Admin mới được duyệt, từ chối hoặc mở lại nháp phiếu yêu cầu.')
        if action == 'close' and not self._is_hr_user():
            return self._forbidden(
                'Chỉ bộ phận Nhân sự (HR User / HR Manager) mới được đóng phiếu yêu cầu.')
        try:
            if action == 'refuse' and payload.get('refuseReason'):
                r.write({'refuse_reason': payload['refuseReason']})
            getattr(r, method)()
            if r.job_id:
                self._sync_website_description(r.job_id)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._req_row(r, detail=True))

    # ------------------------------------------------------------------
    # Mail mẫu tuyển dụng (mail.template, model hr.applicant) — tab "Mail mẫu".
    # Liệt kê / tạo / sửa template + gửi cho ứng viên được chọn.
    # ------------------------------------------------------------------

    def _tmpl_row(self, t, detail=False):
        data = {
            'id': t.id,
            'name': t.name or '',
            'subject': t.subject or '',
        }
        if detail:
            data['bodyHtml'] = t.body_html or ''
            data['emailTo'] = t.email_to or ''
        return data

    def _applicant_recipients(self):
        """Ứng viên có email để chọn làm người nhận.

        Giới hạn theo phạm vi phòng ban như tab Danh sách CV: trưởng phòng chỉ
        thấy (và chỉ gửi được cho) ứng viên phòng mình. Trước đây search không
        điều kiện nên payload lộ họ tên · email · vị trí · bước của TOÀN BỘ
        ứng viên.
        """
        domain = [('email_from', '!=', False)]
        scope = self._dept_scope_ids()
        if scope is not None:
            domain += ['|', ('department_id', 'in', scope),
                       ('job_id.department_id', 'in', scope)]
        apps = request.env['hr.applicant'].sudo().search(
            domain, order='date_received desc, id desc')
        return [{
            'id': a.id, 'name': a.partner_name or '(Chưa có tên)',
            'email': a.email_from or '', 'jobName': a.job_id.name or '',
            'stage': a.stage_id.name or '',
            'stageRef': self._stage_refs().get(a.stage_id.id, ''),
        } for a in apps]

    @http.route('/hocba-hrm/api/recruitment/mail-templates', auth='user',
                type='http', methods=['GET'])
    def api_recruitment_mail_templates(self, **kw):
        """Danh sách mail mẫu — chỉ HR User / HR Manager (PRD FR-REC-002)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS (HR User / HR Manager) mới xem và gửi mail mẫu.')
        env = request.env
        applicant_model = env.ref('hr_recruitment.model_hr_applicant')
        tmpls = env['mail.template'].sudo().search(
            [('model_id', '=', applicant_model.id)], order='name')
        return request.make_json_response({
            'canEdit': self._is_hr_user(),
            'canSend': self._is_hr_user(),
            'capabilities': self._capabilities(),
            'rows': [self._tmpl_row(t) for t in tmpls],
            'recipients': self._applicant_recipients(),
        })

    @http.route('/hocba-hrm/api/recruitment/mail-template/<int:tmpl_id>',
                auth='user', type='http', methods=['GET'])
    def api_recruitment_mail_template(self, tmpl_id, **kw):
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS (HR User / HR Manager) mới xem được mail mẫu.')
        t = request.env['mail.template'].sudo().browse(tmpl_id)
        if not t.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        return request.make_json_response(self._tmpl_row(t, detail=True))

    def _tmpl_vals(self, payload):
        vals = {}
        for key, field in (('name', 'name'), ('subject', 'subject'),
                           ('bodyHtml', 'body_html')):
            if key in payload:
                vals[field] = payload[key] if payload[key] not in (None,) else False
        return vals

    @http.route('/hocba-hrm/api/recruitment/mail-templates', auth='user',
                type='http', methods=['POST'], csrf=False)
    def api_recruitment_mail_template_create(self, **kw):
        """Tạo mail mẫu mới (model cố định hr.applicant) — chỉ HR toàn quyền."""
        if not self._is_hr():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        payload = request.get_json_data()
        vals = self._tmpl_vals(payload)
        if not (vals.get('name') or '').strip():
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Vui lòng nhập tên mẫu.'}, status=400)
        vals['model_id'] = request.env.ref('hr_recruitment.model_hr_applicant').id
        vals.setdefault('email_to', '{{ object.email_from or \'\' }}')
        try:
            t = request.env['mail.template'].sudo().create(vals)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._tmpl_row(t, detail=True))

    @http.route('/hocba-hrm/api/recruitment/mail-template/<int:tmpl_id>',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_mail_template_update(self, tmpl_id, **kw):
        if not self._is_hr():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        t = request.env['mail.template'].sudo().browse(tmpl_id)
        if not t.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        vals = self._tmpl_vals(request.get_json_data())
        try:
            if vals:
                t.write(vals)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._tmpl_row(t, detail=True))

    @http.route('/hocba-hrm/api/recruitment/mail-template/<int:tmpl_id>/delete',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_mail_template_delete(self, tmpl_id, **kw):
        """Xoá mail mẫu — chỉ HR toàn quyền (cấu hình email toàn hệ thống)."""
        if not self._is_hr():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        t = request.env['mail.template'].sudo().browse(tmpl_id)
        if not t.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        try:
            t.unlink()
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response({'ok': True})

    @http.route('/hocba-hrm/api/recruitment/mail-template/<int:tmpl_id>/send',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_mail_template_send(self, tmpl_id, **kw):
        """Gửi mail mẫu cho danh sách ứng viên được chọn — chỉ HR toàn quyền."""
        if not self._is_hr():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        t = request.env['mail.template'].sudo().browse(tmpl_id)
        if not t.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        payload = request.get_json_data() or {}
        ids = [int(i) for i in (payload.get('applicantIds') or [])]
        if not ids:
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Chưa chọn ứng viên nào.'}, status=400)
        # Nội dung đã chỉnh sửa ở màn xem trước (áp cho mọi người nhận trong lần gửi này).
        ovr_subject = payload.get('subject')
        ovr_body = payload.get('bodyHtml')
        Applicant = request.env['hr.applicant'].sudo()
        # PRD FR-REC-018: chặn gửi Thư mời nhận việc nếu Đề xuất Offer đang chờ duyệt hoặc bị trả lại
        if self._is_offer_mail_template(t):
            for aid in ids:
                a_chk = Applicant.browse(aid)
                if a_chk.exists():
                    reason = self._offer_mail_blocked_reason(t, a_chk)
                    if reason:
                        return request.make_json_response(
                            {'error': 'offer_order_not_approved', 'message': reason},
                            status=400)
        sent, skipped = 0, 0
        sent_ids = []
        for aid in ids:
            a = Applicant.browse(aid)
            if not a.exists() or not a.email_from:
                skipped += 1
                continue
            try:
                if ovr_subject is not None or ovr_body is not None:
                    ev = {}
                    if ovr_subject is not None:
                        ev['subject'] = ovr_subject
                    if ovr_body is not None:
                        ev['body_html'] = ovr_body
                else:
                    # Render subject/body bằng inline_template ({{ }}) rồi ghi đè khi gửi,
                    # tránh body_html (qweb) để nguyên placeholder.
                    r = self._render_tmpl(t, aid)
                    ev = {'subject': r['subject'], 'body_html': r['body_html']}
                t.send_mail(aid, force_send=False, email_values=ev)
                sent += 1
                sent_ids.append(aid)
            except (AccessError, ValidationError, UserError):
                skipped += 1
        self._apply_mail_stage_rule(t, Applicant.browse(sent_ids))
        return request.make_json_response({'sent': sent, 'skipped': skipped})

    @http.route('/hocba-hrm/api/recruitment/mail-template/<int:tmpl_id>/preview',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_mail_template_preview(self, tmpl_id, **kw):
        """Render mail mẫu để xem trước — chỉ HR User / HR Manager (PRD FR-REC-002)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS (HR User / HR Manager) mới xem trước được mail.')
        t = request.env['mail.template'].sudo().browse(tmpl_id)
        if not t.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        aid = (request.get_json_data() or {}).get('applicantId')
        if not aid:
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Thiếu ứng viên.'}, status=400)
        aid = int(aid)
        a = request.env['hr.applicant'].sudo().browse(aid)
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if not self._dep_in_scope(self._applicant_dep_id(a)):
            return self._forbidden()
        try:
            rendered = self._render_tmpl(t, aid)
        except Exception as ex:  # noqa: BLE001 - render lỗi cú pháp template
            return request.make_json_response(
                {'error': 'render_failed', 'message': str(ex)}, status=400)
        return request.make_json_response({
            'subject': rendered['subject'],
            'bodyHtml': rendered['body_html'],
            'emailTo': rendered['email_to'] or (a.email_from or ''),
            'warning': self._offer_mail_blocked_reason(t, a),
        })

    def _render_tmpl(self, t, aid):
        """Render subject/body/email_to của mail mẫu cho 1 ứng viên bằng inline_template
        engine (đúng cú pháp {{ }} mà template dùng — body_html mặc định là qweb nên
        không tự thay placeholder). Dùng chung cho xem trước & gửi."""
        def rend(src):
            return t._render_template(src, t.model, [aid],
                                      engine='inline_template').get(aid, '') if src else ''
        return {
            'subject': rend(t.subject),
            'body_html': rend(t.body_html),
            'email_to': rend(t.email_to),
        }

    @http.route('/hocba-hrm/api/recruitment/mail-logs', auth='user',
                type='http', methods=['GET'])
    def api_recruitment_mail_logs(self, **kw):
        """Lịch sử email đã gửi — chỉ HR User / HR Manager (PRD FR-REC-002)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS (HR User / HR Manager) mới xem được lịch sử mail.')
        env = request.env
        tz = self._user_tz()
        domain = [('model', '=', 'hr.applicant'),
                  ('message_type', 'in', ['email', 'email_outgoing'])]
        scope = self._dept_scope_ids()
        if scope is not None:
            in_scope = env['hr.applicant'].sudo().search(
                ['|', ('department_id', 'in', scope),
                 ('job_id.department_id', 'in', scope)])
            domain.append(('res_id', 'in', in_scope.ids))
        msgs = env['mail.message'].sudo().search(
            domain, order='date desc', limit=500)
        Applicant = env['hr.applicant'].sudo()
        rows = []
        for m in msgs:
            a = Applicant.browse(m.res_id).exists() if m.res_id else Applicant.browse()
            notifs = m.notification_ids
            statuses = set(notifs.mapped('notification_status')) if notifs else set()
            if statuses & {'exception', 'bounce'}:
                status = 'failed'
            elif statuses and statuses <= {'sent'}:
                status = 'sent'
            elif 'ready' in statuses:
                status = 'outgoing'
            else:
                status = 'sent'  # đã có message = đã xử lý gửi
            fail = ', '.join(filter(None, notifs.mapped('failure_reason')))[:200] if notifs else ''
            rows.append({
                'id': m.id,
                'applicantId': m.res_id or False,
                'applicant': (a.partner_name or a.display_name or '—') if a else '—',
                'email': a.email_from or '' if a else '',
                'subject': m.subject or '(không tiêu đề)',
                'date': pytz.utc.localize(m.date).astimezone(tz).isoformat() if m.date else None,
                'status': status,
                'failure': fail,
            })
        return request.make_json_response({'isRecruiter': self._is_hr(), 'rows': rows})

    # ------------------------------------------------------------------
    # Gửi mail qua Gmail (chuyển hướng tab) — bỏ phụ thuộc SMTP server.
    # FE mở Gmail compose điền sẵn nội dung (render từ mail mẫu của app), người dùng
    # gửi bằng Gmail của mình, rồi gọi /mail/log-sent để ghi lịch sử (tab Mail logs).
    # ------------------------------------------------------------------

    @http.route('/hocba-hrm/api/recruitment/mail/log-sent', auth='user',
                type='http', methods=['POST'], csrf=False)
    def api_recruitment_mail_log_sent(self, **kw):
        """Ghi lịch sử mail đã gửi (qua Gmail) — chỉ HR User / HR Manager (PRD FR-REC-002)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS (HR User / HR Manager) mới được gửi và ghi lịch sử mail.')
        logs = (request.get_json_data() or {}).get('logs') or []
        Applicant = request.env['hr.applicant'].sudo()
        Template = request.env['mail.template'].sudo()
        # PRD FR-REC-018: kiểm tra trước khi ghi nhận gửi Thư mời nhận việc qua Gmail
        for item in logs:
            aid = item.get('applicantId')
            tid = item.get('templateId')
            if aid and tid:
                a_chk = Applicant.browse(int(aid))
                t_chk = Template.browse(int(tid))
                if a_chk.exists() and t_chk.exists():
                    reason = self._offer_mail_blocked_reason(t_chk, a_chk)
                    if reason:
                        return request.make_json_response(
                            {'error': 'offer_order_not_approved', 'message': reason},
                            status=400)
        logged = 0
        by_tmpl = {}        # template_id -> ids ứng viên đã ghi nhận gửi
        for item in logs:
            aid = item.get('applicantId')
            if not aid:
                continue
            a = Applicant.browse(int(aid))
            if not a.exists():
                continue
            # Trưởng phòng chỉ ghi lịch sử cho ứng viên phòng mình (ghi chatter
            # lên hồ sơ ứng viên = thao tác ghi, phải cùng phạm vi với tab CV).
            if not self._dep_in_scope(self._applicant_dep_id(a)):
                continue
            subject = (item.get('subject') or 'Email tuyển dụng').strip() or 'Email tuyển dụng'
            a.message_post(
                subject=subject,
                body=Markup('<p>Đã gửi email <b>%s</b> tới %s (qua Gmail).</p>')
                     % (subject, a.email_from or '—'),
                message_type='email',
                subtype_xmlid='mail.mt_note',
            )
            logged += 1
            tmpl_id = item.get('templateId')
            if tmpl_id:
                by_tmpl.setdefault(int(tmpl_id), []).append(a.id)
        Template = request.env['mail.template'].sudo()
        for tmpl_id, app_ids in by_tmpl.items():
            self._apply_mail_stage_rule(
                Template.browse(tmpl_id).exists(), Applicant.browse(app_ids))
        return request.make_json_response({'logged': logged})

    # ------------------------------------------------------------------
    # Lịch rảnh phỏng vấn (hb.interview.slot) — tab "Danh sách PV".
    # HR/BP tạo slot rảnh theo tuần; SPA xem lịch theo ngày/giờ.
    # ------------------------------------------------------------------

    def _can_manage_slots(self):
        u = request.env.user
        return (self._is_hr()
                or self._is_dept_manager()
                or u.has_group('hr_recruitment.group_hr_recruitment_interviewer'))

    def _slot_in_scope(self, slot):
        """Slot này có nằm trong phạm vi thao tác của user không.

        HR: mọi slot. Trưởng phòng: slot thuộc phòng mình (department_id của
        slot tính theo phòng của người phỏng vấn). Ngoài ra ai cũng được dọn
        slot do CHÍNH MÌNH đứng tên — người khai lịch rảnh, kể cả nhóm
        Interviewer không quản phòng nào, phải tự xoá được lịch của mình.
        """
        if self._dept_scope_ids() is None:
            return True
        if slot.user_id.id == request.env.user.id:
            return True
        return self._dep_in_scope(slot.department_id.id)

    def _applicants_out_of_scope(self, applicants):
        """Các ứng viên nằm NGOÀI phạm vi phòng ban của user.

        Xếp / gỡ lịch là thao tác GHI lên hồ sơ ứng viên (ngày hẹn, giờ hẹn,
        người PV) và còn đẩy bước kanban, nên phải cùng một phạm vi với tab
        Danh sách CV — không phải cứ quản được slot là đụng được mọi hồ sơ.
        """
        return applicants.filtered(
            lambda a: not self._dep_in_scope(self._applicant_dep_id(a)))

    def _user_tz(self):
        return pytz.timezone(request.env.user.tz or 'Asia/Ho_Chi_Minh')

    def _local_to_utc(self, day, hour_float, tz):
        h = int(hour_float)
        m = int(round((hour_float - h) * 60))
        naive = datetime.combine(day, dt_time(h, m))
        return tz.localize(naive).astimezone(pytz.utc).replace(tzinfo=None)

    def _slot_row(self, s):
        # Dùng cùng _user_tz() (có fallback Asia/Ho_Chi_Minh) như lúc tạo slot,
        # tránh lệch giờ khi user chưa cấu hình timezone (context_timestamp khi đó để nguyên UTC).
        tz = self._user_tz()
        start_local = pytz.utc.localize(s.start_datetime).astimezone(tz)
        end_local = pytz.utc.localize(s.stop_datetime).astimezone(tz)
        return {
            'id': s.id,
            'date': start_local.strftime('%Y-%m-%d'),
            'startTime': start_local.strftime('%H:%M'),
            'endTime': end_local.strftime('%H:%M'),
            'interviewerId': s.user_id.id or False,
            'interviewer': s.user_id.name or '',
            'department': s.department_id.name or '',
            'state': s.state or 'available',
            # Nhiều ứng viên có thể cùng phỏng vấn trong 1 slot.
            'applicants': [{'id': a.id,
                            'name': a.partner_name or '',
                            'jobName': a.job_id.name or ''}
                           for a in s.applicant_ids],
            'notes': s.notes or '',
        }

    @http.route('/hocba-hrm/api/recruitment/interview-slots', auth='user',
                type='http', methods=['GET'])
    def api_recruitment_slots(self, **kw):
        """Lịch rảnh PV trong khoảng [from, to] (mặc định 7 ngày từ hôm nay)."""
        if not self._can_access_recruitment() and not self._can_manage_slots():
            return self._forbidden('Bạn không có quyền xem lịch phỏng vấn.')
        env = request.env
        tz = self._user_tz()
        today = fields.Date.context_today(env.user)
        from_d = fields.Date.from_string(kw.get('from')) if kw.get('from') else today
        to_d = fields.Date.from_string(kw.get('to')) if kw.get('to') else from_d
        start_utc = self._local_to_utc(from_d, 0.0, tz)
        end_utc = tz.localize(datetime.combine(to_d, dt_time(23, 59, 59))).astimezone(pytz.utc).replace(tzinfo=None)
        # Payload này kèm HỌ TÊN ứng viên + danh bạ nhân viên nên phải cắt theo
        # phạm vi như tab Danh sách CV: HR thấy tất, trưởng phòng thấy phòng
        # mình, ai cũng thấy lịch do chính mình đứng tên (người khai lịch rảnh
        # phải xem lại được lịch của họ). User thường ⇒ scope rỗng ⇒ không thấy gì.
        scope = self._dept_scope_ids()
        domain = [('start_datetime', '>=', start_utc),
                  ('start_datetime', '<=', end_utc)]
        emp_domain = [('user_id', '!=', False)]
        if scope is not None:
            mine = ['|', ('department_id', 'in', scope),
                    ('user_id', '=', env.user.id)]
            domain += mine
            emp_domain += mine
        slots = env['hb.interview.slot'].sudo().search(domain, order='start_datetime')
        # Danh sách người phỏng vấn (nhân viên có tài khoản) để chọn khi tạo slot
        emps = env['hr.employee'].sudo().search(emp_domain, order='name')
        interviewers = [{'id': e.user_id.id, 'name': e.name} for e in emps]
        return request.make_json_response({
            'canManage': self._can_manage_slots(),
            'canBook': self._is_hr_user(),
            'capabilities': self._capabilities(),
            'meId': env.user.id,
            'meName': env.user.name,
            'interviewers': interviewers,
            'rows': [self._slot_row(s) for s in slots],
            # Người khai slot là trưởng bộ phận — KHÔNG có quyền vào màn cấu
            # hình, nên khung giờ phải đi kèm ngay ở payload này.
            'hourOptions': self._slot_hours_payload()['options'],
        })

    @http.route('/hocba-hrm/api/recruitment/interview-slots', auth='user',
                type='http', methods=['POST'], csrf=False)
    def api_recruitment_slots_create(self, **kw):
        """Tạo nhiều slot rảnh PV (theo tuần). body: {userId, slots:[{date,startHour,endHour}]}."""
        if not self._can_manage_slots():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        payload = request.get_json_data() or {}
        lines = payload.get('slots') or []
        if not lines:
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Chưa có slot nào để tạo.'}, status=400)
        tz = self._user_tz()
        user_id = int(payload.get('userId') or request.env.user.id)
        Slot = request.env['hb.interview.slot'].sudo()
        created = []
        try:
            open_h, close_h, _step = Slot._hb_slot_hour_config()
            for ln in lines:
                day = fields.Date.from_string(ln['date'])
                sh = float(ln['startHour'])
                eh = float(ln['endHour'])
                if eh <= sh:
                    raise UserError('Giờ kết thúc phải sau giờ bắt đầu.')
                # Khung giờ là cấu hình của trung tâm — chặn ở API chứ không chỉ
                # ở dropdown, vì endpoint này nhận float tự do.
                if sh < open_h or eh > close_h:
                    raise UserError(
                        'Khung giờ phỏng vấn của trung tâm là %s–%s. Slot %s–%s '
                        'nằm ngoài khung. Cần khai ngoài giờ thì Admin nới khung '
                        'ở màn Cấu hình tuyển dụng → tab Khung giờ phỏng vấn.'
                        % (_hour_label(open_h), _hour_label(close_h),
                           _hour_label(sh), _hour_label(eh)))
                rec = Slot.create({
                    'start_datetime': self._local_to_utc(day, sh, tz),
                    'stop_datetime': self._local_to_utc(day, eh, tz),
                    'user_id': user_id,
                })
                created.append(rec)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response({'created': len(created)})

    @http.route('/hocba-hrm/api/recruitment/interview-slot/<int:slot_id>/delete',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_slot_delete(self, slot_id, **kw):
        if not self._can_manage_slots():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        s = request.env['hb.interview.slot'].sudo().browse(slot_id)
        if not s.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if not self._slot_in_scope(s):
            return self._forbidden('Slot này không thuộc phòng ban bạn quản lý.')
        if self._applicants_out_of_scope(s.applicant_ids):
            return self._forbidden(
                'Slot đang có ứng viên ngoài phòng ban bạn quản lý — xoá slot '
                'sẽ huỷ lịch của họ. Hãy nhờ HR xử lý.')
        try:
            s.unlink()
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response({'ok': True})

    @http.route('/hocba-hrm/api/recruitment/interview-slot/<int:slot_id>/book',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_slot_book(self, slot_id, **kw):
        """Đặt ứng viên vào slot lịch rảnh — chỉ HR User / HR Manager (PRD FR-REC-002)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS (HR User / HR Manager) mới được đặt lịch phỏng vấn cho ứng viên.')
        s = request.env['hb.interview.slot'].sudo().browse(slot_id)
        if not s.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        aid = (request.get_json_data() or {}).get('applicantId')
        if not aid:
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Chưa chọn ứng viên.'}, status=400)
        a = request.env['hr.applicant'].sudo().browse(int(aid))
        if not a.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        if a in s.applicant_ids:
            return request.make_json_response(
                {'error': 'rejected',
                 'message': 'Ứng viên này đã có trong slot.'}, status=400)
        try:
            start_local = pytz.utc.localize(s.start_datetime).astimezone(self._user_tz())
            s.write({'applicant_ids': [(4, a.id)]})
            a.write({
                'interview_date': start_local.date(),
                'interview_time': start_local.strftime('%H:%M'),
                'interviewer_name': s.user_id.name or a.interviewer_name,
            })
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._slot_row(s))

    @http.route('/hocba-hrm/api/recruitment/interview-slot/<int:slot_id>/unbook',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_slot_unbook(self, slot_id, **kw):
        """Hủy đặt slot — chỉ HR User / HR Manager (PRD FR-REC-002)."""
        if not self._is_hr_user():
            return self._forbidden('Chỉ bộ phận HCNS (HR User / HR Manager) mới được hủy đặt lịch phỏng vấn.')
        s = request.env['hb.interview.slot'].sudo().browse(slot_id)
        if not s.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        aid = (request.get_json_data() or {}).get('applicantId')
        # Gỡ 1 người thì kiểm đúng người đó; gỡ hết thì phải trong phạm vi TẤT
        # CẢ — không được mượn nút "gỡ hết" để huỷ lịch của phòng khác.
        targets = (request.env['hr.applicant'].sudo().browse(int(aid)).exists()
                   if aid else s.applicant_ids)
        if self._applicants_out_of_scope(targets):
            return self._forbidden(
                'Slot đang có ứng viên ngoài phòng ban bạn quản lý.')
        try:
            s.write({'applicant_ids': [(3, int(aid))] if aid else [(5, 0, 0)]})
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._slot_row(s))

    # ------------------------------------------------------------------
    # Cấu hình tuyển dụng (admin/HR) — tab "Cấu hình" của SPA.
    # Spec: docs/superpowers/specs/2026-07-23-recruitment-config-design.md
    # Stages CRUD + kéo-thả thứ tự + SLA; chế độ tự đóng tuyển (auto_close_mode).
    # ------------------------------------------------------------------

    STAGE_CONFIG_FIELDS = {
        'name': ('name', 'str'),
        'supportPerson': ('support_person', 'str'),
        'requirements': ('requirements', 'str'),
        'successCriteria': ('success_criteria', 'str'),
        'slaDays': ('sla_days', 'num'),
        'hiredStage': ('hired_stage', 'bool'),
        'active': ('active', 'bool'),
    }

    AUTO_CLOSE_LABELS = {
        'full': 'Ngừng đăng tuyển + đóng phiếu yêu cầu (mặc định)',
        'stop': 'Chỉ ngừng đăng tuyển (giữ phiếu đang tuyển)',
        'warn': 'Chỉ cảnh báo trên chatter, không đổi trạng thái',
        'off': 'Tắt — không làm gì khi tuyển đủ chỉ tiêu',
    }
    OVERDUE_NOTIFY_LABELS = {
        'both': 'HR tuyển dụng + Trưởng phòng của vị trí (mặc định)',
        'hr_only': 'Chỉ HR tuyển dụng',
        'manager_only': 'Chỉ Trưởng phòng của vị trí',
        'off': 'Tắt — không gửi thông báo quá hạn cho ai',
    }
    CV_ROUTING_LABELS = {
        'hr_first': 'Lọc sơ tuyển 2 cấp độ',
        'direct_to_manager': 'Lọc sơ tuyển 1 cấp độ',
    }
    OFFER_ORDER_APPROVAL_LABELS = {
        'over_budget_only': 'Được duyệt trong mức lương được cho phép, nếu vượt quá sẽ cần Quản lý duyệt',
        'always': 'Mọi đề xuất Offer đều bắt buộc Quản lý duyệt',
    }

    def _stage_config_row(self, s, applicant_counts=None, active_counts=None):
        count = (applicant_counts or {}).get(s.id)
        if count is None:
            count = request.env['hr.applicant'].sudo().with_context(
                active_test=False).search_count([('stage_id', '=', s.id)])
        active_count = (active_counts or {}).get(s.id)
        if active_count is None:
            active_count = request.env['hr.applicant'].sudo().search_count(
                [('stage_id', '=', s.id)])
        return {
            'id': s.id,
            'name': s.name or '',
            'sequence': s.sequence,
            'active': bool(s.active),
            'hiredStage': bool(s.hired_stage),
            'slaDays': s.sla_days or 0,
            'supportPerson': s.support_person or '',
            'requirements': s.requirements or '',
            'successCriteria': s.success_criteria or '',
            'applicantCount': count,
            'activeApplicantCount': active_count,
        }

    def _stage_config_vals(self, payload):
        vals = {}
        for key, (field, typ) in self.STAGE_CONFIG_FIELDS.items():
            if key in payload:
                vals[field] = _conv(typ, payload[key])
        return vals

    @http.route('/hocba-hrm/api/recruitment/config', auth='user',
                type='http', methods=['GET'])
    def api_recruitment_config(self, **kw):
        """Toàn bộ cấu hình tuyển dụng — CHỈ Admin hệ thống."""
        if not self._can_config():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        env = request.env
        stages = env['hr.recruitment.stage'].sudo().with_context(
            active_test=False).search([], order='sequence, id')
        counts = dict(env['hr.applicant'].sudo().with_context(
            active_test=False)._read_group(
            [('stage_id', 'in', stages.ids)], ['stage_id'], ['__count']))
        counts = {s.id: c for s, c in counts.items()}
        active_counts = {s.id: c for s, c in env['hr.applicant'].sudo()._read_group(
            [('stage_id', 'in', stages.ids)], ['stage_id'], ['__count'])}
        Applicant = env['hr.applicant']
        return request.make_json_response({
            'isAdmin': self._is_admin(),   # HR Manager cũng vào được (spec v1.2)
            'canConfig': True,
            'autoCloseMode': Applicant._hb_auto_close_mode(),
            'autoCloseLabels': self.AUTO_CLOSE_LABELS,
            'overdueNotifyMode': Applicant._hb_overdue_notify_mode(),
            'overdueNotifyLabels': self.OVERDUE_NOTIFY_LABELS,
            'cvRoutingMode': Applicant._hb_cv_routing_mode(),
            'cvRoutingLabels': self.CV_ROUTING_LABELS,
            'offerOrderApprovalMode': Applicant._hb_offer_order_approval_mode(),
            'offerOrderApprovalLabels': self.OFFER_ORDER_APPROVAL_LABELS,
            'allowHrProxy': Applicant._hb_allow_hr_proxy(),
            'stages': [self._stage_config_row(s, counts, active_counts)
                       for s in stages],
            'slotHours': self._slot_hours_payload(),
        })

    def _slot_hours_payload(self):
        """Khung giờ khai lịch rảnh PV — dùng chung cho màn cấu hình và form khai."""
        Slot = request.env['hb.interview.slot'].sudo()
        open_h, close_h, step = Slot._hb_slot_hour_config()
        return {
            'open': open_h,
            'close': close_h,
            'stepMinutes': step,
            'stepChoices': list(SLOT_STEPS_ALLOWED),
            'options': [[v, lbl] for v, lbl in Slot._hb_hour_slots()],
        }

    @http.route('/hocba-hrm/api/recruitment/config/slot-hours', auth='user',
                type='http', methods=['POST'], csrf=False)
    def api_recruitment_config_slot_hours(self, **kw):
        """Lưu khung giờ phỏng vấn — Admin / HR Manager."""
        if not self._can_config():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        payload = request.get_json_data() or {}
        try:
            open_h = float(payload.get('open'))
            close_h = float(payload.get('close'))
            step = int(payload.get('stepMinutes'))
        except (TypeError, ValueError):
            return request.make_json_response(
                {'error': 'invalid', 'message': 'Giá trị khung giờ không hợp lệ.'},
                status=400)
        if step not in SLOT_STEPS_ALLOWED:
            return request.make_json_response(
                {'error': 'invalid',
                 'message': 'Bước nhảy chỉ nhận %s phút.'
                            % ', '.join(str(s) for s in SLOT_STEPS_ALLOWED)},
                status=400)
        if not (0 <= open_h < close_h <= 24):
            return request.make_json_response(
                {'error': 'invalid',
                 'message': 'Giờ mở phải nhỏ hơn giờ đóng và nằm trong 0–24.'},
                status=400)
        # Khung hẹp hơn một bước nhảy ⇒ dropdown chỉ có đúng mốc mở, không khai
        # nổi slot nào (giờ kết thúc luôn phải sau giờ bắt đầu).
        if (close_h - open_h) < (step / 60.0):
            return request.make_json_response(
                {'error': 'invalid',
                 'message': 'Khung giờ %s–%s hẹp hơn một bước nhảy %s phút nên '
                            'không khai được slot nào.'
                            % (_hour_label(open_h), _hour_label(close_h), step)},
                status=400)
        ICP = request.env['ir.config_parameter'].sudo()
        ICP.set_param(P_SLOT_OPEN, str(open_h))
        ICP.set_param(P_SLOT_CLOSE, str(close_h))
        ICP.set_param(P_SLOT_STEP, str(step))
        return request.make_json_response(self._slot_hours_payload())

    @http.route('/hocba-hrm/api/recruitment/config/stages', auth='user',
                type='http', methods=['POST'], csrf=False)
    def api_recruitment_config_stage_create(self, **kw):
        """Thêm bước quy trình (vào cuối) — chỉ Admin."""
        if not self._can_config():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        vals = self._stage_config_vals(request.get_json_data() or {})
        if not (vals.get('name') or '').strip():
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Vui lòng nhập tên bước.'},
                status=400)
        Stage = request.env['hr.recruitment.stage'].sudo()
        last = Stage.search([], order='sequence desc, id desc', limit=1)
        vals.setdefault('sequence', (last.sequence or 0) + 10)
        try:
            s = Stage.create(vals)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._stage_config_row(s))

    @http.route('/hocba-hrm/api/recruitment/config/stage/<int:stage_id>',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_config_stage_update(self, stage_id, **kw):
        if not self._can_config():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        s = request.env['hr.recruitment.stage'].sudo().browse(stage_id)
        if not s.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        vals = self._stage_config_vals(request.get_json_data() or {})
        if 'name' in vals and not (vals['name'] or '').strip():
            return request.make_json_response(
                {'error': 'bad_request', 'message': 'Tên bước không được rỗng.'},
                status=400)
        try:
            if vals:
                s.write(vals)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response(self._stage_config_row(s))

    @http.route('/hocba-hrm/api/recruitment/config/stage/<int:stage_id>/delete',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_config_stage_delete(self, stage_id, **kw):
        """Xoá bước — guard ondelete (còn ứng viên / bước cuối cùng) trả 400. Chỉ Admin."""
        if not self._can_config():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        s = request.env['hr.recruitment.stage'].sudo().browse(stage_id)
        if not s.exists():
            return request.make_json_response({'error': 'not_found'}, status=404)
        try:
            s.unlink()
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response({'ok': True})

    @http.route('/hocba-hrm/api/recruitment/config/stages/reorder',
                auth='user', type='http', methods=['POST'], csrf=False)
    def api_recruitment_config_stage_reorder(self, **kw):
        """Kéo-thả đổi thứ tự: body {ids: [id theo thứ tự mới]}. Chỉ Admin."""
        if not self._can_config():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        ids = (request.get_json_data() or {}).get('ids') or []
        if not ids:
            return request.make_json_response({'error': 'bad_request'}, status=400)
        try:
            request.env['hr.recruitment.stage'].sudo().action_reorder(ids)
        except (AccessError, ValidationError, UserError) as ex:
            request.env.cr.rollback()
            return request.make_json_response(
                {'error': 'rejected', 'message': str(ex)}, status=400)
        return request.make_json_response({'ok': True})

    @http.route('/hocba-hrm/api/recruitment/config/settings', auth='user',
                type='http', methods=['POST'], csrf=False)
    def api_recruitment_config_settings(self, **kw):
        """Lưu cấu hình chung — chỉ Admin. Nhận rời từng khoá:
        {autoCloseMode: full|stop|warn|off}
        {overdueNotifyMode: both|hr_only|manager_only|off}
        """
        if not self._can_config():
            return request.make_json_response({'error': 'forbidden'}, status=403)
        payload = request.get_json_data() or {}
        Param = request.env['ir.config_parameter'].sudo()
        for key, labels, param in (
                ('autoCloseMode', self.AUTO_CLOSE_LABELS,
                 'hocba_recruitments.auto_close_mode'),
                ('overdueNotifyMode', self.OVERDUE_NOTIFY_LABELS,
                 'hocba_recruitments.overdue_notify_mode'),
                ('cvRoutingMode', self.CV_ROUTING_LABELS,
                 'hocba_recruitments.cv_routing_mode'),
                ('offerOrderApprovalMode', self.OFFER_ORDER_APPROVAL_LABELS,
                 'hocba_recruitments.offer_order_approval_mode')):
            mode = payload.get(key)
            if mode is None:
                continue
            if mode not in labels:
                return request.make_json_response(
                    {'error': 'bad_request', 'message': 'Chế độ không hợp lệ.'},
                    status=400)
            Param.set_param(param, mode)
        if 'allowHrProxy' in payload:
            Param.set_param(
                'hocba_recruitments.allow_hr_proxy',
                '1' if payload.get('allowHrProxy') else '0')
        Applicant = request.env['hr.applicant']
        return request.make_json_response(
            {'ok': True,
             'autoCloseMode': Applicant._hb_auto_close_mode(),
             'overdueNotifyMode': Applicant._hb_overdue_notify_mode(),
             'cvRoutingMode': Applicant._hb_cv_routing_mode(),
             'offerOrderApprovalMode': Applicant._hb_offer_order_approval_mode(),
             'allowHrProxy': Applicant._hb_allow_hr_proxy()})
