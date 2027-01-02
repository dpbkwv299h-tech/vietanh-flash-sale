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


## AI Agent viết tin CTKM cho nhóm Zalo khách

Mở dự án trong Claude Code và nhắn, ví dụ:

> Dùng agent content-ctkm viết tin nhóm Zalo khách cho CTKM thứ 2 tuần tới

Agent đọc bảng CTKM trên Google Drive/Sheets (hoặc file, ảnh, nội dung bạn dán), lọc CTKM còn hạn đúng miền, viết tin kèm bảng đối chiếu giá. Agent chỉ viết nháp, bạn dán vào nhóm Zalo.

- Agent: `.claude/agents/content-ctkm.md`
- Tên siêu thị, địa chỉ, liên hệ, bài mẫu: điền vào `content-ctkm/thong_tin.md`
- Ảnh kèm tin: `content-ctkm/tao_anh.cjs` (cần Playwright và mạng mở `drive.google.com`, `lh3.googleusercontent.com`, `cdn.tgdd.vn`, `cdnv2.tgdd.vn`)
- Hai mẫu ảnh: nhiều món (nền Tết hoặc xanh) và `anh-chup` cho một món có ảnh chụp thật kèm 1-2 mức giá; cách ghi ở đầu `tao_anh.cjs`
- Nền và logo của mẫu ảnh: `content-ctkm/mau/`
- Font Be Vietnam Pro và Lobster trong `content-ctkm/font/` theo giấy phép OFL
- Bài đã lưu nằm ở `content-ctkm/ket-qua/`, được `.gitignore` chặn.

### Đăng tin tự động vào nhóm Zalo

Dùng mục Khuyến mãi của ứng dụng giao việc (nhánh `claude/ecstatic-maxwell-i42kts`, thư mục `giao-viec-zalo`), chọn kiểu "Đăng một lần, đúng ngày giờ".


## AI Agent đọc quảng cáo

Tạo file MP3 giọng đọc tiếng Việt để phát loa siêu thị, gửi Zalo hoặc lồng video. Nhắn, ví dụ:

> Dùng agent doc-quang-cao làm bài đọc loa: dừa xiêm 9.500đ/trái, đến hết 05/01

Mặc định dùng giọng nữ miền Nam miễn phí (Mỹ Duyên), chạy trên máy, không cần tài khoản. Muốn giọng vidIQ (tốn credit) thì nói rõ, agent báo giá và chờ duyệt.

- Agent: `.claude/agents/doc-quang-cao.md`
- Đổi giá, ngày, đơn vị thành chữ đọc: `doc-quang-cao/doc_chu.py`
- Nhạc nền tự soạn, không vướng bản quyền: `doc-quang-cao/nhac_nen.py`; ghép kiểu quảng cáo bằng `ghep.py --spot --nhac`
- Ghép chuông, nhạc nền, lặp lời, chỉnh đều âm lượng: `doc-quang-cao/ghep.py` (cần ffmpeg)
- Giọng miễn phí: `doc-quang-cao/giong_mien_phi.py`, 8 giọng miền Nam, đổi bằng `--giong` (cần `pip install vieneu==3.9.2`, mạng mở `huggingface.co` và `us.aws.cdn.hf.co` ở lần tải đầu)
- Bộ đọc VieNeu-TTS v3 Turbo, giấy phép Apache 2.0, được dùng cho quảng cáo: https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Turbo
- Kết nối vidIQ chỉ cần cho giọng trả phí; Google Drive và Sheets nếu lấy CTKM từ bảng
- File tạo ra nằm ở `doc-quang-cao/ket-qua/`, được `.gitignore` chặn
- Trang làm bài quảng cáo (soạn lời, thu giọng có nhắc lời, ghép nhạc, tải MP3): `doc-quang-cao/trang/`, xuất bản thành Artifact trên claude.ai. `lame.min.js` là lamejs 1.2.1 (LGPL-3.0). Công thức đổi số thành chữ trong trang là bản JavaScript của `doc_chu.py`
