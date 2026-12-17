"""19.0.3.0.0 — Migration Phase 1 Recruitment v3.0 (idempotent).

Các việc cần làm trên DB đã cài trước bản 19.0.3.0.0 (vì XML có noupdate="1"):
1. Đảm bảo stage `hb_stage_probation` ("Đang thử việc", sequence=95, sla_days=0)
   tồn tại cùng ir.model.data xmlid để tách khỏi `hb_stage_onboarding` (sla_days=2).
2. Backfill `partner_phone_norm` & `email_norm` cho mọi hồ sơ ứng viên cũ bằng SQL.
3. Chuyển các ứng viên đang nằm ở `hb_stage_onboarding` đã có hồ sơ nhân viên
   `x_employment_status = 'probation'` và ở bước đó > 2 ngày sang `hb_stage_probation`
   (chấm dứt báo động giả SLA).
4. Đảm bảo mẫu mail `email_template_job_offer_teaching` tồn tại trên DB cũ.
"""
import logging

from odoo import SUPERUSER_ID, api

_logger = logging.getLogger(__name__)


def migrate(cr, version):
    if not version:
        return
    env = api.Environment(cr, SUPERUSER_ID, {})

    # 1. Tạo stage hb_stage_probation nếu DB cũ chưa có
    st_prob = env.ref('hocba_recruitments.hb_stage_probation', raise_if_not_found=False)
    if not st_prob:
        st_prob = env['hr.recruitment.stage'].sudo().create({
            'name': 'Đang thử việc',
            'sequence': 95,
            'sla_days': 0,
            'hired_stage': False,
            'support_person': 'TBP / HR',
            'requirements': (
                'Nhân sự mới đã hoàn tất hội nhập 1-2 ngày đầu, đang trong giai đoạn '
                'thử việc theo 2 cổng đánh giá bên phân hệ Nhân sự.'
            ),
            'success_criteria': (
                'Hoàn thành đánh giá thử việc và chuyển trạng thái Chính thức trên '
                'hồ sơ nhân viên.'
            ),
        })
        env['ir.model.data'].sudo().create({
            'module': 'hocba_recruitments',
            'name': 'hb_stage_probation',
            'model': 'hr.recruitment.stage',
            'res_id': st_prob.id,
            'noupdate': True,
        })
        _logger.info('hocba_recruitments 3.0.0: đã tạo stage hb_stage_probation (id=%s).', st_prob.id)

    # 2. Backfill partner_phone_norm & email_norm (idempotent SQL)
    cr.execute("""
        UPDATE hr_applicant
           SET partner_phone_norm = CASE
                   WHEN regexp_replace(COALESCE(partner_phone, ''), '[^0-9]', '', 'g') = '' THEN NULL
                   WHEN regexp_replace(COALESCE(partner_phone, ''), '[^0-9]', '', 'g') ~ '^84[0-9]{8,}$'
                        THEN '0' || substring(regexp_replace(COALESCE(partner_phone, ''), '[^0-9]', '', 'g') FROM 3)
                   ELSE regexp_replace(COALESCE(partner_phone, ''), '[^0-9]', '', 'g')
               END
         WHERE partner_phone IS NOT NULL
           AND (partner_phone_norm IS NULL OR partner_phone_norm = '')
    """)
    cr.execute("""
        UPDATE hr_applicant
           SET email_norm = lower(trim(email_from))
         WHERE email_from IS NOT NULL
           AND trim(email_from) != ''
           AND (email_norm IS NULL OR email_norm = '')
    """)

    # 3. Chuyển các ứng viên đang thử việc > 2 ngày từ Onboarding → Đang thử việc
    st_onb = env.ref('hocba_recruitments.hb_stage_onboarding', raise_if_not_found=False)
    if st_onb and st_prob:
        cr.execute("""
            UPDATE hr_applicant a
               SET stage_id = %s,
                   probation_result = COALESCE(a.probation_result, 'in_progress')
              FROM hr_employee e
             WHERE a.employee_id = e.id
               AND a.stage_id = %s
               AND e.x_employment_status = 'probation'
               AND COALESCE(a.date_last_stage_update, a.create_date) < NOW() - INTERVAL '2 days'
        """, (st_prob.id, st_onb.id))
        if cr.rowcount:
            _logger.info('hocba_recruitments 3.0.0: đã chuyển %d ứng viên sang Đang thử việc.', cr.rowcount)

    # 4. Seed mẫu mail Offer Khối Giảng dạy nếu DB cũ chưa có
    tmpl = env.ref('hocba_recruitments.email_template_job_offer_teaching', raise_if_not_found=False)
    if not tmpl:
        app_model = env.ref('hr_recruitment.model_hr_applicant', raise_if_not_found=False)
        if app_model:
            tmpl = env['mail.template'].sudo().create({
                'name': 'Thư mời nhận việc (Khối Giảng dạy) - Học Bá',
                'model_id': app_model.id,
                'subject': "[HỌC BÁ EDUCATION] - THƯ MỜI HỢP TÁC / NHẬN VIỆC VỊ TRÍ {{ object.offer_order_job_title or (object.job_id.name if object.job_id else '') }}",
                'email_to': "{{ object.email_from or '' }}",
                'body_html': (
                    "<div style='font-family: Arial, sans-serif; font-size: 14px; line-height: 1.8; color: #333333;'>"
                    "<p>Thân gửi Thầy/Cô <strong>{{ object.partner_name or '' }}</strong>,</p>"
                    "<p><strong>Chúc mừng Thầy/Cô đã vượt qua vòng phỏng vấn và dạy thử tại Học Bá Education!</strong></p>"
                    "<p>Học Bá trân trọng mời Thầy/Cô đồng hành giảng dạy ở vị trí "
                    "<strong>{{ object.offer_order_job_title or (object.job_id.name if object.job_id else '') }}</strong>.</p>"
                    "<ul>"
                    "<li><strong>Ngày dự kiến nhận việc / nhận lớp:</strong> {{ object.start_date.strftime('%d/%m/%Y') if object.start_date else 'ngày .../.../...' }}</li>"
                    "<li><strong>Chế độ thù lao &amp; cơ cấu dạy:</strong> {{ object.offer_content or object.offer_order_salary_detail or 'Theo khung đơn giá từng cấp khóa học đã trao đổi' }}</li>"
                    "</ul>"
                    "<p>Vui lòng phản hồi email này để xác nhận lịch nhận việc và nhận phân công lớp giảng dạy.</p>"
                    "<p>Trân trọng,<br/><strong>Bộ phận Tuyển Dụng Tiếng Trung Học Bá</strong></p>"
                    "</div>"
                ),
            })
            env['ir.model.data'].sudo().create({
                'module': 'hocba_recruitments',
                'name': 'email_template_job_offer_teaching',
                'model': 'mail.template',
                'res_id': tmpl.id,
                'noupdate': True,
            })
            _logger.info('hocba_recruitments 3.0.0: đã tạo mẫu mail Offer Giảng dạy (id=%s).', tmpl.id)
