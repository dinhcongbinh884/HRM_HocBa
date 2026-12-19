# Đặc tả API domain — `recruitment` (Tuyển dụng)

**Domain:** `recruitment`
**Owner:** Việt · **Module backend:** `hocba_recruitments` · **Màn FE:** `features/recruitment/`
**Phiên bản:** 2.2 (Phase 1 Closed + Kanban Auto-Stage v19.0.3.1.0) · **Ngày:** 18/12/2026 · **Trạng thái:** Đã implement (`hocba_recruitments` `v19.0.3.1.0`)

---

## 1. Phạm vi

Màn Tuyển dụng (SPA) được tổ chức theo **4 tab quy trình tuần tự + 1 mục Kho & Tiện ích** (kèm thanh **Việc cần xử lý hôm nay** cá nhân hóa theo 3 vai trò ngay đầu trang), dữ liệu lấy trực tiếp từ Odoo (DB Neon) qua API:

| # | Tab | Component | Endpoint chính |
|---|---|---|---|
| 1 | **Đợt tuyển dụng** *(gộp Phiếu yêu cầu + Theo dõi tuyển dụng)* | `Campaigns` | `GET /requests` *(kèm funnel stats & trạng thái đăng tuyển)* + `/jobs` (toggle publish) |
| 2 | **Ứng viên & Lọc CV** | `CvList` + `ApplicantDrawer` (360°) | `GET /cv` (+ create/update/stage/cv-file/blacklist) |
| 3 | **Phỏng vấn** *(Split-view hàng chờ xếp lịch + Lịch tuần · Chấm kết quả PV)* | `InterviewSlots` | `GET /interview-slots` + `GET /cv` |
| 4 | **Offer & Nhận việc** *(3 chặng: Đề xuất → Gửi Offer → Thử việc & Bàn giao)* | `Offers` | `GET /cv` + `/offer-order/*`, `/to-probation`, `/complete-handover`, `/create-employee` |
| 5 | **Kho & Tiện ích** *(sub-tab: Kho JD · Danh sách đen · Mail mẫu · Lịch sử mail)* | `LibraryHub` (`JdLibrary`, `BlacklistPanel`, `MailTemplates`, `MailLogs`) | `GET /jobs`, `GET /blacklist`, `GET /mail-templates`, `GET /mail-logs` |
| — | **Action Queue đầu trang** | `Recruitment` | `GET /summary` |

## 2. Nguồn dữ liệu (model Odoo)

| Dữ liệu | Model | Ghi chú |
|---|---|---|
| Ứng viên / CV | `hr.applicant` (mở rộng) | `date_received`, `ctv_tuyen_dung`, `cv_link`, `cv_filter_result`, `call_status`, `interview_*`, `attendance_status`, `interview_result`, `offer_content`, `start_date`… |
| File CV (PDF) | `ir.attachment` | `res_model=hr.applicant`, `res_id`, `description='hb_cv'` (đánh dấu phân biệt) |
| Vị trí | `hr.job` (mở rộng) | `x_published`, `recruitment_status`, `jd_google_link`, `is_published`/`website_description` (module `website_hr_recruitment`) |
| Phiếu yêu cầu | `hb.recruitment.request` | mỗi phiếu = 1 vị trí cần tuyển |
| Bước quy trình | `hr.recruitment.stage` | 10 bước; `Bàn giao nhân sự` có `hired_stage=True` |
| Lịch rảnh PV | `hb.interview.slot` | datetime lưu UTC |
| Mail mẫu | `mail.template` (model `hr.applicant`) | render bằng inline_template engine |
| Lịch sử mail | `mail.message` + `mail.notification` | bền vững (template `auto_delete=True` xoá `mail.mail`) |

## 3. Quy ước chung

- Prefix `/hocba-hrm/api/recruitment/...`, `auth='user'`, `type='http'`, `csrf=False` cho POST.
- JSON key **camelCase**; ngày ISO `YYYY-MM-DD`; datetime trả về đã quy về **giờ user** (fallback `Asia/Ho_Chi_Minh`).
- Lỗi: `{"error": "<code>", "message": "..."}` + HTTP status (400/403/404).
- Thao tác **ghi** chặn theo nhóm: trả `403 forbidden` nếu không phải `hr_recruitment.group_hr_recruitment_user` (cờ `isRecruiter`); riêng slot PV dùng `_can_manage_slots` (cờ `canManage`).

---

## 4. Endpoints — CV / Ứng viên (`hr.applicant`)

### 4.1 `GET /cv`
Trả toàn bộ ứng viên active + meta (nhãn select, danh sách stages/jobs) + cờ `isRecruiter`.

**Response 200 (rút gọn):**
```json
{
  "isRecruiter": true,
  "stages": [{ "id": 1, "name": "Lọc CV", "sequence": 30 }],
  "jobs": [{ "id": 3, "name": "Giảng viên Tiếng Trung" }],
  "cvResultLabels": { "pass": "Pass", "fail": "Fail", "potential": "Tiềm năng", "contact_later": "Liên hệ sau" },
  "callStatusLabels": { "agree": "Đồng ý PV", "...": "..." },
  "attendanceLabels": { "present": "Có mặt", "absent": "Vắng" },
  "interviewResultLabels": { "pass": "Đạt", "fail": "Không đạt", "potential": "Tiềm năng" },
  "rows": [ { /* _cv_row, xem 4.2 */ } ]
}
```

### 4.2 Wire format `_cv_row`
```json
{
  "id": 12, "dateReceived": "2026-06-10", "ctv": "Huonglt",
  "name": "Nguyễn Văn A", "phone": "0901234567", "email": "a@example.com",
  "jobId": 3, "jobName": "Giảng viên Tiếng Trung",
  "cvLink": "CV_A.pdf",
  "cvFileId": 945, "cvFileName": "CV_A.pdf", "cvFileUrl": "/web/content/945?download=false",
  "cvResult": "pass", "cvNote": "...", "callStatus": "agree",
  "interviewDate": "2026-06-14", "interviewTime": "10h30", "interviewer": "Dunglt",
  "stageId": 6, "stage": "Phỏng vấn",
  "attendanceStatus": "present", "interviewResult": "pass",
  "offerContent": "Lương cứng 8tr…", "startDate": "2026-07-01",
  "offerNote": "", "candidateConfirmed": "Đã xác nhận"
}
```
- `cvFileUrl`: link mở file PDF đã upload (rỗng nếu chưa có). Lấy attachment `description='hb_cv'` mới nhất.

### 4.3 `GET /applicant/<id>` — chi tiết 1 ứng viên (`_cv_row`).

### 4.4 `POST /cv` *(recruiter)* — tạo CV thủ công
- Body: whitelist `APP_FORM_FIELDS` (camelCase). Bắt buộc `name` (tên ứng viên).
- **Lưu ý Odoo 19:** model `hr.applicant` **không còn field `name`** (tiêu đề đơn); BE chỉ set `name` khi field tồn tại (tương thích bản cũ). Tên ứng viên = `partner_name`.
- Trả `_cv_row` bản ghi mới.

### 4.5 `POST /applicant/<id>` *(recruiter)* — cập nhật
- Body: các key trong `APP_FORM_FIELDS` (gửi key nào cập nhật key đó). Dùng cho **chỉnh inline** ngày/giờ/người PV (`interviewTime`, `interviewer`), tham gia PV (`attendanceStatus`), kết quả PV (`interviewResult`), vị trí (`jobId`), offer (`offerContent`), ngày nhận việc (`startDate`).
- Trả `_cv_row` đã cập nhật.

### 4.6 `POST /applicant/<id>/cv-file` *(recruiter)* — upload file CV PDF
- **multipart/form-data**, field `file`. Giới hạn 15MB.
- Lưu `ir.attachment` (`raw`, `res_model=hr.applicant`, `res_id`, `description='hb_cv'`); **xoá file CV cũ** (giữ 1 file mới nhất).
- Trả `_cv_row` (đã có `cvFileUrl`).

### 4.7 `POST /applicant/<id>/stage` *(recruiter)* — đổi stage (kéo-thả kanban)
- Body `{ "stageId": <int> }`. Trả `_cv_row`.

---

## 5. Endpoints — Vị trí / JD (`hr.job`)

- `GET /jobs` — `rows` (mỗi `_job_row`) + `requests` + meta (`departments`, `teachingLevels`, `statusLabels`) + `isRecruiter`.
- `GET /job/<id>` — `_job_row(detail=True)` (kèm `description`).
- `POST /jobs` *(recruiter)* — tạo. `POST /job/<id>` *(recruiter)* — sửa / toggle đăng.

**`_job_row` (rút gọn):** `id, name, depId, depName, status, published, expected, hired, applications, newApplications, location, teachingLevel, requiresTeaching, sessionsPerWeek` (+ `description` khi detail).
- `hired` = `no_of_hired_employee` của vị trí.

**`requests` (nguồn của tab "Theo dõi tuyển dụng"):** các phiếu `state in ('recruiting','closed')` — **có cả phiếu đã đóng** để người dùng thấy nó chuyển trạng thái thay vì biến mất khi tuyển đủ; phiếu nháp/chờ duyệt/từ chối đứng ngoài. Mỗi item: `id, code, jobTitle, depId, depName, state, stateLabel, jobStatus, qty, hired, deadline, cvCount, failCv, failPv, jobId, jobName, published, websiteUrl, levelLabel, jdLink`.

**Cột "Trạng thái" trên tab = ghép 2 nguồn** (SPA `trackStatus()`), ưu tiên nặng → nhẹ:
1. `state != 'recruiting'` → **Đã đóng** — chốt đợt tuyển. Tuyển đủ chỉ tiêu thì `_hb_auto_close_if_filled` tự đóng phiếu + tự ngừng đăng.
2. `jobStatus == 'stopped'` → **Dừng tuyển** — chỉ tắt tin của JD, phiếu vẫn mở, bật lại được. Đây là cờ mà nút **Đăng tuyển / Ngừng đăng** lật (`_job_vals`: `published` → `is_published` + `x_published` + `recruitment_status`).
3. còn lại → **Đang tuyển**.
`jobStatus` = `hr.job.recruitment_status` của JD gắn với phiếu (rỗng khi phiếu chưa gắn JD).
- `hired` = số ứng viên ở **stage hired** (`stage_id.hired_stage=True`) của JD gắn với phiếu — tức đã **hoàn thiện thử việc** (NV lên `official` thì `hr_employee._hb_advance_applicant_to_handover()` đẩy ứng viên tới bước Bàn giao nhân sự). Đếm thực tế, kể cả hồ sơ archive.
- `cvCount` = tổng ứng viên của đợt · `failCv` = `cv_filter_result='fail'` · `failPv` = `interview_result='fail'`. Một ứng viên fail cả hai khâu được đếm ở **cả hai** cột (2 chỉ số độc lập, không phải phân loại loại trừ).
- `deadline` = `expected_start_date` ("Ngày cần onboard") của phiếu.
- 4 chỉ số gom bằng `_read_group` theo `hb_request_id` (`_request_stats`), không đếm rời từng phiếu.

**Gắn CV vào đợt tuyển — `hr.applicant.hb_request_id`** (từ 19.0.2.7.0):
- Tự điền khi `create` và khi `write` đổi `job_id`: lấy phiếu `state='recruiting'` mới nhất của vị trí (`_hb_open_request`). Vị trí không mở đợt nào ⇒ **để trống**, không lùi về phiếu đã đóng.
- **Không bao giờ ghi đè** giá trị đã có — HR gán tay thì máy không đạp lên, kể cả khi sau đó đổi vị trí ứng tuyển.
- Wire format: `_cv_row` trả thêm `requestId`, `requestCode`; payload nhận `requestId`. `_meta()` (`GET /cv`) trả thêm `requests` (chỉ phiếu đang tuyển, lọc theo phạm vi phòng ban) cho ô chọn ở form CV.
- Migration `19.0.2.7.0/post-migrate.py` gán ngược CV cũ theo luật "phiếu mở gần nhất trước ngày nhận CV", fallback phiếu sớm nhất của vị trí.

**Trường `published` — đồng bộ 3 nơi (quan trọng):**
- `published` đọc từ **`is_published`** (trạng thái thật trên website công khai `/jobs` — nguồn sự thật), không còn đọc `x_published`.
- Khi ghi `published`: BE set **`is_published`** (web) + **`x_published`** (badge kanban) + **`recruitment_status`** (`recruiting` nếu bật / `stopped` nếu tắt).
- Mỗi lần lưu job, BE **tự sinh `website_description`** (qua `_build_website_description`) tổng hợp **toàn bộ** thông tin: Phòng ban · Số lượng cần tuyển · Trạng thái tuyển · Trình độ giảng dạy · Số buổi/tuần · Mô tả JD · link JD → trang `/jobs/<slug>` hiển thị đầy đủ. Nội dung đã escape an toàn.

---

## 6. Endpoints — Phiếu yêu cầu (`hb.recruitment.request`)

- `GET /requests` · `GET /request/<id>`
- `POST /requests` *(recruiter)* — tạo · `POST /request/<id>` *(recruiter)* — sửa
- `POST /request/<id>/action` body `{ "action": "submit|approve|close|refuse|reset_draft", ... }` — chuyển state.
- `GET /request/<id>/applicants?group=cv|hired|fail_cv|fail_pv` — ứng viên của phiếu theo nhóm, cho popup "xem chi tiết số ứng viên" ở tab Theo dõi tuyển dụng.
  - Trả `{ group, jd, rows, cvResultLabels, interviewResultLabels }`; `rows` dùng lại `_cv_row`.
  - `jd` = thông tin phiếu + JD để đối chiếu: `code, jobTitle, jobName, depName, state, stateLabel, qty, deadline, dateRequest, requester, levelLabel, reasonLabel, educationLabel, workTypeLabel, experienceYears, languageRequirement, skillDescription, salary, jdLink, jdDescription, published, websiteUrl`.
  - `group` ngoài danh sách → **400**; phiếu không tồn tại → **404**; ngoài phạm vi phòng ban → **403**.
  - Lọc theo `hb_request_id = <phiếu>`; phiếu chưa gắn JD thì chưa CV nào quy về được ⇒ `rows` rỗng.

State machine: `draft → submitted → recruiting → closed`; `submitted → refused → (reset_draft) → draft`.
Khi `approve` (→ recruiting): nếu phiếu có `job_id` thì **cộng dồn `qty_expected` vào `no_of_recruitment`** của vị trí (cờ `headcount_synced`, 1 lần/phiếu).

---

## 7. Endpoints — Mail mẫu (`mail.template`, model `hr.applicant`)

- `GET /mail-templates` — `rows` (mẫu) + `recipients` (ứng viên có email) + `isRecruiter`.
- `GET /mail-template/<id>` — kèm `bodyHtml`.
- `POST /mail-templates` *(recruiter)* — tạo (BE tự set `model_id=hr.applicant`, `email_to={{ object.email_from }}`).
- `POST /mail-template/<id>` *(recruiter)* — sửa.
- `POST /mail-template/<id>/preview` *(recruiter)* — **xem trước** render theo 1 ứng viên:
  - Body `{ "applicantId": <int> }` → `{ subject, bodyHtml, emailTo }`.
- `POST /mail-template/<id>/send` *(recruiter)* — gửi:
  - Body `{ "applicantIds": [...], "subject"?: "...", "bodyHtml"?: "..." }`.
  - Nếu có `subject`/`bodyHtml` (nội dung đã sửa ở màn xem trước) → gửi nội dung đó; nếu không → BE tự render mẫu.
  - Trả `{ sent, skipped }` (skip ứng viên thiếu email). Mail vào hàng đợi (`force_send=False`).

**⚠️ Render engine (quan trọng):** `mail.template.body_html` mặc định render bằng **qweb** → KHÔNG thay cú pháp `{{ }}`. BE dùng helper `_render_tmpl` render `subject`/`body_html`/`email_to` bằng **`inline_template` engine** (đúng cú pháp `{{ object.partner_name }}` mà template dùng) cho **cả preview lẫn send**, rồi ghi đè qua `email_values` khi `send_mail`.

**Placeholder hay dùng:** `{{ object.partner_name }}`, `{{ object.job_id.name }}`, `{{ object.email_from }}`, `{{ object.start_date }}`, `{{ object.offer_content }}`, `{{ object.interview_date }}`.

**Gửi thật cần SMTP:** chưa cấu hình `ir.mail_server` nên mail nằm hàng đợi (trạng thái outgoing/exception, lỗi `111`). Hiện vận hành ở chế độ **"soạn + xem trước"**. Khi cấu hình SMTP + `mail.default.from`/`mail.catchall.domain`, cron "Mail: Email Queue Manager" sẽ gửi.

---

## 8. Endpoint — Lịch sử gửi mail

`GET /mail-logs` — nguồn `mail.message` (bền vững). Trả `{ isRecruiter, rows }`, mỗi row:
```json
{ "id": 1484, "applicantId": 597, "applicant": "Nguyen Van A", "email": "a@gmail.com",
  "subject": "[HỌC BÁ] THƯ MỜI NHẬN VIỆC…", "date": "2026-06-15T18:57:45+07:00",
  "status": "sent|outgoing|failed", "failure": "" }
```
- Lọc `message_type in ('email','email_outgoing')`, `model='hr.applicant'`. `status` suy từ `mail.notification` (exception/bounce → failed; ready → outgoing; còn lại → sent).

---

## 9. Endpoints — Lịch rảnh PV (`hb.interview.slot`)

- `GET /interview-slots?from=YYYY-MM-DD&to=YYYY-MM-DD` — `{ canManage, meId, meName, interviewers, rows }`. Mỗi row có `applicantId` (slot đã đặt cho ai).
- `POST /interview-slots` *(canManage)* — tạo batch: `{ userId, slots:[{date, startHour, endHour}] }`.
- `POST /interview-slot/<id>/delete` *(canManage)*.
- `POST /interview-slot/<id>/book` *(canManage)* — `{ applicantId }`: slot → `booked` + gán ứng viên; đồng thời điền `interview_date/interview_time/interviewer_name` lên hồ sơ ứng viên. Trả về slot row.
- `POST /interview-slot/<id>/unbook` *(canManage)* — slot → `available`, gỡ ứng viên (giữ lịch PV trên hồ sơ). Trả về slot row.

**⚠️ Múi giờ (đã fix):** create dùng `_user_tz()` (fallback `Asia/Ho_Chi_Minh`) chuyển local→UTC; **đọc** (`_slot_row`) cũng dùng `_user_tz()` (không dùng `context_timestamp` vì nó để nguyên UTC khi user chưa set timezone → lệch -7h). Hai chiều đối xứng.

---

## 10. Ma trận phân quyền (v2.0 — Mô hình 3 Vai trò + Bảo mật PII)

| Thao tác / Endpoint | Admin / HR Manager | HR User | Trưởng phòng / Giáo vụ | NV thường / CTV |
|---|---|---|---|---|
| Đọc dữ liệu Tuyển dụng (`GET /cv`, `/applicant/<id>`, `/jobs`, `/requests`, `/interview-slots`) | Toàn công ty | Toàn công ty | Phòng mình (+ phòng con / khối GV) | **403 Forbidden** *(chặn PII)* |
| Kho JD (`POST /jobs`, `POST /job/<id>`, bật/tắt đăng tuyển) | ✅ | ✅ | ❌ **403** | ❌ **403** |
| Phiếu yêu cầu: tạo & `submit` (sửa khi `draft`) | ✅ | ✅ | ✅ *(phòng mình)* | ❌ **403** |
| Phiếu yêu cầu: `approve` / `refuse` / `reset` | ✅ | ❌ **403** | ❌ **403** | ❌ **403** |
| Phiếu yêu cầu: `close` | ✅ | ✅ | ❌ **403** | ❌ **403** |
| Tạo CV, upload PDF, kéo-thả stage (`POST /cv`, `/cv-file`, `/stage`) | ✅ | ✅ | ❌ **403** | ❌ **403** |
| Sơ lọc CV vòng 1 (`hrScreenResult`) | ✅ | ✅ | ❌ **403** | ❌ **403** |
| Duyệt CV chuyên môn (`cvResult`) & Đánh giá PV (`attendanceStatus`, `interviewResult`) | ✅ | Proxy *(nếu bật `allowHrProxy`, ghi Audit Log)* | ✅ *(phòng mình)* | ❌ **403** |
| Danh sách đen (`POST /applicant/<id>/blacklist`) | ✅ | ❌ **403** | ❌ **403** | ❌ **403** |
| Khai báo / xóa slot lịch rảnh (`POST /interview-slots`, `/delete`) | ✅ | ✅ | ✅ *(slot mình/phòng mình)* | ❌ **403** |
| Đặt / gỡ ứng viên vào slot (`POST /book`, `/unbook`) | ✅ | ✅ | ❌ **403** | ❌ **403** |
| Đề xuất Offer (`POST /offer-order/submit`) | ✅ | Proxy *(nếu bật)* | ✅ *(phòng mình)* | ❌ **403** |
| Duyệt Đề xuất Offer (`POST /offer-order/approve`) | ✅ | ❌ **403** | ❌ **403** | ❌ **403** |
| Trả lại Đề xuất Offer (`POST /offer-order/return`) | ✅ | ✅ | ❌ **403** | ❌ **403** |
| Chốt Offer chính thức, `offerStatus`, `onboardResult`, `create-employee`, `to-probation`, `complete-handover` | ✅ | ✅ | ❌ **403** | ❌ **403** |
| Mail mẫu & Lịch sử gửi mail (`/mail-templates*`, `/mail-logs`, `/mail/log-sent`) | ✅ | ✅ | ❌ **403** *(ẩn tab)* | ❌ **403** |
| Cấu hình tuyển dụng (`/config*`) | ✅ | ❌ **403** | ❌ **403** | ❌ **403** |

### Endpoints mới bổ sung ở v2.0 (`19.0.3.0.0`)
- `POST /hocba-hrm/api/recruitment/applicant/<id>/blacklist` (`{isBlacklisted, reason}`) — HR Manager/Admin.
- `POST /hocba-hrm/api/recruitment/applicant/<id>/offer-order/submit` (payload `offerOrder*`) — gửi Offer Order; mặc định `over_budget_only` tự chuyển `approved` (+ chuông FYI HR Manager) nếu đúng khung, giữ `submitted` nếu vượt `salary_to` / phiếu thiếu `salary_to` / lệch cấp bậc.
- `POST /hocba-hrm/api/recruitment/applicant/<id>/offer-order/approve` — HR Manager/Admin.
- `POST /hocba-hrm/api/recruitment/applicant/<id>/offer-order/return` (`{reason}`) — HR User/Manager.
- `POST /hocba-hrm/api/recruitment/applicant/<id>/to-probation` — chuyển `hb_stage_onboarding → hb_stage_probation` (`sla_days=0`).
- `POST /hocba-hrm/api/recruitment/applicant/<id>/complete-handover` — chuyển nhóm CTV/Thỉnh giảng/Part-time/TTS sang `hb_stage_hired` + tự đóng phiếu.
- `POST /hocba-hrm/api/recruitment/config/settings` mở rộng thêm `cvRoutingMode` (`hr_first | direct_to_manager`), `offerOrderApprovalMode` (`over_budget_only | always`), `allowHrProxy` (bool).

### Endpoints mới bổ sung ở v2.1 (UX Redesign Option B)
- `GET /hocba-hrm/api/recruitment/summary` — trả về `capabilities` + các bộ đếm cho thanh **Việc cần xử lý hôm nay** (đã lọc theo `_dept_scope_ids()`): `pendingRequests`, `recruitingRequests`, `lateRequests`, `waitScreen`, `waitReview`, `waitSchedule`, `waitEval`, `waitCreateOfferOrder`, `waitApproveOfferOrder`, `waitSendOffer`, `slaOverdue`, `blacklistCount`.
- `GET /hocba-hrm/api/recruitment/blacklist` — trả về toàn bộ ứng viên `is_blacklisted=True` (kể cả đã lưu trữ `active=False`) để HR User tra cứu và HR Manager/Admin gỡ Blacklist; chặn **403** với Trưởng phòng thuần / nhân viên thường.
- `GET /hocba-hrm/api/recruitment/requests` mở rộng trả kèm số liệu phễu tuyển dụng (`cvCount`, `cvPass`, `failCv`, `pvCount`, `pvPass`, `failPv`, `onboard`, `probationFailed`, `hired`), `deadline`, `salaryDisplay` (ưu tiên tự động format từ `salaryFrom`–`salaryTo`, fallback `salaryRange` cũ nếu chưa có số), `salaryRange`, `published`, `jobStatus`, `websiteUrl` cho tab hợp nhất **Đợt tuyển dụng**.
- `GET /hocba-hrm/api/recruitment/applicant/<id>` bổ sung `auditLogs` (tối đa 30 dòng lịch sử chatter gần nhất) cho sub-tab **Nhật ký** trong Hồ sơ 360°.
- `hocba_recruitments.allow_hr_proxy` đổi mặc định sang **Tắt (`'0'`)**; `POST /applicant/<id>` chỉ kiểm tra proxy khi giá trị trường thuộc `PROXY_GUARDED_FIELDS` **thực sự thay đổi** so với hiện tại.
- Guard `FR-REC-018`: `POST /mail-template/<id>/send` và `POST /mail/log-sent` trả `400 offer_order_not_approved` nếu gửi mẫu Thư mời nhận việc (`email_template_job_offer`, `email_template_job_offer_teaching`) cho ứng viên có `offer_order_state in ('submitted', 'returned')`; `POST /mail-template/<id>/preview` trả thêm `warning` để SPA hiển thị cảnh báo.
- Form `RequestForm.jsx` dùng thống nhất 2 trường số `salaryFrom` (**Lương tối thiểu (VNĐ)**) và `salaryTo` (**Lương tối đa (VNĐ)**) — bỏ ô chữ tự do `Mức lương dự kiến` để tránh lệch dữ liệu (giữ cột `salary_range` ở DB để fallback cho phiếu cũ); validate `qty > 0` và `salaryFrom <= salaryTo`.
- `RequestDrawer.jsx` & `Campaigns.jsx`: HR Manager và HR User (`canManageJd`) được bật/tắt đăng tuyển ngay sau khi duyệt phiếu (kể cả ngay trong `RequestDrawer`) và bấm **Sao chép link** (`CopyLinkBtn` nhận prop `url`) để copy URL tuyển dụng công khai `/jobs/detail/...` khi tin đang bật.
- Thông báo duyệt phiếu (`request_submitted`): Backend gửi chuông cho toàn bộ nhóm `hr.group_hr_manager` và `base.group_system` (trừ người tự gửi); FE `NotificationBell` poll mỗi 15s và tự refresh ngay khi chuyển tab / focus cửa sổ (`visibilitychange` / `focus`), đồng bộ làm mới badge sidebar và Action Queue.
- Cơ chế Tự động đóng tuyển 2 mốc (PA 1):
  - **Mốc 1 (Đủ người nhận việc / đang thử việc):** Khi ứng viên vào `hb_stage_onboarding` hoặc `hb_stage_probation` (không bị `no_show` / `probation_result='failed'`) làm cho **toàn bộ** phiếu `recruiting` của vị trí đạt đủ chỉ tiêu (`occupied >= qty_expected`), hệ thống tự **Tạm tắt tin đăng web** (`_hb_stop_recruiting()`) khi `auto_close_mode in ('full', 'stop')` (`warn` chỉ ghi chatter, `off` bỏ qua) — **KHÔNG đóng phiếu** để theo dõi bảo hành thử việc; nếu NV rớt thử việc thì HR chỉ cần bấm 1 nút **Bật đăng tuyển** lại ngay.
  - **Mốc 2 (Đủ người lên Chính thức / Bàn giao nhân sự):** Khi ứng viên vào `hb_stage_hired` đủ chỉ tiêu phiếu → trừ chỉ tiêu và tự **Đóng phiếu (`closed`)** khi `auto_close_mode == 'full'`.

### Changelog
- **v2.4 (19/12/2026):** Áp dụng cơ chế **Tự đóng tuyển 2 mốc (PA 1)** — tách mốc *Tự động Tạm tắt tin đăng web* (ngay khi đủ người nhận việc / vào thử việc, giữ nguyên phiếu mở để bảo hành thử việc 60 ngày) khỏi mốc *Tự động Đóng phiếu & chốt KPI Hired* (khi lên Chính thức / Bàn giao nhân sự).
- **v2.3 (19/12/2026):** Thống nhất khung lương phiếu tuyển dụng theo Phương án 1 (đổi nhãn `Lương tối đa`, bỏ ô chữ `Mức lương dự kiến`, thêm `salaryDisplay` ưu tiên `salaryFrom`–`salaryTo` và sửa format khi chỉ nhập `salaryTo` thành `Đến ... VNĐ`); sửa lỗi ẩn nút `Sao chép link` ở `Campaigns.jsx` (`path` → `url`); bổ sung nút **Bật/Tắt đăng tuyển** + **Sao chép link** ngay trong `RequestDrawer.jsx` cho HR Manager/HR User sau khi duyệt phiếu; bổ sung `base.group_system` vào danh sách nhận chuông duyệt phiếu và refresh chuông/badge tức thì khi focus/visibilitychange (giảm poll từ 60s xuống 15s).
- **v2.2 (18/12/2026 — `19.0.3.1.0`):** Chuẩn hóa toàn bộ luồng tự chuyển cột Kanban (Rules 0–9) và khóa Kanban sang chế độ **chỉ đọc trực quan (Cách A)** (`POST /applicant/<id>/stage` chỉ dành cho Admin khẩn cấp, không kéo-thả thủ công để bảo toàn dữ liệu 3 vai); ẩn cột `Yêu cầu tuyển dụng` (`hb_stage_request`); CV mới mặc định vào `Đăng tuyển & tổng hợp CV` (2 cấp) hoặc `Lọc CV` (1 cấp); đổi tên cột `hb_is_blacklisted` tránh xung đột `mail.thread.blacklist`.
- **v2.1 (18/12/2026):** UX Redesign Option B — sắp xếp lại 4 tab tuần tự + mục Kho & Tiện ích, thêm `GET /summary`, `GET /blacklist`, `auditLogs`, mở rộng `GET /requests` kèm phễu tiến độ, đổi mặc định `allow_hr_proxy` sang Tắt + diff-check tránh chặn nhầm khi HR User sửa thông tin cơ bản.
- **v2.0 (17/12/2026 — `19.0.3.0.0`):** Triển khai Phase 1 theo [PRD_RECRUITMENT_v3.0.md](PRD_RECRUITMENT_v3.0.md): RBAC 3 vai trò + phạm vi Giáo vụ + chặn PII; Lọc CV 2 lớp + Chống trùng SĐT/Email + Blacklist; Offer Order 3 điểm chạm + mẫu mail Offer Khối Giảng dạy; tách stage `hb_stage_probation` + hook ngược rớt thử việc + luật bàn giao CTV/Thỉnh giảng + copy CV PDF sang `hr.employee`.

---

## 11. Ghi chú test

- [ ] `GET /cv` → 200, có `rows`, `isRecruiter`, `cvFileUrl` đúng khi đã upload.
- [ ] Tạo CV (Odoo 19) không lỗi 500 (`name` không còn) — đã fix.
- [ ] Upload PDF → `cvFileUrl` trả về, mở `/web/content/<id>` xem được file.
- [ ] Slot PV: chọn 09:00 → hiển thị 09:00 (không lệch -7h).
- [ ] Job: bật published → live `/jobs`, `recruitment_status=recruiting`, `/jobs/<slug>` có đủ thông tin; tắt → `stopped`.
- [ ] Mail preview/send: body thay đúng `{{ }}` (inline engine), không còn placeholder thô.
- [ ] Sửa nội dung ở màn xem trước → gửi đúng nội dung đã sửa.
- [ ] `GET /mail-logs` liệt kê mail đã phát sinh + trạng thái.

## 12. TODO / phụ thuộc

- Cấu hình `ir.mail_server` (SMTP) để mail gửi thật (hiện chỉ soạn + xem trước).
- `cv_link` seed hiện là **tên file** (không phải URL) → cột "Link CV" hiển thị text; dùng upload PDF hoặc nhập URL đầy đủ để mở được.
- Cân nhắc ẩn SĐT/email ứng viên với user ngoài nhóm tuyển dụng (hiện chưa ẩn).
