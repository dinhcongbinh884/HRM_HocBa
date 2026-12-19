"""Migration 19.0.3.1.0 — Ẩn cột 'Yêu cầu tuyển dụng' (hb_stage_request) khỏi Kanban CV.

Idempotent: chạy lại nhiều lần vẫn an toàn.
- Chuyển mọi hồ sơ ứng viên (kể cả đã lưu trữ) đang ở `hb_stage_request` sang
  `hb_stage_sourcing` ('Đăng tuyển & tổng hợp CV') để không bị treo khi ẩn bước.
- Ẩn `hb_stage_request` (`active = False`) vì quản lý Phiếu yêu cầu đã nằm ở
  tab ① Đợt tuyển dụng.
"""
import logging
from odoo import SUPERUSER_ID, api

_logger = logging.getLogger(__name__)


def migrate(cr, version):
    env = api.Environment(cr, SUPERUSER_ID, {})
    st_req = env.ref('hocba_recruitments.hb_stage_request', raise_if_not_found=False)
    st_src = env.ref('hocba_recruitments.hb_stage_sourcing', raise_if_not_found=False)
    if not st_req:
        return
    if st_src:
        cr.execute(
            "UPDATE hr_applicant SET stage_id = %s WHERE stage_id = %s",
            (st_src.id, st_req.id),
        )
        moved = cr.rowcount
        if moved:
            _logger.info(
                "[19.0.3.1.0] Đã chuyển %d ứng viên từ 'Yêu cầu tuyển dụng' sang '%s'.",
                moved, st_src.name,
            )
    if st_req.active:
        cr.execute("UPDATE hr_recruitment_stage SET active = FALSE WHERE id = %s", (st_req.id,))
        _logger.info("[19.0.3.1.0] Đã ẩn stage 'Yêu cầu tuyển dụng' (id=%s) khỏi Kanban CV.", st_req.id)
