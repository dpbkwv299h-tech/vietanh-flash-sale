"""Chạy: python3 -m unittest discover bao-cao-doanh-thu"""
import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

from openpyxl import Workbook

import tong_hop as t

ST = "BHX_HCM_AHT - 101 Mẫu"
COT_ST = ["Ngày", "Mã siêu thị", "Tên siêu thị", "Doanh thu offline", "Doanh thu Online", "Tổng số bill", "Tổng số bill online"]
COT_CT = ["Mã siêu thị", "Ngày xuất", "Ngành hàng", "Nhóm hàng", "Mã sản phẩm", "Tên sản phẩm", "Số lượng",
          "Thành tiền phải thu khách hàng (chưa VAT)", "Tổng giá vốn"]
MI = ["Thực phẩm - Gia vị", "3047 - Mì ăn liền", "893", "MÌ A"]
FILES = {
    "st1.xlsx": ("2026-12-28T10:00", COT_ST,
                 [["28/12/2026", 31325, ST, 9e6, 1e6, 100, 5], ["27/12/2026", 31325, ST, 40e6, 0, 400, 0],
                  ["28/12/2026", 1, "BHX_HCM_AHD - Khác", 20e6, 0, 200, 0]]),
    "st2.xlsx": ("2026-12-28T12:00", COT_ST, [["28/12/2026", 31325, ST, 15e6, 1e6, 150, 9]]),
    "ng.xlsx": ("2026-12-28T12:00", ["Mã siêu thị", "Ngày xuất", "Ngành hàng BHX", "Nhóm hàng", "Doanh thu"],
                [["31325 - " + ST, d, g, nh, v]
                 for d, x in (("01/11/2026", 1), ("02/11/2026", 1), ("01/12/2026", 2), ("28/12/2026", 1))
                 for g, nh, v in (("9 - Thực phẩm - Gia vị các loại", "3047 - Mì ăn liền", 5e6 * x),
                                  ("1 - Thịt", "7 - Thịt Heo", 10e6), ("3 - Chăm sóc nhà cửa", "4 - Nước giặt", 1e6))]),
    "ct1.xlsx": ("2026-12-28T10:00", COT_CT, [[31325, "28/12/2026", *MI, 10, 50000, 40000]]),
    "ct2.xlsx": ("2026-12-28T12:00", COT_CT,
                 [[31325, "28/12/2026", *MI, 14, 70000, 56000],
                  [31325, "28/12/2026", "Hóa phẩm", "4 - Nước giặt", "894", "GIẶT <b>", 1, 90000, 95000]]),
    "huy.xlsx": ("2026-12-28T20:00", ["Mã siêu thị", "Siêu thị", "Mã sản phẩm", "Tên sản phẩm", "ĐVT", "SL hủy", "Thành tiền", "Ngày hủy"],
                 [[31325, ST, "1", "BA RỌI HEO", "Kg", 1, 100000, "27/12/2026"], [31325, ST, "2", "CÁ LÓC", "Kg", 1, 30000, "28/12/2026"]]),
    "kk.xlsx": ("2026-12-28T20:00", ["Mã siêu thị", "Tên siêu thị", "Ngành hàng", "Nhóm hàng", "Mã sản phẩm", "Tên sản phẩm",
                                     "SL kiểm đếm", "SL chênh lệch", "Số tiền chênh lệch", "Trạng thái", "Ngày áp dụng"],
                [[31325, ST, "Thịt gia cầm gia súc các loại", "Thịt heo", "1", "BA RỌI HEO", 1, -1, -20000, "Đã duyệt", "27/12/2026"],
                 [31325, ST, "Thực phẩm - Gia vị", "Mì ăn liền", "893", "MÌ A", 1, 10, 800000, "Đã duyệt", "27/12/2026"],
                 [31325, ST, "Hóa phẩm", "Nước giặt", "894", "GIẶT", 1, 1, 50000, "Đã duyệt", "28/12/2026"],
                 [31325, ST, "Hóa phẩm", "Nước giặt", "894", "GIẶT", 1, 1, 9e9, "Từ chối", "28/12/2026"]]),
    "fresh.xlsx": ("2026-12-28T09:00", ["Tháng", "Mã siêu thị", "Tên siêu thị", "Mã ngành hàng", "Tên ngành hàng", "DT FRESH",
                                        "Giá vốn cơ bản lũy kế đến ngày", "LN lũy kế"],
                   [[202612, 31325, ST, 1236, "Thịt gia cầm gia súc các loại", 100e6, 90e6, 10e6]]),
}

CS = json.dumps({"chinh_sach": {"he_so_mat": 0.5, "de": [{"ten": "Gia vị", "ty_le": 0.01, "nganh": [t.FMCG[0]]}],
                                "it": {"ten": "Còn lại", "ty_le": 0.02}}}).encode()


def dung(thu_muc, bo=()):
    mf = {}
    for ten, (luc, dau, dong) in FILES.items():
        if ten in bo:
            continue
        wb = Workbook()
        wb.active.append(["Báo cáo"])
        wb.active.append(dau)
        for d in dong:
            wb.active.append(d)
        wb.save(Path(thu_muc) / ten)
        mf[ten] = luc
    return mf


class Test(unittest.TestCase):
    def chay(self, gio=20, bo=(), them=None):
        with tempfile.TemporaryDirectory() as d:
            mf = dung(d, bo)
            for ten, nd in (them or {}).items():
                (Path(d) / ten).write_bytes(nd)
            kho, luot, ten, nguon, loi = t.nap(d, mf)
        return t.tong_hop(kho, luot, ten, "31325", datetime(2026, 12, 28, gio, tzinfo=t.VN), nguon), loi

    def test_realtime_file_moi_nhat_va_dien_bien(self):
        r = self.chay()[0]["rt"]
        self.assertEqual((r["nay"]["dt"], r["nay"]["b"], r["qua"]["dt"]), (16e6, 150, 40e6))
        self.assertEqual([m["dt"] for m in r["moc"]], [10e6, 16e6])
        self.assertEqual([x["s"] for x in r["kv"]], ["1", "31325"])  # file sau không có shop 1 thì vẫn giữ

    def test_nganh_chi_so_ngay_co_o_ca_hai_thang(self):
        r = self.chay()[0]["ng"]
        x = next(x for x in r["ds"] if x["g"].startswith("Thực phẩm - Gia"))
        self.assertEqual((x["nay"], x["nay_so"], x["truoc_so"], x["truoc"], x["du_kien"]), (15e6, 10e6, 5e6, 10e6, 10e6 * 31))
        self.assertEqual((r["so_ngay_so"], len(r["thieu"]), r["du_truoc"]), (1, 26, False))

    def test_sku_moi_ban_va_gia_von(self):
        r = self.chay()[0]
        x = {s["c"]: s for s in r["sku"]["ds"]}
        self.assertEqual((x["893"]["v"], x["893"]["moi"], x["893"]["gv"], x["893"]["g"]), (70000, 20000, 56000, t.FMCG[0]))
        self.assertEqual((x["894"]["moi"], x["894"]["g"]), (90000, "Chăm sóc nhà cửa"))
        self.assertEqual(r["fresh"]["ds"][0]["gv"], 90e6)

    def test_huy_mmkk_hom_nay_chi_co_cuoi_ngay(self):
        r = self.chay(20)[0]["hm"]
        x = {d["g"]: d for d in r["ds"]}
        self.assertEqual((r["den"], x["Thịt"]["h"], x["Thịt"]["m"], x["Cá (Hải sản)"]["h_nay"]), ("2026-12-28", 100000, -20000, 30000))
        self.assertEqual(x["Chăm sóc nhà cửa"]["m"], 50000)  # phiếu bị từ chối không tính
        r = self.chay(14)[0]
        self.assertEqual((r["hm"]["den"], r["cuoi_ngay"]), ("2026-12-27", False))
        self.assertNotIn("Cá (Hải sản)", {d["g"] for d in r["hm"]["ds"]})

    def test_quy_trach_nhiem_fmcg(self):
        r = self.chay(them={"cs.json": CS})[0]["fm"]
        de, it = r["hai"]
        # tỷ lệ giả định: gia vị là nhóm dễ mất 1%, còn lại 2%, mất mát tính 50% giá bán
        self.assertEqual((de["dt"], de["quy"], de["mat"], de["con"]), (15e6, 150000, 400000, -250000))
        self.assertEqual((it["dt"], it["quy"], it["mat"], it["con"]), (2e6, 40000, 25000, 15000))
        self.assertEqual(r["trach_nhiem"], 250000)  # phần dư 15.000 của nhóm kia không bù
        self.assertEqual((de["mat_nay"], it["mat_nay"], it["quy_nay"]), (0, 25000, 20000))
        self.assertEqual([n["nh"] for n in de["ds"][0]["nhom"]], ["Mì ăn liền"])
        self.assertFalse(r["thieu_nhom"])

    def test_quy_fmcg_khi_chua_co_kiem_ke(self):
        r = self.chay(bo=("kk.xlsx",), them={"cs.json": CS})[0]["fm"]
        self.assertEqual((r["co_kk"], r["hai"][0]["con"], r["trach_nhiem"]), (False, 150000, 0))

    def test_quy_fmcg_xep_theo_nhom_va_hang_du(self):
        cs = {"he_so_mat": 1, "de": [{"ten": "X", "ty_le": .1, "nhom": ["Xúc xích"]}], "it": {"ten": "C", "ty_le": .1}}
        R = [dict(d="2026-12-01", g=t.FMCG[0], nh=n, v=100) for n in ("Xúc xích", "Mì")]
        K = [dict(d="2026-12-01", g=t.FMCG[0], nh="Xúc xích", c="1", n="a", q=-1, v=-50)]
        r = t.quy_fmcg(cs, R, K)
        self.assertEqual([h["dt"] for h in r["hai"]], [100, 100])
        self.assertEqual(r["hai"][0]["con"], 10)

    def test_thieu_file_chinh_sach_thi_khong_co_tab(self):
        self.assertNotIn("fm", self.chay()[0])

    def test_file_hong_khong_lam_mat_bao_cao(self):
        r, loi = self.chay(them={"hong.xlsx": b"abc"})
        self.assertIn("rt", r)
        self.assertTrue(any(x.startswith("hong.xlsx") for x in loi))

    def test_thieu_file_thi_thieu_tab(self):
        r = self.chay(bo=("ct1.xlsx", "ct2.xlsx", "kk.xlsx"))[0]
        self.assertNotIn("sku", r)
        self.assertNotIn("fm", r)

    def test_file_moi_thay_lich_su(self):
        ls = {"S": [{"s": "31325", "d": "2026-12-28", "dt": 1, "b": 1}, {"s": "31325", "d": "2026-12-21", "dt": 7, "b": 1}]}
        r = self.chay(them={"ls.json": json.dumps(ls).encode()})[0]["rt"]
        self.assertEqual((r["nay"]["dt"], r["tuan"]["dt"]), (16e6, 7))

    def test_ngay_do_dang_chi_so_sau_gio_dong_cua(self):
        lay = lambda gio: next(x for x in self.chay(gio)[0]["ng"]["ds"] if x["g"] == "Thịt")["du_kien"]
        self.assertEqual((lay(14), lay(22)), (310e6, 310e6))
        # file đưa lên lúc 12h: đến 22h ngày đó vẫn chưa trọn
        for gio in (14, 22):
            ra = self.chay(gio)[0]
            self.assertEqual((ra["ng"]["do_dang"], ra["ng"]["gio"], ra["rt"]["do_dang"], ra["rt"]["gio"]), (True, "12:00", True, "12:00"))
        hoi = lambda luc: t.do_dang([dict(loai=t.LOAI["R"], luc=luc, den="2026-12-28")], "R", "2026-12-28", datetime(2026, 12, 29, 9, tzinfo=t.VN))
        self.assertEqual(hoi("2026-12-28T20:27+07:00"), (True, "20:27"))
        self.assertEqual([hoi(x)[0] for x in ("2026-12-28T22:10+07:00", "2026-12-29T08:00+07:00")], [False, False])

    def test_giai_trinh_nganh_am(self):
        C = [dict(d=d, g="Thịt", c=c, n=c, nh="", v=v, q=1, **k) for d, c, v, k in (
            ("2026-11-01", "A", 50, {}), ("2026-11-01", "B", 9, {}), ("2026-12-01", "A", 20, {}), ("2026-12-01", "C", 5, {}),
            ("2026-11-02", "A", 99, {}), ("2026-12-02", "A", 1, {"dd": 1}))]  # ngày 2 còn đang bán: không so
        a, b = ([dict(d=f"2026-{m}-{d}", g=g, v=v) for d, g, v in ds] for m, ds in (
            (12, [("01", "Thịt", 25), ("08", "Thịt", 70), ("01", "Trứng", 9)]), (11, [("01", "Thịt", 59), ("08", "Thịt", 60), ("01", "Trứng", 8)])))
        ng = dict(ds=[dict(g="Thịt", nay_so=95, truoc_so=119), dict(g="Trứng", nay_so=9, truoc_so=8)])
        r = t.giai_trinh(ng, a, b, {"01", "08"}, C, {"2026-12-01": {"b": 3}, "2026-11-01": {"b": 4}})
        self.assertEqual((r["bill"], [x["g"] for x in r["ds"]]), ({"nay": 3, "truoc": 4}, ["Thịt"]))
        x = r["ds"][0]
        self.assertEqual((x["giam"], [y["nay"] - y["truoc"] for y in x["tuan"]], x["sku_ngay"]), (1, [-34, 10], ["01"]))
        self.assertEqual([(y["c"], y["nay"], y["truoc"]) for y in x["sku"]], [("A", 20, 50), ("B", 0, 9)])
        self.assertEqual((x["so_am"], x["tong_am"]), (2, -39))

    def test_kiem_ke_xuat_rieng_tung_nganh(self):
        with tempfile.TemporaryDirectory() as d:
            mf = dung(d, set(FILES) - {"kk.xlsx"})
            wb = Workbook()
            wb.active.append(FILES["kk.xlsx"][1])
            wb.active.append([31325, ST, "Hóa phẩm", "Nước giặt", "894", "GIẶT", 1, 1, 70000, "", "28/12/2026"])
            wb.save(Path(d) / "b.xlsx")
            mf["b.xlsx"] = {"luc": "2026-12-28T21:00", "ten": "Kiểm kê FMCG.xlsx"}
            kho, _, _, nguon, _ = t.nap(d, mf)
        self.assertEqual(sorted(r["v"] for r in kho["K"]), [-20000, 70000, 800000])
        self.assertIn("Kiểm kê FMCG.xlsx", [n["ten"] for n in nguon])

    def test_lich_su_trung_chi_tinh_mot_lan(self):
        ls = json.dumps({"R": [{"s": "31325", "d": "2026-12-05", "g": "Trứng", "v": 9}]}).encode()
        r = self.chay(them={"a.json": ls, "b.json": ls})[0]["ng"]
        self.assertEqual(next(x["nay"] for x in r["ds"] if x["g"] == "Trứng"), 9)

    def test_ten_nganh(self):
        for a, b in (("Thủy hải sản các loại", "Cá (Hải sản)"), ("Rau củ các loại", "Rau Củ Quả CL"),
                     ("12 - Bia các loại", "Bia Các Loại"), ("Bánh kẹo", t.FMCG[6]), ("Hóa phẩm", t.FMCG[3]), ("", t.KHONG_RO)):
            self.assertEqual(t.nganh(a), b)


if __name__ == "__main__":
    unittest.main()
