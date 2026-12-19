# TÀI LIỆU ĐẶC TẢ NGHIỆP VỤ: QUY TRÌNH TUYỂN DỤNG

> **Đơn vị áp dụng:** Trung tâm Tiếng Trung Học Bá (Học Bá Education)  
> **Hệ thống:** Học Bá HRM (`hocba_recruitments` — tích hợp `hocba_employees`, `hocba_notify`, cổng tuyển dụng `/jobs`)  
> **Phiên bản:** 3.0 (Chuẩn hóa theo mô hình 3 vai trò: **Trưởng phòng / Giáo vụ ↔ HR Manager ↔ HR User**)  
> **Ngày lập:** 17/12/2026

---

## MỤC LỤC

- **CHƯƠNG 1: TỔNG QUAN & PHẠM VI NGHIỆP VỤ TUYỂN DỤNG**
  - 1.1 Mục tiêu & Nguyên tắc chung
    - 1.1.1 Mục tiêu nghiệp vụ
    - 1.1.2 Nguyên tắc phân tách nhiệm vụ 3 vai trò (Trưởng phòng/Giáo vụ ↔ HR Manager ↔ HR User)
  - 1.2 Phân loại đối tượng tuyển dụng & Vai trò tham gia
    - 1.2.1 Khối Nhân viên hành chính & Khối Giảng viên
    - 1.2.2 Thẩm quyền & Phạm vi dữ liệu theo vai trò trên hệ thống
- **CHƯƠNG 2: CẤU HÌNH HỆ THỐNG TUYỂN DỤNG**
  - 2.1 Cấu hình Quy trình tuyển dụng (Stages) & Hạn xử lý (SLA)
  - 2.2 Cấu hình Khung giờ phỏng vấn, Tự động đóng tuyển & Thông báo
  - 2.3 Cấu hình Danh mục chuẩn & Quy tắc kiểm soát
- **CHƯƠNG 3: NGHIỆP VỤ KHO JD, PHIẾU ORDER TUYỂN DỤNG & ĐĂNG TUYỂN**
  - 3.1 Quản lý Kho JD (HR User thực hiện)
  - 3.2 Quy trình Phiếu yêu cầu tuyển dụng — Order vị trí & số lượng (Trưởng phòng/Giáo vụ gửi → HR Manager duyệt)
    - 3.2.1 Luồng trạng thái Phiếu Order
    - 3.2.2 Quy tắc đồng bộ chỉ tiêu (Headcount) & Trạng thái tin đăng
  - 3.3 Đăng tuyển công khai (`/jobs`) & Theo dõi tiến độ theo Phiếu
- **CHƯƠNG 4: NGHIỆP VỤ TIẾP NHẬN, LỌC – DUYỆT CV & PHỎNG VẤN**
  - 4.1 Tiếp nhận đa kênh, Sơ lọc CV (HR User) & Duyệt CV chuyên môn (Trưởng phòng / Giáo vụ)
  - 4.2 Khai báo lịch rảnh (Trưởng phòng / Giáo vụ) & Hẹn lịch, Mời phỏng vấn (HR User)
  - 4.3 Phỏng vấn / Dạy thử & Trả lại Offer Order (Trưởng phòng / Giáo vụ → HR Manager duyệt)
    - 4.3.1 Quy tắc ghi nhận tham gia & Đánh giá chuyên môn / Dạy thử
    - 4.3.2 Cơ chế Offer Order (Đề xuất từ Trưởng phòng/Giáo vụ → HR Manager duyệt → HR User thực thi)
- **CHƯƠNG 5: NGHIỆP VỤ OFFER CHÍNH THỨC, NHẬN VIỆC & BÀN GIAO NHÂN SỰ (HR USER THỰC HIỆN)**
  - 5.1 Luồng trạng thái tổng thể sau Phỏng vấn
  - 5.2 Quy trình thực hiện chi tiết (Ai thực hiện – Ai duyệt/xác nhận – Quy tắc kiểm soát)
  - 5.3 Hệ thống Mail mẫu tự động & Lịch sử gửi mail
  - 5.4 Liên kết sang Phân hệ Nhân sự (`hocba_employees`) & Tự động đóng đợt tuyển
- **CHƯƠNG 6: CÁC TRƯỜNG HỢP ĐẶC BIỆT (EDGE CASES)**
  - 6.1 Ứng viên nộp trùng, tái ứng tuyển & Danh sách đen (Blacklist)
  - 6.2 Ứng viên dời lịch / Bùng phỏng vấn & Dạy thử lại (Re-demo)
  - 6.3 Thương lượng Offer (Counter-offer) & Ứng viên bùng nhận việc (No-show)
  - 6.4 Nhân viên rớt thử việc / Nghỉ sớm trong thời gian thử việc
  - 6.5 Tuyển Giảng viên Thỉnh giảng / CTV / Part-time (Không qua thử việc 60 ngày)
  - 6.6 Chuyển vị trí ứng tuyển giữa chừng (Cross-job Transfer) & Kho tiềm năng (Talent Pool)
  - 6.7 Mở nhiều Phiếu Order song song cho cùng 1 vị trí & Đóng phiếu khi còn ứng viên dở dang
  - 6.8 Phòng ban chưa gán Trưởng phòng hoặc Trưởng phòng vắng mặt (Cơ chế linh hoạt & Audit Log)

---

## CHƯƠNG 1: TỔNG QUAN & PHẠM VI NGHIỆP VỤ TUYỂN DỤNG

### 1.1 Mục tiêu & Nguyên tắc chung

#### 1.1.1 Mục tiêu nghiệp vụ
- **Chuẩn hóa toàn bộ vòng đời tuyển dụng** của Trung tâm Tiếng Trung Học Bá từ khâu khởi tạo Kho JD, đặt yêu cầu tuyển dụng (Order), tiếp nhận – sàng lọc CV, phỏng vấn/dạy thử, đề xuất & phê duyệt Offer cho đến tiếp nhận nhận việc (Onboarding) và bàn giao sang phân hệ Quản lý Nhân sự (`hocba_employees`).
- **Phân tách rạch ròi trách nhiệm theo mô hình 3 vai trò chuẩn doanh nghiệp:** **Trưởng phòng / Giáo vụ** (chủ trì nhu cầu & đánh giá chuyên môn), **HR Manager** (phê duyệt định biên, kiểm soát khung lương & quản trị cấu hình) và **HR User** (chủ trì Kho JD, sourcing, điều phối lịch, gửi Offer & Onboarding).
- **Minh bạch hóa tiến độ theo từng đợt tuyển (Phiếu Order):** Mọi CV, chỉ tiêu cần tuyển, số lượng đã tuyển, tỷ lệ rớt từng khâu và hạn hoàn thành (Deadline) đều được gắn chặt về đúng Phiếu yêu cầu, không đếm chồng giữa các đợt tuyển khác nhau.
- **Đảm bảo tính liên kết liền mạch sang Nhân sự & Tính lương:** Dữ liệu ứng viên nhận việc và thỏa thuận Offer là đầu vào chính xác để khởi tạo hồ sơ nhân sự (`hr.employee`), thiết lập chế độ thử việc/thử giảng và cấu hình lương cá nhân.

#### 1.1.2 Nguyên tắc phân tách nhiệm vụ 3 vai trò (Trưởng phòng/Giáo vụ ↔ HR Manager ↔ HR User)
1. **Trưởng phòng / Giáo vụ là chủ sở hữu nhu cầu & quyết định chuyên môn:** Khởi tạo Phiếu Order (vị trí, số lượng, yêu cầu), **duyệt CV chuyên môn**, khai báo lịch rảnh phỏng vấn, trực tiếp **phỏng vấn / chấm dạy thử** và gửi **Offer Order** (kết quả PV + đề xuất chế độ).
2. **HR Manager là người kiểm soát ngân sách, chính sách & quản trị hệ thống:** Phê duyệt/từ chối Phiếu Order (kiểm soát định biên), phê duyệt **Offer Order** (kiểm soát khung lương/chính sách), giám sát SLA toàn công ty, gắn **Blacklist** và quản trị màn **Cấu hình tuyển dụng**.
3. **HR User là chủ sở hữu Kho JD và người thực thi toàn trình:** Lên Kho JD chuẩn, bật/tắt đăng tuyển lên `/jobs`, tổng hợp/up & sơ lọc CV vòng 1, gọi điện hẹn lịch phỏng vấn & book slot theo lịch rảnh của Trưởng phòng/Giáo vụ, và **chủ trì toàn bộ các khâu sau khi Offer Order được duyệt** (soạn & gửi Offer chính thức, theo dõi nhận việc, tạo hồ sơ nhân viên, Onboarding và bàn giao).
4. **Cơ chế linh hoạt không tắc nghẽn (Fallback Rule):** **HR Manager** luôn có quyền thao tác thay cho Trưởng phòng/Giáo vụ (khi phòng ban chưa gán `manager_id`, tuyển nội bộ phòng HR, hoặc Trưởng phòng vắng mặt); mọi thao tác thay thế đều ghi nhận đầy đủ dấu vết kiểm toán (**Audit Log**) trong Chatter.
5. **Bảo mật dữ liệu theo phạm vi phòng ban (Data Scope):** `HR Manager` và `HR User` xem/điều phối dữ liệu toàn công ty; `Trưởng phòng / Giáo vụ` chỉ thấy và thao tác dữ liệu thuộc **phòng ban / khối Giảng viên mình phụ trách**.

---

### 1.2 Phân loại đối tượng tuyển dụng & Vai trò tham gia

#### 1.2.1 Phân loại đối tượng tuyển dụng
Hệ thống áp dụng chung 1 khung quy trình tuyển dụng cho **2 khối nhân sự chính** (đồng bộ với Tài liệu Chấm công & Tính lương Học Bá), có tùy biến ở bước đánh giá chuyên môn, cơ cấu Offer và điều kiện hoàn tất tuyển dụng:

**Khối 1 — Nhân viên hành chính / Văn phòng / Kinh doanh**

| Nhóm đối tượng | Hình thức làm việc | Đặc điểm tuyển dụng & Đánh giá | Cơ chế Offer & Mốc hoàn tất tuyển |
|---|---|---|---|
| **Nhân viên chính thức / Thử việc** | Full-time (Tại văn phòng / Hybrid) | Phỏng vấn chuyên môn với **Trưởng phòng** (+ HR Manager với vị trí cấp cao). Thử việc 2 cổng (tuần 2 & tháng 2). | Lương cứng + Phụ cấp + COM doanh số (nếu là Sales). Thử việc 85%–100%. **Hoàn tất tuyển (`Hired`)** khi lên Chính thức (`official`). |
| **CTV / Part-time văn phòng / Thực tập sinh** | Bán thời gian theo ca | Phỏng vấn nhanh theo lịch ca đăng ký với Trưởng phòng. Không áp dụng chu kỳ thử việc 60 ngày. | Lương theo giờ/ca hoặc phụ cấp TTS. **Hoàn tất tuyển (`Hired`)** khi ký HĐ & hoàn tất Onboarding. |

**Khối 2 — Giảng viên & Học thuật**

| Nhóm đối tượng | Hình thức hợp đồng | Đặc điểm tuyển dụng & Đánh giá | Cơ chế Offer & Mốc hoàn tất tuyển |
|---|---|---|---|
| **Giảng viên Cơ hữu (Full-time)** | HĐLĐ toàn thời gian | Kiểm tra chứng chỉ (HSK/HSKK/TOCFL/NVSP), phát âm + **Dạy thử (Demo Class)** do **Giáo vụ / Trưởng bộ môn** chấm theo cấp khóa học. | Lương cứng/định mức buổi + Thù lao đứng lớp theo cấp khóa học. **Hoàn tất tuyển** khi qua thử việc / lên Chính thức. |
| **Giảng viên Thỉnh giảng (Part-time / CTV)** | HĐ cộng tác / thỉnh giảng | Đánh giá chuyên môn + **Dạy thử** (linh hoạt phỏng vấn khung giờ tối/cuối tuần, Online hoặc Offline). | Trả theo **buổi/lớp** hoặc **giờ dạy** theo 9 cấp khóa học (HSK 0–2 → HSK 6; Tiếng Trung Giao tiếp / Văn phòng / Thương mại / Logistics). **Hoàn tất tuyển** khi ký HĐ CTV & nhận lớp đầu tiên. |
| **Trợ giảng (TA) & Giảng viên Bản xứ** | CTV / HĐ chuyên môn | Kiểm tra năng lực hỗ trợ lớp học / giao tiếp bản xứ + Dạy thử theo phân công của Giáo vụ. | Đơn giá riêng theo vai trò TA / Giảng viên Bản xứ. **Hoàn tất tuyển** khi ký HĐ & nhận phân công lớp. |

#### 1.2.2 Thẩm quyền & Phạm vi dữ liệu theo vai trò trên hệ thống

| Vai trò trên hệ thống | Cách hệ thống nhận diện | Phạm vi dữ liệu | Quyền hạn cốt lõi trong Phân hệ Tuyển dụng |
|---|---|---|---|
| **Admin** | Role `Admin` (`base.group_system`) | Toàn công ty | Toàn quyền hệ thống + Cấu hình tuyển dụng. |
| **HR Manager** | Role `HR Manager` (`hr.group_hr_manager`) | Toàn công ty | **Duyệt / Từ chối / Đóng Phiếu Order**, **duyệt Offer Order** (kiểm soát khung lương), giám sát tiến độ & SLA toàn công ty, gắn/gỡ **Blacklist**, quản trị màn **Cấu hình tuyển dụng**, và **quyền làm thay Trưởng phòng** khi cần thiết. |
| **HR User** | Nhóm `hr.group_hr_user` + `hr_recruitment.group_hr_recruitment_user` | Toàn công ty | **Lên & quản lý Kho JD**, bật/tắt đăng tuyển `/jobs`, tiếp nhận & sơ lọc CV vòng 1, gọi điện hẹn lịch PV & book slot, tiếp nhận Offer Order đã duyệt để chốt & gửi Offer chính thức, quản lý & gửi Mail mẫu, theo dõi nhận việc (`arrived/no_show`), **tạo hồ sơ NV**, Onboarding & bàn giao nhân sự. *(Không sửa màn Cấu hình tuyển dụng).* |
| **Trưởng phòng / Giáo vụ** | Nhân viên đứng `manager_id` trên `hr.department` hoặc tài khoản vai trò (`truongphong` / `giaovu`) | Chỉ phòng ban mình quản lý (+ phòng con) / Khối Giảng viên | Xem Kho JD, **tạo & gửi Phiếu Order**, **duyệt CV chuyên môn**, khai báo lịch rảnh PV của mình, trực tiếp **phỏng vấn / chấm dạy thử & gửi Offer Order**, xem tiến độ tuyển dụng phòng mình. *(Không tạo/sửa JD, không gửi mail, không tạo hồ sơ NV).* |
| **Ứng viên** | Khách công khai (không cần đăng nhập) | Trang `/jobs` | Xem các vị trí đang đăng tuyển và nộp hồ sơ trực tuyến. |

---

## CHƯƠNG 2: CẤU HÌNH HỆ THỐNG TUYỂN DỤNG

### 2.1 Cấu hình Quy trình tuyển dụng (Stages) & Hạn xử lý (SLA)

**Admin / HR Manager** chủ động cấu hình các bước trong pipeline tại màn **Cấu hình tuyển dụng** (không cần sửa code, dữ liệu lưu `noupdate="1"`):

| Bước (Mặc định) | Người phụ trách chính | SLA chuẩn (ngày) | Mục đích & Tiêu chí hoàn thành |
|---|---|---|---|
| **1. Yêu cầu tuyển dụng** | Trưởng phòng/Giáo vụ → HR Manager duyệt | 0 *(theo SLA duyệt phiếu)* | Phiếu Order rõ vị trí, số lượng, deadline, đã được HR Manager duyệt ngân sách/định biên. |
| **2. Đăng tuyển & tổng hợp CV** | HR User | 0 | Vị trí được đăng lên `/jobs` & các kênh ngoài; CV được tổng hợp đầy đủ, không trùng. |
| **3. Lọc & Duyệt CV** | HR User (sơ lọc) → Trưởng phòng/Giáo vụ (duyệt) | 1 ngày | HR User kiểm tra hợp lệ; Trưởng phòng/Giáo vụ chấm `Pass / Fail / Tiềm năng` trong 24h. |
| **4. Lên lịch phỏng vấn** | Trưởng phòng/Giáo vụ (khai slot) → HR User (hẹn) | 1 ngày | Trưởng phòng có lịch rảnh trong tuần; HR User liên hệ ứng viên chốt khung giờ. |
| **5. Hẹn & mời phỏng vấn** | HR User | 1 ngày | Đã book slot trên lịch Trưởng phòng và gửi **Thư mời phỏng vấn** cho ứng viên. |
| **6. Phỏng vấn / Dạy thử** | Trưởng phòng / Giáo vụ *(+ HR Manager nếu cần)* | 0 *(theo ngày hẹn)* | Tiến hành phỏng vấn / chấm dạy thử đúng giờ, đánh giá đủ chuyên môn & thái độ. |
| **7. Kết quả PV & Offer Order** | Trưởng phòng/Giáo vụ (đề xuất) → HR Manager (duyệt) | 1 ngày | Nhập kết quả PV (`Pass/Fail/Tiềm năng`) và hoàn tất duyệt **Offer Order** chuyển sang HR User. |
| **8. Gửi Offer chính thức** | HR User | 1 ngày | HR User soạn & gửi **Thư mời nhận việc** theo Offer Order đã duyệt và ghi nhận phản hồi/ngày nhận việc. |
| **9. Onboarding (Hội nhập)** | HR User | 2 ngày | Ứng viên đã đến nhận việc (`arrived`), tạo hồ sơ NV (`hr.employee`), gửi mail Chào mừng & hoàn tất hội nhập 1–2 ngày đầu. |
| **9b. Đang thử việc** *(Khuyến nghị tách khỏi bước 9)* | HR User & Trưởng phòng *(theo dõi bên Employees)* | 0 *(hoặc 60 ngày)* | Theo dõi 2 cổng thử việc (tuần 2 & tháng 2) mà không gây báo động giả trễ SLA 2 ngày của bước Onboarding. |
| **10. Bàn giao nhân sự (`hired_stage`)** | HR User | 0 *(bước đích)* | Nhân sự đạt điều kiện hoàn tất tuyển → **trừ chỉ tiêu tuyển (`no_of_recruitment`)** và kích hoạt kiểm tra tự đóng đợt tuyển. |

**Quy tắc bảo vệ cấu hình Stage:**
- Cho phép thêm, sửa tên/mô tả/tiêu chí/SLA, kéo-thả đổi thứ tự và **Ẩn bước** (`active = False`) hoặc **Xóa bước**.
- **Chặn ẩn** bước đang còn ứng viên hoạt động; **chặn xóa** bước còn ứng viên (kể cả đã lưu trữ); bắt buộc giữ lại tối thiểu **1 bước** đang hiển thị.
- Hệ thống tự động hóa bám theo mã định danh ổn định (`xmlid`), nên đổi tên bước trên UI không làm hỏng các quy tắc tự chuyển bước.

---

### 2.2 Cấu hình Khung giờ phỏng vấn, Tự động đóng tuyển & Thông báo

| Nhóm cấu hình | Tham số chi tiết | Giá trị chuẩn (có thể cấu hình linh hoạt trên UI) |
|---|---|---|
| **Khung giờ khai báo lịch rảnh PV** | `slot_hour_open` / `slot_hour_close` / `slot_step_minutes` | • Mặc định: `09:00 – 17:00`, bước nhảy `30 phút`.<br>• Cho phép nới khung (VD: `08:00 – 21:00`, bước `15 / 30 / 60 phút`) để phục vụ phỏng vấn **Giảng viên ca tối / cuối tuần**.<br>• Thu hẹp khung giờ không làm hỏng các slot đã tạo trước đó. |
| **Tự động đóng tuyển khi đủ chỉ tiêu** | `auto_close_mode` | 4 chế độ tùy chọn:<br>• `full` *(mặc định)*: Tự ngừng đăng tin + đóng Phiếu Order khi đủ chỉ tiêu.<br>• `stop`: Chỉ ngừng đăng tin, giữ phiếu mở.<br>• `warn`: Chỉ ghi cảnh báo trên chatter.<br>• `off`: Tắt hoàn toàn. |
| **Nhắc CV quá hạn SLA (`CRON-REC-001`)** | `overdue_notify_mode` | • Cron quét hàng ngày lúc `08:00` (giờ VN) các CV `active`, bước có `sla_days > 0`, chưa ở `hired_stage` và không phải `interview_result = 'fail'`.<br>• 4 chế độ người nhận: `both` (HR + Trưởng phòng — mặc định), `hr_only`, `manager_only`, `off`.<br>• Chống trùng bằng `dedup_key`: chỉ 1 chuông chưa đọc/ứng viên; đọc rồi mà chưa xử lý thì hôm sau nhắc lại. |
| **Cách tính ngày SLA** *(Mở rộng)* | Ngày lịch / Ngày làm việc | • Hiện tại: tính theo ngày lịch (`date_last_stage_update`).<br>• Đề xuất cấu hình loại trừ Chủ nhật / Ngày lễ theo lịch công ty để tránh báo trễ giả qua cuối tuần. |
| **Chế độ chuyển CV cho Trưởng phòng** *(Mở rộng)* | `cv_routing_mode` | • `hr_first` *(mặc định)*: HR User sơ lọc đạt mới đẩy sang danh sách chờ Trưởng phòng/Giáo vụ duyệt.<br>• `direct_to_manager`: CV từ `/jobs` hiển thị ngay cho Trưởng phòng/Giáo vụ duyệt. |
| **Chế độ duyệt Offer Order** *(Mở rộng)* | `offer_order_approval_mode` | • `always` *(mặc định)*: Mọi Offer Order của Trưởng phòng đều qua HR Manager duyệt trước khi HR User gửi ứng viên.<br>• `over_budget_only`: Offer trong khung lương `salary_to` chuyển thẳng sang HR User; vượt khung mới bắt buộc HR Manager duyệt. |
| **Quyền thao tác hộ (Proxy)** *(Mở rộng)* | `allow_hr_proxy` | • Cho phép HR Manager (hoặc HR User được ủy quyền) duyệt CV hộ hoặc nhập kết quả PV/Offer Order hộ khi Trưởng phòng vắng mặt / phòng chưa gán `manager_id` (bắt buộc ghi Audit Log vào chatter). |

---

### 2.3 Cấu hình Danh mục chuẩn & Quy tắc kiểm soát

- **Thông tin thương hiệu tuyển dụng (Company Branding):** Cấu hình tập trung Tên trung tâm, Hotline tuyển dụng, Email liên hệ, Danh sách địa chỉ cơ sở phỏng vấn, Thông tin Wifi/Giờ làm việc (cho Welcome Mail) và kết nối **SMTP (`ir.mail_server`)** — thay vì ghi cứng trong từng mẫu HTML.
- **Kết nối tiếp nhận CV tự động (Inbound Channels):** Cấu hình **Incoming Mail Server (IMAP)** & Email Alias tuyển dụng (kéo CV trực tiếp từ Gmail và mail chuyển tiếp từ TopCV/VietnamWorks), khóa bảo mật **Webhook API** (nhận hồ sơ từ Facebook Lead Ads / Fanpage Messenger / Zalo OA tích vàng), và tham số nguồn UTM trên link `/jobs/apply`.
- **Danh mục Nguồn ứng viên (Recruitment Sources):** Website `/jobs`, Email tuyển dụng, Facebook Ads, Group Giáo viên Tiếng Trung, Zalo OA, Zalo cá nhân/CTV, TopCV, VietnamWorks, Giới thiệu nội bộ (Referral) — phục vụ đo hiệu quả kênh và tính hoa hồng CTV.
- **Danh mục Lý do loại / Từ chối (Rejection & Decline Reasons):** Phân theo khâu (Loại CV / Từ chối PV / Trượt PV–Dạy thử / Từ chối Offer / Bùng nhận việc / Rớt thử việc).
- **Mẫu phiếu đánh giá (Scorecard Templates):** Cấu hình bộ tiêu chí chấm điểm riêng cho **Dạy thử Giảng viên** (Phát âm & Thanh điệu, Kiến thức chuyên môn, Phương pháp sư phạm, Tương tác lớp học, Tác phong) và **Khối Văn phòng / Sales**.

---

## CHƯƠNG 3: NGHIỆP VỤ KHO JD, PHIẾU ORDER TUYỂN DỤNG & ĐĂNG TUYỂN

### 3.1 Quản lý Kho JD (HR User thực hiện)

- **Thẩm quyền:** **HR User** (và HR Manager khi cần) tạo mới, cập nhật nội dung JD và bật/tắt trạng thái đăng tuyển (`hr.job`). **Trưởng phòng / Giáo vụ** chỉ có quyền xem Kho JD để chọn đúng vị trí khi tạo Phiếu Order.
- **Nguyên tắc "Kho JD dùng lại":** Một vị trí (VD: *Giảng viên Tiếng Trung HSK 0–4*, *NV Tư vấn tuyển sinh*) được tạo 1 lần duy nhất trong phòng ban và tái sử dụng qua nhiều đợt tuyển khác nhau.
- **Quy tắc chống trùng lặp:** Không cho phép tạo 2 vị trí `active` trùng tên trong cùng một phòng ban (`_check_duplicate_position`).
- **Thông tin chuẩn trên mỗi JD:** Tên vị trí, Phòng ban, Link JD (Google Drive/Docs), Mô tả chi tiết, Trình độ tiếng Trung gợi ý (`HSK1–9`, `HSKK`, `TOCFL` — không bắt buộc điền), Số buổi dạy tối thiểu/tuần (nếu là Giảng viên), Trạng thái tuyển (`Đang tuyển / Dừng tuyển`) và Cờ đăng tin (`/jobs`).

---

### 3.2 Quy trình Phiếu yêu cầu tuyển dụng — Order vị trí & số lượng

#### 3.2.1 Luồng trạng thái Phiếu Order (`hb.recruitment.request`)

`Nháp (Draft)` → `Chờ duyệt (Submitted)` → `Đang tuyển (Recruiting)` → `Đã đóng (Closed)`  
*(Nhánh từ chối / trả về: `Chờ duyệt (Submitted)` → `Từ chối (Refused)` → `Mở lại Nháp (Draft)` — chỉ cho phép mở lại nháp từ trạng thái Từ chối).*

| Bước | Hành động nghiệp vụ | Người thực hiện | Người duyệt | Quy tắc kiểm soát & Thông báo |
|---|---|---|---|---|
| **1. Tạo Order** | Chọn Phòng ban, chọn Vị trí từ Kho JD (tự điền tên vị trí & link JD), nhập **Số lượng cần tuyển**, Lý do tuyển (`Tuyển mới / Thay thế / Mở rộng`), Cấp bậc, Yêu cầu (bằng cấp, kinh nghiệm, ngoại ngữ, kỹ năng), Hình thức làm việc, **Khung lương dự kiến (`Lương từ – Lương đến`)** và **Ngày cần onboard (Deadline)**. | **Trưởng phòng / Giáo vụ** *(hoặc HR Manager tạo thay)* | — | • Mã phiếu sinh tự động theo sequence (`YCTU/YYYY/MM/xxx`).<br>• Kiểm tra `qty_expected > 0`, `salary_from <= salary_to`.<br>• Tạo phiếu gắn JD đang `Dừng tuyển` → tự mở lại trạng thái JD về `Đang tuyển` (nhưng **chưa** tự publish lên `/jobs`). |
| **2. Gửi duyệt** | Bấm **Gửi duyệt** chuyển phiếu từ `Nháp` → `Chờ duyệt`. | **Trưởng phòng / Giáo vụ** | **HR Manager** | • Khóa quyền chỉnh sửa của Trưởng phòng sau khi đã gửi duyệt.<br>• 🔔 Bắn chuông thông báo cho **HR Manager** có Phiếu Order mới chờ duyệt. |
| **3. Duyệt / Từ chối** | HR Manager rà soát định biên, nhu cầu, khung lương và bấm **Duyệt** (`Đang tuyển`) hoặc **Từ chối** (bắt buộc nhập lý do). | **HR Manager** | **HR Manager** *(hoặc thêm BGĐ nếu bật duyệt vượt định biên)* | • Duyệt → cộng `qty_expected` vào `no_of_recruitment` của vị trí (1 lần duy nhất nhờ cờ `headcount_synced`).<br>• 🔔 Bắn chuông báo cho **Trưởng phòng** (kết quả duyệt/từ chối) VÀ cho **HR User** (để triển khai đăng tuyển). |
| **4. Đóng phiếu** | Chốt đợt tuyển thủ công (hủy/dừng sớm) hoặc hệ thống tự động đóng khi tuyển đủ chỉ tiêu. | **HR Manager** / **HR User** / Hệ thống | **HR Manager** | • Tự động trả lại phần chỉ tiêu chưa tuyển (`_release_headcount`).<br>• Nếu không còn phiếu nào đang mở (`draft / submitted / recruiting`) → tự hạ JD về `Dừng tuyển` và gỡ tin khỏi `/jobs`. |

#### 3.2.2 Quy tắc đồng bộ chỉ tiêu (Headcount) & Trạng thái tin đăng
- Chỉ tiêu trên vị trí (`hr.job.no_of_recruitment`) thể hiện **số lượng còn thiếu tổng cộng** của các đợt đang mở.
- Khi Phiếu Order được **Duyệt**: cộng `qty_expected`. Khi có ứng viên vào bước **Bàn giao nhân sự (`hired_stage`)**: hệ thống tự trừ `1`.
- Khi **Đóng phiếu sớm** (chưa tuyển đủ): hệ thống tự tính `remaining = max(0, qty_expected - hired_count)` và trừ khỏi `no_of_recruitment` để không sinh chỉ tiêu ảo.
- **Tách biệt trạng thái Phiếu và Tin đăng:** HR User có thể bấm **Ngừng đăng tin** tạm thời trên `/jobs` (khi đã đủ CV để lọc) mà **không** cần đóng Phiếu Order.

---

### 3.3 Đăng tuyển công khai (`/jobs`) & Theo dõi tiến độ theo Phiếu

- **Đăng tuyển lên `/jobs`:** **HR User** bật/tắt công tắc Đăng tuyển sau khi Phiếu Order được HR Manager duyệt. Khi lưu/bật đăng tuyển, hệ thống đồng bộ 3 nơi (`is_published`, `x_published`, `recruitment_status`) và tự động sinh nội dung trang tuyển dụng (`website_description`) gồm Phòng ban, Số lượng, Trình độ, Số buổi/tuần, Mô tả JD và link ứng tuyển. *(Trưởng phòng không thấy nút bật/tắt đăng tuyển).*
- **Theo dõi tiến độ theo từng Phiếu Order (`RequestTracking`):**
  - Mỗi CV nộp vào được tự động gắn với Phiếu Order đang mở (`hb_request_id`) của vị trí đó (không ghi đè nếu HR User chọn tay).
  - Bảng theo dõi hiển thị đầy đủ 2 tầng (Tổng hợp số liệu → Bấm vào phiếu mở danh sách chi tiết từng ứng viên):

| Chỉ số | Quy tắc tính | Ý nghĩa quản trị |
|---|---|---|
| **Cần tuyển (`qty`)** | `qty_expected` trên Phiếu Order | Chỉ tiêu cam kết của đợt tuyển |
| **CV nộp (`cvCount`)** | Tổng ứng viên có `hb_request_id = phiếu` | Đánh giá độ phủ nguồn tuyển |
| **Đang xử lý (`inProgress`)** | `CV nộp − Đạt − Fail − Đang thử việc` | Khối lượng CV đang chạy trong pipeline |
| **Đang thử việc (`onboarding`)** | Ứng viên đã Onboard, chưa lên `hired_stage` | Nhân sự mới đang trong thời gian thử việc |
| **Đạt (`passed / hired`)** | Ứng viên ở `stage_id.hired_stage = True` | Số lượng tuyển thành công thực sự |
| **Fail (`failed`)** | `cv_filter_result = 'fail'` HOẶC `interview_result = 'fail'` | Đếm 1 lần/ứng viên; phục vụ kiểm tra chất lượng nguồn |
| **Còn thiếu (`missing`)** | `max(0, Cần tuyển − Đạt)` | Số lượng còn phải tiếp tục tuyển |
| **Deadline** | `expected_start_date` ("Ngày cần onboard") | Cảnh báo **Sắp tới hạn** ($\le 7$ ngày) hoặc **Trễ hạn** (quá ngày và `Còn thiếu > 0`) |

---

## CHƯƠNG 4: NGHIỆP VỤ TIẾP NHẬN, LỌC – DUYỆT CV & PHỎNG VẤN

### 4.1 Tiếp nhận đa kênh, Sơ lọc CV (HR User) & Duyệt CV chuyên môn (Trưởng phòng / Giáo vụ)

Quy trình sàng lọc CV được thiết kế theo **2 lớp tách biệt** để HR User lọc hồ sơ đạt chuẩn đầu vào, sau đó Trưởng phòng / Giáo vụ quyết định duyệt chuyên môn:

1. **Tiếp nhận CV đa kênh (Tự động & Thủ công):**
   Mọi CV đổ về từ các kênh đều tự động gắn vào Phiếu Order đang mở (`hb_request_id`) của vị trí tương ứng và lưu file PDF đính kèm (tối đa 15MB, mã `hb_cv`). *(Trưởng phòng / Giáo vụ không tự tạo/upload CV).*

| Kênh tiếp nhận | Cơ chế đưa dữ liệu vào hệ thống | Thông tin tự động ghi nhận |
|---|---|---|
| **1. Cổng công khai `/jobs` & Link gắn nguồn/CTV** | Ứng viên tự nộp qua `/jobs/apply/<slug>`. Hỗ trợ gắn tham số nguồn trên link (VD: `?source=zalo&ctv=Huonglt&req=22`) để HR User/CTV gửi trực tiếp trong **Zalo cá nhân** hoặc bài đăng **Group Facebook** (các kênh bị nền tảng khóa API). | Họ tên, SĐT, Email, Vị trí, file CV PDF, **Nguồn ứng viên**, **CTV tuyển dụng**, đúng **Phiếu Order (`hb_request_id`)**. |
| **2. Email tuyển dụng *(Gmail, TopCV, VietnamWorks)*** | Cấu hình **Incoming Mail Server (IMAP)** + **Email Alias** có sẵn trong Odoo 19 trên hòm thư tuyển dụng (VD: `tuyendung@hocba.vn` / `hocbahcns@gmail.com`). Hỗ trợ nhận trực tiếp mail ứng viên gửi hoặc mail chuyển tiếp từ TopCV / VietnamWorks. | Tự tạo `hr.applicant`, trích xuất tên/email/SĐT từ nội dung thư, **tự lưu file PDF đính kèm thành `hb_cv`**. |
| **3. Facebook *(Lead Ads / Fanpage)* & Zalo OA** | Kết nối **Webhook API** (`Meta Webhook` cho Facebook Lead Ads/Fanpage Messenger; `Zalo OA Webhook` cho tài khoản Zalo OA đã xác thực) đẩy dữ liệu trực tiếp về endpoint tiếp nhận của Học Bá HRM. | Tự tạo `hr.applicant` kèm nguồn `Facebook Ads / Fanpage / Zalo OA`, thông tin liên hệ và tự tải file CV (nếu ứng viên gửi qua OA/Messenger). |
| **4. Upload hàng loạt & Đọc CV tự động *(Bulk Upload + CV Parser)*** | Áp dụng cho các file CV PDF ứng viên gửi lẻ qua **Zalo cá nhân** của HR/CTV: HR User kéo-thả nhiều file PDF cùng lúc (10–20 file) vào màn *Danh sách CV*. | Hệ thống tự đọc nội dung PDF, bóc sẵn Họ tên, SĐT, Email, Trình độ HSK và khởi tạo hàng loạt hồ sơ để HR User rà soát nhanh. |
| **5. Nhập thủ công bởi HR User** | HR User tạo hồ sơ CV thủ công trên màn *Danh sách CV* và tải lên file CV PDF (tối đa 15MB, lưu `ir.attachment` mã `hb_cv`). | Ghi nhận đầy đủ thông tin liên hệ, nguồn, CTV và Phiếu Order. |

2. **Kiểm tra trùng lặp & Danh sách đen (Hệ thống tự kiểm):**
   - Tự động đối chiếu SĐT (chuẩn hóa) và Email với dữ liệu ứng viên cũ. Nếu trùng → hiển thị cảnh báo **"Ứng viên đã từng ứng tuyển N lần"** kèm link lịch sử; nếu thuộc **Blacklist** → gắn cảnh báo đỏ cứng.
3. **Lớp 1 — Sơ lọc CV (HR User thực hiện):**
   - HR User kiểm tra tính hợp lệ của hồ sơ, đối chiếu điều kiện cơ bản (địa điểm, khung giờ, chứng chỉ tối thiểu) và cập nhật kết quả sơ lọc (`hr_screen_result`: `Đạt sơ lọc / Loại sơ bộ`).
   - Khi HR User đánh **Đạt sơ lọc** (hoặc ở chế độ `direct_to_manager`) → 🔔 bắn chuông báo **Trưởng phòng / Giáo vụ** (và HR Manager nếu phòng chưa gán Trưởng phòng): *"Có CV mới [Tên UV] ứng tuyển [Vị trí] chờ duyệt"*.
4. **Lớp 2 — Duyệt CV chuyên môn (Trưởng phòng / Giáo vụ thực hiện; HR Manager làm thay khi cần):**
   - Trưởng phòng mở danh sách CV phòng mình (lọc sẵn mục **"Chờ tôi duyệt"**), xem file CV PDF và chấm `cv_filter_result`:
     - **`Pass` (Duyệt phỏng vấn):** Tự động đẩy bước sang **`Lên lịch phỏng vấn`** + 🔔 bắn chuông báo **HR User**: *"Trưởng phòng đã duyệt CV [Tên UV] — vui lòng liên hệ hẹn lịch PV"*.
     - **`Fail` (Loại):** Chọn lý do loại chuẩn + ghi chú → 🔔 báo **HR User** cập nhật đóng hồ sơ.
     - **`Tiềm năng` / `Liên hệ sau`:** Lưu vào nhóm theo dõi / Kho tiềm năng (Talent Pool).

---

### 4.2 Khai báo lịch rảnh (Trưởng phòng / Giáo vụ) & Hẹn lịch, Mời phỏng vấn (HR User)

| Vai trò | Hành động nghiệp vụ | Quy tắc kiểm soát |
|---|---|---|
| **Trưởng phòng / Giáo vụ** *(+ HR Manager nếu cùng PV)* | **Khai báo lịch rảnh PV (`hb.interview.slot`)** theo tuần trên màn *Danh sách PV* (chọn ngày, giờ bắt đầu – giờ kết thúc theo khung giờ cấu hình). | • Chặn khai slot trùng/chồng giờ của cùng 1 người phỏng vấn.<br>• Hỗ trợ khai khung giờ tối (sau 17:00) cho tuyển Giảng viên.<br>• Trưởng phòng chỉ tạo/xóa slot của chính mình (hoặc người trong phòng); không xóa được slot đã có ứng viên đặt mà chưa gỡ. |
| **HR User** | **1. Gọi điện liên hệ ứng viên:** Cập nhật `call_status` (`Đồng ý PV / Từ chối PV / Tiềm năng / Liên hệ sau`).<br>**2. Book slot & Chốt lịch PV:** Chọn slot rảnh của Trưởng phòng / Giáo vụ, gán ứng viên vào slot (hỗ trợ **nhiều ứng viên/slot** cho phỏng vấn nhóm), điền hình thức PV (`Trực tiếp tại cơ sở / Online + Link Meet`).<br>**3. Gửi Thư mời phỏng vấn:** Xem trước mail tự điền tên UV, vị trí, ngày/giờ/địa điểm PV → Bấm gửi. | • Chỉ **HR User** (và HR Manager) được cập nhật `call_status`, book/unbook slot và gửi mail mời PV.<br>• Book slot tự động điền `interview_date / interview_time / interviewer_name` lên hồ sơ ứng viên.<br>• Khi gửi **Thư mời phỏng vấn** (hoặc xác nhận lịch) → tự đẩy bước sang **`Phỏng vấn`** và 🔔 bắn chuông nhắc **Trưởng phòng / Giáo vụ** lịch PV đã chốt.<br>• Nếu ứng viên không khớp khung giờ rảnh hiện có → HR User bấm nhắc Trưởng phòng bổ sung slot rảnh. |

---

### 4.3 Phỏng vấn / Dạy thử & Trả lại Offer Order (Trưởng phòng / Giáo vụ → HR Manager duyệt)

#### 4.3.1 Quy tắc ghi nhận tham gia & Đánh giá chuyên môn / Dạy thử
Sau buổi phỏng vấn (và/hoặc buổi **Dạy thử** đối với Giảng viên), **Trưởng phòng / Giáo vụ** trực tiếp cập nhật kết quả trên hồ sơ ứng viên phòng mình:

| Trường đánh giá | Giá trị | Quy tắc xử lý |
|---|---|---|
| **Tham gia PV (`attendance_status`)** | `Đã đến` / `Xin dời lịch` / `Vắng không phép` | • `Vắng không phép`: HR User chốt loại hoặc cảnh báo nếu tái diễn.<br>• `Xin dời lịch`: Chuyển về HR User hẹn lại slot mới. |
| **Kết quả PV (`interview_result`)** | `Đạt (Pass)` / `Không đạt (Fail)` / `Tiềm năng` | • Ngay khi có kết quả PV → tự động đẩy bước sang **`Kết quả phỏng vấn`** (không nhảy cóc sang Gửi Offer).<br>• Nếu `Không đạt (Fail)`: Bắt buộc nhập nhận xét/lý do loại → 🔔 báo **HR User** gửi *Thư thông báo kết quả (cảm ơn)*.<br>• Với **Giảng viên**: ghi nhận thêm điểm đánh giá Dạy thử (Phát âm, Chuyên môn, Phương pháp sư phạm, Tương tác lớp, Cấp khóa học đủ năng lực giảng dạy từ HSK 0–2 đến HSK 6 / Tiếng Trung người đi làm). |

#### 4.3.2 Cơ chế Offer Order (Đề xuất từ Trưởng phòng/Giáo vụ → HR Manager duyệt → HR User thực thi)
Khi Trưởng phòng / Giáo vụ chấm **`interview_result = Pass`**, điền **Phiếu Đề xuất Offer (Offer Order)** ngay trên hồ sơ ứng viên:

| Trường thông tin Offer Order | Mô tả & Mục đích | Quy tắc kiểm soát |
|---|---|---|
| **Vị trí & Cấp bậc đề xuất** | Mặc định lấy từ vị trí ứng tuyển; cho phép điều chỉnh (VD: ứng tuyển Senior → đề xuất Junior; ứng tuyển GV HSK 5 → đề xuất dạy HSK 0–3). | Lưu rõ nếu khác vị trí ban đầu. |
| **Loại hình nhân sự / HĐ** | `Full-time (Thử việc → Chính thức)` / `Giảng viên Thỉnh giảng (Part-time/CTV)` / `CTV văn phòng` / `Thực tập sinh`. | Quyết định mẫu thư Offer và mốc hoàn tất tuyển dụng. |
| **Mức lương / Đơn giá đề xuất** | • Khối hành chính: Lương cơ bản + Phụ cấp/COM dự kiến.<br>• Khối Giảng viên: Cơ cấu tính lương (theo buổi / theo giờ) & đơn giá đề xuất theo cấp khóa học. | • Hệ thống tự đối chiếu với `salary_to` trên Phiếu Order.<br>• Vượt khung lương → gắn cảnh báo vàng, **bắt buộc HR Manager phê duyệt** trước khi HR User gửi ứng viên. |
| **Thời gian thử việc & Tỷ lệ hưởng** | VD: 2 tháng (tháng 1: 85%, tháng 2: 100%) hoặc không thử việc (với CTV/Thỉnh giảng). | Khớp với chính sách tính lương. |
| **Ngày mong muốn nhận việc** | Ngày phòng ban cần nhân sự mới bắt đầu làm việc / nhận lớp. | Cơ sở để HR User thương lượng ngày đi làm với ứng viên. |
| **Ghi chú bàn giao / Yêu cầu thiết bị** | Yêu cầu máy tính, lịch ca tối, cơ sở làm việc, người hướng dẫn (mentor). | HR User chuẩn bị trước ngày Onboarding. |

**Luồng chuyển giao Offer Order (3 điểm chạm):**
1. **Trưởng phòng / Giáo vụ** bấm **"Gửi Offer Order"** → `offer_order_state = 'submitted'` (khóa sửa của Trưởng phòng).
2. **HR Manager** kiểm tra khung lương/chính sách và bấm **"Duyệt Offer Order"** (`approved`) → 🔔 bắn chuông cho **HR User**: *"Offer Order của [Tên UV] đã được duyệt — vui lòng gửi Thư mời nhận việc"*. *(Nếu cấu hình `over_budget_only` và mức đề xuất nằm trong khung lương `salary_to`, hệ thống có thể tự chuyển thẳng sang HR User; nếu vượt khung, HR Manager bấm Duyệt hoặc Trả lại `returned` kèm lý do).*
3. **Từ thời điểm Offer Order được duyệt chuyển sang HR User trở đi, Trưởng phòng / Giáo vụ chuyển sang chế độ chỉ xem (Read-Only); toàn bộ các khâu còn lại do HR User thực hiện.**

---

## CHƯƠNG 5: NGHIỆP VỤ OFFER CHÍNH THỨC, NHẬN VIỆC & BÀN GIAO NHÂN SỰ (HR USER THỰC HIỆN)

### 5.1 Luồng trạng thái tổng thể sau Phỏng vấn

`Nhận Offer Order đã duyệt` → `Chốt & Gửi Offer chính thức` → `Chờ UV phản hồi (Đồng ý / Thương lượng / Từ chối)` → `Chờ ngày nhận việc` → `Kết quả nhận việc (Đã đến / Không nhận việc)` → `Tạo hồ sơ NV & Onboarding` → `Đang thử việc` → `Bàn giao nhân sự (Hired)` → `Tự động đóng đợt tuyển`.

---

### 5.2 Quy trình thực hiện chi tiết

| Bước | Hành động nghiệp vụ | Người thực hiện | Người duyệt / Xác nhận | Quy tắc kiểm soát bắt buộc |
|---|---|---|---|---|
| **1. Tiếp nhận Offer Order & Chốt Offer chính thức** | Căn cứ Offer Order đã được HR Manager duyệt → Soạn nội dung Offer chính thức (`offer_content`), chọn ngày hẹn nhận việc (`start_date`). | **HR User** | **HR Manager** *(đã duyệt Offer Order)* | • Chỉ **HR User** (và HR Manager) được chỉnh sửa Offer chính thức; Trưởng phòng chỉ xem.<br>• Không cho gửi Offer vượt khung khi chưa có phê duyệt của HR Manager. |
| **2. Gửi Thư mời nhận việc** | Chọn đúng mẫu mail Offer theo khối (**Khối Giảng dạy** vs **Khối Hành chính/Sales**), xem trước nội dung đã tự điền dữ liệu ứng viên → Bấm gửi. | **HR User** | Ứng viên *(nhận & phản hồi)* | • Gửi Thư mời nhận việc → hệ thống tự đẩy bước sang **`Gửi Offer`**.<br>• Ghi log đầy đủ vào *Lịch sử gửi mail*. |
| **3. Theo dõi phản hồi Offer** | Ghi nhận phản hồi của ứng viên (`offer_status`: `Đồng ý / Thương lượng / Từ chối / Hết hạn`) và xác nhận lịch nhận việc (`candidate_confirmed`). | **HR User** | — | • Nếu **Từ chối Offer**: bắt buộc ghi rõ lý do (lương, địa điểm, nhận nơi khác) để phục vụ thống kê.<br>• Nếu **Thương lượng (Counter-offer)**: HR User trả lại Offer Order cho Trưởng phòng & HR Manager xem xét điều chỉnh. |
| **4. Xác nhận kết quả ngày nhận việc** | Đến ngày hẹn đi làm, HR User cập nhật `onboard_result`: **`Đã đến (arrived)`** hoặc **`Không nhận việc (no_show)`**. | **HR User** | — | • Mặc định để trống = *Chưa xác định (đang chờ tới ngày)*.<br>• Đánh **`Không nhận việc`**: giữ hồ sơ hiển thị kèm badge đỏ để đo tỷ lệ bùng, **chặn nút Tạo hồ sơ nhân viên** và loại khỏi phép đếm ô "Nhận việc" trên phễu.<br>• Không cho đánh `no_show` khi ứng viên đã ở bước `hired_stage`. |
| **5. Tạo hồ sơ nhân viên & Onboarding** | Bấm nút **Tạo hồ sơ nhân viên** (`create-employee`) → Hệ thống sinh bản ghi `hr.employee` + gửi **Mail Chào mừng đến với Học Bá**. | **HR User** | — | • **Bắt buộc** `onboard_result == 'arrived'` mới được tạo hồ sơ NV (chặn cả UI lẫn API).<br>• Chống tạo trùng: nếu đã có `employee_id` thì trả về hồ sơ hiện có.<br>• Tự động đồng bộ sequence mã NV (`HB.xx`), đẩy stage sang **`Onboarding`**, và 🔔 bắn chuông nhắc hoàn thiện hồ sơ pháp lý (CCCD, MST, BHXH). |
| **6. Theo dõi thử việc & Bàn giao nhân sự (`Hired`)** | Nhân sự mới thực hiện thử việc (2 cổng tuần-2 & tháng-2) hoặc thử giảng/ký HĐ CTV bên phân hệ `hocba_employees`. Khi đạt điều kiện hoàn tất → ứng viên tự chuyển sang **`Bàn giao nhân sự` (`hired_stage`)**. | Hệ thống / **HR User** | **Trưởng phòng / Giáo vụ** & **HR Manager** *(bên Employees)* | • Không cho phép kéo lùi hồ sơ ra khỏi `hired_stage` khi nhân viên đã ở trạng thái `official` (tránh cộng lại chỉ tiêu sai).<br>• Vào `hired_stage` → trừ `no_of_recruitment` và kích hoạt kiểm tra tự đóng Phiếu Order (`auto_close_mode`). |

---

### 5.3 Hệ thống Mail mẫu tự động & Lịch sử gửi mail

- **Thẩm quyền:** **HR User** (và HR Manager) quản lý *Mail mẫu tuyển dụng*, xem trước, chỉnh sửa nội dung gửi và theo dõi *Lịch sử gửi mail*. *(Ẩn 2 tab này với Trưởng phòng / Giáo vụ).*
- **Cơ chế tự động điền dữ liệu:** Render bằng `inline_template` (`{{ object.partner_name }}`, `{{ object.job_id.name }}`, `{{ object.interview_date }}`, `{{ object.interview_time }}`, `{{ object.start_date }}`…), tự điền `To = email ứng viên`, cho phép HR User xem trước và chỉnh sửa tay trước khi bấm gửi.
- **Bộ mẫu mail chuẩn Học Bá:**

| # | Tên mẫu mail | Thời điểm sử dụng | Lưu ý nghiệp vụ bắt buộc |
|---|---|---|---|
| **1** | **Thư mời phỏng vấn** | Bước 5 — Sau khi chốt slot PV | Tự điền ngày, giờ, hình thức (Trực tiếp tại cơ sở / Link Online) và thông tin liên hệ từ cấu hình chung. |
| **2** | **Thông báo kết quả (Từ chối)** | Sau khi Fail PV / Fail Dạy thử | Giữ trải nghiệm ứng viên chuyên nghiệp; không để ứng viên chờ không phản hồi. |
| **3** | **Thư mời nhận việc — Khối Hành chính / Sales** | Bước 8 — Offer khối văn phòng | Thể hiện rõ lương cứng, phụ cấp, cơ chế COM (nếu là Sales), chế độ thử việc 85%/100%, BHXH và lịch review lương. |
| **4** | **Thư mời nhận việc — Khối Giảng dạy** *(Cần tách riêng)* | Bước 8 — Offer Giảng viên / TA | Thể hiện rõ cơ cấu thù lao theo buổi/giờ & cấp khóa học, hình thức HĐ (Cơ hữu / Thỉnh giảng), lịch nhận lớp — **không** dùng chung mẫu có COM doanh số của Sales. |
| **5** | **Chào mừng đến với Học Bá** | Bước 9 — Ngày đầu nhận việc | Hướng dẫn điền hồ sơ nhân sự, Wifi, giờ giấc làm việc và quy trình chấm công (App HRM / CMS). |

- **Lịch sử gửi mail:** Lưu bền vững trên `mail.message` + `mail.notification`, hiển thị trạng thái thực tế (`Đã gửi / Đang chờ / Lỗi`). Để email gửi ra ngoài thực tế cần cấu hình **Outgoing Mail Server (SMTP)** 1 lần trong hệ thống.

---

### 5.4 Liên kết sang Phân hệ Nhân sự (`hocba_employees`) & Tự động đóng đợt tuyển

- **Chiều Tuyển dụng → Nhân sự (Khi bấm Tạo hồ sơ NV):**
  - Tự động ánh xạ sang `hr.employee`: Họ tên, Vị trí (`job_id`, `job_title`), Phòng ban (`department_id`), Email, SĐT, Trạng thái ban đầu (`x_employment_status = 'probation'` với NV Full-time hoặc loại tương ứng với CTV/Part-time), Ngày bắt đầu thử việc (`x_probation_start = start_date`), liên kết 2 chiều `applicant ↔ employee`, và đính kèm file CV PDF.
  - Bắn chuông thông báo cho **HR Manager** và **HR User** tạo hồ sơ để kịp thời thu thập CCCD, MST, BHXH (tránh bị chặn bởi quy tắc `BR-010` khi lên chính thức).
- **Chiều Nhân sự → Tuyển dụng (Cơ chế 2 mốc tách biệt — Tắt tin khi Nhận việc, Đóng phiếu khi Chính thức):**
  - **Mốc 1 — Tự động Tạm tắt tin đăng web (`/jobs`) khi đủ người đến nhận việc:** Khi số lượng ứng viên đang giữ ghế (đã sang `Onboarding`, `Đang thử việc` hoặc `Bàn giao nhân sự`, loại trừ `no_show` và `probation_result = 'failed'`) của **toàn bộ các Phiếu Order đang mở** thuộc vị trí đã đạt đủ chỉ tiêu (`>= qty_expected`), hệ thống tự động **Tạm tắt tin đăng tuyển trên web** (`x_published = False`, `is_published = False`, `recruitment_status = 'stopped'`) để ngừng nhận CV thừa trong suốt 2 tháng thử việc *(áp dụng khi `auto_close_mode` là `full` hoặc `stop`; chế độ `warn` chỉ ghi chatter nhắc; `off` không làm gì)*. **Phiếu yêu cầu vẫn giữ trạng thái `Đang tuyển` (hiển thị badge *Tạm tắt tin · Đang thử việc*)** để bảo hành thử việc.
  - **Mốc 2 — Chốt KPI & Tự động Đóng phiếu khi hoàn thành thử việc (`hired_stage`):**
    - **Với Nhân viên Full-time / GV Cơ hữu:** Khi nhân viên đạt thử việc (được Trưởng phòng/HR Manager đánh giá bên `hocba_employees`) và chuyển `x_employment_status = 'official'` → hệ thống tự động đẩy hồ sơ ứng viên sang **`Bàn giao nhân sự` (`hired_stage`)**.
    - **Với Giảng viên Thỉnh giảng / CTV / Part-time:** Vì không qua thử việc 60 ngày để lên `official`, hệ thống cho phép hoàn tất tuyển dụng (`hired_stage`) ngay khi hoàn tất ký HĐ CTV & Onboarding nhận lớp.
    - Khi đủ số lượng `hired_stage` theo Phiếu Order (`>= qty_expected`) → trừ chỉ tiêu chính thức và tự động **Đóng phiếu yêu cầu (`closed`)** theo chế độ `auto_close_mode = 'full'`.

---

## CHƯƠNG 6: CÁC TRƯỜNG HỢP ĐẶC BIỆT (EDGE CASES)

### 6.1 Ứng viên nộp trùng, tái ứng tuyển & Danh sách đen (Blacklist)
- **Tình huống:** Một ứng viên nộp hồ sơ nhiều lần qua các kênh khác nhau, ứng tuyển lại sau vài tháng bị loại, hoặc từng vi phạm kỷ luật / bùng nhận việc trước đó.
- **Quy tắc xử lý:**
  - Khi tiếp nhận CV từ `/jobs` hoặc HR User tạo tay, hệ thống đối chiếu SĐT (đã chuẩn hóa) và Email trên toàn bộ lịch sử ứng viên.
  - Nếu trùng: hiển thị banner cảnh báo **"Ứng viên đã từng ứng tuyển N lần"** kèm đường dẫn xem kết quả & lý do loại trước đó (không tự động chặn nộp để tránh mất ứng viên đã nâng cấp năng lực).
  - Nếu ứng viên bị **HR Manager** gắn cờ **Blacklist** (kèm lý do): hiển thị cảnh báo đỏ cứng ngay khi tiếp nhận để **HR User** loại ở bước Sơ lọc, không đẩy lên Trưởng phòng duyệt lại.

### 6.2 Ứng viên dời lịch / Bùng phỏng vấn & Dạy thử lại (Re-demo)
- **Tình huống:** Ứng viên xác nhận lịch nhưng xin dời giờ sát buổi PV, vắng mặt không báo trước, hoặc ứng viên Giảng viên đạt chuyên môn nhưng Giáo vụ / Hội đồng yêu cầu **dạy thử lại lần 2** với giáo trình khác.
- **Quy tắc xử lý:**
  - **Xin dời lịch:** HR User gỡ ứng viên khỏi slot cũ (`unbook`), chọn slot mới của Trưởng phòng/Giáo vụ và gửi lại thư xác nhận lịch mới; giữ lại lịch sử lần hẹn trước trong chatter.
  - **Vắng không phép (`absent`):** Ghi nhận trên hồ sơ để phục vụ đánh giá thái độ (nếu bùng không lý do có thể loại thẳng hoặc đánh dấu theo dõi).
  - **Phỏng vấn đa vòng / Dạy thử lại:** Ghi nhận kết quả tách biệt từng vòng (Vòng 1: Sơ vấn/Chuyên môn → Vòng 2: Dạy thử lần 1 → Dạy thử lần 2) thay vì ghi đè mất lịch sử đánh giá vòng trước.

### 6.3 Thương lượng Offer (Counter-offer) & Ứng viên bùng nhận việc (No-show)
- **Tình huống:** Ứng viên đòi mức lương cao hơn Offer Order đã duyệt, hoặc đã xác nhận đồng ý Offer nhưng đến ngày hẹn đi làm lại không đến.
- **Quy tắc xử lý:**
  - **Thương lượng Offer:** HR User chuyển trạng thái `offer_status = 'negotiating'` và bấm **"Trả lại Offer Order"** để Trưởng phòng & HR Manager xem xét điều chỉnh/duyệt mức mới rồi mới gửi lại Offer phiên bản mới.
  - **Từ chối Offer trước ngày đi làm:** Ghi nhận `offer_status = 'declined'` + lý do từ chối; không tính vào tỷ lệ bùng đi làm.
  - **Bùng nhận việc ngày đi làm (`no_show`):** HR User chọn `onboard_result = 'no_show'`. Hồ sơ giữ nguyên trên tab *Offer & Nhận việc* với badge đỏ (không xóa/ẩn để đo tỷ lệ bùng), **chặn tạo hồ sơ nhân viên**, loại khỏi chỉ số "Nhận việc" trên phễu, và **không** làm đóng nhầm Phiếu Order (chỉ tiêu vẫn còn thiếu để HR User tiếp tục tuyển).

### 6.4 Nhân viên rớt thử việc / Nghỉ sớm trong thời gian thử việc
- **Tình huống:** Ứng viên đã đến nhận việc, đã tạo hồ sơ nhân viên (`probation`), nhưng nghỉ việc sau 1 tuần hoặc không đạt đánh giá thử việc cổng tuần-2 / tháng-2 bên phân hệ `hocba_employees`.
- **Quy tắc xử lý:**
  - Khi hồ sơ `hr.employee` chuyển trạng thái nghỉ việc/chấm dứt từ `probation` → hệ thống cập nhật trạng thái ứng viên tương ứng (không để hồ sơ treo vĩnh viễn ở bước *Onboarding / Đang thử việc*), loại khỏi cột *Đang thử việc* trên màn Theo dõi tuyển dụng.
  - Tự động 🔔 bắn chuông báo cho **HR User**, **HR Manager** và **Trưởng phòng** biết vị trí bị hụt người trong thử việc; vì **Phiếu Order vẫn đang giữ mở** (ở trạng thái *Tạm tắt tin*), HR chỉ cần bấm 1 nút **"Bật đăng tuyển"** lại ngay trên phiếu đó để tuyển bù mà không phải tạo & duyệt lại phiếu mới.

### 6.5 Tuyển Giảng viên Thỉnh giảng / CTV / Part-time (Không qua thử việc 60 ngày)
- **Tình huống:** Trung tâm tuyển Giảng viên Thỉnh giảng hoặc CTV văn phòng — nhóm này ký HĐ CTV/Part-time chứ không bao giờ chuyển sang trạng thái `official` (Chính thức 60 ngày).
- **Quy tắc xử lý:**
  - Không áp cứng điều kiện `x_employment_status == 'official'` cho nhóm CTV / Thỉnh giảng / Part-time / TTS.
  - Khi HR User hoàn tất tạo hồ sơ nhân sự & xác nhận ký HĐ / nhận lớp đầu tiên → cho phép chuyển sang **`Bàn giao nhân sự` (`hired_stage`)** để ghi nhận **Đạt chỉ tiêu** và tự động đóng Phiếu Order khi tuyển đủ người.

### 6.6 Chuyển vị trí ứng tuyển giữa chừng (Cross-job Transfer) & Kho tiềm năng (Talent Pool)
- **Tình huống:** Ứng viên nộp *Giảng viên HSK 5* nhưng qua đánh giá chỉ phù hợp *Trợ giảng* hoặc *Giảng viên HSK 0–2*; hoặc ứng viên tốt nhưng đợt này đã đủ chỉ tiêu, muốn giữ lại cho kỳ khai giảng sau.
- **Quy tắc xử lý:**
  - **Chuyển vị trí (`job_id`):** Khi HR User đổi `job_id` sang vị trí khác mà `hb_request_id` đang trỏ về phiếu của vị trí cũ → hệ thống cảnh báo và yêu cầu chọn lại Phiếu Order của vị trí mới (tránh làm lệch số liệu 2 phiếu).
  - **Kho tiềm năng (Talent Pool):** Ứng viên được đánh dấu `Tiềm năng` (ở khâu lọc CV hoặc phỏng vấn) được gom vào danh sách tra cứu riêng theo vị trí/trình độ HSK. Khi mở đợt tuyển mới, HR User có thể tái kích hoạt (gắn vào Phiếu Order mới) mà vẫn giữ nguyên lịch sử đánh giá cũ.

### 6.7 Mở nhiều Phiếu Order song song cho cùng 1 vị trí & Đóng phiếu khi còn ứng viên dở dang
- **Tình huống:** Cùng 1 vị trí trong Kho JD nhưng có 2 Phiếu Order đang mở đồng thời (VD: tuyển cho Cơ sở 1 và Cơ sở 2), hoặc Phiếu Order bị hủy/đóng giữa chừng khi vẫn còn 15 ứng viên đang ở bước Lọc CV / Phỏng vấn.
- **Quy tắc xử lý:**
  - **Nhiều phiếu mở song song:** CV từ `/jobs` mặc định gắn vào phiếu `recruiting` mới nhất, đồng thời hiển thị cảnh báo cho HR User kiểm tra/phân bổ tay về đúng `hb_request_id` (hoặc hỗ trợ link ứng tuyển riêng theo từng phiếu `/jobs/apply?req=<id>`).
  - **Đóng phiếu khi còn ứng viên dở dang:** Khi HR Manager / HR User bấm Đóng phiếu, hệ thống hiển thị danh sách các ứng viên chưa kết thúc của phiếu đó để xử lý dứt điểm theo 3 hướng: *(1) Chuyển sang phiếu khác đang mở*, *(2) Đưa vào Kho tiềm năng*, hoặc *(3) Gửi mail cảm ơn & đóng hồ sơ hàng loạt* — không để ứng viên bị bỏ quên.

### 6.8 Phòng ban chưa gán Trưởng phòng hoặc Trưởng phòng vắng mặt (Cơ chế linh hoạt & Audit Log)
- **Tình huống:** Phòng ban chưa thiết lập `manager_id` (như giai đoạn đầu của Phòng Giảng viên), tuyển dụng nội bộ phòng HR, hoặc Trưởng phòng đi công tác/dạy kín lịch không thể kịp duyệt CV / nhập Offer Order trong hạn SLA.
- **Quy tắc xử lý:**
  - Hệ thống không bị lỗi khi gửi thông báo (nếu phòng chưa có `manager_id` thì chuông tự động gửi cho HR Manager & HR User).
  - **HR Manager** luôn có quyền trực tiếp tạo Order, duyệt CV, phỏng vấn và gửi Offer Order thay cho Trưởng phòng.
  - Khi bật cấu hình `allow_hr_proxy`, **HR User** cũng có thể cập nhật hộ theo xác nhận ngoài hệ thống của Trưởng phòng/HR Manager; mọi thao tác hộ bắt buộc ghi rõ dấu vết kiểm toán (Audit Log) vào Chatter: *"HR [Tên] cập nhật thay cho Trưởng phòng — Lý do: ..."*.
  - **Không áp dụng chiều ngược lại:** Trưởng phòng / Giáo vụ tuyệt đối không được thao tác phần việc của phòng Nhân sự (tạo/sửa Kho JD, tự duyệt Phiếu Order, chốt Offer chính thức, gửi mail, tạo hồ sơ nhân viên).
