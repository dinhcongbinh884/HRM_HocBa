# Recruitment v3.0 — Implementation Plan, Master Checklist & Task Breakdown

> **Tài liệu PRD gốc:** [PRD_RECRUITMENT_v3.0.md](../../PRD_RECRUITMENT_v3.0.md)  
> **Tài liệu Nghiệp vụ (BRD):** [DAC_TA_NGHIEP_VU_TUYEN_DUNG.md](../../DAC_TA_NGHIEP_VU_TUYEN_DUNG.md)  
> **Đặc tả API cần đồng bộ (Pha 6):** [SPEC_API_RECRUITMENT.md](../../SPEC_API_RECRUITMENT.md)  
> **Trạng thái:** ✅ Đã hoàn thiện code & đóng gói Phase 1 (`v19.0.3.0.0` + UX Redesign Option B) trên nhánh `feat/recruitment-v3-ux-redesign`  
> **Quy ước UI mới từ `main`:** Dùng `uiAlert`, `uiConfirm`, `uiPrompt` từ `frontend/src/utils/dialog.js` (không dùng `alert`/`window.confirm`/`window.prompt`).
> **Baseline:** `hocba_recruitments` `v19.0.2.9.0` → Target **Phase 1:** `19.0.3.0.0` · **Phase 2:** `19.0.4.0.0`

---

## 1. TỔNG QUAN KIẾN TRÚC & CHIẾN LƯỢC TRIỂN KHAI

### 1.1. Nguyên tắc thực thi bắt buộc (theo `.agents/AGENTS.md`)
1. **TDD (Test-Driven Development):** Viết test đỏ trước → Implement tối thiểu để test xanh → Chạy toàn bộ regression suite `/hocba_recruitments` (đảm bảo `0 failed, 0 error(s)` với `N > 0`).
2. **Backend là chốt chặn cuối cùng (Defense-in-Depth):** Mọi kiểm tra phân quyền 3 vai trò (`_is_hr_manager`, `_is_hr_user`, `_is_line_manager`) và ràng buộc nghiệp vụ đặt ở tầng Model/Controller; ẩn/hiện ở React SPA chỉ là lớp trải nghiệm.
3. **Migration Idempotent & An toàn Neon DDL:** Mọi thay đổi thêm cột/index/stage mới đi kèm `migrations/<ver>/post-migrate.py` chạy lặp an toàn; khi upgrade lên Neon chạy qua **endpoint trực tiếp (bỏ `-pooler`)**.
4. **Đồng bộ Spec & Build Docker Online cuối mỗi Phase:** Cập nhật `docs/SPEC_API_RECRUITMENT.md` (Pha 6), chạy `npm run build` trong `frontend/` rồi build lại Docker ONLINE (`docker compose -f docker-compose.yml -f docker-compose.onl.yml up -d --build`) để nghiệm thu trên `http://localhost:8070` (Pha 7).

### 1.2. Biểu đồ phụ thuộc giữa các Work Packages (Phase 1 → Phase 2)

```mermaid
flowchart LR
    subgraph P1["PHASE 1 — MVP CORE (P0 · v19.0.3.0.0)"]
        WP1["WP1: RBAC 3 Vai Trò\n+ Giáo vụ + PII Guard"]
        WP2["WP2: Lọc CV 2 Lớp\n+ Chống trùng + Blacklist"]
        WP3["WP3: Offer Order 3 Điểm Chạm\n+ Mẫu Mail Offer GV"]
        WP4["WP4: Vòng đời Thử việc\n(Tách stage, Rớt TV, CTV Hired)"]
        WP5["WP5: React SPA Phase 1\n(UI phân vai + Offer Order + Config)"]
        WP6["WP6: Migration 19.0.3.0.0\n+ Regression Test + Spec + Docker"]
    end

    subgraph P2["PHASE 2 — STANDARDIZATION & MULTI-CHANNEL (P1 · v19.0.4.0.0)"]
        WP7["WP7: PV Đa vòng & Dạy thử\n(hb.applicant.interview + Scorecard)"]
        WP8["WP8: Nguồn tuyển, Lý do loại\n+ Talent Pool + Đóng phiếu hàng loạt"]
        WP9["WP9: Tiếp nhận CV Đa kênh\n(UTM /jobs, Email IMAP, Bulk PDF)"]
        WP10["WP10: React SPA Phase 2\n+ Migration 19.0.4.0.0 + Docker"]
    end

    WP1 --> WP2
    WP1 --> WP3
    WP1 --> WP4
    WP2 --> WP5
    WP3 --> WP5
    WP4 --> WP5
    WP5 --> WP6
    WP6 --> WP7
    WP6 --> WP8
    WP6 --> WP9
    WP7 --> WP10
    WP8 --> WP10
    WP9 --> WP10
```

### 1.3. Bản đồ File tác động (File Structure — Phase 1 MVP)

| File | Hành động | Trách nhiệm chính |
|---|---|---|
| `custom-addons/hocba_recruitments/models/hr_applicant.py` | Sửa | Thêm fields: `hr_screen_result`, `partner_phone_norm`, `email_norm`, `is_blacklisted`, `blacklist_*`, `offer_order_*`, `offer_status`, `offer_decline_reason`, `probation_result`; helper chuẩn hóa SĐT/Email, kiểm trùng, Offer Order state machine, audit log proxy, sync `hb_request_id` khi đổi `job_id`. |
| `custom-addons/hocba_recruitments/models/hb_recruitment_request.py` | Sửa | Thêm `@api.constrains` kiểm `qty_expected > 0` & `salary_from <= salary_to`; cập nhật chuông gửi duyệt → HR Manager, duyệt → TP + HR User. |
| `custom-addons/hocba_recruitments/models/hb_interview_slot.py` | Sửa | Sửa `_hb_advance_booked` tránh nhảy cóc qua bước Mời PV trước khi gửi thư mời (`schedule → invite`). |
| `custom-addons/hocba_recruitments/models/hr_employee.py` | Sửa | Mở rộng hook `write()`: lên `official` đẩy từ `['hb_stage_onboarding', 'hb_stage_probation'] → hb_stage_hired`; chuyển từ `probation` sang `exiting`/`resigned` (hoặc `active=False`) cập nhật `probation_result='failed'` + bắn chuông. |
| `custom-addons/hocba_recruitments/controllers/main.py` | Sửa | Tách 3 helper quyền (`_is_hr_manager`, `_is_hr_user`, `_is_line_manager` + `group_hocba_giaovu`), siết ACL toàn bộ endpoints, chặn PII với user ngoài phạm vi, trả `capabilities`, thêm endpoints: Offer Order (`submit/approve/return`), Blacklist, `advance-probation`/`complete-handover`, cấu hình mới (`cvRoutingMode`, `offerOrderApprovalMode`, `allowHrProxy`), copy CV PDF sang `hr.employee`. |
| `custom-addons/hocba_recruitments/data/hr_recruitment_stages.xml` | Sửa | Thêm stage `hb_stage_probation` (**Đang thử việc**, `sequence=95`, `sla_days=0`). |
| `custom-addons/hocba_recruitments/data/hb_mail_templates.xml` | Sửa | Thêm mẫu mail thứ 5: `email_template_job_offer_teaching` (**Thư mời nhận việc — Khối Giảng dạy**). |
| `custom-addons/hocba_recruitments/migrations/19.0.3.0.0/post-migrate.py` | Tạo mới | Idempotent: chèn `hb_stage_probation`, backfill `partner_phone_norm`/`email_norm`, migrate ứng viên đang thử việc > 2 ngày sang `hb_stage_probation`, seed mẫu mail Offer Giảng dạy nếu chưa có. |
| `custom-addons/hocba_recruitments/__manifest__.py` | Sửa | Bump version `19.0.2.9.0` → `19.0.3.0.0`. |
| `custom-addons/hocba_recruitments/tests/test_rbac_3roles.py` | Tạo mới | Unit/integration test toàn diện cho 3 vai trò + Giáo vụ + PII guard. |
| `custom-addons/hocba_recruitments/tests/test_cv_2layer_duplicate_blacklist.py` | Tạo mới | Test lọc CV 2 lớp, chế độ routing, chuẩn hóa SĐT/Email trùng, Blacklist & Proxy audit log. |
| `custom-addons/hocba_recruitments/tests/test_offer_order_workflow.py` | Tạo mới | Test luồng Offer Order (`always` & `over_budget_only`), vượt khung lương, trả lại, `offer_status`. |
| `custom-addons/hocba_recruitments/tests/test_probation_and_ctv_lifecycle.py` | Tạo mới | Test tách `hb_stage_probation` (hết trễ SLA giả), hook rớt thử việc, CTV/Thỉnh giảng hoàn tất `hired_stage`, sync `hb_request_id` khi đổi `job_id`. |
| `frontend/src/api/recruitment.js` | Sửa | Bổ sung API wrappers: `submitOfferOrder`, `approveOfferOrder`, `returnOfferOrder`, `toggleBlacklist`, `moveToProbation`, `completeHandover`. |
| `frontend/src/features/recruitment/*.jsx` | Sửa | Cập nhật `Recruitment.jsx` (ẩn tab theo `capabilities`), `JdLibrary.jsx`, `Requests.jsx`, `RequestTracking.jsx`, `CvList.jsx`, `ApplicantDrawer.jsx`, `InterviewSlots.jsx`, `Offers.jsx`, `RecruitmentConfig.jsx`. |

---

## 2. MASTER CHECKLIST CHUẨN BỊ & NGHIỆM THU (GATE CHECKLIST)

### A. Checklist Pre-Implementation (Trước khi viết dòng code đầu tiên)
- [x] Review & chốt [PRD_RECRUITMENT_v3.0.md](../../PRD_RECRUITMENT_v3.0.md) (`offer_order_approval_mode = over_budget_only` kèm 3 điều kiện ngoại lệ, `cv_routing_mode = hr_first`, triển khai Phase 1 trước).
- [ ] Xác nhận trên DB test có đủ 4 tài khoản mẫu để chạy UAT: `admin`, `hr.manager`, `hr.user` (có `group_hr_user` + `group_hr_recruitment_user`), `truongphong` (`manager_id` phòng ban) và `giaovu` (`group_hocba_giaovu`).
- [ ] Kiểm tra git working tree sạch và tạo nhánh làm việc mới (VD: `feat/recruitment-v3-phase1`) từ `main`.
- [ ] Chạy thử bộ test hiện tại trước khi sửa để lấy mốc baseline xanh:
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.local.yml run --rm odoo odoo -d hocba_hrm --addons-path=/mnt/extra-addons --test-enable --test-tags /hocba_recruitments --stop-after-init --log-level=test
  ```

### B. Checklist Trong Quá Trình Implement (Phase 1)
- [x] **WP1 (RBAC + PII):** Toàn bộ route ghi & đọc nhạy cảm đã tách 3 vai trò; 0 lỗ hổng PII cho user thường.
- [x] **WP2 (Lọc CV 2 lớp + Trùng + Blacklist):** Chuẩn hóa SĐT/Email đánh index; banner trùng + cảnh báo đỏ Blacklist hoạt động ở cả tạo tay lẫn nộp qua `/jobs`.
- [x] **WP3 (Offer Order + Mail GV):** Luồng 3 điểm chạm chạy đủ 2 chế độ cấu hình; mẫu Offer Giảng dạy không còn chữ COM doanh số Sales.
- [x] **WP4 (Vòng đời):** Bước `Đang thử việc` tách riêng (0 báo trễ giả SLA); rớt thử việc cập nhật ngược & bắn chuông; GV Thỉnh giảng/CTV chốt `hired_stage` đóng phiếu được; copy CV PDF sang `hr.employee`.
- [x] **WP5 (Frontend SPA):** Ẩn/hiện tab & nút theo `capabilities` từ BE; không hardcode nhãn tiếng Việt; `npm.cmd run build` trong `frontend/` thành công (`5.51s`, 0 lỗi).
- [x] **WP6 (Migration + Regression):** Migration `19.0.3.0.0/post-migrate.py` chạy thành công trên Neon; toàn bộ 26 test suite (`--test-tags /hocba_recruitments`) chạy thực tế đạt **0 failed, 0 error(s) of 265 tests** (325 subtests).

### C. Checklist Release & Handover (Pha 6 & Pha 7)
- [x] Cập nhật [SPEC_API_RECRUITMENT.md](../../SPEC_API_RECRUITMENT.md) lên **v2.1** phản ánh 100% endpoints, wire format, guard `FR-REC-018` và `capabilities` mới.
- [x] Cập nhật [DB_TEST_DATA.md](../../DB_TEST_DATA.md) (ghi nhận migration `19.0.3.0.0` trên Neon).
- [x] Chạy `npm.cmd run build` trong `frontend/` để compile bundle mới vào `custom-addons/hocba_hrm/static/spa/`.
- [x] Nâng cấp module trên DB Online Neon qua **endpoint trực tiếp** (`-u hocba_recruitments` — `19.0.3.0.0`, migration `post-migrate.py` chạy thành công, exit code 0).
- [x] Build Docker Online (`hocba_onl`, port `8070`). *(Build lại sau khi mở Docker Desktop để áp dụng các bản vá chốt Phase 1.)*
- [ ] Nghiệm thu UAT đầy đủ theo Kịch bản mục 4 trên `http://localhost:8070`.

---

## 3. DANH SÁCH TASK CHI TIẾT (ACTIONABLE TASK BREAKDOWN)

### ═══════════════════════════════════════════════════
### PHASE 1 — MVP CORE (P0 · Target `v19.0.3.0.0`)
### ═══════════════════════════════════════════════════

#### 📦 Work Package 1: Phân quyền 3 Vai trò, Phạm vi Giáo vụ & Bảo mật PII

- [x] **T1.1 — Thiết kế & tái cấu trúc bộ helper phân quyền 3 vai trò (`BE`)**
  - **File:** `custom-addons/hocba_recruitments/controllers/main.py`
  - **Chi tiết:**
    - Tách helper rõ ràng:
      - `_is_admin()`: `base.group_system`
      - `_is_hr_manager()`: `base.group_system | hr.group_hr_manager`
      - `_is_hr_user()`: `_is_hr_manager() | hr.group_hr_user | hr_recruitment.group_hr_recruitment_user | hr_recruitment.group_hr_recruitment_manager`
      - `_is_giaovu()`: `hocba_employees.group_hocba_giaovu`
      - `_managed_department_ids()`: mở rộng bổ sung phòng ban khối Giảng viên/Đào tạo nếu user là `_is_giaovu()`.
      - `_is_line_manager()`: `bool(_managed_department_ids())` (không thuộc `_is_hr_user()`).
      - `_can_access_recruitment()`: `_is_hr_user() or _is_line_manager()`.
    - Xây dựng helper `_capabilities()` trả bộ cờ phân quyền chi tiết cho FE (`isHrManager`, `isHrUser`, `isLineManager`, `canManageJd`, `canApproveRequest`, `canUploadCv`, `canScreenCv`, `canReviewCv`, `canManageSlots`, `canBookSlot`, `canSubmitOfferOrder`, `canApproveOfferOrder`, `canManageOffer`, `canCreateEmployee`, `canManageMail`, `canBlacklist`).

- [x] **T1.2 — Siết ACL từng API endpoint & chặn rò rỉ PII (`BE`)**
  - **File:** `custom-addons/hocba_recruitments/controllers/main.py`
  - **Chi tiết:**
    - **Chặn PII trên GET:** `GET /cv`, `GET /applicant/<id>`, `GET /request/<id>/applicants`, `GET /interview-slots` yêu cầu `_can_access_recruitment()` (trả `403` cho nhân viên thường/CTV); lọc dữ liệu theo `_dept_scope_ids()` cho Line Manager.
    - **Kho JD (`POST /jobs`, `POST /job/<id>`):** Chỉ `_is_hr_user()`.
    - **Phiếu yêu cầu:**
      - `POST /requests`: `_can_access_recruitment()` (Line Manager bị khóa phạm vi phòng mình).
      - `POST /request/<id>`: Nếu Line Manager và `state != 'draft'` → trả `403`.
      - `POST /request/<id>/action`: `approve`, `refuse`, `reset` → **chỉ `_is_hr_manager()`**; `close` → `_is_hr_user()`; `submit` → `_can_access_recruitment()`.
    - **CV & Pipeline:**
      - `POST /cv`, `POST /applicant/<id>/cv-file`, `POST /applicant/<id>/stage`: **chỉ `_is_hr_user()`**.
      - `POST /applicant/<id>`: kiểm tra whitelist field theo vai trò — Line Manager chỉ được sửa `cv_filter_result`, `cv_note`, `attendance_status`, `interview_result`, và nhóm `offer_order_*` (khi chưa khóa); cố gửi `offer_content`/`start_date`/`onboard_result`/`call_status`/`hr_screen_result` → trả `403`.
    - **Lịch PV:** `create`/`delete` slot → `_can_manage_slots()` (Line Manager chỉ slot của mình/phòng mình); **`book`/`unbook` slot → chỉ `_is_hr_user()`**.
    - **Offer & Tạo NV & Mail:** `POST /create-employee`, toàn bộ `/mail-templates*`, `/mail-logs`, `/mail/log-sent` → **chỉ `_is_hr_user()`**.

- [x] **T1.3 — Bổ sung Validation & cập nhật thông báo duyệt Phiếu Order (`BE`)**
  - **File:** `custom-addons/hocba_recruitments/models/hb_recruitment_request.py`
  - **Chi tiết:**
    - Thêm `@api.constrains('qty_expected', 'salary_from', 'salary_to')`: chặn `qty_expected <= 0`, chặn `salary_from > salary_to` (khi cả 2 > 0).
    - Cập nhật `action_submit`: bắn chuông cho **HR Manager** (`_hr_manager_users()`).
    - Cập nhật `action_approve`: bắn chuông cho cả `requester_id` (Trưởng phòng) **VÀ** nhóm **HR User** để bắt đầu đăng tuyển.

- [x] **T1.4 — Viết & chạy Test Suite WP1 (`QA/BE`)**
  - **File:** `custom-addons/hocba_recruitments/tests/test_rbac_3roles.py`
  - **Ca test bắt buộc:**
    1. Nhân viên thường gọi `GET /cv` & `GET /applicant/<id>` → `403` (PII safe).
    2. Trưởng phòng gọi `POST /jobs`, `POST /cv`, `POST /stage`, `POST /book`, `POST /create-employee`, `POST /mail/log-sent` → tất cả `403`.
    3. Trưởng phòng sửa phiếu sau khi `submitted` → `403`; HR User bấm `approve` phiếu → `403`; HR Manager bấm `approve` → `200` + bắn chuông cho TP & HR User.
    4. Giáo vụ (`group_hocba_giaovu`) xem & duyệt CV khối Giảng viên → `200`; truy cập CV phòng Kế toán → `403`.
    5. Validation `qty_expected = 0` và `salary_from > salary_to` → `ValidationError`.

---

#### 📦 Work Package 2: Lọc CV 2 Lớp, Chống Trùng Lặp & Danh Sách Đen (Blacklist)

- [x] **T2.1 — Thêm trường Sơ lọc HR, Chuẩn hóa SĐT/Email & Blacklist trên `hr.applicant` (`BE`)**
  - **File:** `custom-addons/hocba_recruitments/models/hr_applicant.py`
  - **Chi tiết:**
    - `hr_screen_result = fields.Selection([('pending', 'Chờ sơ lọc'), ('pass', 'Đạt sơ lọc'), ('fail', 'Loại sơ bộ')], default='pending', tracking=True)`
    - `partner_phone_norm = fields.Char(compute='_compute_contact_norm', store=True, index=True)` (lọc chỉ chữ số, đổi đầu `84` → `0`).
    - `email_norm = fields.Char(compute='_compute_contact_norm', store=True, index=True)` (`strip().lower()`).
    - `is_blacklisted = fields.Boolean(default=False, index=True, tracking=True)`, `blacklist_reason = fields.Text()`, `blacklisted_by = fields.Many2one('res.users')`, `blacklisted_at = fields.Datetime()`.
    - Cấu hình `ir.config_parameter`: `hocba_recruitments.cv_routing_mode` (`hr_first` | `direct_to_manager`) và `hocba_recruitments.allow_hr_proxy` (`1` | `0`).

- [x] **T2.2 — Cài đặt logic Kiểm trùng hàng loạt, Cảnh báo Blacklist, Handoff chuông & Proxy Audit Log (`BE`)**
  - **Files:** `custom-addons/hocba_recruitments/models/hr_applicant.py`, `custom-addons/hocba_recruitments/controllers/main.py`
  - **Chi tiết:**
    - Helper `_batch_duplicate_info(applicants)` dùng **1–2 query gộp** (không N+1) tìm tất cả hồ sơ trùng `partner_phone_norm` hoặc `email_norm` (kể cả `active_test=False`), trả `duplicateCount`, `matchedBlacklist`, `blacklistNote`, và chi tiết `previousApplications` ở `GET /applicant/<id>`.
    - Khi `hr_screen_result` chuyển sang `'pass'` (hoặc tạo mới ở chế độ `direct_to_manager`): bắn chuông `cv_pending_review` tới Trưởng phòng/Giáo vụ phòng ban (fallback HR Manager nếu phòng trống `manager_id`).
    - Khi `cv_filter_result` chuyển sang `'pass'` / `'fail'`: đẩy stage (`pass`: `screening → schedule`) + bắn chuông `cv_reviewed` cho HR User.
    - Route mới `POST /hocba-hrm/api/recruitment/applicant/<id>/blacklist` (chỉ `_is_hr_manager()`, bắt buộc `reason` khi bật).
    - Ghi Audit Log chatter tự động khi HR User/HR Manager thao tác hộ bước của Line Manager (`proxyReason` tùy chọn).

- [x] **T2.3 — Viết & chạy Test Suite WP2 (`QA/BE`)**
  - **File:** `custom-addons/hocba_recruitments/tests/test_cv_2layer_duplicate_blacklist.py`
  - **Ca test bắt buộc:**
    1. Chuẩn hóa SĐT (`0901-234-567` ≡ `+84 901 234 567`) → phát hiện trùng chính xác, không N+1.
    2. HR User bật Blacklist → `403`; HR Manager bật không có lý do → `400`; bật có lý do → `200`, hồ sơ mới cùng SĐT hiện `matchedBlacklist=True`.
    3. Chế độ `hr_first` vs `direct_to_manager` bắn chuông đúng người nhận và đúng `dedup_key`.
    4. Thao tác hộ khi bật `allow_hr_proxy` ghi đúng Chatter Audit Log; khi tắt `allow_hr_proxy`, HR User duyệt CV hộ → `403`.

---

#### 📦 Work Package 3: Luồng Offer Order 3 Điểm Chạm & Mẫu Mail Offer Giảng Dạy

- [x] **T3.1 — Thêm cấu trúc trường Offer Order & `offer_status` trên `hr.applicant` (`BE`)**
  - **File:** `custom-addons/hocba_recruitments/models/hr_applicant.py`
  - **Chi tiết:**
    - Thêm các trường theo `FR-REC-014` và `FR-REC-017`: `offer_order_state`, `offer_order_job_title`, `offer_order_level`, `offer_order_employment_type`, `offer_order_salary`, `offer_order_salary_detail`, `offer_order_probation_months`, `offer_order_start_date`, `offer_order_note`, `offer_order_return_reason`, `offer_order_submitted_by`, `offer_order_approved_by`, `offer_status`, `offer_decline_reason`.
    - Tham số cấu hình `hocba_recruitments.offer_order_approval_mode` (mặc định `'over_budget_only'`, hỗ trợ `'always'`).
    - Tính 3 cờ ngoại lệ: `offerOrderOverBudget` (`salary_to > 0 and offer_order_salary > salary_to`), `offerOrderMissingCap` (`not hb_request_id.salary_to`), `offerOrderScopeMismatch` (lệch `level` so với phiếu Order). Khi `over_budget_only` và không dính ngoại lệ nào → tự động `approved` + bắn chuông FYI (`level='info'`) cho HR Manager + bắn chuông hành động cho HR User.

- [x] **T3.2 — API State Machine cho Offer Order (`submit`, `approve`, `return`) & Mẫu Mail Offer Giảng dạy (`BE`)**
  - **Files:** `custom-addons/hocba_recruitments/controllers/main.py`, `custom-addons/hocba_recruitments/data/hb_mail_templates.xml`
  - **Chi tiết:**
    - Thêm 3 route (hoặc 1 route action thống nhất):
      - `POST /hocba-hrm/api/recruitment/applicant/<id>/offer-order/submit` (Line Manager / HR Manager): kiểm `interview_result == 'pass'`, chuyển `submitted` (hoặc `approved` theo rule `FR-REC-015`), bắn chuông.
      - `POST /hocba-hrm/api/recruitment/applicant/<id>/offer-order/approve` (chỉ `_is_hr_manager()`): chuyển `approved`, ghi `offer_order_approved_by`, bắn chuông HR User + TP.
      - `POST /hocba-hrm/api/recruitment/applicant/<id>/offer-order/return` (`_is_hr_user()`): bắt buộc `reason`, chuyển `returned`, mở lại quyền sửa cho TP, bắn chuông TP.
    - Cập nhật `data/hb_mail_templates.xml`: thêm `email_template_job_offer_teaching` (mẫu Thư mời nhận việc — Khối Giảng dạy), hỗ trợ `MAIL_STAGE_RULES` đẩy bước sang `hb_stage_offer` cho cả 2 mẫu mail Offer.

- [x] **T3.3 — Viết & chạy Test Suite WP3 (`QA/BE`)**
  - **File:** `custom-addons/hocba_recruitments/tests/test_offer_order_workflow.py`
  - **Ca test bắt buộc:**
    1. Gửi Offer Order khi `interview_result != 'pass'` → `400`.
    2. Chế độ `always`: TP gửi → `submitted` (chuông HR Manager); HR User gọi `approve` → `403`; HR Manager `approve` → `approved` (chuông HR User + TP).
    3. Chế độ `over_budget_only`: trong khung lương → tự `approved`; vượt `salary_to` → `submitted` + `offerOrderOverBudget=True`.
    4. Trả lại Offer Order (`return`) thiếu lý do → `400`; đủ lý do → `returned` và TP sửa + gửi lại được.
    5. Preview mẫu `email_template_job_offer_teaching` render đúng biến động và không chứa chuỗi COM doanh số Sales.

---

#### 📦 Work Package 4: Sửa Lỗi Vòng Đời (Onboarding vs Thử việc, Rớt TV, CTV Hired, Book Slot, Đổi vị trí)

- [x] **T4.1 — Tách stage `hb_stage_probation` & cập nhật `create-employee` / `hr_employee` (`BE`)**
  - **Files:** `custom-addons/hocba_recruitments/data/hr_recruitment_stages.xml`, `models/hr_employee.py`, `models/hr_applicant.py`, `controllers/main.py`
  - **Chi tiết:**
    - Thêm `hb_stage_probation` (`name='Đang thử việc'`, `sequence=95`, `sla_days=0`, `hired_stage=False`).
    - Trong `api_recruitment_create_employee`:
      - Ánh xạ `offer_order_employment_type` → `x_employment_status` (`fulltime → probation`, `teacher_parttime → ctv`, `office_ctv → ctv`, `intern → intern`) và `x_employee_type_id` (`teacher` nếu `teacher_parttime`).
      - Sao chép attachment `hb_cv` mới nhất gắn sang `hr.employee` (`res_model='hr.employee'`, `res_id=emp.id`).
    - Thêm 2 route chuyển bước an toàn cho HR User:
      - `POST /hocba-hrm/api/recruitment/applicant/<id>/to-probation` (`hb_stage_onboarding → hb_stage_probation`).
      - `POST /hocba-hrm/api/recruitment/applicant/<id>/complete-handover` (cho nhóm `ctv/parttime/intern` đã tạo NV → `hb_stage_hired` + kích hoạt `_hb_auto_close_if_filled()`).
    - Trong `models/hr_employee.py`:
      - Lên `official`: đẩy từ `['hb_stage_onboarding', 'hb_stage_probation'] → hb_stage_hired`.
      - Từ `probation` chuyển sang `exiting`/`resigned` hoặc `active=False`: đặt `applicant.probation_result = 'failed'`, bắn chuông `probation_failed` cho HR User + HR Manager + TP.
    - Cập nhật `_applicant_groups()` / `_request_stats()` trong `controllers/main.py`: cột Đang thử việc loại các hồ sơ có `probation_result == 'failed'`.

- [x] **T4.2 — Đồng bộ `hb_request_id` khi đổi `job_id` & sửa trình tự Book Slot (`BE`)**
  - **Files:** `custom-addons/hocba_recruitments/models/hr_applicant.py`, `models/hb_interview_slot.py`
  - **Chi tiết:**
    - Khi `write({'job_id': new_job})` mà `hb_request_id` hiện tại không thuộc `new_job`: tự gán về phiếu `recruiting` mới nhất của `new_job` (hoặc `False`) + ghi chatter.
    - Trong `hb_interview_slot.py`: `_hb_advance_booked` chỉ đẩy `hb_stage_schedule → hb_stage_invite` (không nhảy cóc qua bước gửi Thư mời PV); gửi Thư mời PV (`MAIL_STAGE_RULES`) mới đẩy `hb_stage_invite → hb_stage_interview`.

- [x] **T4.3 — Viết & chạy Test Suite WP4 (`QA/BE`)**
  - **File:** `custom-addons/hocba_recruitments/tests/test_probation_and_ctv_lifecycle.py`
  - **Ca test bắt buộc:**
    1. Ứng viên ở `hb_stage_probation` 15 ngày → `slaOverdue=False`, cron không bắn chuông.
    2. NV `probation` chuyển `resigned` → `probation_result='failed'`, bắn chuông, trừ khỏi bộ đếm Đang thử việc.
    3. GV Thỉnh giảng (`teacher_parttime`) → `create-employee` tạo NV `ctv` + copy file CV PDF → `complete-handover` vào `hired_stage` → phiếu 1/1 tự đóng.
    4. Đổi `job_id` sang vị trí khác → `hb_request_id` tự đồng bộ sang phiếu của vị trí mới.
    5. Book slot ở `hb_stage_schedule` → dừng ở `hb_stage_invite`; gửi Thư mời PV → sang `hb_stage_interview`.

---

#### 📦 Work Package 5: Giao Diện React SPA Phase 1

- [x] **T5.1 — Cập nhật API Client & phân quyền Tab chính (`FE`)**
  - **Files:** `frontend/src/api/recruitment.js`, `frontend/src/features/recruitment/Recruitment.jsx`
  - **Chi tiết:**
    - Thêm hàm API mới cho Offer Order, Blacklist, `moveToProbation`, `completeHandover`.
    - `Recruitment.jsx` nhận `capabilities` (hoặc fetch meta) để ẩn 2 tab *Mail mẫu tuyển dụng* và *Lịch sử gửi mail* đối với Line Manager (`!canManageMail`).
    - Cập nhật `useEffect` xử lý deep-link từ chuông cho các `targetTab`: `cv`, `requests`, `interviews`, `offers`, `jobs`.

- [x] **T5.2 — Cập nhật màn Kho JD, Phiếu yêu cầu & Theo dõi tuyển dụng (`FE`)**
  - **Files:** `JdLibrary.jsx`, `Requests.jsx`, `RequestDrawer.jsx`, `RequestTracking.jsx`
  - **Chi tiết:**
    - `JdLibrary.jsx`: Ẩn nút Thêm/Sửa vị trí với Line Manager (`!canManageJd`).
    - `Requests.jsx` / `RequestDrawer.jsx`: Khóa nút Sửa với Line Manager khi `state !== 'draft'`; nút Duyệt/Từ chối chỉ hiện với `canApproveRequest` (HR Manager); validate `qty > 0` và `salaryFrom <= salaryTo` ngay trên form.
    - `RequestTracking.jsx`: Ẩn công tắc Đăng tuyển/Ngừng đăng với Line Manager; cập nhật tooltip/badge cho rớt thử việc.

- [x] **T5.3 — Cập nhật Danh sách CV & Drawer (Lọc 2 lớp, Trùng lặp, Blacklist) (`FE`)**
  - **Files:** `CvList.jsx`, `ApplicantDrawer.jsx`, `ApplicantForm.jsx`
  - **Chi tiết:**
    - Ẩn nút **Thêm CV**, **Upload PDF** và khóa kéo-thả Kanban khi `!canUploadCv`.
    - Thêm chip lọc nhanh **"Chờ tôi duyệt"** cho Line Manager (`hrScreenResult === 'pass' && !cvResult`) và **"Chờ sơ lọc"** cho HR User.
    - Hiện cột/badge **Sơ lọc HR** vs **TP duyệt CV** rõ ràng.
    - Hiện banner vàng **"Đã từng ứng tuyển N lần"** (click mở danh sách lịch sử cũ) và banner đỏ **"CẢNH BÁO BLACKLIST"** kèm lý do; thêm nút **Gắn/Gỡ Blacklist** (có modal nhập lý do) chỉ hiện cho `canBlacklist` (HR Manager).

- [x] **T5.4 — Cập nhật Danh sách PV & Offer/Nhận việc (Offer Order + Chuyển Thử việc/CTV) (`FE`)**
  - **Files:** `InterviewSlots.jsx`, `Offers.jsx`, `ApplicantDrawer.jsx`
  - **Chi tiết:**
    - `InterviewSlots.jsx`: Ẩn nút Book/Unbook với Line Manager (`!canBookSlot`), giữ quyền khai/xóa slot của chính mình.
    - Thêm block **Phiếu Đề xuất Offer (Offer Order)** khi `interviewResult === 'pass'`: Line Manager điền & bấm **Gửi Offer Order** (hiện cảnh báo đỏ nếu vượt `salary_to` của phiếu); HR Manager thấy nút **Duyệt Offer Order** / **Trả lại**; HR User thấy thẻ tóm tắt Offer Order đã duyệt + nút **Trả lại** nếu UV thương lượng.
    - `Offers.jsx`: Ẩn toàn bộ ô sửa Offer, `offerStatus`, `onboardResult`, nút **Tạo hồ sơ NV** với Line Manager; thêm ô chọn `offerStatus` (tách từ chối Offer khỏi bùng nhận việc); thêm nút **"Chuyển Đang thử việc"** (Full-time) và **"Hoàn tất bàn giao (Hired)"** (CTV/Part-time/TTS).

- [x] **T5.5 — Cập nhật Màn Cấu hình Tuyển dụng (`FE`)**
  - **File:** `frontend/src/features/recruitment/RecruitmentConfig.jsx`
  - **Chi tiết:** Bổ sung 3 card cấu hình mới (chỉ Admin/HR Manager thấy): `Chế độ chuyển CV cho Trưởng phòng` (`hr_first` / `direct_to_manager`), `Chế độ duyệt Offer Order` (`always` / `over_budget_only`), và `Cho phép HR thao tác hộ có Audit Log` (`allow_hr_proxy`).

---

#### 📦 Work Package 6: Migration `19.0.3.0.0`, Regression, Spec Sync & Deploy Online

- [x] **T6.1 — Viết Migration `19.0.3.0.0/post-migrate.py` & Bump Manifest (`BE`)**
  - **Files:** `custom-addons/hocba_recruitments/migrations/19.0.3.0.0/post-migrate.py`, `__manifest__.py`
  - **Chi tiết:** Idempotent script: tạo stage `hb_stage_probation` (nếu chưa có), backfill `partner_phone_norm` & `email_norm` bằng SQL thuần, di chuyển hồ sơ đang thử việc (> 2 ngày và đã có `employee_id` ở `probation`) sang `hb_stage_probation`, đảm bảo template `email_template_job_offer_teaching` tồn tại.

- [x] **T6.2 — Chạy toàn bộ Regression Tests (22 file cũ + 4 file mới) (`QA/BE`)** — **0 failed, 0 error(s) of 265 tests** (325 subtests).
  - Cập nhật các ca test cũ bị ảnh hưởng do siết quyền (vd `test_slot_scope.py`, `test_mail_acl.py`, `test_auto_stage.py`) khớp đúng PRD v3.0.
  - Xác nhận kết quả: `0 failed, 0 error(s)`.

- [x] **T6.3 — Cập nhật Spec & Build Deploy Docker Online (`BE/FE/DevOps`)**
  - Cập nhật [SPEC_API_RECRUITMENT.md](../../SPEC_API_RECRUITMENT.md) lên v2.0.
  - Chạy `npm run build` trong `frontend/`.
  - Upgrade module trên Neon qua endpoint trực tiếp (`-u hocba_recruitments`) và build Docker Online (`docker compose -f docker-compose.yml -f docker-compose.onl.yml up -d --build`).

---

### ═══════════════════════════════════════════════════
### PHASE 2 — STANDARDIZATION & MULTI-CHANNEL (P1 · Target `v19.0.4.0.0`)
### ═══════════════════════════════════════════════════

#### 📦 Work Package 7: Phỏng Vấn Đa Vòng, Dạy Thử (Demo Class) & Scorecard
- [ ] **T7.1 (`BE`):** Tạo model `hb.applicant.interview` (`round_no`, `round_type`, `slot_id`, `interview_mode`, `location_or_link`, `interviewer_ids`, `attendance_status`, `result`, `score_total`, `scorecard_json`, `teaching_courses`, `feedback`) + ACL `ir.model.access.csv` + đồng bộ thông tin vòng mới nhất lên `hr.applicant` (để mail mời PV render động Online/Offline + Link Meet).
- [ ] **T7.2 (`BE`):** API CRUD vòng phỏng vấn (`/applicant/<id>/interviews`) + cập nhật mẫu *Thư mời phỏng vấn* dùng biến động hình thức/địa điểm/link họp.
- [ ] **T7.3 (`FE`):** Timeline các vòng PV & form chấm điểm **Dạy thử 5 tiêu chí** (kèm chọn cấp khóa học HSK 0–6 / Tiếng Trung đi làm) trong `ApplicantDrawer.jsx`.
- [ ] **T7.4 (`QA`):** Test `test_interview_rounds_demo.py` (tạo vòng 1 → dạy thử lại lần 2 không mất lịch sử vòng 1, tính điểm trung bình, mail Online render đúng link Meet).

#### 📦 Work Package 8: Danh Mục Chuẩn, Talent Pool, Đóng Phiếu Hàng Loạt & Company Branding
- [ ] **T8.1 (`BE`):** Tạo 2 model danh mục `hb.recruitment.source` và `hb.recruitment.reject.reason` + seed data mặc định + API CRUD trong *Cấu hình tuyển dụng*.
- [ ] **T8.2 (`BE`):** API **Talent Pool** (`GET /talent-pool`, `POST /applicant/<id>/re-engage` tạo bản sao gắn `hb_request_id` mới & giữ `origin_applicant_id`).
- [ ] **T8.3 (`BE`):** API **Xử lý ứng viên dở dang khi Đóng phiếu** (`GET /request/<id>/open-applicants`, `POST /request/<id>/close-with-resolution` cho 3 lựa chọn: chuyển phiếu / tiềm năng / đóng hàng loạt).
- [ ] **T8.4 (`BE/FE`):** Màn cấu hình **Company Branding** (Tên thương hiệu, Hotline, Email, Địa chỉ cơ sở, Wifi/Giờ làm việc) + nút **"Kiểm tra kết nối SMTP / Gửi mail thử"** trong `RecruitmentConfig.jsx`.

#### 📦 Work Package 9: Tiếp Nhận CV Đa Kênh (UTM, Email IMAP, Bulk Upload PDF)
- [ ] **T9.1 (`BE`):** Mở rộng controller `/jobs/apply` đọc query params `?source=...&ctv=...&req=...` (validate `req` thuộc đúng `job_id` & đang `recruiting`), kèm nút **"Copy link ứng tuyển có gắn nguồn/CTV"** cho HR User ở tab Theo dõi tuyển dụng.
- [ ] **T9.2 (`BE`):** Override `message_new()` trên `hr.applicant` để tự động bóc SĐT từ nội dung email đến qua Incoming Mail Server (IMAP)/Alias, nhận diện nguồn (`Email / TopCV / VietnamWorks`), và gắn cờ `description='hb_cv'` cho file PDF đính kèm đầu tiên.
- [ ] **T9.3 (`BE/FE`):** API `POST /hocba-hrm/api/recruitment/cv/bulk-upload` (nhận tối đa 20 file PDF, $\le 15\text{MB}$/file) + UI kéo-thả nhiều file trên `CvList.jsx` kèm danh sách rà soát nhanh sau upload.
- [ ] **T9.4 (`QA/DevOps`):** Viết test `test_multichannel_intake.py`, migration `19.0.4.0.0`, cập nhật Spec, `npm run build` & build Docker Online.

---

### ═══════════════════════════════════════════════════
### PHASE 3 — AUTOMATION & ANALYTICS (P2 · Backlog `v19.0.5.0.0`)
### ═══════════════════════════════════════════════════

- [ ] **T10.1:** Endpoint Webhook tiếp nhận hồ sơ từ **Facebook Lead Ads / Fanpage** & **Zalo OA** (có xác thực chữ ký HMAC/Token).
- [ ] **T10.2:** Module trích xuất tự động Họ tên / SĐT / Email / Chứng chỉ HSK từ nội dung PDF khi Bulk Upload (`CV Parser`).
- [ ] **T10.3:** Cấu hình tính SLA theo **Ngày làm việc** (loại trừ Chủ nhật & Ngày lễ từ lịch công ty).
- [ ] **T10.4:** Dashboard Báo cáo Tuyển dụng (Sheet 7.9): Phễu chuyển đổi, Time-to-Hire, Offer Acceptance Rate, Show-up/No-show Rate, Hiệu quả theo Nguồn & CTV.

---

## 4. KỊCH BẢN NGHIỆM THU END-TO-END (UAT MATRIX — PHASE 1)

Chạy kiểm thử thực tế trên `http://localhost:8070` với 4 tài khoản sau khi hoàn tất Phase 1:

| # | Kịch bản UAT | Tài khoản thao tác | Kết quả kỳ vọng |
|---|---|---|---|
| **UAT-01** | **Luồng chuẩn Full-time 3 vai** | `truongphong` → `hr.manager` → `hr.user` → `truongphong` → `hr.manager` → `hr.user` | TP tạo Order & gửi → HRM duyệt (HRU nhận chuông) → HRU bật đăng tuyển & sơ lọc CV Đạt → TP duyệt CV Pass & khai slot → HRU book slot (vẫn ở bước Mời PV) & gửi mail mời → sang PV → TP chấm Pass + gửi Offer Order → HRM duyệt Offer Order → HRU gửi mail Offer, đánh `arrived`, bấm Tạo NV (copy CV PDF sang NV) → sang Onboarding → Chuyển Đang thử việc (không báo trễ SLA) → Lên `official` bên Employees → tự sang `hired_stage` & đóng phiếu. |
| **UAT-02** | **Luồng Giảng viên Thỉnh giảng (CTV)** | `giaovu` → `hr.manager` → `hr.user` | Giáo vụ tạo Order & duyệt CV khối Giảng viên → chấm Pass + Offer Order loại `GV Thỉnh giảng` → HRU gửi mẫu mail **Offer Khối Giảng dạy** (không có COM Sales) → Tạo NV (`x_employment_status = ctv`, loại `teacher`) → Bấm **Hoàn tất bàn giao** → vào `hired_stage` & đóng phiếu 1/1. |
| **UAT-03** | **Phân quyền & Bảo mật PII** | `nv.test`, `truongphong`, `hr.user` | `nv.test` bị chặn `403` khi gọi API CV; `truongphong` không thấy tab Mail, không thêm/sửa được JD/Offer/Tạo NV; `hr.user` không duyệt được Phiếu Order, không duyệt được Offer Order, không gắn được Blacklist, không vào được Cấu hình tuyển dụng. |
| **UAT-04** | **Trùng lặp, Blacklist & Vượt khung lương** | `hr.manager`, `hr.user`, Public `/jobs` | HRM gắn Blacklist UV A → A nộp lại trên `/jobs` bằng đầu `+84` → hồ sơ mới hiện cả cảnh báo trùng lẫn banner đỏ Blacklist; TP gửi Offer Order vượt `salary_to` → hiện cảnh báo vàng và chặn sang HRU cho tới khi HRM duyệt. |
| **UAT-05** | **Ngoại lệ No-show & Rớt thử việc** | `hr.user`, `hr.manager` | UV B bị đánh `no_show` → ẩn/chặn nút Tạo NV, không đóng nhầm phiếu; NV C đang thử việc chuyển `resigned` bên Employees → `probation_result='failed'`, giảm số Đang thử việc trên phiếu, bắn chuông cho HRU/HRM/TP. |
