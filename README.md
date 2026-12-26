# vietanh-flash-sale
Đây là CTKM flash sale 


## AI Agent báo cáo doanh thu

Mở dự án trong Claude Code, gửi file Excel `DoanhThuTheoSieuThi` và nhắn:

> Dùng agent bao-cao-doanh-thu viết báo cáo hôm nay

Nên gửi kèm file hôm qua và file cùng thứ tuần trước để có phần so sánh. Mục tiêu từng siêu thị (triệu đồng/ngày) có thể nhắn kèm, hoặc lưu ở `bao-cao-doanh-thu/muc_tieu.json`, ví dụ `{"Tên siêu thị A": 50}`.

- Agent: `.claude/agents/bao-cao-doanh-thu.md`
- Phần tính số: `bao-cao-doanh-thu/tinh_doanh_thu.py`
- File Excel và mục tiêu được `.gitignore` chặn, không lên GitHub.
