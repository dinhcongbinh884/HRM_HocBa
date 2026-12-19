from markupsafe import Markup
from odoo import models


class HrEmployeeRecruitmentStage(models.Model):
    """Nối kết quả thử việc bên Nhân sự về lại bước tuyển dụng (PRD FR-REC-020, FR-REC-021).

    - Lên Chính thức (`official`): đẩy ứng viên từ Onboarding hoặc Đang thử việc
      sang Bàn giao nhân sự (`hb_stage_hired`, trừ chỉ tiêu & tự đóng phiếu).
    - Rớt thử việc / nghỉ sớm (`probation` → `exiting`/`resigned` hoặc archive):
      ghi `probation_result = 'failed'`, loại khỏi số "Đang thử việc" và bắn
      chuông báo HR User, HR Manager và Trưởng phòng để kịp tuyển bù.
    """
    _inherit = 'hr.employee'

    def write(self, vals):
        was_probation = self.filtered(lambda e: e.x_employment_status == 'probation')
        res = super().write(vals)
        if vals.get('x_employment_status') == 'official':
            self._hb_advance_applicant_to_handover()
        if was_probation and (
            vals.get('x_employment_status') in ('exiting', 'resigned')
            or vals.get('active') is False
        ):
            was_probation._hb_mark_applicant_probation_failed()
        return res

    def _hb_advance_applicant_to_handover(self):
        """Onboarding / Đang thử việc → Bàn giao nhân sự cho ứng viên gắn với các NV này."""
        apps = self.env['hr.applicant'].sudo().with_context(
            active_test=False).search([('employee_id', 'in', self.ids)])
        if apps:
            apps.write({'probation_result': 'passed'})
            apps._hb_advance_stage(
                ['hb_stage_onboarding', 'hb_stage_probation'], 'hb_stage_hired',
                'Do nhân viên đã hoàn thành thử việc và lên Chính thức.')

    def _hb_mark_applicant_probation_failed(self):
        """Chiều ngược khi NV rớt thử việc / nghỉ sớm (PRD FR-REC-021)."""
        apps = self.env['hr.applicant'].sudo().with_context(
            active_test=False).search([
                ('employee_id', 'in', self.ids),
                ('stage_id.hired_stage', '=', False),
            ])
        if not apps:
            return
        Notification = self.env['hb.notification'].sudo()
        for app in apps:
            if app.probation_result == 'failed':
                continue
            app.write({'probation_result': 'failed'})
            app.message_post(body=Markup(
                '<p>⚠ Nhân viên <b>%s</b> nghỉ việc / không đạt thử việc '
                'bên phân hệ Nhân sự — đã đánh dấu rớt thử việc để theo dõi tuyển bù.</p>'
            ) % (app.employee_id.name or app.partner_name or ''))
            recipients = app._hb_probation_fail_recipients()
            if recipients:
                Notification._notify(
                    recipients,
                    category='recruitment', kind='probation_failed',
                    level='danger', title='Nhân sự mới nghỉ / rớt thử việc',
                    body='%s · %s · phiếu vẫn đang mở — bấm Bật đăng tuyển nếu cần tuyển bù' % (
                        app.partner_name or app.display_name,
                        app.job_id.name or 'Chưa rõ vị trí'),
                    target_view='recruitment', target_tab='requests',
                    target_ref=app.hb_request_id.id or app.id,
                    dedup_key='rec_prob_fail_%s' % app.id)
