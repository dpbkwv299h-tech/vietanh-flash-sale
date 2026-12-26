# Bot báo cáo doanh thu (LINE)

Admin gửi file Excel → bot trả tóm tắt chữ và ảnh bảng xem vừa điện thoại. Nhóm gõ lệnh để xem lại.
Bot chạy tách khỏi web flash sale và không kết nối vào hệ thống của công ty.

## Lệnh
| Lệnh | Tác dụng |
|---|---|
| `/baocao` | Báo cáo mới nhất: tóm tắt + ảnh |
| `/tomtat` | Chỉ phần chữ |
| `/st quang trung` | Một siêu thị / QLTP, gõ không dấu được |
| `/id` | Lấy ID để cấp quyền |
| `/menu` | Danh sách lệnh |

## Cài đặt
1. Tạo LINE Official Account, bật **Messaging API**. Lấy *Channel secret* và *Channel access token (long-lived)*.
2. Trong LINE Official Account Manager: cho phép bot vào nhóm, bật **Webhook**, tắt tin trả lời tự động.
3. Railway: tạo service mới từ repo này, đặt **Root Directory** là `/bot` và **Config file path** là `/bot/railway.json` (Railway không tự tìm file này theo Root Directory; bỏ qua thì service sẽ dùng nhầm cấu hình của web flash sale). Gắn **Volume** vào `/data`.
4. Khai báo biến theo `.env.example`. Không đưa secret/token lên repo.
5. Ở LINE Developers, đặt Webhook URL là `https://<địa-chỉ-bot>/webhook`, bấm **Verify**.
6. Nhắn `/id` cho bot, điền ID vào `ADMIN_IDS`. Thêm bot vào nhóm, gõ `/id`, điền ID nhóm vào `ALLOWED_IDS`. Deploy lại.

## File Excel đọc được
- **Theo siêu thị:** Ngày, Tên siêu thị, Doanh thu offline, Doanh thu Online, Tổng số bill, Tổng số bill online.
  Bot lưu lịch sử 70 ngày để tự so hôm qua, cùng thứ tuần trước và cùng thứ 4 tuần trước.
- **Bảng tổng hợp** QLTP / RSM / siêu thị kiểu MWG-BOT, có sẵn cột tuần trước và tháng trước.

Doanh thu = offline + online (chưa VAT). GTB = doanh thu / bill. Tổng tính từ tổng.

## Lưu ý
- Trả lời lệnh không tốn hạn mức tin LINE. Tự đẩy (`PUSH_IDS`) tính theo số người nhận, nhóm 400 người là 400 tin mỗi lần.
- Ảnh nằm ở link ngẫu nhiên, tự xoá sau 7 ngày (dọn khi tạo ảnh mới). Ai có link đều xem được trong thời gian đó.
- Nếu số hôm nay chưa chốt ngày mà số kỳ trước là trọn ngày thì tỷ lệ sẽ thấp hơn thực tế.

## Chạy thử không cần LINE
```
npm ci
npm test
npm run preview -- duong-dan/file.xlsx
```
