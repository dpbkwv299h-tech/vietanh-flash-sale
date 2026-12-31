# vietanh-flash-sale
Đây là CTKM flash sale 


## AI Agent báo cáo doanh thu

Mở dự án trong Claude Code, gửi file Excel `DoanhThuTheoSieuThi` và nhắn:

> Dùng agent bao-cao-doanh-thu viết báo cáo hôm nay

Nên gửi kèm file hôm qua và file cùng thứ tuần trước để có phần so sánh. Mục tiêu từng siêu thị (triệu đồng/ngày) có thể nhắn kèm, hoặc lưu ở `bao-cao-doanh-thu/muc_tieu.json`, ví dụ `{"Tên siêu thị A": 50}`.

- Agent: `.claude/agents/bao-cao-doanh-thu.md`
- Phần tính số: `bao-cao-doanh-thu/tinh_doanh_thu.py`
- File Excel và mục tiêu được `.gitignore` chặn, không lên GitHub.


## Trang báo cáo 5 tab

`bao-cao-doanh-thu/tong_hop.py` đọc mọi file Excel trong một thư mục, nhận loại file theo tiêu đề cột và ghi `data.json` cho trang `bao-cao-doanh-thu/trang/index.html`:

    cd bao-cao-doanh-thu && python3 tong_hop.py ket-qua/nguon --ra trang/data.json

Lệnh này ghi thêm `trang/kho.json`. Khi trang đang mở, trang hỏi thư mục Google Drive mỗi phút; có file mới thì tải riêng file đó, cộng vào `kho.json` và tính lại ngay trong trình duyệt bằng `trang/tinh.js`. `tinh.js` là bản JavaScript của `tong_hop.py`: sửa công thức phải sửa cả hai, `test_tinh_js.py` kiểm hai bên ra cùng kết quả. `xlsx.mini.min.js` là SheetJS 0.18.5 (Apache-2.0).

| Tab | File cần có |
|---|---|
| Doanh thu realtime | Doanh thu theo siêu thị |
| Theo ngành hàng | Doanh thu theo ngành hàng (tháng này và tháng trước) |
| Doanh thu / giá vốn SKU | Doanh thu chi tiết hoặc theo model; giá vốn lấy từ cột `Tổng giá vốn` hoặc file Kết quả bán Fresh |
| Hủy hàng + MMKK | Hủy hàng, Kiểm kê chi tiết |
| MMKK FMCG | Kiểm kê chi tiết có ngành FMCG, Doanh thu theo ngành hàng có cột Nhóm hàng |

Hủy hàng và MMKK của hôm nay chỉ hiện từ 20h. Nhóm dễ mất, ít mất và tỷ lệ hỗ trợ đọc từ file `CHINH_SACH_MMKK_FMCG.json` trong thư mục nguồn (không đưa lên GitHub). Số liệu không đưa lên GitHub.


## Bot Zalo gửi khuyến mãi vào nhóm

Bot chạy chung với server, quản lý ở cuối trang `/admin.html`: soạn nội dung, tải ảnh, đặt ngày và giờ gửi, gửi ngay, xem nhật ký.

1. Tạo bot tại https://bot.zaloplatforms.com và lấy token.
2. Trên Railway, thêm biến `ZALO_BOT_TOKEN` rồi deploy lại. Không ghi token vào mã nguồn.
3. Mở `/admin.html`, bấm **Kết nối bot**.
4. Mời bot vào nhóm và nhắn `@tên-bot xin chào`. Nhóm hiện trong Admin; đặt tên rồi bấm **Bật**.
5. Soạn bài, đặt giờ. Gõ `{ctkm}` ở chỗ muốn tự điền sản phẩm Flash Sale đang chạy.

- Mỗi khung giờ chỉ gửi một lần vào mỗi nhóm. Server khởi động lại thì gửi bù nếu trễ không quá 30 phút.
- Tin lỗi không tự gửi lại (trừ khi Zalo báo quá tải) để tránh gửi trùng; xem nhật ký rồi bấm **Gửi ngay**.
- Biến tùy chọn: `PUBLIC_URL` khi địa chỉ webhook khác địa chỉ mở Admin.
- Kiểm thử: `npm test`; thêm `TEST_DATABASE_URL` trỏ tới một Postgres **trống** để chạy cả phần gửi giả lập (bài này xóa bảng cũ).
