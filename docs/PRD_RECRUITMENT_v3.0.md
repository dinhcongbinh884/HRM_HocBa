# PRODUCT REQUIREMENTS DOCUMENT (PRD) — PHÂN HỆ TUYỂN DỤNG (RECRUITMENT v3.0)

| Thuộc tính | Nội dung |
|---|---|
| **Mã tài liệu** | `PRD-REC-003` |
| **Tên sản phẩm / Module** | Học Bá HRM — Phân hệ Tuyển dụng (`hocba_recruitments`) |
| **Phiên bản** | **3.0 (Chính thức — Chờ Review & Duyệt)** |
| **Baseline hiện tại** | `hocba_recruitments` `v19.0.2.9.0` (Odoo 19 + React SPA + Neon PostgreSQL) |
| **Tài liệu nền tảng (BRD)** | [DAC_TA_NGHIEP_VU_TUYEN_DUNG.md](DAC_TA_NGHIEP_VU_TUYEN_DUNG.md) (v3.0 — Mô hình 3 vai trò) |
| **Tài liệu kỹ thuật liên quan** | [SPEC_API_RECRUITMENT.md](SPEC_API_RECRUITMENT.md), [SPEC_USERS_AUTH.md](SPEC_USERS_AUTH.md), [SPEC_EMPLOYEES_DAC_TA_v2.1.md](SPEC_EMPLOYEES_DAC_TA_v2.1.md) |
| **Modules liên kết** | `hocba_recruitments`, `hocba_employees`, `hocba_notify`, `hocba_users`, `hocba_hrm` |
| **Ngày lập** | 17/12/2026 |
| **Trạng thái** | 🟢 Đã chốt & Duyệt triển khai Phase 1 (17/12/2026) |

### Lịch sử thay đổi
| Phiên bản | Ngày | Nội dung |
|---|---|---|
| 1.0 | 16/06/2026 | Số hóa quy trình 10 bước từ Excel (sheet 7.1–7.8) — `SPEC_API_RECRUITMENT.md`. |
| 2.0 | 08/2026 | Bổ sung Cấu hình tuyển dụng, SLA/Thông báo quá hạn, Theo dõi theo phiếu (`hb_request_id`), Kết quả nhận việc (`onboard_result`), Khung giờ PV ca tối. |
| **3.0** | **17/12/2026** | **Nâng cấp PRD chính thức:** Chuẩn hóa phân quyền 3 vai trò (`Trưởng phòng/Giáo vụ` ↔ `HR Manager` ↔ `HR User`), lọc CV 2 lớp, luồng **Offer Order**, tách bước Thử việc khỏi Onboarding, xử lý rớt thử việc & GV CTV/Part-time, chống trùng/Blacklist, bảo mật PII, Dạy thử đa vòng & Tiếp nhận CV đa kênh. |

---

## 1. BỐI CẢNH & BÀI TOÁN SẢN PHẨM (PROBLEM STATEMENT)

### 1.1. Hiện trạng (As-Is — `v19.0.2.9.0`)
Phân hệ `hocba_recruitments` đã vận hành ổn định các chức năng cơ bản (8 tab SPA, cổng công khai `/jobs`, 10 bước pipeline, slot phỏng vấn ca tối, 4 mẫu mail, liên kết tạo `hr.employee`). Tuy nhiên, đối chiếu thực tiễn vận hành Trung tâm Tiếng Trung Học Bá (~170 nhân sự, 2 khối Hành chính & Giảng dạy) và kiểm toán mã nguồn hiện tại cho thấy **7 vấn đề cốt lõi cần giải quyết**:

1. **Chồng chéo phân quyền (`_is_recruiter()` quá rộng):** Hiện `controllers/main.py` gộp chung `_is_hr()` và `_is_dept_manager()` vào `_is_recruiter()`. Hệ quả: Trưởng phòng vẫn tạo/sửa/đăng tuyển Kho JD, tự upload CV, kéo-thả mọi stage, gửi mail, sửa Offer và bấm **Tạo hồ sơ nhân viên**; đồng thời vai trò **Giáo vụ (`group_hocba_giaovu`)** chưa có phạm vi tuyển dụng khối Giảng viên, và `hr.group_hr_user` tách chưa rõ với `hr.group_hr_manager`.
2. **Thiếu 2 điểm bàn giao nghiệp vụ (Handoffs):**
   - Chỉ có 1 ô `cv_filter_result` → không tách được **HR User sơ lọc vòng 1** và **Trưởng phòng/Giáo vụ duyệt CV chuyên môn**.
   - Chỉ có 1 ô `offer_content` (text tự do) → không có luồng **Offer Order** (Trưởng phòng đề xuất chế độ → HR Manager kiểm soát khung lương → HR User gửi Offer chính thức), dẫn tới rủi ro vượt ngân sách hoặc gửi nhầm mẫu Offer có COM Sales cho Giảng viên.
3. **Xung đột SLA ở bước `Onboarding` (Lỗi logic P0):** Bước `hb_stage_onboarding` đặt `sla_days = 2` (hội nhập 2 ngày đầu), nhưng ứng viên phải nằm tại đây suốt **60 ngày thử việc** chờ `hr.employee.x_employment_status == 'official'` → sinh **báo động giả "Quá hạn SLA"** suốt 58 ngày và spam chuông `CRON-REC-001`.
4. **Đứt gãy vòng đời khi Rớt thử việc & Tuyển GV Thỉnh giảng/CTV (Lỗi logic P0):**
   - NV nghỉ/rớt thử việc (`resigned`/`exiting`) bên `hocba_employees` không báo ngược về tuyển dụng → hồ sơ treo mãi ở `Onboarding`, số liệu "Đang thử việc" sai.
   - GV Thỉnh giảng / CTV / Part-time / TTS không bao giờ lên `official` → phiếu tuyển CTV không bao giờ trừ chỉ tiêu (`hired_stage`) và không tự đóng.
5. **Thiếu kiểm soát chất lượng dữ liệu & Bảo mật PII:** Chưa cảnh báo CV trùng SĐT/Email, chưa có **Blacklist**; API `GET /cv` hiện trả toàn bộ SĐT/Email cho mọi user đăng nhập ngoài nhóm tuyển dụng; đổi `job_id` giữa chừng không đồng bộ lại `hb_request_id`.
6. **Chưa hỗ trợ Phỏng vấn đa vòng / Dạy thử (Demo Class):** Chỉ có 1 bộ trường PV trên `hr.applicant` → tổ chức Dạy thử lần 1/lần 2 hoặc PV 2 vòng sẽ ghi đè mất lịch sử vòng trước; thiếu hình thức PV Online/Offline + Link Meet (mail đang hardcode địa chỉ 360 Giải Phóng).
7. **Tiếp nhận CV nguồn ngoài còn thủ công:** HR phải nhập tay từng CV từ Email, TopCV, Group Facebook, Zalo dẫn đến tốn thời gian và không đo được hiệu quả nguồn / hoa hồng CTV.

---

## 2. MỤC TIÊU SẢN PHẨM & CHỈ SỐ THÀNH CÔNG (SUCCESS METRICS / KPIs)

| # | Mục tiêu sản phẩm | Chỉ số đo lường (KPI) | Baseline (As-Is) | Mục tiêu (Target) |
|---|---|---|---|---|
| **G1** | Kiểm soát chéo & Bảo mật chặt chẽ theo 3 vai trò | Số thao tác trái thẩm quyền (TP sửa JD/Offer/tạo NV) & sự cố lộ PII ngoài phạm vi | Không kiểm soát | **0 sự cố (100% chặn ở BE + ẩn ở FE)** |
| **G2** | Loại bỏ báo động giả SLA & Sai lệch chỉ tiêu | Tỷ lệ cảnh báo quá hạn SLA giả ở bước Onboarding; Tỷ lệ sai lệch số lượng Đang thử việc / Đã tuyển CTV | ~100% NV thử việc bị báo trễ từ ngày 3 | **0% cảnh báo giả; 100% khớp trạng thái với `hocba_employees`** |
| **G3** | Tăng tốc độ xử lý & Minh bạch bàn giao | Thời gian trung bình từ lúc nhận CV → Trưởng phòng duyệt (`Time-to-Screen`); Tỷ lệ CV có đầy đủ Offer Order được duyệt trước khi gửi Offer | Không đo được / trao đổi qua Zalo | **≥ 90% CV xử lý trong ≤ 24h; 100% Offer có Offer Order được ghi nhận** |
| **G4** | Chống trùng lặp & Nâng chất lượng nguồn tuyển | Tỷ lệ phát hiện CV trùng SĐT/Email & Blacklist; Tỷ lệ CV gắn đúng Nguồn + Phiếu Order | 0% tự động phát hiện trùng | **100% tự động cảnh báo trùng/Blacklist; ≥ 95% CV có mã Nguồn chuẩn** |
| **G5** | Tự động hóa tiếp nhận CV đa kênh (Phase 2) | Tỷ lệ giảm thời gian nhập liệu thủ công CV từ Email/TopCV/Zalo/FB | 100% nhập tay | **Giảm ≥ 60% thời gian tạo hồ sơ CV nguồn ngoài** |

---

## 3. VAI TRÒ NGƯỜI DÙNG & MA TRẬN PHÂN QUYỀN (RBAC + DATA SCOPE)

### 3.1. Ánh xạ Vai trò nghiệp vụ ↔ Nhóm quyền Odoo 19

| Vai trò | Nhận diện kỹ thuật (Backend) | Helper đề xuất (`controllers/main.py`) | Phạm vi dữ liệu |
|---|---|---|---|
| **Admin** | `base.group_system` | `_is_admin()` | Toàn công ty |
| **HR Manager** | `hr.group_hr_manager` *(hoặc Admin)* | `_is_hr_manager()` | Toàn công ty |
| **HR User** *(HCNS / Tuyển dụng)* | `hr.group_hr_user` HOẶC `hr_recruitment.group_hr_recruitment_user` *(hoặc HR Manager/Admin)* | `_is_hr_user()` | Toàn công ty |
| **Trưởng phòng / Giáo vụ** | `hr.department.manager_id == user.employee_id` (+ phòng con) **HOẶC** `hocba_employees.group_hocba_giaovu` *(phạm vi khối Giảng viên / phòng gắn cờ đào tạo)* | `_is_line_manager()` | Chỉ phòng ban quản lý / khối Giảng viên |
| **Nhân viên thường / CTV** | `base.group_user` (không thuộc các nhóm trên) | — | **Không có quyền truy cập dữ liệu tuyển dụng nội bộ** (`403` trên API nhạy cảm; ẩn tab Tuyển dụng ở Sidebar) |
| **Ứng viên (Public)** | `auth='public'` | — | Chỉ xem vị trí `is_published=True` & nộp đơn tại `/jobs` |

### 3.2. Ma trận Thẩm quyền & Hiển thị giao diện SPA (Role Matrix)

*(Ký hiệu: **Full** = Xem + Tạo + Sửa + Hành động · **Own** = Chỉ trong phạm vi phòng mình · **View** = Chỉ xem Read-Only · **Hide** = Ẩn tab/nút ở FE & chặn `403` ở BE · **Proxy** = Làm hộ khi bật `allow_hr_proxy` + ghi Audit Log).*

| Màn hình / Chức năng | Admin / HR Manager | HR User | Trưởng phòng / Giáo vụ |
|---|---|---|---|
| **Tab: Kho quản lý JD** (`JdLibrary`) | Full | Full | **View** *(ẩn nút Thêm/Sửa/Đăng tuyển)* |
| **Tab: Phiếu yêu cầu** (`Requests`) — Tạo & Gửi duyệt | Full *(tạo thay được)* | Full *(tạo hộ)* | **Own** *(chỉ sửa khi `draft`)* |
| **Tab: Phiếu yêu cầu** — Duyệt / Từ chối / Đóng / Mở nháp | **Full** | Đóng phiếu *(nếu được ủy quyền)* / View | **Hide** *(chỉ xem trạng thái)* |
| **Tab: Theo dõi tuyển dụng** (`RequestTracking`) | Full *(mọi phòng)* | Full *(mọi phòng + bật/tắt đăng tuyển)* | **Own** *(chỉ xem, ẩn nút Đăng tuyển)* |
| **Tab: Danh sách CV** — Up CV / Tạo tay / Sơ lọc vòng 1 (`hr_screen_result`) / Đổi stage | Full | Full | **Hide** *(không tạo/up CV, không kéo stage tự do)* |
| **Tab: Danh sách CV** — Duyệt CV chuyên môn (`cv_filter_result`) | Full *(làm thay TP)* | Proxy *(nếu bật)* | **Own** *(tab lọc nhanh "Chờ tôi duyệt")* |
| **Tab: Danh sách CV** — Gắn / Gỡ Blacklist | **Full** | **View** *(thấy cảnh báo đỏ)* | **View** *(thấy cảnh báo đỏ)* |
| **Tab: Danh sách PV** — Khai báo / Xóa lịch rảnh (`hb.interview.slot`) | Full | Full *(khai hộ)* | **Own** *(slot của mình / phòng mình)* |
| **Tab: Danh sách PV** — Gọi điện (`call_status`), Book/Unbook slot | Full | **Full** | **View** *(chỉ xem lịch đã book cho mình)* |
| **Tab: Danh sách PV** — Chấm `attendance_status`, `interview_result`, Dạy thử & **Gửi Offer Order** | Full *(làm thay TP)* | Proxy *(nếu bật)* | **Own** |
| **Offer Order** — Duyệt / Trả lại (`approve` / `return`) | **Full** | Trả lại *(khi thiếu thông tin / UV counter-offer)* | **View** *(chỉ sửa lại khi bị `returned`)* |
| **Tab: Offer & Nhận việc** — Chốt Offer chính thức, `offer_status`, `onboard_result`, **Tạo hồ sơ NV** | Full | **Full** | **Own (View)** *(ẩn nút sửa & nút Tạo hồ sơ NV)* |
| **Tab: Mail mẫu & Lịch sử gửi mail** (`MailTemplates`, `MailLogs`) | Full | **Full** | **Hide** *(ẩn hoàn toàn 2 tab)* |
| **Sidebar: Cấu hình tuyển dụng** (`RecruitmentConfig`) | **Full** | **Hide** | **Hide** |

---

## 4. PHẠM VI TRIỂN KHAI THEO GIAI ĐOẠN (RELEASE PHASING)

Để giảm rủi ro khi upgrade lên DB Neon thực tế và cho phép khách hàng nghiệm thu cuốn chiếu, sản phẩm được chia thành **3 Phase**:

| Phase | Mục tiêu | Epics / Tính năng nằm trong phạm vi (In-Scope) | Mục tiêu version |
|---|---|---|---|
| **Phase 1 — MVP Core (P0)** *(Ưu tiên triển khai ngay)* | Vá triệt để lỗi logic vòng đời, tách rạch ròi 3 vai trò, bổ sung Lọc CV 2 lớp, Offer Order, chống trùng/Blacklist & bảo mật PII | **E1:** Phân quyền 3 vai trò + Giáo vụ + PII Masking<br>**E2:** Lọc CV 2 lớp + Chống trùng SĐT/Email + Blacklist<br>**E3:** Offer Order 3 điểm chạm + Mẫu mail Offer tách khối (GV vs VP/Sales)<br>**E4:** Tách bước `Đang thử việc` khỏi `Onboarding` + Hook Rớt thử việc + Luật `hired_stage` cho CTV/Thỉnh giảng + Sync `hb_request_id` khi đổi `job_id` | `19.0.3.0.0` |
| **Phase 2 — Standardization & Multi-Channel (P1)** | Chuẩn hóa đặc thù Trung tâm Giáo dục (Dạy thử đa vòng, Scorecard, Online PV) & tự động hóa đầu vào CV | **E5:** Phỏng vấn đa vòng & Phiếu chấm Dạy thử (`hb.applicant.interview`) + Hình thức PV Online/Offline & Link Meet<br>**E6:** Danh mục Nguồn ứng viên, Lý do loại chuẩn, Kho Tiềm năng (Talent Pool), Xử lý hàng loạt khi đóng phiếu & Company Branding cho Mail<br>**E7:** Tiếp nhận CV đa kênh: UTM/CTV trên `/jobs/apply`, Email IMAP/Alias tự tạo CV, Bulk Upload PDF nhiều file | `19.0.4.0.0` |
| **Phase 3 — Automation & Analytics (P2)** *(Ngoài phạm vi Phase 1–2)* | Tích hợp nền tảng ngoài & quản trị phân tích nâng cao | **E8:** Webhook Facebook Lead Ads & Zalo OA, CV Parser tự bóc thông tin PDF, Đếm SLA theo ngày làm việc (trừ CN/Lễ), Dashboard Báo cáo Tuyển dụng (Sheet 7.9) | `19.0.5.0.0` |

---

## 5. ĐẶC TẢ YÊU CẦU CHỨC NĂNG CHI TIẾT (EARS FORMAT)

*(Quy ước EARS chuẩn của dự án: `THE system SHALL`, `WHEN`, `WHILE`, `WHERE ... IS ENABLED`, `WHERE <error>` ★ Unwanted behavior).*

### Epic 1 (P0): Phân quyền 3 Vai trò, Phạm vi Giáo vụ & Bảo mật PII

- **FR-REC-001 (Tách quyền HR Manager / HR User / Line Manager):**  
  `THE system SHALL` tách biệt 3 cấp quyền trên toàn bộ endpoints `/hocba-hrm/api/recruitment/*`: `_is_hr_manager()`, `_is_hr_user()`, và `_is_line_manager()` (bao gồm `hr.department.manager_id` + phòng con VÀ nhóm `hocba_employees.group_hocba_giaovu` cho khối Giảng viên).
- **FR-REC-002 (Khóa quyền nghiệp vụ thuần HR với Trưởng phòng/Giáo vụ):** ★  
  `WHERE` người dùng chỉ có vai trò `Trưởng phòng / Giáo vụ` gọi API ghi lên Kho JD (`POST /jobs`, `POST /job/<id>`), tạo/upload CV (`POST /cv`, `POST /cv-file`), kéo-thả stage (`POST /stage`), book/unbook slot (`POST /book`, `POST /unbook`), quản lý/gửi mail (`/mail-templates*`, `/mail/log-sent`), cập nhật Offer chính thức (`offer_content`, `start_date`, `onboard_result`), hoặc tạo hồ sơ NV (`POST /create-employee`), `THE system SHALL` từ chối với HTTP `403 Forbidden` và thông báo tiếng Việt rõ ràng.
- **FR-REC-003 (Chặn sửa Phiếu Order sau khi gửi):** ★  
  `WHILE` `hb.recruitment.request.state != 'draft'`, `WHERE` `Trưởng phòng / Giáo vụ` gửi yêu cầu chỉnh sửa phiếu (`POST /request/<id>`), `THE system SHALL` từ chối với HTTP `400/403` ("Chỉ được sửa phiếu khi đang ở trạng thái Nháp").
- **FR-REC-004 (Duyệt Phiếu Order chỉ dành cho HR Manager):** ★  
  `WHERE` `HR User` (không thuộc `hr.group_hr_manager` và không phải Admin) gọi `approve` hoặc `refuse` trên Phiếu Order, `THE system SHALL` từ chối với HTTP `403 Forbidden`.
- **FR-REC-005 (Bảo mật dữ liệu cá nhân PII):** ★  
  `WHERE` người dùng đăng nhập không thuộc `_is_hr_user()` và không phải `_is_line_manager()` của phòng ban ứng viên gọi `GET /cv`, `GET /applicant/<id>`, hoặc `GET /request/<id>/applicants`, `THE system SHALL` từ chối truy cập `403 Forbidden` (không để lộ `partner_phone`, `email_from`, file CV PDF ra ngoài phạm vi).
- **FR-REC-006 (Validation dữ liệu Phiếu Order):** ★  
  `WHERE` Phiếu Order có `qty_expected <= 0`, hoặc `salary_from > 0` và `salary_to > 0` nhưng `salary_from > salary_to`, `THE system SHALL` chặn lưu với `ValidationError`.
- **FR-REC-007 (Giao diện SPA thích ứng vai trò):**  
  `WHEN` người dùng mở màn Tuyển dụng, `THE system SHALL` trả về đối tượng quyền chi tiết (`capabilities: { isHrManager, isHrUser, isLineManager, canManageJd, canApproveRequest, canUploadCv, canScreenCv, canReviewCv, canManageSlots, canBookSlot, canSubmitOfferOrder, canApproveOfferOrder, canManageOffer, canCreateEmployee, canManageMail, canBlacklist }`) để SPA ẩn đúng các tab/nút ngoài thẩm quyền.

**Acceptance Criteria (E1):**
- [ ] `Trưởng phòng` đăng nhập SPA: không thấy tab *Mail mẫu* và *Lịch sử gửi mail*; ở *Kho JD* không thấy nút Thêm/Sửa; ở *Danh sách CV* không thấy nút Thêm CV, không kéo được thẻ Kanban; gọi API `POST /create-employee` trực tiếp trả `403`.
- [ ] `Giáo vụ` (`group_hocba_giaovu`) thấy và duyệt được CV/phiếu của khối Giảng viên, nhưng nhận `403` khi truy cập phiếu phòng Kinh doanh/Kế toán.
- [ ] `Nhân viên thường` (`nv.test`) gọi `GET /hocba-hrm/api/recruitment/cv` nhận `403` (không rò rỉ SĐT/Email).

---

### Epic 2 (P0): Lọc CV 2 Lớp, Chống Trùng Lặp & Danh Sách Đen (Blacklist)

- **FR-REC-008 (Tách Sơ lọc HR User và Duyệt CV chuyên môn):**  
  `THE system SHALL` bổ sung trường `hr_screen_result` (`pending | pass | fail`) trên `hr.applicant` do `HR User` cập nhật, tách biệt với `cv_filter_result` (`pass | fail | potential | contact_later`) do `Trưởng phòng / Giáo vụ` (hoặc `HR Manager` làm thay) cập nhật.
- **FR-REC-009 (Chế độ điều tuyến CV cấu hình được):**  
  `WHERE` cấu hình `hocba_recruitments.cv_routing_mode == 'hr_first'` (mặc định), `WHEN` `HR User` đặt `hr_screen_result = 'pass'`, `THE system SHALL` hiển thị CV trong bộ lọc **"Chờ tôi duyệt"** của `Trưởng phòng / Giáo vụ` và bắn thông báo chuông (`kind='cv_pending_review'`). `WHERE` `cv_routing_mode == 'direct_to_manager'`, `WHEN` CV mới được tạo từ `/jobs`, `THE system SHALL` tự động đánh dấu sẵn sàng cho `Trưởng phòng / Giáo vụ` duyệt và bắn chuông ngay.
- **FR-REC-010 (Sửa luật tự chuyển bước sau duyệt CV):**  
  `WHEN` `Trưởng phòng / Giáo vụ` đặt `cv_filter_result = 'pass'`, `THE system SHALL` tự động chuyển stage từ `hb_stage_screening` → `hb_stage_schedule` và bắn chuông (`kind='cv_approved'`) cho `HR User`. `WHEN` đặt `cv_filter_result = 'fail'`, `THE system SHALL` bắn chuông (`kind='cv_rejected'`) báo `HR User`.
- **FR-REC-011 (Phát hiện trùng lặp CV theo SĐT/Email):**  
  `THE system SHALL` chuẩn hóa số điện thoại (`partner_phone_norm`: bỏ khoảng trắng/dấu gạch, quy `+84`/`84` đầu số về `0`) và email (`email_norm`: lowercase/trim). `WHEN` hiển thị danh sách hoặc chi tiết ứng viên, `THE system SHALL` trả về `duplicateCount` và danh sách `previousApplications` (id, vị trí, ngày nộp, kết quả lọc/PV, trạng thái blacklist) nếu có ≥ 1 hồ sơ khác trùng SĐT hoặc Email.
- **FR-REC-012 (Danh sách đen — Blacklist):**  
  `THE system SHALL` bổ sung `is_blacklisted` (Boolean), `blacklist_reason` (Text), `blacklisted_by` (Many2one `res.users`), `blacklisted_at` (Datetime). `WHERE` user không phải `HR Manager / Admin` cố gắng bật/tắt `is_blacklisted`, `THE system SHALL` từ chối `403`. `WHERE` bật `is_blacklisted = True` mà `blacklist_reason` rỗng, `THE system SHALL` từ chối `400`. `WHEN` ứng viên trùng SĐT/Email với bản ghi đang bị Blacklist nộp hồ sơ mới, `THE system SHALL` tự động gắn cờ cảnh báo đỏ `matchedBlacklist = True` kèm lý do gốc trên hồ sơ mới.
- **FR-REC-013 (Cơ chế thao tác hộ có Audit Log):**  
  `WHERE` cấu hình `hocba_recruitments.allow_hr_proxy` được bật (`True`, mặc định), `WHEN` `HR User` hoặc `HR Manager` cập nhật trường thuộc vai `Trưởng phòng / Giáo vụ` (duyệt CV / chấm PV / gửi Offer Order) trên phòng ban có `manager_id` khác mình, `THE system SHALL` ghi tự động một dòng Audit Log vào `mail.message` (Chatter) nêu rõ người thao tác hộ, thời điểm và lý do (nếu có).

**Acceptance Criteria (E2):**
- [ ] Tạo 2 CV với SĐT `0901 234 567` và `+84901234567` → hệ thống nhận diện trùng (`duplicateCount = 1`) và hiển thị lịch sử hồ sơ cũ trên `ApplicantDrawer`.
- [ ] `HR Manager` gắn Blacklist cho ứng viên A → khi A nộp lại qua `/jobs`, hồ sơ mới hiện badge đỏ cảnh báo Blacklist ngay trên danh sách CV của `HR User`.
- [ ] `HR User` đặt `hr_screen_result = 'pass'` → `Trưởng phòng` nhận đúng 1 chuông thông báo và thấy CV trong chip lọc *"Chờ tôi duyệt"*.

---

### Epic 3 (P0): Luồng Offer Order 3 Điểm Chạm & Tách Mẫu Mail Offer

- **FR-REC-014 (Cấu trúc hóa Offer Order trên `hr.applicant`):**  
  `THE system SHALL` bổ sung nhóm trường **Offer Order** trên `hr.applicant`:
  - `offer_order_state`: `none` (Chưa tạo) | `submitted` (Chờ HR Manager duyệt) | `approved` (Đã duyệt — Chuyển HR User) | `returned` (Trả lại chỉnh sửa)
  - `offer_order_job_title` (Char), `offer_order_level` (Selection giống phiếu Order)
  - `offer_order_employment_type`: `fulltime` (Full-time — Thử việc → Chính thức) | `teacher_parttime` (GV Thỉnh giảng / CTV) | `office_ctv` (CTV / Part-time văn phòng) | `intern` (Thực tập sinh)
  - `offer_order_salary` (Float, VNĐ) & `offer_order_salary_detail` (Text — mô tả phụ cấp/COM/đơn giá theo cấp khóa học)
  - `offer_order_probation_months` (Integer, mặc định 2 cho full-time, 0 cho CTV)
  - `offer_order_start_date` (Date — ngày mong muốn nhận việc)
  - `offer_order_note` (Text — yêu cầu thiết bị, cơ sở, mentor)
  - `offer_order_return_reason` (Text), `offer_order_submitted_by` / `offer_order_approved_by` (Many2one `res.users`)
- **FR-REC-015 (Chuyển trạng thái & Kiểm soát khung lương Offer Order):**  
  `WHEN` `Trưởng phòng / Giáo vụ` (hoặc `HR Manager`) chấm `interview_result = 'pass'` và bấm **"Gửi Offer Order"**:
  - `THE system SHALL` kiểm tra 3 điều kiện ngoại lệ:
    1. `offerOrderOverBudget`: `offer_order_salary > hb_request_id.salary_to` (khi `salary_to > 0`).
    2. `offerOrderMissingCap`: Phiếu Order chưa khai trần lương (`not hb_request_id.salary_to` hoặc `salary_to <= 0`) — chống lách khung lương.
    3. `offerOrderScopeMismatch`: Khác cấp bậc (`offer_order_level != hb_request_id.level` khi cả hai có giá trị) hoặc đổi loại hình HĐ nâng lên `fulltime` khác yêu cầu ban đầu.
  - Cấu hình mặc định `hocba_recruitments.offer_order_approval_mode = 'over_budget_only'` (hỗ trợ chuyển sang `'always'` trên màn Cấu hình tuyển dụng).
  - `WHERE` `offer_order_approval_mode == 'always'` HOẶC có ít nhất 1 trong 3 ngoại lệ trên (và người gửi không phải `HR Manager`), `THE system SHALL` chuyển `offer_order_state = 'submitted'` và bắn chuông (`kind='offer_order_submitted'`) cho `HR Manager`.
  - `WHERE` `offer_order_approval_mode == 'over_budget_only'` VÀ không rơi vào ngoại lệ nào (hoặc người gửi là `HR Manager`), `THE system SHALL` chuyển thẳng `offer_order_state = 'approved'`, bắn chuông hành động (`kind='offer_order_approved'`) cho `HR User` và bắn chuông thông tin (`level='info'`) cho `HR Manager` (FYI).
- **FR-REC-016 (Duyệt / Trả lại Offer Order):**  
  `WHEN` `HR Manager` bấm **"Duyệt Offer Order"** → `offer_order_state = 'approved'`, bắn chuông cho `HR User` & `Trưởng phòng`.  
  `WHEN` `HR Manager` hoặc `HR User` bấm **"Trả lại Offer Order"** (bắt buộc có `reason`) → `offer_order_state = 'returned'`, mở lại quyền sửa Offer Order cho `Trưởng phòng`, bắn chuông (`kind='offer_order_returned'`).
- **FR-REC-017 (Tách `offer_status` khỏi `onboard_result`):**  
  `THE system SHALL` bổ sung `offer_status` (`pending | sent | negotiating | accepted | declined | withdrawn`) và `offer_decline_reason` (Text) để tách biệt giữa **Từ chối Offer trước ngày đi làm** và **Bùng nhận việc ngày đi làm (`onboard_result = 'no_show'`)**.
- **FR-REC-018 (Chặn gửi Offer chính thức khi Offer Order chưa duyệt — Unwanted):** ★  
  `WHERE` `offer_order_state in ('submitted', 'returned')`, `THE system SHALL` cảnh báo rõ (và chặn gửi mail Offer nếu đang ở chế độ `strict`) cho đến khi `HR Manager` duyệt `offer_order_state = 'approved'`.
- **FR-REC-019 (Tách mẫu Mail Offer theo khối Giảng dạy vs Hành chính/Sales):**  
  `THE system SHALL` bổ sung mẫu mail thứ 5 trong `data/hb_mail_templates.xml` (noupdate=1 + migration cho DB cũ): **`Thư mời nhận việc — Khối Giảng dạy - Học Bá`** (dùng biến động `{{ object.offer_order_salary_detail }}`, `{{ object.start_date }}`, không có dòng COM 1%–5.2% doanh số Sales).

**Acceptance Criteria (E3):**
- [ ] `Trưởng phòng` gửi Offer Order có mức lương `25.000.000` trên phiếu có `salary_to = 20.000.000` → hiện cảnh báo đỏ `Vượt khung lương`, chuyển sang `submitted` chờ `HR Manager` duyệt.
- [ ] `HR Manager` bấm Duyệt → `HR User` nhận chuông và thấy khối Offer Order đã duyệt trong tab *Offer & Nhận việc*.
- [ ] `HR User` gửi Offer cho ứng viên Giảng viên có thể chọn đúng mẫu *Thư mời nhận việc — Khối Giảng dạy* và preview không chứa chữ "COM doanh số".

---

### Epic 4 (P0): Sửa Lỗi Vòng Đời (Onboarding vs Thử việc, Rớt thử việc, CTV/Part-time, Đổi vị trí)

- **FR-REC-020 (Tách bước `Đang thử việc` khỏi `Onboarding`):**  
  `THE system SHALL` bổ sung stage mới `hb_stage_probation` (**"Đang thử việc"**, `sequence = 95`, `sla_days = 0`, `hired_stage = False`) nằm giữa `hb_stage_onboarding` (`sequence = 90`, `sla_days = 2`) và `hb_stage_hired` (`sequence = 100`, `hired_stage = True`).
  - `WHEN` `create-employee` được gọi cho nhân sự Full-time (`probation`): đẩy vào `hb_stage_onboarding` (2 ngày hội nhập). Khi hoàn tất hội nhập (hoặc sau nút "Chuyển Đang thử việc"), hồ sơ ở `hb_stage_probation` (không bị cảnh báo quá hạn SLA suốt 60 ngày).
  - `WHEN` `hr.employee.x_employment_status` chuyển thành `'official'`, `THE system SHALL` đẩy ứng viên từ `['hb_stage_onboarding', 'hb_stage_probation']` → `hb_stage_hired`.
- **FR-REC-021 (Hook chiều ngược khi Rớt thử việc / Nghỉ sớm):**  
  `WHEN` `hr.employee.x_employment_status` chuyển từ `'probation'` sang `'exiting'` hoặc `'resigned'` (hoặc `active = False`), `THE system SHALL`:
  1. Cập nhật `probation_result = 'failed'` trên `hr.applicant` tương ứng (nếu chưa ở `hired_stage`).
  2. Loại ứng viên này khỏi chỉ số **"Đang thử việc"** trên bảng `RequestTracking`.
  3. Bắn chuông (`kind='probation_failed'`) báo cho `HR User`, `HR Manager` và `Trưởng phòng` biết vị trí bị hụt người trong thử việc.
- **FR-REC-022 (Luật hoàn tất tuyển dụng cho CTV / GV Thỉnh giảng / Part-time / TTS):**  
  `WHEN` `create-employee` được gọi cho ứng viên có `offer_order_employment_type in ('teacher_parttime', 'office_ctv', 'intern')`:
  - `THE system SHALL` gán `hr.employee.x_employment_status` tương ứng (`ctv` / `parttime` / `intern`) và `x_employee_type_id` phù hợp (`teacher` nếu thuộc khối Giảng viên), thay vì ép cứng `'probation'`.
  - `THE system SHALL` cho phép `HR User` bấm nút **"Hoàn tất bàn giao (Hired)"** chuyển thẳng `hb_stage_onboarding → hb_stage_hired` ngay sau khi hoàn tất ký HĐ CTV/nhận lớp, trừ chỉ tiêu phiếu và kích hoạt `_hb_auto_close_if_filled()`.
- **FR-REC-023 (Copy file CV PDF sang hồ sơ nhân viên khi Onboard):**  
  `WHEN` `create-employee` tạo thành công `hr.employee`, `THE system SHALL` sao chép bản đính kèm CV mới nhất (`description='hb_cv'`) gắn sang `hr.employee` để bộ phận Nhân sự lưu trữ hồ sơ đầy đủ.
- **FR-REC-024 (Đồng bộ `hb_request_id` khi chuyển vị trí `job_id`):**  
  `WHEN` `HR User` thay đổi `job_id` trên `hr.applicant` mà `hb_request_id` hiện tại thuộc `job_id` cũ (`hb_request_id.job_id != new_job_id`), `THE system SHALL` yêu cầu xác nhận hoặc tự động gán lại sang phiếu `recruiting` mới nhất của `job_id` mới (nếu không có thì set `False`) + ghi log chatter, tránh sai lệch số liệu giữa 2 phiếu.
- **FR-REC-025 (Sửa trình tự tự đẩy bước PV khi Book Slot):**  
  `WHEN` `HR User` book slot phỏng vấn cho ứng viên đang ở `hb_stage_schedule`, `THE system SHALL` chuyển stage sang `hb_stage_invite` (Hẹn & mời phỏng vấn — **không** nhảy cóc thẳng sang `hb_stage_interview` trước khi gửi Thư mời phỏng vấn). Chỉ `WHEN` gửi **Thư mời phỏng vấn** (hoặc HR bấm xác nhận đã mời) mới đẩy `hb_stage_invite → hb_stage_interview`.

**Acceptance Criteria (E4):**
- [ ] NV thử việc bước sang ngày thứ 10 ở stage `Đang thử việc` → `slaOverdue = False`, `CRON-REC-001` **không** bắn chuông báo quá hạn.
- [ ] NV thử việc chuyển sang `resigned` bên `hocba_employees` → `hr.applicant.probation_result = 'failed'`, số lượng "Đang thử việc" trên phiếu giảm 1, HR & Trưởng phòng nhận được chuông.
- [ ] Tuyển 1 GV Thỉnh giảng (`teacher_parttime`) → tạo NV có `x_employment_status = 'ctv'`, HR User bấm Hoàn tất bàn giao → vào `hb_stage_hired` → phiếu 1/1 tự động đóng (`closed`).

---

### Epic 5 (P1 — Phase 2): Phỏng Vấn Đa Vòng, Dạy Thử (Demo Class) & Scorecard

- **FR-REC-026 (Model vòng phỏng vấn / dạy thử `hb.applicant.interview`):**  
  `THE system SHALL` tạo model `hb.applicant.interview` (One2many trên `hr.applicant`) lưu lịch sử nhiều vòng (`round_no`, `round_type`: `screening_call | interview | demo_teaching | bod_interview`, `slot_id`, `interview_mode`: `offline | online`, `location_or_link`, `interviewer_ids`, `attendance_status`: `present | reschedule | absent`, `result`: `pass | fail | potential`, `score_total`, `scorecard_json` / `score_line_ids`, `feedback`).
- **FR-REC-027 (Phiếu chấm điểm Dạy thử Giảng viên):**  
  `WHERE` `round_type == 'demo_teaching'`, `THE system SHALL` hiển thị mẫu tiêu chí chuẩn gồm 5 tiêu chí (thang 1–10): *Phát âm & Thanh điệu*, *Kiến thức chuyên môn*, *Phương pháp sư phạm*, *Tương tác & Quản lý lớp*, *Tác phong*, kèm danh sách **Cấp khóa học đủ năng lực giảng dạy** (`HSK 0–2` đến `HSK 6`, *Tiếng Trung Giao tiếp / Văn phòng / Thương mại / Logistics*) và tự tính điểm trung bình.
- **FR-REC-028 (Hình thức PV động trên Mail mời PV):**  
  `THE system SHALL` đồng bộ `interview_mode` & `interview_location_or_link` từ vòng phỏng vấn mới nhất lên `hr.applicant` để mẫu *Thư mời phỏng vấn* tự động hiển thị địa chỉ cơ sở (Offline) hoặc link họp Google Meet/Zoom/Lark (Online).

---

### Epic 6 (P1 — Phase 2): Danh Mục Chuẩn, Kho Tiềm Năng & Xử Lý Hàng Loạt Khi Đóng Phiếu

- **FR-REC-029 (Danh mục Nguồn ứng viên & Lý do loại):**  
  `THE system SHALL` cung cấp 2 danh mục cấu hình được trong màn *Cấu hình tuyển dụng*: `hb.recruitment.source` (tên nguồn, loại `organic | paid | ctv | referral`) và `hb.recruitment.reject.reason` (phân nhóm theo khâu: CV / PV / Offer / Thử việc).
- **FR-REC-030 (Kho ứng viên tiềm năng — Talent Pool):**  
  `THE system SHALL` cung cấp view/bộ lọc **Kho tiềm năng** (các ứng viên `cv_filter_result == 'potential'` hoặc `interview_result == 'potential'`), cho phép lọc theo vị trí, trình độ HSK, và có nút **"Đưa vào đợt tuyển mới"** (tạo bản sao hồ sơ mới gắn sang `hb_request_id` mới, giữ trường `origin_applicant_id` tham chiếu lịch sử cũ).
- **FR-REC-031 (Xử lý ứng viên dở dang khi Đóng phiếu):**  
  `WHEN` đóng Phiếu Order mà vẫn còn $N > 0$ ứng viên chưa kết thúc (chưa `hired` và chưa `fail`), `THE system SHALL` hiển thị danh sách $N$ ứng viên trên popup xác nhận với 3 thao tác hàng loạt: *(1) Chuyển sang phiếu khác đang mở*, *(2) Đánh dấu Tiềm năng*, *(3) Đóng hồ sơ & mở gửi mail cảm ơn hàng loạt*.
- **FR-REC-032 (Cấu hình Thương hiệu tuyển dụng — Company Branding):**  
  `THE system SHALL` lưu tập trung các tham số `ir.config_parameter` (Tên thương hiệu, Hotline, Email tuyển dụng, Địa chỉ mặc định, Thông tin Wifi/Giờ làm việc) và màn hình kiểm tra trạng thái **SMTP** trực quan (có nút "Gửi mail thử") trong *Cấu hình tuyển dụng*.

---

### Epic 7 (P1 — Phase 2): Tiếp Nhận CV Đa Kênh (UTM, Email IMAP, Bulk Upload)

- **FR-REC-033 (Link ứng tuyển gắn sẵn Nguồn, CTV & Phiếu Order):**  
  `WHEN` ứng viên mở `/jobs/apply/<slug>?source=<code>&ctv=<name>&req=<id>`, `THE system SHALL` tự động đọc tham số query và điền `source_id`, `ctv_tuyen_dung`, `hb_request_id` (nếu phiếu thuộc đúng job và đang `recruiting`) vào hồ sơ `hr.applicant` khi submit.
- **FR-REC-034 (Tự động kéo CV từ Email tuyển dụng qua IMAP/Alias):**  
  `WHEN` email gửi đến hòm thư tuyển dụng đã cấu hình Incoming Mail Server + Alias `hr.applicant`, `THE system SHALL` tự tạo hồ sơ `hr.applicant` (nguồn = `Email / TopCV / VietnamWorks` suy luận từ người gửi/tiêu đề), tự trích xuất SĐT bằng regex từ nội dung thư, và tự đánh dấu file PDF đính kèm đầu tiên là `description = 'hb_cv'`.
- **FR-REC-035 (Upload hàng loạt nhiều file CV PDF — Bulk Upload):**  
  `WHEN` `HR User` kéo-thả nhiều file PDF (tối đa 20 file/lượt, mỗi file $\le 15\text{MB}$) vào màn *Danh sách CV* kèm vị trí/phiếu đích, `THE system SHALL` tạo đồng loạt bản ghi `hr.applicant`, đính kèm từng file `hb_cv`, tự điền tên gợi ý từ tên file/nội dung PDF và trả về danh sách hồ sơ mới tạo để HR rà soát nhanh.

---

## 6. MA TRẬN THÔNG BÁO CHUÔNG (`hocba_notify` HANDOFFS)

| Sự kiện | `kind` | Người nhận | `target_tab` | `dedup_key` |
|---|---|---|---|---|
| Trưởng phòng gửi Phiếu Order | `request_submitted` | HR Manager | `requests` | `rec_request_<id>_submitted` |
| HR Manager duyệt Phiếu Order | `request_approved` | Trưởng phòng (requester) + HR User | `requests` | `rec_request_<id>_approved` |
| HR User sơ lọc CV Đạt | `cv_pending_review` | Trưởng phòng/Giáo vụ phòng ban *(fallback HR Manager)* | `cv` | `rec_cv_review_<app_id>` |
| Trưởng phòng duyệt CV Pass / Fail | `cv_reviewed` | HR User | `cv` | `rec_cv_reviewed_<app_id>` |
| HR User chốt lịch & gửi Thư mời PV | `interview_scheduled` | Người phỏng vấn (Trưởng phòng/Giáo vụ) | `interviews` | `rec_pv_sched_<app_id>_<date>` |
| Trưởng phòng gửi Offer Order | `offer_order_submitted` | HR Manager | `offers` | `rec_offer_order_sub_<app_id>` |
| HR Manager duyệt Offer Order | `offer_order_approved` | HR User + Trưởng phòng | `offers` | `rec_offer_order_app_<app_id>` |
| HR Manager / HR User trả lại Offer Order | `offer_order_returned` | Trưởng phòng / Giáo vụ | `interviews` | `rec_offer_order_ret_<app_id>` |
| Nhân viên rớt thử việc / nghỉ sớm | `probation_failed` | HR User + HR Manager + Trưởng phòng | `jobs` | `rec_prob_fail_<app_id>` |
| CV quá hạn SLA (`CRON-REC-001`) | `recruitment_overdue` | Theo `overdue_notify_mode` | `cv` | `rec_overdue_<app_id>` |

---

## 7. YÊU CẦU PHI CHỨC NĂNG (NON-FUNCTIONAL REQUIREMENTS — NFRs)

| Hạng mục | Chỉ tiêu cụ thể (Measurable Target) |
|---|---|
| **Hiệu năng (Performance)** | • API đọc danh sách (`GET /cv`, `GET /jobs`, `GET /requests`) thời gian phản hồi p95 **< 500 ms** với tập dữ liệu $\le 5.000$ ứng viên và $\le 200$ phiếu.<br>• Mọi truy vấn đếm tổng hợp bắt buộc dùng `_read_group` (tối đa $\le 5$ SQL queries/request, tuyệt đối không N+1 query).<br>• Đánh `index=True` trên `hb_request_id`, `partner_phone_norm`, `email_norm`, `is_blacklisted`, `offer_order_state`. |
| **Bảo mật & Quyền riêng tư (Security & Privacy)** | • Kiểm tra quyền bắt buộc ở **Backend** (`403 Forbidden`) trước mọi thao tác đọc/ghi; ẩn nút trên Frontend chỉ là lớp UX.<br>• Tuân thủ Nghị định 13/2023/NĐ-CP về dữ liệu cá nhân: chặn hoàn toàn user ngoài phạm vi truy cập SĐT/Email/file CV của ứng viên.<br>• Toàn bộ nội dung HTML/Chatter được sanitize bằng `markupsafe.escape` / `Markup`, tránh XSS. |
| **Toàn vẹn dữ liệu & Migration (Reliability)** | • Các trường mới nullable không làm hỏng dữ liệu cũ trên DB Neon.<br>• Mọi migration script (`post-migrate.py`) phải **idempotent** (chạy lại nhiều lần không sai lệch dữ liệu) và nâng cấp DDL trên Neon qua **endpoint trực tiếp** (bỏ `-pooler`).<br>• Giữ nguyên và mở rộng bộ test tự động (`--test-tags /hocba_recruitments`): **100% PASS (`0 failed, 0 errors`)**. |
| **Giới hạn tài nguyên** | • File CV PDF tải lên tối đa **15 MB/file**; Bulk Upload tối đa **20 file/lượt**.<br>• Múi giờ chuẩn hóa đối xứng `Asia/Ho_Chi_Minh` ↔ UTC cho mọi lịch hẹn & cron. |
| **Khả năng bảo trì (Maintainability)** | • Tuân thủ `docs/QUY_UOC_FRONTEND.md` (camelCase JSON, ngày ISO `YYYY-MM-DD`, lỗi `{error, message}`).<br>• Không hardcode chuỗi nhãn tiếng Việt ở Frontend; mọi Selection label trả từ API meta. |

---

## 8. RỦI RO, PHỤ THUỘC & ĐIỂM CẦN CHỐT TRƯỚC KHI CODE

| # | Rủi ro / Phụ thuộc | Mức độ | Biện pháp giảm thiểu |
|---|---|---|---|
| **1** | **Phòng Giảng viên chưa gán `manager_id` trên dữ liệu thật** | Cao | Kích hoạt phạm vi **Giáo vụ (`group_hocba_giaovu`)** cho khối Giảng viên + cơ chế fallback cho **HR Manager** duyệt/nhận thông báo thay khi phòng trống `manager_id`. |
| **2** | **Test regression các bài test cũ (22 file test đang tồn tại)** | Cao | Khi siết `_is_recruiter()` thành 3 vai trò và tách stage `hb_stage_probation`, cần chạy toàn bộ 22 test suite cũ và cập nhật các ca test đang giả định `Trưởng phòng` bấm được `create-employee` hoặc `POST /jobs`. |
| **3** | **Khách hàng chưa cấu hình SMTP thật trên môi trường Online** | Trung bình | Giữ tương thích cả 2 luồng gửi mail: gửi qua SMTP (`/send`) và gửi qua Gmail redirect (`/log-sent`), đồng thời thêm kiểm tra trạng thái SMTP ở Phase 2. |
| **4** | **Migration thêm stage `hb_stage_probation` trên DB có sẵn** | Trung bình | Migration `19.0.3.0.0/post-migrate.py` tự chèn stage `Đang thử việc` (`sequence=95`, `sla_days=0`) và chuyển các ứng viên đang ở `hb_stage_onboarding` đã tạo `hr.employee` quá 2 ngày sang `hb_stage_probation` (idempotent). |

### Quyết định đã chốt (Sign-Off — 17/12/2026)
1. **Chế độ duyệt Offer Order mặc định:** ✅ Chốt **`over_budget_only`** (kèm 3 điều kiện ngoại lệ bắt buộc HR Manager duyệt: vượt `salary_to`, phiếu Order bỏ trống `salary_to`, hoặc lệch cấp bậc/loại hình HĐ; giữ tùy chọn `always` trên Cấu hình tuyển dụng; bắn chuông FYI cho HR Manager khi tự thông qua).
2. **Chế độ sơ lọc CV mặc định:** ✅ Chốt **`hr_first`** (HR User sơ lọc đạt mới đẩy lên Trưởng phòng/Giáo vụ; giữ tùy chọn `direct_to_manager` trên Cấu hình).
3. **Thứ tự triển khai:** ✅ Triển khai trọn gói **Phase 1 (MVP Core — WP1 → WP6)**, kiểm thử & build Docker Online (`http://localhost:8070`), nghiệm thu xong mới chuyển sang **Phase 2**.
