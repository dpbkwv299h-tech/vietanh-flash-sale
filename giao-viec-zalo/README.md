# Giao việc nhóm qua Zalo

App riêng, không dùng chung máy chủ hay dữ liệu với trang Flash Sale. `thiet-ke.html` là bản thiết kế bấm thử ban đầu.

## Đưa lên Railway

1. Tạo dự án mới, thêm PostgreSQL, thêm dịch vụ từ kho GitHub này với **Root Directory** là `giao-viec-zalo`, Healthcheck Path `/health`. Railway đã bỏ `railway.json`, nên các mục này đặt trong Settings của dịch vụ.
2. Đặt biến cho dịch vụ:

| Biến | Giá trị |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `SETUP_KEY` | Chuỗi ngẫu nhiên từ 12 ký tự. Dùng để tạo quản lý đầu tiên và vào lại khi mất liên kết. Đổi chuỗi này thì phải khởi động lại app |
| `PORT` | `3000`, trùng cổng của tên miền |
| `ZALO_BOT_TOKEN` | Mã bot do Zalo cấp. Để trống thì web vẫn chạy, chỉ chưa có Zalo |

3. Tạo tên miền công khai rồi triển khai lại. App tự tạo bảng và tự đăng ký webhook với Zalo.

Biến không bắt buộc: `APP_URL` (khi dùng tên miền riêng), `ZALO_BOT_NAME` (khi tên bot trong nhóm khác tên Zalo trả về), `DATABASE_SSL=true`.

## Bắt đầu dùng

1. Quản lý mở web, nhập tên và mã thiết lập.
2. Vào **Nhóm và Zalo**, thêm thành viên, gửi riêng cho từng người liên kết đăng nhập của họ.
3. Mỗi người vào **Nhóm và Zalo**, bấm **Lấy mã ghép**, nhắn riêng cho bot `mã ABC123`.
4. Trong Zalo Bot Creator, mở bot, bấm **Mời Bot vào nhóm** và gửi liên kết vào nhóm; trưởng nhóm bấm xác nhận. Quản lý nhắn `@Tên bot dùng nhóm này`.

## Quy tắc

- Chỉ quản lý giao, sửa, hủy, duyệt. Chỉ người làm cập nhật việc của mình.
- Báo xong phải có ít nhất một ảnh. Bị trả lại thì phải nộp ảnh mới.
- Nộp ảnh trên web, hoặc nhắn riêng một hoặc nhiều ảnh cho bot, kèm chú thích `xong 12` hoặc nhắn `xong 12` trước hay sau khi gửi ảnh. Tối đa 30 ảnh mỗi lần nộp.
- **Việc lặp lại**: lịch theo thứ hoặc theo ngày trong tháng, giờ Việt Nam. Mỗi lịch giao tối đa một việc mỗi ngày. App ngừng chạy đúng giờ giao thì giao bù trong ngày, nếu chưa quá hạn.
- **Khuyến mãi** cho nhóm khách: quản lý nhập tên, món kèm giá (mỗi dòng một món), ngày, ảnh poster; app ghép thành bài và cho xem trước. Bot gửi lúc 8, 12, 16 giờ, nhiều chương trình thì chia ra các khung. Chọn nhóm khách bằng cách nhắn trong nhóm đó: `@Tên bot dùng nhóm này gửi khuyến mãi`. Nhắn ở nhiều nhóm thì mỗi bài gửi vào tất cả các nhóm đó; muốn bỏ nhóm nào thì nhắn trong nhóm đó `@Tên bot ngừng gửi khuyến mãi`. Bài chọn **Đăng một lần, đúng ngày giờ** thì không theo khung: 8 giờ sáng bot nhắn riêng người tạo bản xem trước, đúng giờ gửi nguyên văn kèm ảnh vào nhóm khách. Trễ quá 30 phút, thiếu ảnh hoặc không chắc đã lên thì bot không gửi lại mà nhắn người tạo. Nhiều bài hẹn cùng giờ thì gửi cách nhau khoảng 15 giây. Trợ lý đặt bài qua `/tro-ly/km` bằng mã riêng, biến `TRO_LY_BAM` giữ băm SHA-256 của mã; xóa biến là tắt. Cổng này chỉ thêm bài hẹn giờ, xem trạng thái và tạm dừng. Ảnh poster xem được công khai qua đường dẫn, và bị xóa 30 ngày sau khi hết hạn.
- Nhắc trước hạn 2 giờ, nhắc khi trễ, tin 8 giờ sáng nhắn riêng từng người việc của họ (trễ, hôm nay, còn 1 đến 3 ngày); quản lý có thêm việc chờ duyệt và việc nhóm đang trễ. Ai chưa nhắn riêng với bot thì việc nêu trong nhóm. Không nhắc hạn từ 21 giờ đến 6 giờ.
- Gửi vào nhóm hỏng thì app nhắn riêng cho người liên quan.
- Quản lý xem tổng hợp ở trang **Hình ảnh**, tải từng ảnh hoặc tệp ZIP tối đa 300 ảnh. Trên điện thoại thì lưu thẳng từng ảnh: iPhone qua bảng chia sẻ (Lưu hình ảnh), Android vào thư mục Download; mở trong Zalo thì chạm giữ ảnh để lưu. Nhân viên không tải được từ trang này.
- **Ảnh tự xóa 48 giờ sau khi nộp.** Việc chờ duyệt thì giữ đến khi duyệt hoặc trả lại; lúc đó nếu đã quá 48 giờ, ảnh bị xóa trong vòng 10 phút. App chỉ giữ dấu vân (đường nét 30x30, giờ gửi) để nhận ra ảnh cũ.
- **Cảnh báo ảnh cũ**: ảnh trùng hoặc rất giống ảnh đã gửi ở việc khác hay lần nộp trước, hoặc giờ chụp trong ảnh trước lúc giao việc quá một giờ. Chỉ cảnh báo, không chặn. Không nhận ra ảnh cắt nhiều, hoặc ảnh cũ chưa từng gửi qua app mà không còn giờ chụp (thường gặp ở ảnh gửi qua Zalo).
- Ảnh nằm trong PostgreSQL và không tự xóa.

## Kiểm thử

    TEST_DATABASE_URL=postgres://.../thu npm test

Bài kiểm thử **xóa sạch** cơ sở dữ liệu này, chỉ dùng cơ sở dữ liệu trống.
