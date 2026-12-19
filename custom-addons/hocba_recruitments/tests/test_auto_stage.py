"""Tự chuyển bước theo hành động của HR (khâu phỏng vấn).

- Đặt Ngày hẹn PV      : Lên lịch phỏng vấn → Hẹn & mời phỏng vấn
- Gửi thư mời PV       : Hẹn & mời phỏng vấn → Phỏng vấn (test ở tầng model)
- Xếp slot phỏng vấn   : Hẹn & mời phỏng vấn → Phỏng vấn
- Qua giờ PV (CRON-002): Phỏng vấn → Kết quả phỏng vấn
- Điền Kết quả PV      : Phỏng vấn → Kết quả phỏng vấn (Pass/Fail/Tiềm năng như
  nhau; KHÔNG tự nhảy tiếp sang Gửi Offer — offer là quyết định của HR)

Bám xmlid bước, không bám tên — admin đổi tên bước trên màn Cấu hình là chuyện
bình thường.
"""
from datetime import timedelta

from odoo import fields
from odoo.exceptions import ValidationError
from odoo.tests import TransactionCase, tagged


@tagged('post_install', '-at_install')
class TestAutoStage(TransactionCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        ref = cls.env.ref
        cls.st_screen = ref('hocba_recruitments.hb_stage_screening')
        cls.st_sched = ref('hocba_recruitments.hb_stage_schedule')
        cls.st_invite = ref('hocba_recruitments.hb_stage_invite')
        cls.st_interview = ref('hocba_recruitments.hb_stage_interview')
        cls.st_result = ref('hocba_recruitments.hb_stage_result')
        cls.st_offer = ref('hocba_recruitments.hb_stage_offer')
        cls.job = cls.env['hr.job'].create(
            {'name': 'Vị trí Test AutoStage', 'no_of_recruitment': 3})

    def _make_ref_stage(self, xmlid, **vals):
        """Bước mới kèm xmlid module hocba_recruitments — để _hb_stage() tra được."""
        st = self.env['hr.recruitment.stage'].create(
            dict({'name': xmlid, 'sequence': 900}, **vals))
        self.env['ir.model.data'].create({
            'module': 'hocba_recruitments', 'name': xmlid,
            'model': 'hr.recruitment.stage', 'res_id': st.id})
        return st

    def _applicant(self, stage, name='UV auto stage'):
        return self.env['hr.applicant'].create({
            'partner_name': name, 'job_id': self.job.id, 'stage_id': stage.id,
        })

    # ── Đặt Ngày hẹn PV ──────────────────────────────────────────────────────

    def test_01_set_interview_date_moves_schedule_to_invite(self):
        a = self._applicant(self.st_sched)
        a.write({'interview_date': '2026-08-20'})
        self.assertEqual(a.stage_id, self.st_invite)

    def test_02_set_interview_date_does_not_pull_back(self):
        """Ứng viên đã đi xa hơn thì đặt lại ngày PV không kéo lùi bước."""
        a = self._applicant(self.st_interview)
        a.write({'interview_date': '2026-08-21'})
        self.assertEqual(a.stage_id, self.st_interview)

    def test_03_other_stage_untouched(self):
        a = self._applicant(self.st_screen)
        a.write({'interview_date': '2026-08-22'})
        self.assertEqual(a.stage_id, self.st_screen,
                         'Chỉ bước "Lên lịch phỏng vấn" mới tự nhảy')

    def test_04_clearing_date_does_not_move(self):
        a = self._applicant(self.st_sched)
        a.write({'interview_date': False})
        self.assertEqual(a.stage_id, self.st_sched,
                         'Xoá trắng ngày không phải là "đã lên lịch"')

    def test_05_posts_chatter_note(self):
        a = self._applicant(self.st_sched)
        before = len(a.message_ids)
        a.write({'interview_date': '2026-08-23'})
        self.assertGreater(len(a.message_ids), before,
                           'Máy đổi bước thì phải để lại vết trên chatter')

    # ── Pass lọc CV ──────────────────────────────────────────────────────────

    def test_10_pass_cv_moves_screening_to_schedule(self):
        a = self._applicant(self.st_screen)
        a.write({'cv_filter_result': 'pass'})
        self.assertEqual(a.stage_id, self.st_sched)

    def test_11_fail_or_potential_cv_stays(self):
        for val in ('fail', 'potential', 'contact_later'):
            a = self._applicant(self.st_screen, 'UV cv %s' % val)
            a.write({'cv_filter_result': val})
            self.assertEqual(a.stage_id, self.st_screen,
                             'Chỉ Pass mới tự đi tiếp, %s thì HR tự quyết' % val)

    # ── Điền kết quả phỏng vấn ───────────────────────────────────────────────

    def test_12_any_result_moves_interview_to_result(self):
        """Pass / Fail / Tiềm năng đều là "đã phỏng vấn xong" ⇒ cùng về bước
        Kết quả phỏng vấn."""
        for val in ('pass', 'fail', 'potential'):
            a = self._applicant(self.st_interview, 'UV pv %s' % val)
            a.write({'interview_result': val})
            self.assertEqual(a.stage_id, self.st_result,
                             'Kết quả "%s" phải đẩy sang Kết quả phỏng vấn' % val)

    def test_13_pass_does_not_auto_jump_to_offer(self):
        """Pass KHÔNG tự nhảy sang Gửi Offer — HR tự kéo khi quyết định offer."""
        a = self._applicant(self.st_interview)
        a.write({'interview_result': 'pass'})
        self.assertEqual(a.stage_id, self.st_result)
        a.write({'interview_result': 'pass'})   # ghi lại lần nữa cũng không đẩy
        self.assertEqual(a.stage_id, self.st_result)

    def test_14_result_at_result_stage_stays(self):
        """Kết quả PV hay được điền lúc đã ở bước "Kết quả phỏng vấn" — khi đó
        không còn gì để đẩy, ứng viên đứng yên."""
        for val in ('pass', 'fail', 'potential'):
            a = self._applicant(self.st_result, 'UV tai ket qua %s' % val)
            a.write({'interview_result': val})
            self.assertEqual(a.stage_id, self.st_result)

    def test_15_result_does_not_pull_back(self):
        a = self._applicant(self.st_screen)
        a.write({'interview_result': 'pass'})
        self.assertEqual(a.stage_id, self.st_screen)

    def test_16_clearing_result_does_not_move(self):
        a = self._applicant(self.st_interview)
        a.write({'interview_result': False})
        self.assertEqual(a.stage_id, self.st_interview)

    def test_17_result_posts_chatter_note(self):
        a = self._applicant(self.st_interview)
        before = len(a.message_ids)
        a.write({'interview_result': 'fail'})
        self.assertGreater(len(a.message_ids), before)

    def test_18_offer_stage_untouched_by_result(self):
        """Đã sang Gửi Offer rồi mới sửa kết quả PV ⇒ không kéo lùi."""
        a = self._applicant(self.st_offer)
        a.write({'interview_result': 'pass'})
        self.assertEqual(a.stage_id, self.st_offer)

    # ── Gửi thư mời PV ───────────────────────────────────────────────────────

    def test_06_invite_moves_invite_to_interview(self):
        a = self._applicant(self.st_invite)
        a._hb_advance_stage('hb_stage_invite', 'hb_stage_interview', 'test')
        self.assertEqual(a.stage_id, self.st_interview)

    def test_07_advance_skips_records_in_other_stages(self):
        a_ok = self._applicant(self.st_invite, 'UV dung buoc')
        a_no = self._applicant(self.st_screen, 'UV khac buoc')
        (a_ok | a_no)._hb_advance_stage(
            'hb_stage_invite', 'hb_stage_interview', 'test')
        self.assertEqual(a_ok.stage_id, self.st_interview)
        self.assertEqual(a_no.stage_id, self.st_screen)

    def test_08_hidden_target_stage_is_noop(self):
        """Admin ẩn bước đích ⇒ im lặng bỏ qua, không chặn thao tác của HR.

        Tự dựng bước + xmlid riêng thay vì ẩn bước seed: bước seed đang có
        ứng viên nên guard _check_can_hide chặn ẩn (đúng như thiết kế).
        """
        hidden = self._make_ref_stage('hb_stage_test_hidden')
        hidden.active = False           # bước mới, chưa có ứng viên ⇒ ẩn được
        a = self._applicant(self.st_invite)
        a._hb_advance_stage('hb_stage_invite', 'hb_stage_test_hidden', 'test')
        self.assertEqual(a.stage_id, self.st_invite)

    def test_08b_missing_target_stage_is_noop(self):
        """Bước đích đã bị xoá hẳn ⇒ cũng chỉ bỏ qua, không nổ lỗi."""
        a = self._applicant(self.st_invite)
        a._hb_advance_stage('hb_stage_invite', 'hb_stage_khong_ton_tai', 'test')
        self.assertEqual(a.stage_id, self.st_invite)

    def test_09_renaming_stage_does_not_break(self):
        """Bám xmlid nên đổi tên bước không ảnh hưởng."""
        a = self._applicant(self.st_sched)
        self.st_invite.name = 'Mời PV (tên mới)'
        a.write({'interview_date': '2026-08-24'})
        self.assertEqual(a.stage_id, self.st_invite)

    # ── Xếp ứng viên vào slot phỏng vấn ──────────────────────────────────────

    def _slot(self, hours_from_now=24, applicants=None):
        """Slot dài 1 tiếng, mốc tính từ bây giờ (âm = slot đã qua)."""
        start = fields.Datetime.now() + timedelta(hours=hours_from_now)
        return self.env['hb.interview.slot'].create({
            'start_datetime': start,
            'stop_datetime': start + timedelta(hours=1),
            'user_id': self.env.user.id,
            'applicant_ids': [(6, 0, applicants.ids)] if applicants else False,
        })

    def test_20_booking_moves_schedule_to_invite_not_interview(self):
        """PRD v3.0 FR-REC-025: book slot đẩy Lên lịch PV → Hẹn & mời PV,
        không nhảy cóc sang Phỏng vấn trước khi gửi Thư mời PV."""
        a = self._applicant(self.st_sched)
        self._slot().write({'applicant_ids': [(4, a.id)]})
        self.assertEqual(a.stage_id, self.st_invite)

    def test_21_booking_at_create_also_moves(self):
        """Slot tạo sẵn kèm ứng viên (import lịch tuần) cũng phải đẩy sang Hẹn & mời PV."""
        a = self._applicant(self.st_sched)
        self._slot(applicants=a)
        self.assertEqual(a.stage_id, self.st_invite)

    def test_22_booking_at_invite_waits_for_mail(self):
        """Đã ở Hẹn & mời PV thì book slot không nhảy cóc sang Phỏng vấn — chờ gửi Thư mời PV."""
        a = self._applicant(self.st_invite)
        self._slot().write({'applicant_ids': [(4, a.id)]})
        self.assertEqual(a.stage_id, self.st_invite)

    def test_23_booking_does_not_pull_back(self):
        a = self._applicant(self.st_result)
        self._slot().write({'applicant_ids': [(4, a.id)]})
        self.assertEqual(a.stage_id, self.st_result)

    def test_24_unbooking_does_not_move(self):
        a = self._applicant(self.st_sched)
        slot = self._slot()
        slot.write({'applicant_ids': [(4, a.id)]})
        slot.write({'applicant_ids': [(3, a.id)]})
        self.assertEqual(a.stage_id, self.st_invite,
                         'Gỡ khỏi slot không kéo ngược bước đã đi')

    def test_25_editing_slot_time_does_not_move_others(self):
        """Sửa giờ slot không được đụng bước của ứng viên đang ngồi trong slot."""
        a = self._applicant(self.st_sched)
        slot = self._slot(applicants=a)
        a.write({'stage_id': self.st_sched.id})     # HR kéo tay về bước trước
        slot.write({'notes': 'đổi ghi chú'})
        self.assertEqual(a.stage_id, self.st_sched)

    def test_26_booking_posts_chatter_note(self):
        a = self._applicant(self.st_sched)
        before = len(a.message_ids)
        self._slot().write({'applicant_ids': [(4, a.id)]})
        self.assertGreater(len(a.message_ids), before)

    # ── CRON-REC-002 đã gỡ ──────────────────────────────────────────────────

    def test_42_cron_qua_gio_pv_da_go_han(self):
        """Không còn cron quét slot quá khứ, và không để lại method mồ côi.

        Yêu cầu 2026-08-26: bỏ hẳn tự-động "qua giờ PV → Kết quả phỏng vấn".
        Bước đó nay CHỈ chạy khi HR điền Kết quả PV (test_12) — ai chưa chấm thì
        đứng yên ở Phỏng vấn, không bị máy đẩy sau lưng. Cron cũ còn quét TOÀN BỘ
        slot quá khứ mỗi 30 phút nên càng chạy càng nặng.
        """
        self.assertFalse(
            self.env.ref('hocba_recruitments.cron_recruitment_interview_passed',
                         raise_if_not_found=False),
            'Bản ghi cron phải được gỡ khỏi ir_cron_data.xml')
        self.assertFalse(
            hasattr(self.env['hb.interview.slot'],
                    '_cron_advance_past_interviews'),
            'Method của cron phải xoá theo, đừng để lại code chết')

    # ── Chuẩn hoá luồng Kanban v19.0.3.1.0 (Rules 0, 1, 2, 5, 6 & ẩn bước Yêu cầu TD) ──

    def test_50_request_stage_hidden_and_new_cv_default_stage(self):
        st_req = self.env.ref('hocba_recruitments.hb_stage_request')
        st_src = self.env.ref('hocba_recruitments.hb_stage_sourcing')
        self.assertFalse(st_req.active, 'Cột Yêu cầu tuyển dụng phải ẩn khỏi Kanban CV')
        ICP = self.env['ir.config_parameter'].sudo()
        ICP.set_param('hocba_recruitments.cv_routing_mode', 'hr_first')
        a1 = self.env['hr.applicant'].create({'partner_name': 'UV 2 cap', 'job_id': self.job.id})
        self.assertEqual(a1.stage_id, st_src)
        ICP.set_param('hocba_recruitments.cv_routing_mode', 'direct_to_manager')
        a2 = self.env['hr.applicant'].create({'partner_name': 'UV 1 cap', 'job_id': self.job.id})
        self.assertEqual(a2.stage_id, self.st_screen)
        ICP.set_param('hocba_recruitments.cv_routing_mode', 'hr_first')

    def test_51_hr_screen_pass_advances_to_screening(self):
        st_src = self.env.ref('hocba_recruitments.hb_stage_sourcing')
        a = self._applicant(st_src, 'UV so loc dat')
        a.write({'hr_screen_result': 'pass'})
        self.assertEqual(a.stage_id, self.st_screen)

    def test_52_cv_pass_from_sourcing_advances_to_schedule(self):
        st_src = self.env.ref('hocba_recruitments.hb_stage_sourcing')
        a = self._applicant(st_src, 'UV duyet thang tu sourcing')
        a.write({'cv_filter_result': 'pass'})
        self.assertEqual(a.stage_id, self.st_sched)

    def test_53_interview_result_from_invite_advances_to_result(self):
        """HR hẹn PV qua Zalo (đang ở Hẹn & mời PV) → TP chấm PV vẫn đẩy sang Kết quả PV."""
        a = self._applicant(self.st_invite, 'UV zalo pv')
        a.write({'interview_result': 'pass'})
        self.assertEqual(a.stage_id, self.st_result)

    def test_54_offer_status_advances_result_to_offer(self):
        """HR trao đổi Offer trực tiếp/Zalo và cập nhật offer_status → đẩy sang Gửi Offer."""
        a = self._applicant(self.st_result, 'UV zalo offer')
        a.write({'offer_status': 'sent'})
        self.assertEqual(a.stage_id, self.st_offer)


@tagged('post_install', '-at_install')
class TestProbationHandover(TransactionCase):
    """Hết thử việc, lên Chính thức ⇒ ứng viên Onboarding → Bàn giao nhân sự.

    Người chốt đạt thử việc làm ở module Nhân sự, không mở tab Tuyển dụng — không
    tự đẩy thì hồ sơ nằm mãi ở Onboarding và chỉ tiêu tuyển không bao giờ trừ.
    """

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.st_offer = cls.env.ref('hocba_recruitments.hb_stage_offer')
        cls.st_onboarding = cls.env.ref('hocba_recruitments.hb_stage_onboarding')
        cls.st_hired = cls.env.ref('hocba_recruitments.hb_stage_hired')
        cls.job = cls.env['hr.job'].create(
            {'name': 'Vị trí Test Handover', 'no_of_recruitment': 5})
        cls.cccd_seq = iter(range(100000000001, 100000000099))

    def _employee(self, name, job=None):
        """NV thử việc đã khai đủ CCCD / MST / BHXH (BR-010) để lên chính thức
        được. CCCD phải 12 số và không trùng; đặt ngay lúc create vì
        identification_id nằm trên hr.version, ghi sau bằng write thì constraint
        chạy trước lúc giá trị kịp sang bản version."""
        return self.env['hr.employee'].create({
            'name': name, 'job_id': (job or self.job).id,
            'x_employment_status': 'probation',
            'identification_id': str(next(self.cccd_seq)),
            'x_pit_code': '8123456789',
            'x_social_insurance_no': '0123456789',
        })

    def _pair(self, stage, name='UV handover'):
        """Ứng viên ở `stage` + hồ sơ NV thử việc đã liên kết (như nút Onboard)."""
        emp = self._employee(name)
        a = self.env['hr.applicant'].create({
            'partner_name': name, 'job_id': self.job.id,
            'stage_id': stage.id, 'employee_id': emp.id,
        })
        return a, emp

    def _make_official(self, emp):
        emp.write({'x_employment_status': 'official'})

    def test_01_official_moves_onboarding_to_hired(self):
        a, emp = self._pair(self.st_onboarding)
        self._make_official(emp)
        self.assertEqual(a.stage_id, self.st_hired)

    def test_02_still_probation_does_not_move(self):
        a, emp = self._pair(self.st_onboarding, 'UV handover con thu viec')
        emp.write({'x_probation_start': '2026-08-01'})
        self.assertEqual(a.stage_id, self.st_onboarding)

    def test_03_other_stage_untouched(self):
        """Còn ở Gửi Offer (chưa Onboard xong) thì không nhảy cóc sang Bàn giao."""
        a, emp = self._pair(self.st_offer, 'UV handover o offer')
        self._make_official(emp)
        self.assertEqual(a.stage_id, self.st_offer)

    def test_04_archived_applicant_still_moves(self):
        """Lưu trữ hồ sơ ứng viên sau khi nhận việc là chuyện bình thường."""
        a, emp = self._pair(self.st_onboarding, 'UV handover luu tru')
        a.action_archive()
        self._make_official(emp)
        self.assertEqual(a.stage_id, self.st_hired)

    def test_05_posts_chatter_note(self):
        a, emp = self._pair(self.st_onboarding, 'UV handover chatter')
        before = len(a.message_ids)
        self._make_official(emp)
        self.assertGreater(len(a.message_ids), before)

    def test_06_employee_without_applicant_is_noop(self):
        """NV tạo tay, không đi từ tuyển dụng ⇒ không nổ lỗi."""
        emp = self._employee('NV khong tu tuyen dung')
        self._make_official(emp)
        self.assertEqual(emp.x_employment_status, 'official')

    def test_07_hired_stage_counts_toward_quota(self):
        """Vào bước hired ⇒ core trừ chỉ tiêu tuyển của vị trí (đúng ý đồ)."""
        job = self.env['hr.job'].create(
            {'name': 'Vị trí Test Handover quota', 'no_of_recruitment': 2})
        emp = self._employee('UV handover quota', job=job)
        a = self.env['hr.applicant'].create({
            'partner_name': 'UV handover quota', 'job_id': job.id,
            'stage_id': self.st_onboarding.id, 'employee_id': emp.id,
        })
        before = job.no_of_recruitment
        self._make_official(emp)
        self.assertEqual(a.stage_id, self.st_hired)
        self.assertEqual(job.no_of_recruitment, before - 1)

    # ── Chặn kéo lùi khỏi bước Bàn giao nhân sự ──────────────────────────────
    # Hook đẩy bước chỉ chạy đúng một lần, lúc NV lên chính thức. Kéo hồ sơ ra
    # khỏi bước hired sau đó thì không có gì đưa nó về lại — hồ sơ nằm sai bước
    # vĩnh viễn và chỉ tiêu tuyển được cộng lại, tin tuyển đã tự đóng mở lại.

    def test_08_cannot_drag_back_when_official(self):
        a, emp = self._pair(self.st_onboarding, 'UV keo lui da chinh thuc')
        self._make_official(emp)
        self.assertEqual(a.stage_id, self.st_hired)
        with self.assertRaises(ValidationError):
            a.write({'stage_id': self.st_onboarding.id})

    def test_09_can_drag_back_when_still_probation(self):
        """Kéo nhầm vào Bàn giao lúc NV còn thử việc ⇒ vẫn sửa được."""
        a, _emp = self._pair(self.st_hired, 'UV keo lui con thu viec')
        a.write({'stage_id': self.st_onboarding.id})
        self.assertEqual(a.stage_id, self.st_onboarding)

    def test_10_can_drag_back_when_no_employee(self):
        """Ứng viên chưa có hồ sơ NV (tuyển thẳng, dữ liệu cũ) ⇒ không chặn."""
        a = self.env['hr.applicant'].create({
            'partner_name': 'UV keo lui khong co ho so',
            'job_id': self.job.id, 'stage_id': self.st_hired.id,
        })
        a.write({'stage_id': self.st_offer.id})
        self.assertEqual(a.stage_id, self.st_offer)
