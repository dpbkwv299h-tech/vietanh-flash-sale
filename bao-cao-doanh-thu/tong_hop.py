#!/usr/bin/env python3
"""Gom mọi file Excel xuất từ POS trong một thư mục thành data.json cho trang báo cáo 5 tab.

Dùng: python3 tong_hop.py THU_MUC [--manifest manifest.json] [--st 31325] [--ra data.json] [--bay-gio 2026-12-28T20:00]
manifest.json: {"tên file trong thư mục": {"luc": "giờ đưa lên Drive, ISO 8601", "ten": "tên gốc"}}; thiếu thì lấy giờ sửa của file.
Loại file được nhận theo tiêu đề cột, không theo tên file.
"""
import argparse
import json
import re
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from openpyxl import load_workbook

from tinh_doanh_thu import LoiDuLieu, chuan, doc_ngay, doc_so

VN = ZoneInfo("Asia/Ho_Chi_Minh")
GIO_DONG_CUA = 22  # file đưa lên trước giờ này trong ngày thì số ngày đó còn dở, không đem so cả ngày
GIO_CUOI_NGAY = 20  # hủy và MMKK của hôm nay chỉ đưa lên từ lượt này
FMCG = ["Thực phẩm - Gia vị các loại", "Thực phẩm đông lạnh - Hàng mát các loại", "Kem các loại",
        "Chăm sóc nhà cửa", "Thức uống giải khát các loại", "Chăm sóc cá nhân",
        "Bánh kẹo - Trà - Cà phê - Bột Dinh Dưỡng các loại", "Bia Các Loại",
        "Sản Phẩm Từ Sữa - Bảo Quản Mát", "Sữa - Thức uống bổ dưỡng các loại", "Khác"]
FRESH = ["Thịt", "Trái cây", "Rau Củ Quả CL", "Cá (Hải sản)", "Trứng"]
KHONG_RO = "Chưa xác định"
# Tên ngành gốc trong file kiểm kê / chi tiết -> ngành BHX
NGANH_GOC = {"banh keo": FMCG[6], "dung cu nha bep": FMCG[3], "dung cu gia dinh": FMCG[3], "hoa pham": FMCG[3],
             "lam dep": FMCG[5], "my pham": FMCG[5], "trang thiet bi y te": FMCG[5]}
# File hủy không có cột ngành: mã chưa từng gặp thì đoán theo từ trong tên
DOAN = [("Cá (Hải sản)", "CÁ MỰC TUỘC TÔM CUA GHẸ SURIMI ỐC NGHÊU SÒ HÀU LƯƠN ẾCH BASA"),
        ("Thịt", "HEO BÒ GÀ VỊT THỊT SƯỜN XƯƠNG GIÒ RỌI ĐÙI CỪU MỀ LÒNG CÁNH"),
        ("Trái cây", "TÁO CAM XOÀI DƯA CHUỐI BƯỞI NHO LÊ ỔI LONG MÃNG SẦU NHÃN VẢI MẬN QUÝT KIWI LỰU MÍT CÓC BƠ DỪA THƠM"),
        ("Rau Củ Quả CL", "RAU CẢI CỦ NẤM HÀNH TỎI ỚT CÀ BẮP BÍ KHOAI ĐẬU MƯỚP NGÒ HẸ GỪNG SẢ XÀ MUỐNG DỀN"),
        ("Trứng", "TRỨNG")]
LOAI = {"S": "Doanh thu theo siêu thị", "R": "Doanh thu theo ngành hàng", "C": "Doanh thu chi tiết SKU",
        "M": "Doanh thu theo model", "H": "Hủy hàng", "K": "Kiểm kê chi tiết", "F": "Kết quả bán Fresh (giá vốn)"}


def bo_ma(s):
    return re.sub(r"^\s*\d+\s*-\s*", "", str(s or "")).strip()


def nganh(ten):
    ten = bo_ma(ten)
    n = chuan(ten)
    if not n:
        return KHONG_RO
    for g in FMCG + FRESH:
        if chuan(g) == n:
            return g
    if "trai cay" in n:
        return "Trái cây"
    if n.startswith("rau") or "cu qua" in n or n.startswith("nam "):
        return "Rau Củ Quả CL"
    if n.startswith("thit"):
        return "Thịt"
    if "hai san" in n:
        return "Cá (Hải sản)"
    if n.startswith("trung"):
        return "Trứng"
    for k, g in NGANH_GOC.items():
        if n.startswith(k):
            return g
    return next((g for g in FMCG[:-1] if chuan(g).startswith(n) or n.startswith(chuan(g))), ten)


def doan(ten):
    tu = set(re.split(r"\W+", str(ten).upper()))
    return next((g for g, ds in DOAN if tu & set(ds.split())), KHONG_RO)


def ma_st(v):
    m = re.match(r"\s*(\d+)", str(v if v is not None else ""))
    return m.group(1) if m else ""


def loai_file(dau):
    co = set(dau)
    if "sl huy" in co:
        return "H"
    if "sl kiem dem" in co or "so tien chenh lech" in co:
        return "K"
    if any(c.startswith("dt fresh") for c in co) or ("ln luy ke" in co and "thang" in co):
        return "F"
    if any(c.startswith("thanh tien phai thu khach hang") for c in co) and "ma san pham" in co:
        return "C"
    if "nganh hang bhx" in co and "doanh thu" in co:
        return "R"
    if "ma model" in co and "tong doanh thu" in co:
        return "M"
    if "doanh thu offline" in co:
        return "S"
    return None


def cac_bang(duong):
    if duong.suffix.lower() == ".parquet":
        try:
            import pyarrow.parquet as pq
        except ImportError:
            raise LoiDuLieu("cần chạy 'pip install pyarrow' để đọc file .parquet")
        t = pq.read_table(duong)
        return [[tuple(t.column_names), *zip(*(c.to_pylist() for c in t.columns))]]
    return [list(ws.iter_rows(values_only=True)) for ws in load_workbook(duong, data_only=True).worksheets]


def doc_excel(duong, luc):
    """Trả về [(loại, bản ghi, lưu ý)] cho từng sheet nhận ra được."""
    ra = []
    for dong in cac_bang(duong):
        for i, r in enumerate(dong[:20]):
            dau = [chuan(c) for c in r]
            loai = loai_file(dau)
            if loai:
                break
        else:
            continue
        ghi_chu = []

        def cot(*ten, bat_buoc=False):
            for t in ten:
                if t in dau:
                    return dau.index(t)
            if bat_buoc:
                raise LoiDuLieu(f"{LOAI[loai]}: thiếu cột '{ten[0]}'")
            return None

        lay = lambda r, j: r[j] if j is not None and j < len(r) else None
        so = lambda r, j: doc_so(lay(r, j), duong.name)
        chu = lambda r, j: str(lay(r, j) if lay(r, j) is not None else "").strip()
        s_, st_ = cot("ma sieu thi"), cot("ten sieu thi", "sieu thi")
        than = [r for r in dong[i + 1:] if any(c not in (None, "") for c in r)]
        bg = []

        def them(r, d, **k):
            s = ma_st(lay(r, s_)) or ma_st(lay(r, st_))
            ten = chu(r, st_) or chu(r, s_)
            bg.append(dict(s=s, st=bo_ma(ten), d=d.isoformat(), **k))

        if loai == "S":
            d, a, b, c, e = cot("ngay", bat_buoc=True), cot("doanh thu offline"), cot("doanh thu online", bat_buoc=True), \
                cot("tong so bill", bat_buoc=True), cot("tong so bill online")
            for r in than:
                if doc_ngay(lay(r, d)) and (chu(r, s_) or chu(r, st_)):
                    # b là tổng số bill; cột bill online tách riêng để hiện, không cộng (khớp trang cũ của cửa hàng)
                    them(r, doc_ngay(r[d]), dt=so(r, a) + so(r, b), on=so(r, b), b=so(r, c), bo=so(r, e))
        elif loai == "R":
            d, g, v = cot("ngay xuat", "ngay", bat_buoc=True), cot("nganh hang bhx"), cot("doanh thu")
            nh = cot("nhom hang")
            for r in than:
                if doc_ngay(lay(r, d)) and chu(r, g):
                    them(r, doc_ngay(r[d]), g=nganh(r[g]), nh=bo_ma(chu(r, nh)), v=so(r, v))
        elif loai in "CM":
            if loai == "C":
                v = next(j for j, c in enumerate(dau) if c.startswith("thanh tien phai thu khach hang"))
                m, n, q = cot("ma san pham"), cot("ten san pham", bat_buoc=True), cot("sl thuc xuat", "tong sl ban", "so luong", "sl", "so luong ban")
            else:
                v, m, n, q = cot("tong doanh thu"), cot("ma model"), cot("model", bat_buoc=True), cot("tong so luong")
            d, g, nh = cot("ngay xuat", "ngay"), cot("nganh hang bhx", "nganh hang"), cot("nhom hang", "ten nhom hang", "ma nhom hang")
            gv = cot("tong gia von", "thanh tien gia von", "tong tien gia von")
            if gv is None and any("gia von" in c for c in dau):
                ghi_chu.append("có cột giá vốn nhưng chưa rõ là đơn giá hay tổng tiền, nên chưa dùng")
            if d is None:
                ghi_chu.append(f"không có cột ngày, tính là ngày {luc:%d/%m}")
            for r in than:
                ng = doc_ngay(lay(r, d)) if d is not None else luc.date()
                if ng and chu(r, m):
                    them(r, ng, c=chu(r, m), n=chu(r, n), g=nganh(chu(r, g)), nh=bo_ma(chu(r, nh)),
                         v=so(r, v), q=so(r, q), gv=so(r, gv) if gv is not None else None,
                         # số của ngày còn đang bán lúc đưa file
                         **({"dd": 1} if ng == luc.date() and luc.hour < GIO_DONG_CUA else {}))
        elif loai == "H":
            d, m, n = cot("ngay huy", bat_buoc=True), cot("ma san pham", bat_buoc=True), cot("ten san pham")
            q, v, u, g = cot("sl huy"), cot("thanh tien", bat_buoc=True), cot("dvt"), cot("nganh hang bhx", "nganh hang")
            for r in than:
                if doc_ngay(lay(r, d)) and chu(r, m):
                    them(r, doc_ngay(r[d]), c=chu(r, m), n=chu(r, n), u=chu(r, u), q=so(r, q), v=so(r, v), ng=chu(r, g))
        elif loai == "K":
            ds = [cot("ngay ap dung"), cot("ngay cap nhat"), cot("thoi gian cap nhat")]
            g, nh, m, n = cot("nganh hang", bat_buoc=True), cot("nhom hang"), cot("ma san pham"), cot("ten san pham")
            q, v, tt = cot("sl chenh lech"), cot("so tien chenh lech", bat_buoc=True), cot("trang thai")
            for r in than:
                if re.search("huy|tu choi", chuan(chu(r, tt))):
                    continue
                ng = next((x for x in (doc_ngay(lay(r, j)) for j in ds if j is not None) if x), None)
                if ng:
                    them(r, ng, g=chu(r, g), nh=bo_ma(chu(r, nh)), c=chu(r, m), n=chu(r, n), q=so(r, q), v=so(r, v))
        elif loai == "F":
            t, n = cot("thang", bat_buoc=True), cot("ten nganh hang", "nganh hang", bat_buoc=True)
            a = next((j for j, c in enumerate(dau) if c.startswith("dt fresh")), None)
            b = next((j for j, c in enumerate(dau) if "gia von" in c and "luy ke" in c), None)
            c = cot("ln luy ke", bat_buoc=True)
            if a is None or b is None:
                raise LoiDuLieu("Kết quả bán Fresh: thiếu cột DT Fresh hoặc giá vốn lũy kế")
            for r in than:
                x = re.sub(r"\D", "", chu(r, t))
                if len(x) == 6:
                    them(r, date(int(x[:4]), int(x[4:]), 1), g=chu(r, n), dt=so(r, a), gv=so(r, b), ln=so(r, c))
        ra.append((loai, bg, ghi_chu))
    return ra


def nap(thu_muc, manifest):
    """Đọc cả thư mục theo thứ tự thời gian đưa lên; file sau thay số của file trước."""
    kho = {k: [] for k in LOAI} | {"P": None}
    ten, nguon, loi, luot = {}, [], [], {"S": [], "C": [], "M": []}
    ds, da_nap = [], set()
    for f in Path(thu_muc).iterdir():
        if f.suffix.lower() in (".xlsx", ".xlsm", ".parquet", ".json") and not f.name.startswith("~"):
            g = manifest.get(f.name)
            goc = g.get("ten", f.name) if isinstance(g, dict) else f.name
            g = g["luc"] if isinstance(g, dict) else g
            luc = datetime.fromisoformat(g.replace("Z", "+00:00")) if g else datetime.fromtimestamp(f.stat().st_mtime, VN)
            luc = luc.astimezone(VN) if luc.tzinfo else luc.replace(tzinfo=VN)
            # lịch sử luôn nạp trước để file mới thay được
            ds.append((f.suffix.lower() != ".json", luc, f, goc))
    for _, luc, f, goc in sorted(ds, key=lambda x: x[:2]):
        try:
            if f.suffix.lower() == ".json":
                nd = f.read_text("utf-8")
                if nd in da_nap:  # cùng một bản lịch sử lưu dưới hai tên thì chỉ tính một lần
                    continue
                da_nap.add(nd)
                j = json.loads(nd)
                if "chinh_sach" in j:  # file mới nhất được dùng
                    kho["P"] = j["chinh_sach"]
                    nguon.append(dict(ten=goc, loai="Chính sách MMKK FMCG", luc=None))
                    continue
                ten.update(j.get("ten", {}))
                for k in "SRHK":
                    for r in j.get(k, []):
                        kho[k].append({**r, "g": nganh(r["g"])} if k == "R" else r)
                nguon.append(dict(ten=goc, loai="Lịch sử", luc=None))
                continue
            sheets = doc_excel(f, luc)
            if not sheets:
                co = any(c not in (None, "") for b in cac_bang(f) for r in b for c in r)
                loi.append(f"{goc}: " + ("không nhận ra loại file" if co else "file trống, không có số nào"))
            for loai, bg, ghi in sheets:
                loi += [f"{goc}: {x}" for x in ghi]
                if not bg:
                    loi.append(f"{goc}: không có dòng dữ liệu")
                    continue
                for r in bg:
                    if r["s"] and r["st"]:
                        ten[r["s"]] = r["st"]
                ky = defaultdict(set)
                for r in bg:
                    ky[r["s"]].add(r["d"])
                # kiểm kê có thể xuất riêng từng ngành: chỉ thay các ngành có trong file
                gs = {nganh(r["g"]) for r in bg} if loai == "K" else None
                if loai in "HK":  # ngày không có dòng nào vẫn thuộc kỳ của file
                    cu = lambda r: r["s"] in ky and min(ky[r["s"]]) <= r["d"] <= max(ky[r["s"]]) \
                        and (gs is None or nganh(r["g"]) in gs)
                elif loai == "C":  # có thể xuất riêng vài ngành: các ngành khác trong ngày giữ nguyên
                    co = {(r["s"], r["d"], r["g"]) for r in bg}
                    cu = lambda r: (r["s"], r["d"], r["g"]) in co
                else:
                    cu = lambda r: r["d"] in ky.get(r["s"], ())
                kho[loai] = [r for r in kho[loai] if not cu(r)] + bg
                if loai in luot:  # chi tiết SKU: lưu cả ngày sau khi ghép, để so hai lượt không lệch ngành
                    luot[loai].append((luc, [r for r in kho[loai] if r["d"] in ky.get(r["s"], ())] if loai == "C" else bg))
                nguon.append(dict(ten=goc, loai=LOAI[loai], luc=luc.isoformat(timespec="minutes"),
                                  tu=min(r["d"] for r in bg), den=max(r["d"] for r in bg)))
        except Exception as e:  # một file hỏng không được làm mất cả báo cáo
            loi.append(f"{goc}: {e}")
    return kho, luot, ten, nguon, loi


def goi_kho(kho, luot, ten, nguon, loi, tep, st):
    """Bản gọn để trang (tinh.js) cộng thêm file mới mà không phải tải lại mọi file cũ."""
    ngay = max((r["d"] for k in LOAI for r in kho[k]), default=None)
    dau = thang_truoc(date.fromisoformat(ngay)).isoformat() if ngay else ""
    kq = {}
    for k, ds in luot.items():  # diễn biến trong ngày chỉ cần ngày mới nhất của cửa hàng
        cua = [(l, [r for r in bg if r["s"] == st]) for l, bg in ds]
        moi = max((r["d"] for _, bg in cua for r in bg), default=None)
        kq[k] = [[l.isoformat(timespec="minutes"), x] for l, bg in cua if (x := [r for r in bg if r["d"] == moi])]
    return dict(st=st, tep=tep, kho={k: [r for r in kho[k] if r["d"] >= dau] for k in LOAI} | {"P": kho["P"]},
                luot=kq, ten=ten, nguon=nguon, loi=loi)


def thang_truoc(d):
    return (d.replace(day=1) - timedelta(1)).replace(day=1)


def quy_fmcg(cs, R, K):
    """Quỹ trách nhiệm MMKK FMCG theo tháng: quỹ hỗ trợ (tỷ lệ x doanh thu) trừ mất mát (hệ số x giá bán)."""
    la_fmcg = lambda r: r["g"] not in FRESH and r["g"] != KHONG_RO
    R, K = [r for r in R if la_fmcg(r)], [r for r in K if la_fmcg(r)]
    if not R and not K:
        return None
    thang = max(r["d"] for r in R + K)[:7]
    R, K = ([r for r in ds if r["d"][:7] == thang] for ds in (R, K))
    # quỹ và mất mát phải cùng kỳ: tính đến ngày kiểm kê cuối; chưa có kiểm kê thì đến ngày doanh thu cuối
    den = max(r["d"] for r in K or R)
    den_r = max((r["d"] for r in R if r["d"] <= den), default=None)
    R = [r for r in R if r["d"] <= den]
    dong = [dict(ten=x["ten"], ty_le=x["ty_le"], de=True, dt=0, dt_nay=0, v=0, nay=0, nhom={}) for x in cs["de"]]
    dong.append(dict(ten=cs["it"]["ten"], ty_le=cs["it"]["ty_le"], de=False, dt=0, dt_nay=0, v=0, nay=0, nhom={}))

    def xep(r):
        nh = chuan(r.get("nh"))
        for i, x in enumerate(cs["de"]):
            if r["g"] in x.get("nganh", ()) or any(nh.startswith(chuan(t)) for t in x.get("nhom", ())):
                return dong[i]
        return dong[-1]
    for r in R:
        x = xep(r)
        x["dt"] += r["v"]
        x["dt_nay"] += r["v"] if r["d"] == den else 0
    for r in K:
        x = xep(r)
        nay = r["v"] if r["d"] == den else 0
        n = x["nhom"].setdefault((r["g"], r["nh"]), dict(g=r["g"], nh=r["nh"] or KHONG_RO, v=0, nay=0, sku={}))
        y = n["sku"].setdefault(r["c"], dict(c=r["c"], n=r["n"], v=0, nay=0, q=0))
        y["q"] += r["q"]
        for o in (x, n, y):
            o["v"] += r["v"]
            o["nay"] += nay
    for x in dong:
        x["quy"], x["mat"] = x["ty_le"] * x["dt"], cs["he_so_mat"] * x["v"]
        x["quy_nay"], x["mat_nay"] = x["ty_le"] * x["dt_nay"], cs["he_so_mat"] * x["nay"]
        x["nhom"] = sorted(x["nhom"].values(), key=lambda n: -n["v"])
        for n in x["nhom"]:
            n["sku"] = sorted((y for y in n["sku"].values() if y["v"] or y["nay"]), key=lambda y: -y["v"])
    hai = []
    for de in (True, False):
        ds = [x for x in dong if x["de"] is de]
        t = {k: sum(x[k] for x in ds) for k in ("dt", "quy", "mat", "quy_nay", "mat_nay", "v", "nay")}
        t["con"] = t["quy"] - max(0, t["mat"])  # hàng dư nhiều hơn thiếu thì mất mát bằng 0, không làm tăng quỹ
        hai.append(dict(t, de=de, ds=ds))
    return dict(den=den, den_r=den_r, he_so=cs["he_so_mat"], co_kk=bool(K), thieu_nhom=any(not r.get("nh") for r in R),
                trach_nhiem=sum(max(0, -h["con"]) for h in hai), hai=hai)  # hai nhóm không cấn trừ cho nhau


def giai_trinh(ng, a, b, chung, C, S):
    """Các ngành giảm so tháng trước (cùng ngày): giảm ở tuần nào, ngày nào, sản phẩm nào."""
    nam_thang = [max(r["d"] for r in x)[:7] if x else "" for x in (a, b)]
    bill = [[S.get(f"{t}-{d}", {}).get("b") for d in sorted(chung)] for t in nam_thang]
    cap = [(x, y) for x, y in zip(*bill) if x and y]
    ra = dict(bill=dict(nay=sum(x for x, _ in cap), truoc=sum(y for _, y in cap)) if cap else None, ds=[])
    for x in ng["ds"]:
        if not x["truoc_so"] or x["nay_so"] >= x["truoc_so"]:
            continue
        n, t = ({d: sum(r["v"] for r in ds if r["g"] == x["g"] and r["d"][8:] == d) for d in sorted(chung)} for ds in (a, b))
        tuan = []
        for tu, den in ((1, 7), (8, 14), (15, 21), (22, 31)):
            ds = [d for d in n if tu <= int(d) <= den]
            if ds:
                tuan.append(dict(tu=ds[0], den=ds[-1], nay=sum(n[d] for d in ds), truoc=sum(t[d] for d in ds)))
        ngay = sorted((dict(d=d, nay=n[d], truoc=t[d]) for d in n if n[d] < t[d]), key=lambda y: y["nay"] - y["truoc"])
        dong = [r for r in C if r["g"] == x["g"]]
        do = {r["d"] for r in dong if r.get("dd")}
        co = [{r["d"][8:] for r in dong if r["d"][:7] == m and r["d"] not in do} for m in nam_thang]
        cs, sku = co[0] & co[1], {}
        for r in dong:
            if r["d"][8:] in cs and r["d"][:7] in nam_thang:
                y = sku.setdefault(r["c"], dict(c=r["c"], n=r["n"], nh=r["nh"] or KHONG_RO, nay=0, truoc=0, qn=0, qt=0))
                k = r["d"][:7] == nam_thang[0]
                y["nay" if k else "truoc"] += r["v"]
                y["qn" if k else "qt"] += r["q"]
        am = sorted((y for y in sku.values() if y["nay"] < y["truoc"]), key=lambda y: y["nay"] - y["truoc"])
        ra["ds"].append(dict(g=x["g"], nay=x["nay_so"], truoc=x["truoc_so"], giam=len(ngay), so_ngay=len(n), tuan=tuan, ngay=ngay[:5],
                             sku_ngay=sorted(cs), so_am=len(am), tong_am=sum(y["nay"] - y["truoc"] for y in am), sku=am[:50]))
    ra["ds"].sort(key=lambda x: x["nay"] - x["truoc"])
    return ra


def do_dang(nguon, loai, ngay, bay_gio):
    """Ngày này đã bán trọn trong file chưa: (dở dang, giờ của file). Xét giờ đưa file, không xét giờ đang chạy."""
    luc = max((x["luc"] for x in nguon if x["loai"] == LOAI[loai] and x["den"] >= ngay), default=None)
    if luc is None:  # chỉ có trong file lịch sử
        return ngay == bay_gio.date().isoformat() and bay_gio.hour < GIO_DONG_CUA, ""
    dang = luc[:10] == ngay and int(luc[11:13]) < GIO_DONG_CUA
    return dang, luc[11:16] if dang else ""


def tong_hop(kho, luot, ten, st, bay_gio, nguon=()):
    nay, ds_ngay = bay_gio.date().isoformat(), lambda k: sorted({r["d"] for r in kho[k] if r["s"] == st})
    cua = {k: [r for r in v if r["s"] == st] for k, v in kho.items() if k in LOAI}
    ra = dict(st=st, ten=re.sub(r"^BHX_\w+?_\w+?\s*-\s*", "", ten.get(st, "")), luc=bay_gio.isoformat(timespec="minutes"), nay=nay)

    # Tab 1
    S = {r["d"]: r for r in cua["S"]}
    for d in ds_ngay("R"):  # có file ngành mà chưa có file siêu thị
        if d not in S:
            S[d] = dict(d=d, dt=sum(r["v"] for r in cua["R"] if r["d"] == d), b=None)
    if S:
        d0 = max(S)
        lui = lambda n: (date.fromisoformat(d0) - timedelta(n)).isoformat()
        gon = lambda r: r and dict(d=r["d"], dt=r["dt"], b=r["b"], on=r.get("on"))
        moc = [dict(luc=l.isoformat(timespec="minutes"), dt=r["dt"], b=r["b"]) for l, bg in luot["S"] for r in bg
               if r["s"] == st and r["d"] == d0]
        kv = []
        ds_st = {r["s"] or r["st"]: r for r in kho["S"] if r["d"] == d0}
        qua = {r["s"] or r["st"]: r for r in kho["S"] if r["d"] == lui(1)}
        if len(ds_st) > 1:
            kv = [dict(s=k, ten=re.sub(r"^BHX_\w+?_\w+?\s*-\s*", "", r.get("st", "")), dt=r["dt"], b=r["b"],
                       qua=qua[k]["dt"] if k in qua else None) for k, r in ds_st.items()]
            kv.sort(key=lambda x: -x["dt"])
        dang, gio = do_dang(nguon, "S" if any(r["d"] == d0 for r in cua["S"]) else "R", d0, bay_gio)
        ra["rt"] = dict(do_dang=dang, gio=gio, ngay=d0, nay=gon(S[d0]), qua=gon(S.get(lui(1))), tuan=gon(S.get(lui(7))), moc=moc, kv=kv,
                        ngay_ds=[gon(S[d]) for d in sorted(S)[-35:]])

    # Tab 2
    R = cua["R"]
    if R:
        cuoi = date.fromisoformat(max(r["d"] for r in R))
        t1, t0 = cuoi.replace(day=1), thang_truoc(cuoi)
        th = lambda t: [r for r in R if r["d"][:7] == t.isoformat()[:7]]
        a, b = th(t1), th(t0)
        ngay_a = {r["d"][8:] for r in a}
        ngay_b = {r["d"][8:] for r in b}
        dang, gio = do_dang(nguon, "R", cuoi.isoformat(), bay_gio)
        du = ngay_a - ({f"{cuoi.day:02}"} if dang else set())  # các ngày đã bán trọn
        chung = du & ngay_b
        so_ngay = ((t1 + timedelta(32)).replace(day=1) - t1).days
        cong = lambda ds, g, loc=None: sum(r["v"] for r in ds if r["g"] == g and (loc is None or r["d"][8:] in loc))
        them = sorted({r["g"] for r in a + b} - set(FMCG + FRESH))
        ra["ng"] = dict(thang=t1.month, truoc=t0.month, den=cuoi.isoformat(), so_ngay=len(ngay_a), ca_thang=so_ngay,
                        so_ngay_so=len(chung), thieu=[d for d in range(1, cuoi.day + 1) if f"{d:02}" not in ngay_a],
                        do_dang=dang, gio=gio, du_truoc=len(ngay_b) == (t1 - t0).days,
                        ds=[dict(g=g, k="FRESH" if g in FRESH else "FMCG", nay=cong(a, g), nay_so=cong(a, g, chung),
                                 truoc_so=cong(b, g, chung), truoc=cong(b, g), du_kien=cong(a, g, du) / len(du) * so_ngay if du else None)
                            for g in FMCG + them + FRESH])

    # Tab 3: file chi tiết SKU, thiếu thì dùng file theo model
    lp = "C" if cua["C"] else "M"
    C = cua[lp]
    nhom_nganh = {chuan(r["nh"]): r["g"] for r in R if r.get("nh")}
    # kiểm kê ghi tên ngành cũ: ưu tiên ngành của cùng nhóm hàng trong file doanh thu
    cua["K"] = [dict(r, g=nhom_nganh.get(chuan(r["nh"])) or nganh(r["g"])) for r in cua["K"]]
    ng_sku = {r["c"]: r["g"] for r in cua["K"] if r.get("c")}
    for r in C:
        r["g"] = nhom_nganh.get(chuan(r["nh"])) or (r["g"] if r["g"] != KHONG_RO else ng_sku.get(r["c"], KHONG_RO))
        ng_sku.setdefault(r["c"], r["g"])
    if C:
        d0 = max(r["d"] for r in C)
        ban = [x for l, bg in luot[lp] if (x := (l, [r for r in bg if r["s"] == st and r["d"] == d0]))[1]]
        truoc = defaultdict(float)
        for r in ban[-2][1] if len(ban) > 1 else []:
            truoc[r["c"]] += r["v"]
        sku = {}
        for r in C:
            if r["d"][:7] != d0[:7]:
                continue
            x = sku.setdefault(r["c"], dict(c=r["c"], n=r["n"], nh=r["nh"] or KHONG_RO, g=r["g"], v=0, q=0, gv=None, lk=0, lkgv=None))
            x["lk"] += r["v"]
            if r["gv"] is not None:
                x["lkgv"] = (x["lkgv"] or 0) + r["gv"]
            if r["d"] == d0:
                x["v"] += r["v"]
                x["q"] += r["q"]
                if r["gv"] is not None:
                    x["gv"] = (x["gv"] or 0) + r["gv"]
        for x in sku.values():
            x["moi"] = x["v"] - truoc[x["c"]] if len(ban) > 1 else None
        ra["sku"] = dict(ngay=d0, luc=ban[-1][0].isoformat(timespec="minutes"), nguon=LOAI[lp],
                         luc_truoc=ban[-2][0].isoformat(timespec="minutes") if len(ban) > 1 else None,
                         so_ngay=len({r["d"] for r in C if r["d"][:7] == d0[:7]}), ds=sorted(sku.values(), key=lambda x: -x["v"]))
    if cua["F"]:
        t = max(r["d"] for r in cua["F"])
        ra["fresh"] = dict(thang=int(t[5:7]), ds=[dict(g=r["g"], dt=r["dt"], gv=r["gv"], ln=r["ln"]) for r in cua["F"] if r["d"] == t])

    if R:
        ra["gt"] = giai_trinh(ra["ng"], a, b, chung, C, S)

    # Tab 4, 5: số hôm nay chỉ tính từ lượt cuối ngày
    han = nay if bay_gio.hour >= GIO_CUOI_NGAY else (bay_gio.date() - timedelta(1)).isoformat()
    H, K = ([r for r in cua[k] if r["d"] <= han] for k in "HK")
    ra["cuoi_ngay"] = bay_gio.hour >= GIO_CUOI_NGAY
    if H or K:
        den = max(r["d"] for r in H + K)
        trong = lambda ds: [r for r in ds if r["d"][:7] == den[:7]]
        H, K = [dict(r) for r in trong(H)], [dict(r) for r in trong(K)]
        so_doan = set()
        for r in H:
            r["g"] = nganh(r["ng"]) if r.get("ng") else ng_sku.get(r["c"])
            if not r["g"] or r["g"] == KHONG_RO:
                r["g"] = doan(r["n"])
                so_doan.add(r["c"])
        dt_lk = defaultdict(float)
        dt_nay = defaultdict(float)
        for r in R:
            if r["d"][:7] == den[:7] and r["d"] <= den:
                dt_lk[r["g"]] += r["v"]
                if r["d"] == den:
                    dt_nay[r["g"]] += r["v"]
        ngs = [g for g in FRESH + FMCG if g in {r["g"] for r in H + K}]
        ngs += sorted({r["g"] for r in H + K} - set(ngs))
        cg = lambda ds, g, d=None: sum(r["v"] for r in ds if r["g"] == g and (d is None or r["d"] == d))

        def top(ds, nhieu=300):
            m = {}
            for r in ds:
                x = m.setdefault(r["c"], dict(c=r["c"], n=r["n"], g=r["g"], v=0, nay=0, q=0, lan=0))
                x["v"] += r["v"]
                x["q"] += r["q"]
                x["lan"] += 1
                x["nay"] += r["v"] if r["d"] == den else 0
            return sorted((x for x in m.values() if x["v"] or x["nay"]), key=lambda x: -abs(x["v"]))[:nhieu]
        ra["hm"] = dict(den=den, den_h=max((r["d"] for r in H), default=None), den_k=max((r["d"] for r in K), default=None),
                        den_r=max((r["d"] for r in R if r["d"] <= den), default=None), doan=len(so_doan),
                        dt=sum(dt_lk.values()), dt_nay=sum(dt_nay.values()),
                        ds=[dict(g=g, dt=dt_lk[g], h=cg(H, g), m=cg(K, g), h_nay=cg(H, g, den), m_nay=cg(K, g, den)) for g in ngs],
                        huy=top(H), mmkk=top(K))
    if kho.get("P"):
        ra["fm"] = quy_fmcg(kho["P"], [r for r in R if r["d"] <= han], [r for r in cua["K"] if r["d"] <= han])
        if not ra["fm"]:
            del ra["fm"]
    return ra


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("thu_muc")
    p.add_argument("--manifest")
    p.add_argument("--st", default="31325")
    p.add_argument("--ra", default="data.json")
    p.add_argument("--bay-gio")
    a = p.parse_args()
    bg = datetime.fromisoformat(a.bay_gio).replace(tzinfo=VN) if a.bay_gio else datetime.now(VN)
    mf = json.loads(Path(a.manifest).read_text("utf-8")) if a.manifest else {}
    kho, luot, ten, nguon, loi = nap(a.thu_muc, mf)
    if not any(kho.values()):
        sys.exit("LỖI: chưa có dữ liệu nào đọc được. " + "; ".join(loi))
    tep = sorted(f.stem for f in Path(a.thu_muc).iterdir() if f.suffix.lower() in (".xlsx", ".xlsm", ".parquet", ".json"))
    goi = json.dumps(goi_kho(kho, luot, ten, nguon, loi, tep, a.st), ensure_ascii=False, separators=(",", ":"))
    Path(a.ra).with_name("kho.json").write_text(goi, "utf-8")
    ra = tong_hop(kho, luot, ten, a.st, bg, nguon)
    ra.update(nguon=nguon[::-1][:20], loi=loi, tep=tep)
    Path(a.ra).write_text(json.dumps(ra, ensure_ascii=False, separators=(",", ":")), "utf-8")
    rt = ra.get("rt")
    print(f"Đã ghi {a.ra}. Số mới nhất: " + (f"{rt['ngay']}, doanh thu {rt['nay']['dt']:,.0f} đ" if rt else "chưa có doanh thu"))
    print("Tab có số:", ", ".join(n for n, k in (("1", "rt"), ("2", "ng"), ("3", "sku"), ("4", "hm"), ("5", "fm")) if k in ra))
    for x in loi:
        print("LƯU Ý:", x)


if __name__ == "__main__":
    main()
