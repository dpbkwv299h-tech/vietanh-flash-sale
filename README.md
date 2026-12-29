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
| Giải trình ngành âm (trong tab Theo ngành hàng) | Doanh thu theo ngành hàng của hai tháng. Nguyên nhân và hành động do người dùng viết trên trang, lưu trong kho `db` của artifact (`giaitrinh/<tháng>_<ngành>`). Bảng sản phẩm âm cần Doanh thu chi tiết của cùng những ngày đó ở cả hai tháng |
| Doanh thu / giá vốn SKU | Doanh thu chi tiết hoặc theo model; giá vốn lấy từ cột `Tổng giá vốn` hoặc file Kết quả bán Fresh |
| Hủy hàng + MMKK | Hủy hàng, Kiểm kê chi tiết |
| MMKK FMCG | Kiểm kê chi tiết có ngành FMCG, Doanh thu theo ngành hàng có cột Nhóm hàng |

Hủy hàng và MMKK của hôm nay chỉ hiện từ 20h. Nhóm dễ mất, ít mất và tỷ lệ hỗ trợ đọc từ file `CHINH_SACH_MMKK_FMCG.json` trong thư mục nguồn (không đưa lên GitHub). Số liệu không đưa lên GitHub.

## Widget iPhone

Trong `bao-cao-doanh-thu`, `python3 widget.py trang/data.json ket-qua/widget-data.json` rút số cho widget từ `trang/data.json`. File ra là số liệu kinh doanh, không đưa lên GitHub. Lịch 2 giờ/lần gửi file này vào widget dưới tên `data.json`.

File `.parquet` từ POS: `tong_hop.py` đọc được khi có `pip install pyarrow`; trang tự làm mới chỉ đọc Excel, nên file này vào báo cáo ở lượt chạy theo lịch.
