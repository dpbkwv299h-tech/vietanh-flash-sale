"""Chạy: python3 -m unittest discover bao-cao-doanh-thu"""
import tempfile
import unittest
from datetime import date
from pathlib import Path

from openpyxl import Workbook

import tinh_doanh_thu as t

DAU = ["Ngày", "Mã siêu thị", "Tên siêu thị", "Doanh thu offline", "Doanh thu Online",
       "Doanh thu offline (đã VAT)", "Tổng số bill", "Tổng số bill online"]


class Test(unittest.TestCase):
    def file(self, dong, dau=DAU):
        wb = Workbook()
        wb.active.append(["Báo cáo doanh thu"])
        wb.active.append(dau)
        for d in dong:
            wb.active.append(d)
        tam = tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False)
        tam.close()
        self.addCleanup(Path(tam.name).unlink)
        wb.save(tam.name)
        return tam.name

    def dong(self, ngay, ten, off, on, bill, bill_on):
        return [ngay, 1, f"BHX_HCM_AHT - {ten}", off, on, 9e9, bill, bill_on]

    def test_cong_offline_online_bo_vat_va_dong_tong(self):
        f = self.file([self.dong("03/11/2026", "A", 40e6, 10e6, 400, 100),
                       [None, None, "Tổng", 40e6, 10e6, 9e9, 400, 100]])
        self.assertEqual(t.gop([f]), {(date(2026, 11, 3), "A"): [50e6, 500]})

    def test_trung_ngay_giu_ban_nhieu_bill_bat_ke_thu_tu(self):
        cu = self.file([self.dong("03/11/2026", "A", 10e6, 0, 100, 0)])
        moi = self.file([self.dong("03/11/2026", "A", 30e6, 0, 300, 0)])
        for fs in ([cu, moi], [moi, cu]):
            self.assertEqual(list(t.gop(fs).values()), [[30e6, 300]])

    def test_so_dang_chu(self):
        self.assertEqual(t.doc_so("1,234,567", ""), 1234567)
        self.assertEqual(t.doc_so("1.234.567", ""), 1234567)
        self.assertEqual(t.doc_so("1234.5", ""), 1234.5)
        with self.assertRaises(t.LoiDuLieu):
            t.doc_so("abc", "")

    def test_thieu_cot_bao_loi(self):
        with self.assertRaisesRegex(t.LoiDuLieu, "thiếu cột"):
            t.gop([self.file([], ["Ngày", "Tên siêu thị"])])

    def test_nguyen_nhan_va_muc_tieu(self):
        n, q = date(2026, 11, 3), date(2026, 11, 2)
        k = t.tinh({(q, "A"): [50e6, 500], (n, "A"): [30e6, 300],
                    (q, "B"): [50e6, 500], (n, "B"): [30e6, 500],
                    (q, "C"): [50e6, 500], (n, "C"): [55e6, 550]}, muc_tieu={"a": 40, "Z": 1})
        s = {x["ten"]: x for x in k["sieu_thi"]}
        self.assertEqual((s["A"]["nguyen_nhan"], s["B"]["nguyen_nhan"]), ("bill", "gtb"))
        self.assertEqual(s["C"]["ly_do"], [])
        self.assertEqual(s["A"]["dat"], 0.75)
        self.assertEqual(k["muc_tieu_khong_khop"], ["Z"])

    def test_tam_tinh_so_voi_muc_chung(self):
        n, q = date(2026, 11, 3), date(2026, 11, 2)
        d = {(q, x): [100e6, 1000] for x in "ABC"}
        d |= {(n, "A"): [50e6, 500], (n, "B"): [50e6, 500], (n, "C"): [20e6, 200]}
        self.assertEqual([s["ten"] for s in t.tinh(d, tam_tinh=True)["sieu_thi"] if s["ly_do"]], ["C"])

    def test_shop_moi_khong_lam_lech_va_moc_tuan_truoc(self):
        n = date(2026, 11, 3)
        k = t.tinh({(date(2026, 10, 27), "A"): [50e6, 500], (n, "A"): [50e6, 500], (n, "Moi"): [90e6, 900]})
        self.assertEqual(k["tong"]["tuan_truoc"]["dt"], 1)
        self.assertEqual(k["moc"], "cùng thứ tuần trước")
        self.assertIn("chưa có số liệu", t.viet(k))

    def test_mot_ngay_khong_moc_va_bill_0(self):
        k = t.tinh({(date(2026, 11, 3), "A"): [0, 0]})
        self.assertIn("Chưa đánh giá được", t.viet(k))


if __name__ == "__main__":
    unittest.main()
