#!/usr/bin/env python3
"""Tính báo cáo doanh thu từ file Excel "Doanh thu theo Siêu thị" của BHX.

Dùng: python3 tinh_doanh_thu.py FILE.xlsx [FILE2.xlsx ...]
          [--ngay dd/mm/yyyy] [--muc-tieu muc_tieu.json] [--tam-tinh] [--json kq.json]
In ra bản báo cáo dạng chữ để dán Zalo; --json ghi thêm số chi tiết từng siêu thị.
"""
import argparse
import json
import re
import sys
import unicodedata
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from openpyxl import load_workbook

COT = {
    "ngay": "ngay",
    "ten": "ten sieu thi",
    "dt_off": "doanh thu offline",
    "dt_on": "doanh thu online",
    "bill_off": "tong so bill",
    "bill_on": "tong so bill online",
}
NGUONG = 0.9  # thấp hơn mốc so sánh quá 10% thì đưa vào mục cần xử lý


class LoiDuLieu(Exception):
    pass


def chuan(s):
    s = unicodedata.normalize("NFD", str(s or "").lower().replace("đ", "d"))
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", s).strip()


def ten_gon(s):
    return re.sub(r"^BHX_[A-Z]+_[A-Z0-9]+\s*-\s*", "", str(s).strip())


def doc_ngay(v):
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    s = str(v or "").strip().split(" ")[0].split("T")[0]
    for f in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(s, f).date()
        except ValueError:
            pass
    return None


def doc_so(v, o):
    if v is None or str(v).strip() in ("", "-"):
        return 0.0
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip()
    # "1,234,567" / "1.234.567" là ngăn nghìn; "1234.5" là số lẻ
    if re.fullmatch(r"-?\d{1,3}([.,]\d{3})+", s):
        s = re.sub(r"[.,]", "", s)
    try:
        return float(s)
    except ValueError:
        raise LoiDuLieu(f"{o}: không đọc được số '{v}'")


def doc_file(duong_dan):
    """Trả về {(ngày, tên siêu thị): [doanh thu, bill]}."""
    ws = load_workbook(duong_dan, data_only=True).active
    dong = list(ws.iter_rows(values_only=True))
    for i, r in enumerate(dong[:20]):
        dau = [chuan(c) for c in r]
        if COT["ten"] in dau:
            break
    else:
        raise LoiDuLieu(f"{duong_dan}: không thấy cột 'Tên siêu thị'")
    thieu = [v for v in COT.values() if v not in dau]
    if thieu:
        raise LoiDuLieu(f"{duong_dan}: thiếu cột {thieu}. Các cột có: {[c for c in dau if c]}")
    vt = {k: dau.index(v) for k, v in COT.items()}
    kq, bo_qua = {}, 0
    for n, r in enumerate(dong[i + 1:], i + 2):
        if not any(c is not None for c in r):
            continue
        ngay, ten = doc_ngay(r[vt["ngay"]]), r[vt["ten"]]
        if not ngay or not ten:  # dòng tổng cộng cuối file
            bo_qua += 1
            continue
        so = {k: doc_so(r[vt[k]], f"{duong_dan} dòng {n}") for k in COT if k not in ("ngay", "ten")}
        o = kq.setdefault((ngay, ten_gon(ten)), [0.0, 0.0])
        o[0] += so["dt_off"] + so["dt_on"]
        o[1] += so["bill_off"] + so["bill_on"]
    if not kq:
        raise LoiDuLieu(f"{duong_dan}: không có dòng dữ liệu nào")
    if bo_qua > 1:
        print(f"Lưu ý: {duong_dan} có {bo_qua} dòng thiếu ngày hoặc tên siêu thị, đã bỏ qua.", file=sys.stderr)
    return kq


def gop(cac_file):
    """Cùng ngày và siêu thị ở nhiều file: giữ bản nhiều bill hơn (xuất muộn hơn)."""
    tat_ca = {}
    for f in cac_file:
        for k, v in doc_file(f).items():
            if k not in tat_ca or v[1] > tat_ca[k][1]:
                tat_ca[k] = v
    return tat_ca


def chia(a, b):
    return a / b if b else None


def so_sanh(nay, truoc):
    """So trên các siêu thị có số ở cả hai ngày, để shop mới mở không làm lệch %."""
    chung = nay.keys() & truoc.keys()
    if not chung:
        return None
    a = [sum(nay[t][i] for t in chung) for i in (0, 1)]
    b = [sum(truoc[t][i] for t in chung) for i in (0, 1)]
    return {
        "dt": chia(a[0], b[0]), "bill": chia(a[1], b[1]),
        "gtb": chia(chia(a[0], a[1]) or 0, chia(b[0], b[1])),
        "dt_truoc": b[0], "bill_truoc": b[1], "so_st": len(chung),
    }


def tinh(du_lieu, ngay=None, muc_tieu=None, tam_tinh=False):
    ngay = ngay or max(d for d, _ in du_lieu)
    cua = lambda d: {t: v for (n, t), v in du_lieu.items() if n == d}
    nay, qua, tuan = cua(ngay), cua(ngay - timedelta(1)), cua(ngay - timedelta(7))
    if not nay:
        raise LoiDuLieu(f"Không có số liệu ngày {ngay:%d/%m/%Y}")
    mt = {chuan(ten_gon(k)): v * 1e6 for k, v in (muc_tieu or {}).items()}

    # Có cùng thứ tuần trước thì dùng làm mốc (bỏ ảnh hưởng cuối tuần), không thì hôm qua.
    moc, ten_moc = (tuan, "cùng thứ tuần trước") if nay.keys() & tuan.keys() else (qua, "hôm qua")
    kv = so_sanh(nay, moc)
    # Ngày chưa chốt: so với mức chung khu vực, vì shop nào cũng thấp hơn một ngày trọn.
    nen = {k: (kv[k] or 1) if tam_tinh and kv else 1 for k in ("dt", "bill", "gtb")}

    ds = []
    for ten, (dt, bill) in nay.items():
        s = {"ten": ten, "dt": dt, "bill": bill, "gtb": chia(dt, bill), "ly_do": [], "hut": 0}
        for nhan, k in (("hom_qua", qua), ("tuan_truoc", tuan)):
            s[nhan] = so_sanh({ten: nay[ten]}, k)
        s["muc_tieu"] = mt.get(chuan(ten))
        s["dat"] = chia(dt, s["muc_tieu"])
        m = so_sanh({ten: nay[ten]}, moc)
        if m and m["dt"] is not None and m["dt"] < nen["dt"] * NGUONG:
            b, g = (m["bill"] or 0) / nen["bill"], (m["gtb"] or 0) / nen["gtb"]
            s["hut"] = m["dt_truoc"] * nen["dt"] - dt
            s["nguyen_nhan"] = "bill" if b <= g else "gtb"
            s["ly_do"].append(
                f"DT {pt(m['dt'])} so {ten_moc}, bill {pt(m['bill'])}, GTB {pt(m['gtb'])}"
                f" => chủ yếu do {'ít khách' if b <= g else 'giá trị bill thấp'}")
        if s["dat"] is not None and s["dat"] < 1 and not tam_tinh:
            s["hut"] = max(s["hut"], s["muc_tieu"] - dt)
            s["ly_do"].append(f"đạt {s['dat']:.0%} mục tiêu, thiếu {(s['muc_tieu'] - dt) / 1e6:,.1f} tr")
        ds.append(s)
    ds.sort(key=lambda s: -s["dt"])
    tong_dt, tong_bill = sum(s["dt"] for s in ds), sum(s["bill"] for s in ds)
    co_mt = [s for s in ds if s["muc_tieu"]]
    return {
        "ngay": f"{ngay:%d/%m/%Y}", "tam_tinh": tam_tinh, "moc": ten_moc if kv else None,
        "tong": {"dt": tong_dt, "bill": tong_bill, "gtb": chia(tong_dt, tong_bill),
                 "hom_qua": so_sanh(nay, qua), "tuan_truoc": so_sanh(nay, tuan),
                 "dat": chia(sum(s["dt"] for s in co_mt), sum(s["muc_tieu"] for s in co_mt)),
                 "so_st_co_muc_tieu": len(co_mt)},
        "sieu_thi": ds,
        "chua_co_so": sorted((qua.keys() | tuan.keys()) - nay.keys()),
        "muc_tieu_khong_khop": sorted(k for k in (muc_tieu or {})
                                      if chuan(ten_gon(k)) not in {chuan(t) for t in nay}),
    }


def pt(x):
    return "không có mốc" if x is None else f"{(x - 1) * 100:+.1f}%"


def viet(k):
    t, ds = k["tong"], k["sieu_thi"]
    d = [f"BÁO CÁO DOANH THU {k['ngay']}" + (" (TẠM TÍNH, CHƯA CHỐT NGÀY)" if k["tam_tinh"] else ""), "",
         "1. KẾT QUẢ CHUNG",
         f"- Doanh thu: {t['dt']:,.0f} đ ({len(ds)} siêu thị)",
         f"- Bill: {t['bill']:,.0f} | GTB: {t['gtb'] or 0:,.0f} đ"]
    for nhan, kh in (("hôm qua", "hom_qua"), ("cùng thứ tuần trước", "tuan_truoc")):
        s = t[kh]
        if s:
            ghi = "" if s["so_st"] == len(ds) else f" (tính trên {s['so_st']} siêu thị có số cả 2 ngày)"
            d.append(f"- So {nhan}: DT {pt(s['dt'])}, bill {pt(s['bill'])}, GTB {pt(s['gtb'])}{ghi}")
        else:
            d.append(f"- So {nhan}: chưa có số liệu")
    if t["dat"] is not None:
        d.append(f"- Đạt mục tiêu: {t['dat']:.0%} ({t['so_st_co_muc_tieu']} siêu thị có mục tiêu)")
    dong = lambda i, s: f"{i}. {s['ten']}: {s['dt'] / 1e6:,.1f} tr | {s['bill']:,.0f} bill | GTB {(s['gtb'] or 0) / 1e3:,.0f}k"
    if len(ds) > 6:
        d += ["", "2. DOANH THU CAO NHẤT"] + [dong(i, s) for i, s in enumerate(ds[:3], 1)]
        d += ["", "3. DOANH THU THẤP NHẤT"] + [dong(i, s) for i, s in enumerate(ds[:-4:-1], 1)]
    else:
        d += ["", "2. TỪNG SIÊU THỊ"] + [dong(i, s) for i, s in enumerate(ds, 1)]
    xu_ly = sorted((s for s in ds if s["ly_do"]), key=lambda s: -s["hut"])
    d += ["", f"{4 if len(ds) > 6 else 3}. CẦN XỬ LÝ ({len(xu_ly)} siêu thị, hụt nhiều xếp trước)"]
    d += [f"- {s['ten']}: hụt {s['hut'] / 1e6:,.1f} tr; {'; '.join(s['ly_do'])}" for s in xu_ly]
    if not xu_ly:
        d.append("- Không có siêu thị nào dưới ngưỡng" if k["moc"] or t["dat"] is not None
                 else "- Chưa đánh giá được: thiếu số ngày so sánh và mục tiêu")
    if k["chua_co_so"]:
        d.append(f"- Chưa có số hôm nay: {', '.join(k['chua_co_so'])}")
    if k["muc_tieu_khong_khop"]:
        d += ["", f"Lưu ý: mục tiêu không khớp tên siêu thị nào: {', '.join(k['muc_tieu_khong_khop'])}"]
    return "\n".join(d)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("file", nargs="+")
    p.add_argument("--ngay", help="dd/mm/yyyy, mặc định là ngày mới nhất trong file")
    p.add_argument("--muc-tieu", help="JSON {tên siêu thị: triệu đồng/ngày}")
    p.add_argument("--tam-tinh", action="store_true", help="ngày báo cáo chưa chốt (tự bật nếu là hôm nay)")
    p.add_argument("--json", help="ghi số chi tiết ra file này")
    a = p.parse_args()
    try:
        du_lieu = gop(a.file)
        ngay = doc_ngay(a.ngay) if a.ngay else max(d for d, _ in du_lieu)
        if not ngay:
            raise LoiDuLieu(f"--ngay '{a.ngay}' không đúng dạng dd/mm/yyyy")
        mt = None
        if a.muc_tieu:
            with open(a.muc_tieu, encoding="utf-8") as f:
                mt = json.load(f)
        hom_nay = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date()
        k = tinh(du_lieu, ngay, mt, a.tam_tinh or ngay == hom_nay)
    except (LoiDuLieu, OSError, ValueError) as e:
        sys.exit(f"LỖI: {e}")
    if a.json:
        with open(a.json, "w", encoding="utf-8") as f:
            json.dump(k, f, ensure_ascii=False, indent=2)
    print(viet(k))


if __name__ == "__main__":
    main()
