# Mô tả Chi tiết Tính năng: Chấm công & Tính lương — Học Bá HRM

## MỤC LỤC

1. [Tổng quan Luồng Nghiệp vụ Liên thông](#1-tổng-quan-luồng-nghiệp-vụ-liên-thông)
2. [Module Chấm công (`hocba_attendance`)](#2-module-chấm-công-hocba_attendance)
   - [2.1. Các loại hình Chấm công (4 loại)](#21-các-loại-hình-chấm-công-4-loại)
   - [2.2. Các loại Đơn từ & Giải trình chấm công](#22-các-loại-đơn-từ--giải-trình-chấm-công)
   - [2.3. Hệ thống Màn hình Chấm công (theo vai trò)](#23-hệ-thống-màn-hình-chấm-công-theo-vai-trò)
   - [2.4. Quy trình Xác nhận & Khóa bảng công cuối tháng (Bước 1)](#24-quy-trình-xác-nhận--khóa-bảng-công-cuối-tháng-bước-1)
3. [Module Tính lương (`hocba_payroll`)](#3-module-tính-lương-hocba_payroll)
   - [3.1. Các hình thức & Cơ chế Tính lương](#31-các-hình-thức--cơ-chế-tính-lương)
   - [3.2. Cơ chế KPI & Hoa hồng (7 vị trí)](#32-cơ-chế-kpi--hoa-hồng-7-vị-trí)
   - [3.3. Cấu hình Chính sách lương & Đơn giá](#33-cấu-hình-chính-sách-lương--đơn-giá)
   - [3.4. Quy trình Tính lương, Đối soát & Chi trả Ngân hàng (Bước 2 → 4)](#34-quy-trình-tính-lương-đối-soát--chi-trả-ngân-hàng-bước-2--4)
4. [Phân quyền theo Vai trò (RBAC)](#4-phân-quyền-theo-vai-trò-rbac)

---

## 1. Tổng quan Luồng Nghiệp vụ Liên thông

Hệ thống vận hành theo chu trình khép kín hàng tháng (đồng bộ cùng một `workMonth` xuyên suốt):

```
[1. Ghi nhận công hàng ngày]
  ├── NV Hành chính (Check-in / Check-out GPS + FaceID)
  ├── NV Làm thêm / CTV (Ca làm việc & OT: 100% / 150% / 200% / 300%)
  └── Giảng viên (Lịch dạy & điểm danh lớp đồng bộ từ CMS)
        │
        ▼
[2. Xử lý Đơn từ & Giải trình] (Quên chấm công, đi muộn/về sớm, công tác, WFH, tăng ca)
        │
        ▼
[3. Xác nhận & Khóa bảng công cuối tháng]
  ├── Gửi bảng công → NV/GV tự xác nhận đúng hoặc Báo sai sót
  ├── HR xử lý khiếu nại / xác nhận hộ (lưu đầy đủ log lịch sử)
  └── Khóa bảng công tháng (bắt buộc trước khi chốt lương)
        │
        ▼
[4. Kỳ tính lương]
  ├── Tự động tổng hợp công, đơn giá, thưởng/phụ cấp, KPI & hoa hồng
  ├── Gửi phiếu lương qua Email → NV xác nhận / khiếu nại trong hạn
  ├── Xử lý phản hồi, yêu cầu xác nhận lại (nếu cần), Auto-confirm sau hạn
  └── Chốt kỳ lương
        │
        ▼
[5. Chi trả Ngân hàng & Lịch sử lương]
  ├── Lập file chuyển khoản theo định dạng từng ngân hàng (Techcombank, VCB, BIDV, MB...)
  ├── Kiểm tra tài khoản nhận lương & loại bỏ phiếu net <= 0
  └── Ghi nhận đã gửi ngân hàng → Đối soát thành công / thất bại → Lưu lịch sử lương
```

---

## 2. Module Chấm công (`hocba_attendance`)

### 2.1. Các loại hình Chấm công (4 loại)

Hệ thống hỗ trợ **4 loại hình chấm công** tương ứng với đặc thù nhân sự của Học Bá:

| STT   | Loại hình chấm công                                                         | Đối tượng áp dụng                                  | Cơ chế ghi nhận & quy đổi                                                                                                                                                                                                                                                        |
| ----- | --------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **Chấm công Hành chính (Check-in / Check-out)**                             | Nhân viên chính thức / thử việc khối Hành chính    | Chấm công trực tiếp trên web/SPA kèm **xác thực vị trí GPS** theo danh sách văn phòng (`hocba.attendance.office.location`) và **nhận diện khuôn mặt (FaceID / `face-api.js`)**. Tự động tính giờ vào/ra, đi muộn, về sớm, thiếu công, ngày nghỉ phép (`P`), ngày lễ và Chủ nhật. |
| **2** | **Chấm công Theo ca & CTV (`hocba.work.shift` / `hocba.shift.attendance`)** | Cộng tác viên (CTV), nhân sự làm theo ca linh hoạt | Phân ca theo khung giờ cụ thể trên Lịch ca tháng/tuần. Khi chấm công vào/ra, hệ thống **giới hạn (clamp) giờ thực tế trong khung giờ ca** để tính `worked_hours` chính xác và quy đổi ra ngày công / tiền công theo đơn giá ca.                                                  |
| **3** | **Chấm công Tăng ca — OT (`hocba.work.shift` với mức OT)**                  | Nhân viên hành chính làm thêm giờ                  | Phân ca OT và áp dụng hệ số nhân theo Luật Lao động: **100%** (ca thường), **150%** (ngày thường), **200%** (ngày nghỉ hàng tuần), **300%** (ngày Lễ/Tết). Tổng hợp riêng tại màn _Giờ làm và công quy đổi_.                                                                     |
| **4** | **Chấm công Giảng dạy (`hocba.teaching.attendance`)**                       | Giảng viên cơ hữu & Giảng viên CTV                 | Ghi nhận theo **lịch dạy và buổi dạy** (đồng bộ điểm danh lớp từ hệ thống **CMS**). Theo dõi theo khóa/cấp độ lớp (HSK 0–2, HSK 3–4, HSK 5, HSK 6, Giao tiếp CB/NC, Ôn thi...) và vai trò (GV chính / Trợ giảng) để chuyển trực tiếp sang tính lương theo buổi/giờ.              |

---

### 2.2. Các loại Đơn từ & Giải trình chấm công

Nhân viên tạo đơn trực tiếp trên hệ thống (`hocba.attendance.request`), có luồng duyệt theo Trưởng phòng / HR:

- **Quên chấm công (vào / ra / cả ngày):** Bổ sung giờ công bị thiếu kèm lý do và minh chứng.
- **Giải trình đi muộn / về sớm:** Xác nhận nguyên nhân hợp lệ để không bị trừ công/phạt.
- **Đăng ký Tăng ca (OT):** Đề xuất khung giờ làm thêm và hệ số OT.
- **Công tác / Làm việc từ xa (WFH):** Ghi nhận ngày công hợp lệ khi không có mặt tại văn phòng.
- **Quy tắc kiểm soát:**
  - Mọi đơn đều phải qua phê duyệt (**không** tự động duyệt ngầm).
  - Khi **Từ chối**, người duyệt **bắt buộc nhập lý do từ chối**.
  - Đơn đã duyệt/từ chối bị khóa thao tác sửa/duyệt lại để đảm bảo tính toàn vẹn dữ liệu.

---

### 2.3. Hệ thống Màn hình Chấm công (theo vai trò)

#### A. Giao diện Quản lý (Admin / HR Manager / HR Officer / Trưởng phòng / Giáo vụ)

1. **Xác nhận & Khóa công (Bước 1):** Quản lý chu trình chốt công cuối tháng cho toàn bộ nhân sự.
2. **Bảng tổng hợp (Ma trận 31 ngày):**
   - Hiển thị ma trận công 31 ngày của từng nhân sự với ký hiệu rõ ràng: đi làm đủ (`1`), nghỉ phép (`P`), thiếu công (`!`), Chủ nhật, ngày tương lai (để trống).
   - Bộ lọc theo phòng ban, tìm kiếm theo tên/mã NV, chuyển tháng nhanh.
   - Bấm vào từng nhân sự mở Drawer lịch sử chấm công chi tiết theo từng ngày.
3. **Chấm công ngày:** Theo dõi check-in/check-out thực tế trong ngày hiện tại (đúng giờ, đi muộn, chưa chấm công).
4. **Đơn từ & Giải trình:** Danh sách đơn chờ duyệt / đã duyệt / từ chối, có phân trang, lọc loại đơn, duyệt hoặc từ chối kèm lý do.
5. **Lịch ca (OT / CTV):** Xem dạng lịch tháng/tuần hoặc bảng, tạo/sửa/xóa ca làm việc và phân công nhân sự.
6. **Giờ làm và công quy đổi:** Tổng hợp giờ làm theo ca, hệ số OT (100% / 150% / 200% / 300%) và công quy đổi.

#### B. Giao diện Cá nhân (Nhân viên / CTV / Giảng viên)

- **Nhân viên Hành chính:** Check-in/Check-out (GPS + FaceID), Lịch sử chấm công cá nhân, Đơn của tôi, Xác nhận bảng công cuối tháng.
- **CTV:** Chấm công theo ca được phân, Lịch sử ca, Đơn của tôi.
- **Giảng viên:** Chấm công giảng dạy hôm nay, Lịch dạy tuần, Lịch sử buổi dạy, Đơn của tôi.

---

### 2.4. Quy trình Xác nhận & Khóa bảng công cuối tháng (Bước 1)

Gồm 3 bước trực quan trên giao diện `AttendanceLockView`:

1. **Bước 1 — Gửi bảng công:**
   - Hỗ trợ bấm **Đồng bộ ngay từ CMS** để kéo dữ liệu điểm danh giảng dạy mới nhất.
   - Gửi thông báo/email bảng công tháng cho nhân sự chưa nhận; có nút gửi nhắc cho nhóm _Chờ phản hồi_.
2. **Bước 2 — Đối soát & Khóa công:**
   - Theo dõi 4 chỉ số KPI: _Đã xác nhận đúng_, _Đang báo sai sót_, _Chờ phản hồi_, _Đồng bộ CMS_.
   - Lọc theo **Phòng ban**, **Trạng thái** (`Chưa gửi`, `Chờ phản hồi`, `Đã xác nhận đúng`, `Tự động xác nhận`, `Báo sai sót`), **Tháng** (12 tháng gần nhất).
   - **Xử lý khiếu nại:** Mở Modal hiển thị nguyên văn nội dung NV/GV báo sai → HR kiểm tra/sửa công, nhập ghi chú xử lý → lưu log lịch sử đầy đủ (ai báo sai lúc nào, ai xử lý lúc nào, nội dung gì) và chốt.
   - **Xác nhận hộ:** Cho phép HR xác nhận thay kèm lý do bắt buộc nếu NV chưa thao tác.
   - **Xem lịch sử (Log):** Tra cứu lại toàn bộ lịch sử xác nhận/khiếu nại bất cứ lúc nào.
   - **Khóa bảng công:** Hiển thị cảnh báo xác nhận trước khi khóa; hệ thống chỉ tự xác nhận (`auto_confirmed`) các phiếu đã gửi thành công, hết hạn và không có khiếu nại. Hỗ trợ **Mở khóa bảng công** (nếu cần điều chỉnh lại trước khi chốt lương).
3. **Bước 3 — Chuyển sang Tính lương:** Khi bảng công tháng đã khóa, nút chuyển trực tiếp sang màn **Kỳ tính lương** của đúng tháng đó được mở.

---

## 3. Module Tính lương (`hocba_payroll`)

### 3.1. Các hình thức & Cơ chế Tính lương

Hệ thống hỗ trợ **tính lương đa cơ chế** trên cùng một kỳ lương, tự động phân loại theo từng đối tượng nhân sự:

| STT   | Hình thức tính lương                                 | Đối tượng áp dụng                                   | Công thức & Cách vận hành                                                                                                                                                                                                                                                                 |
| ----- | ---------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **Lương Cố định theo Ngày công**                     | Nhân viên Hành chính, Văn phòng, Quản lý            | Tính theo **Lương cơ bản (`employee.wage`) × Ngày công thực tế / Công chuẩn**, cộng các khoản **Phụ cấp** (ăn ca, xăng xe, điện thoại, hỗ trợ nuôi con nhỏ...), **Thưởng & Phụ cấp theo chức vụ**, **Thưởng/Phạt cá nhân**, trừ BHXH/Thuế/Khấu trừ.                                       |
| **2** | **Lương Linh hoạt — Giảng viên (9 cấp độ khóa học)** | Giảng viên cơ hữu & Giảng viên CTV                  | Tính theo **số buổi dạy / số giờ dạy** thực tế từ bảng chấm công giảng dạy × **Đơn giá theo cấp độ khóa học** (`hb.teacher.rate`), phân tách theo **Vai trò** (Giảng viên chính / Trợ giảng) và **Hình thức trả** (theo buổi / theo giờ). Hỗ trợ cấu hình đơn giá riêng cho từng cá nhân. |
| **3** | **Lương CTV theo Ca / Giờ**                          | Cộng tác viên vận hành, trợ giảng, bán thời gian    | Tính từ tổng giờ làm / số ca đã duyệt trong tháng × đơn giá ca/giờ tương ứng (có nhân hệ số OT nếu có).                                                                                                                                                                                   |
| **4** | **Lương + KPI & Hoa hồng (COM)**                     | 7 nhóm vị trí kinh doanh, vận hành, HCNS, marketing | Kết hợp **Lương cơ bản theo bậc (Level)** + **Hoa hồng (COM) theo mức đạt KPI doanh thu / tuyển dụng / tỷ lệ chi phí quảng cáo** (chi tiết tại Mục 3.2).                                                                                                                                  |
| **5** | **Công thức Động (Salary Rules Engine)**             | Toàn bộ bảng lương                                  | Cho phép HR tùy biến **Thành phần lương (Pay Components)** theo thứ tự tính: _Số tiền cố định_, _Tra bảng biểu / Định mức_, hoặc _Công thức tính toán Python/DSL_ (ví dụ: `50000 * nctt`, `cong + ngay_nghi`, `role_allowance`, `bonus_extra`).                                           |

---

### 3.2. Cơ chế KPI & Hoa hồng (7 vị trí)

Hệ thống xây dựng màn hình cấu hình & mô phỏng **KPI & Hoa hồng** (`KpiCommissionConfig`) bám sát quy chế lương thưởng (PL 02 / PL 04 / PL 02.2), lưu cấu hình tập trung trên DB (có ghi nhận người cập nhật & thời gian) và tích hợp **Tính thử KPI trực tiếp trên từng phiếu lương** (`KpiQuote`):

| STT   | Nhóm vị trí           | Tham số đầu vào chính                                             | Cơ chế tính Lương & Hoa hồng                                                                                                                                                                              |
| ----- | --------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **NV Sale (TVTS)**    | Doanh thu cá nhân, Công thực tế / Công chuẩn                      | Chia bậc **A1 → A6** theo mốc doanh thu (ví dụ: 90tr → 190tr+). Đạt mốc nào hưởng **Lương cơ bản của bậc đó** + **% COM** tương ứng (1.5% → 4.4%). Dưới mốc A1 hưởng lương cơ bản bậc thấp nhất, COM = 0. |
| **2** | **Lead Sale**         | Doanh thu nhóm, Quy mô nhân sự (size), Chỉ tiêu nhóm              | Hưởng lương cứng Lead + hoa hồng theo tỷ lệ hoàn thành chỉ tiêu doanh thu của cả đội nhóm.                                                                                                                |
| **3** | **Vận hành (Ops)**    | Doanh thu vận hành, Số lượng học viên                             | Tính thưởng/COM theo quy mô học viên quản lý và doanh thu tái tục/vận hành đạt được.                                                                                                                      |
| **4** | **HCNS (Tuyển dụng)** | Chỉ tiêu tuyển dụng (`target`), Số lượng đã tuyển (`actual`)      | Tính thưởng KPI theo tỷ lệ hoàn thành chỉ tiêu tuyển dụng nhân sự trong kỳ.                                                                                                                               |
| **5** | **Digital Marketing** | Doanh thu từ quảng cáo, Tỷ lệ chi phí Ads / Doanh thu (`ratio %`) | Thưởng COM dựa trên doanh thu mang về kết hợp điều kiện tối ưu **tỷ lệ chi phí quảng cáo / doanh thu** (tỷ lệ càng thấp, mức thưởng càng cao).                                                            |
| **6** | **Lead Marketing**    | Doanh thu nhóm (trừ cá nhân Lead), Tỷ lệ chi phí Ads / Doanh thu  | Hưởng thưởng quản lý theo tổng doanh thu đội Marketing và hiệu quả chi phí Ads chung.                                                                                                                     |
| **7** | **Content Marketing** | Doanh thu gắn nguồn Content, Tỷ lệ chi phí / Doanh thu            | Tính thưởng theo đóng góp doanh thu từ nội dung và hiệu suất chuyển đổi.                                                                                                                                  |

**Tính năng hỗ trợ kèm theo:**

- Chỉnh sửa trực tiếp toàn bộ bảng mốc doanh thu, lương cơ bản (đơn vị triệu đồng), % COM ngay trên giao diện.
- **Bộ tính thử COM tức thì (Live Simulator):** Nhập thử doanh thu, công thực tế, tỷ lệ chi phí → ra ngay Bậc đạt được, Tiền COM và Tổng thu nhập dự kiến.
- **Áp dụng vào phiếu lương (`KpiQuote`):** Tính thử trực tiếp trong chi tiết phiếu lương từng nhân viên và bấm _Áp dụng và tính lại_ để cập nhật vào bảng lương.

---

### 3.3. Cấu hình Chính sách lương & Đơn giá

Nằm gọn trong nhóm **Chính sách lương** & **Đơn giá & lương cá nhân** (`ConfigView`):

1. **Đơn giá & Lương cá nhân (`FlexibleSalaryConfig`):** Cấu hình lương cơ bản từng nhân viên, đơn giá giảng dạy theo 9 khóa học (GV chính / Trợ giảng, theo buổi / theo giờ) — hỗ trợ thêm mới & cập nhật trực tiếp.
2. **Thành phần lương (Pay Components):** Quản lý danh sách các khoản thu nhập/khấu trừ, kéo/sắp xếp thứ tự ưu tiên tính toán, thêm/sửa/ẩn quy tắc lương.
3. **KPI & Hoa hồng:** Cấu hình 7 bảng KPI/COM (mô tả tại mục 3.2).
4. **Thưởng & Phụ cấp (`RoleAllowanceConfig`):** Cấu hình định mức phụ cấp và thưởng cố định theo chức vụ / phòng ban.
5. **Hạn xác nhận phiếu lương:** Thiết lập _Ngày bắt đầu cho phép gửi mail_ (VD: ngày 05) và _Ngày kết thúc phản hồi / Auto-confirm_ (VD: ngày 10 hàng tháng).
6. **Mẫu Email (EmailJS):** Cấu hình Service ID, Template ID, Public Key để gửi phiếu lương qua email tự động kèm các biến động (`{{employee_name}}`, `{{month}}`, `{{gross}}`, `{{net}}`, `{{view_url}}`).
7. **Định dạng Ngân hàng (`bank_config`):** Quản lý danh mục ngân hàng (176+ ngân hàng) và cấu trúc cột xuất file chi lương cho từng ngân hàng.

---

### 3.4. Quy trình Tính lương, Đối soát & Chi trả Ngân hàng (Bước 2 → 4)

1. **Kỳ tính lương (`BatchList`):**
   - **Tính lương hàng loạt / từng người:** Tự động kéo công đã khóa, đơn giá, phụ cấp, KPI để sinh phiếu lương toàn công ty.
   - **Thưởng / Phạt hàng loạt (`BulkBonusPenaltyModal`):** Nhập nhanh khoản thưởng nóng hoặc khấu trừ cho nhiều nhân sự cùng lúc.
   - **Tùy biến cột hiển thị & độ rộng cột:** HR chọn ẩn/hiện các cột thành phần lương cần xem (lưu cấu hình theo trình duyệt).
   - **Gửi Email phiếu lương:** Gửi hàng loạt hoặc từng người trong khoảng thời gian quy định.
   - **Yêu cầu xác nhận lại (Reset Confirm):** Hỗ trợ đơn lẻ hoặc hàng loạt (kèm lý do bắt buộc, giữ nguyên số tiền) khi cần nhân viên kiểm tra lại.
   - **Tự động xác nhận (Auto-confirm):** Sau hạn phản hồi, chỉ tự xác nhận các phiếu đang ở trạng thái `pending` (**không bao giờ** ghi đè các phiếu nhân viên đang `rejected`/khiếu nại).
   - **Chốt kỳ lương (`action_close`):** Kiểm tra chặt chẽ 3 điều kiện bắt buộc:
     - Kỳ lương không ở trạng thái Nháp (`draft`).
     - Bảng công tháng tương ứng (`hb.attendance.period`) **đã khóa**.
     - **Không còn** phiếu lương nào đang ở trạng thái khiếu nại (`rejected`).
2. **Theo dõi xác nhận (`review`):** Lọc nhanh tiến độ xác nhận phiếu lương của nhân viên (Chưa gửi / Chờ phản hồi / Đã xác nhận / Tự động xác nhận / Khiếu nại).
3. **Chi trả Ngân hàng (`BankFile`):**
   - Chọn ngân hàng chi trả (định dạng file tương ứng).
   - Tự động **bỏ qua các phiếu có thực lãnh `net <= 0`**.
   - Kiểm tra hợp lệ thông tin tài khoản nhận lương (`Số tài khoản`, `Ngân hàng`, `Tên chủ tài khoản`) trước khi xuất file Excel (`.xlsx`).
   - Luồng trạng thái chi trả: **Đã tạo file** → **Xác nhận đã gửi ngân hàng** → **Đối soát kết quả** (đánh dấu các khoản chuyển thất bại để lập file chi lại, các khoản còn lại chuyển _Đã chi_).
4. **Lịch sử lương (`SalaryHistory`):**
   - Tra cứu lại toàn bộ bảng lương các tháng đã chốt.
   - Bảo toàn dữ liệu lịch sử: luôn gộp đầy đủ các cột thành phần lương lịch sử của phiếu cũ (kể cả khi quy tắc lương đó sau này đã bị ẩn/lưu trữ).
5. **Phiếu lương của tôi (`MyPayslipsView`):**
   - Nhân viên/Giảng viên xem chi tiết phiếu lương từng tháng, bấm **Xác nhận đồng ý** hoặc **Gửi phản hồi / Khiếu nại** trực tiếp trong thời hạn.

---

## 4. Phân quyền theo Vai trò (RBAC)

| Vai trò                          | Phạm vi Chấm công                                                            | Phạm vi Tính lương                                                                  |
| -------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| **Admin / Ban Giám đốc**         | Toàn quyền xem, duyệt, khóa công, cấu hình                                   | Toàn quyền duyệt kỳ lương, xem lịch sử, chi trả ngân hàng                           |
| **HR Manager (TP HCNS)**         | Toàn quyền quản lý chấm công, xử lý khiếu nại, khóa/mở khóa công             | Chuẩn bị bảng lương, cấu hình chính sách/KPI/đơn giá, gửi mail, chốt kỳ lương       |
| **HR Officer**                   | Xem/theo dõi chấm công, hỗ trợ xử lý đơn                                     | Không được xem bảng lương & chính sách lương                                        |
| **Kế toán / Tài chính**          | Chỉ xem cá nhân (nếu có hồ sơ NV)                                            | Quyền chuyên biệt tại màn **Chi trả ngân hàng** (xuất file & đối soát chuyển khoản) |
| **Trưởng phòng**                 | Quản lý & duyệt đơn chấm công của nhân sự trong phòng ban mình               | Chỉ xem phiếu lương cá nhân                                                         |
| **Giáo vụ**                      | Quản lý lịch dạy & chấm công khối Giảng viên                                 | Chỉ xem phiếu lương cá nhân                                                         |
| **Nhân viên / CTV / Giảng viên** | Chấm công cá nhân (Hành chính / Ca / Giảng dạy), gửi đơn, xác nhận bảng công | Xem phiếu lương cá nhân, xác nhận hoặc khiếu nại phiếu lương                        |
