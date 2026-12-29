"""tinh.js (chạy trong trang) phải ra đúng kết quả của tong_hop.py."""
import json
import shutil
import subprocess
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

import openpyxl

import tong_hop as T

O = Path(__file__).parent
CHAY = """
const fs=require('fs'),vm=require('vm'),[,,thu,tep,...gio]=process.argv;
for(const f of ['xlsx.mini.min.js','tinh.js'])vm.runInThisContext(fs.readFileSync(thu+'/'+f,'utf8'));const X=globalThis.XLSX;
const o=Tinh.moKho(JSON.parse(fs.readFileSync(tep+'/kho.json')));
for(const [f,luc,ten] of JSON.parse(fs.readFileSync(tep+'/moi.json')))Tinh.napExcel(X,o,fs.readFileSync(f),luc,ten);
console.log(JSON.stringify(gio.map(g=>Tinh.tongHop(o,g))));
"""


def khac(a, b, p=""):
    if isinstance(a, dict) and isinstance(b, dict):
        return [x for k in a.keys() | b.keys() for x in khac(a.get(k), b.get(k), f"{p}.{k}")]
    if isinstance(a, list) and isinstance(b, list):
        return [f"{p}: dài {len(a)} và {len(b)}"] if len(a) != len(b) else [y for i, (x, z) in enumerate(zip(a, b)) for y in khac(x, z, f"{p}[{i}]")]
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool):
        return [] if abs(a - b) < 1e-3 else [f"{p}: {a} và {b}"]
    return [] if a == b else [f"{p}: {a!r} và {b!r}"]


def so_sanh(thu_muc, mf, moi, cac_gio):
    """Python đọc hết một lần; JS nhận kho đã gói từ các file cũ rồi cộng thêm `moi`."""
    with tempfile.TemporaryDirectory() as t:
        t, cu = Path(t), Path(t) / "cu"
        cu.mkdir()
        for f in Path(thu_muc).iterdir():
            if f.name not in moi:
                shutil.copy(f, cu)
        (t / "kho.json").write_text(json.dumps(T.goi_kho(*T.nap(cu, mf), [], "31325")), "utf-8")
        (t / "moi.json").write_text(json.dumps([[str(Path(thu_muc) / n), mf[n]["luc"], mf[n]["ten"]] for n in sorted(moi, key=lambda n: mf[n]["luc"])]), "utf-8")
        (t / "chay.cjs").write_text(CHAY, "utf-8")
        js = json.loads(subprocess.run(["node", t / "chay.cjs", str(O / "trang"), str(t), *cac_gio], capture_output=True, text=True, check=True).stdout)
    ra = []
    for g, j in zip(cac_gio, js):
        kho, luot, ten, nguon, loi = T.nap(thu_muc, mf)
        p = json.loads(json.dumps(T.tong_hop(kho, luot, ten, "31325", datetime.fromisoformat(g), nguon)))
        p.update(nguon=nguon[::-1][:20], loi=loi, tep=[])
        ra += [f"{g} {x}" for x in khac(p, j)]
    return ra


ST = "BHX_HCM_AHT - 101 Mẫu"
CS = {"chinh_sach": {"he_so_mat": .9, "de": [{"ten": "MP", "ty_le": .01, "nganh": ["Chăm sóc cá nhân"]}, {"ten": "XX", "ty_le": .02, "nhom": ["Xúc xích"]}],
                     "it": {"ten": "Còn lại", "ty_le": .003}}}


class SoVoiPython(unittest.TestCase):
    def test_giong_nhau(self):
        n = lambda d: datetime(2026, 12, d)
        s = ["Ngày", "Mã siêu thị", "Tên siêu thị", "Doanh thu offline", "Doanh thu Online", "Tổng số bill", "Tổng số bill online"]
        c = ["Ngày xuất", "Mã siêu thị", "Tên siêu thị", "Mã sản phẩm", "Tên sản phẩm", "Ngành hàng", "Nhóm hàng", "Số lượng", "Thành tiền phải thu khách hàng (chưa VAT)", "Tổng giá vốn"]
        k = ["Mã siêu thị", "Tên siêu thị", "Ngành hàng", "Nhóm hàng", "Mã sản phẩm", "Tên sản phẩm", "SL chênh lệch", "Số tiền chênh lệch", "Trạng thái", "Ngày áp dụng"]
        tep = {
            "s1": [s, [n(27), 31325, ST, "1,234,567", 100, 9, 1], [n(27), 7, "BHX_HCM_X - Khác", 5e6, 0, 50, 0], ["Tổng", None, None, 1, 1, 1, 1]],
            "s2": [["Báo cáo"], s, [n(28), 31325, ST, 1000.5, "-", 4, 1], [n(28), 7, "BHX_HCM_X - Khác", 9e6, 0, 50, 0]],
            "s3": [s, ["28/12/2026", 31325, ST, 5000, 700, 14, 1]],
            "r": [["Ngày xuất", "Mã siêu thị", "Ngành hàng BHX", "Nhóm hàng", "Doanh thu"]]
                 + [[datetime(2026, m, d), "31325 - " + ST, g, h, v * d] for m in (11, 12) for d in (1, 27, 28)
                    for g, h, v in (("Chăm sóc cá nhân", "12 - Dầu gội", 9), ("Thực phẩm - Gia vị các loại", "Xúc xích", 7), ("Thịt", "Heo", 5), ("Hàng lạ", None, 3))],
            "c1": [c, [n(28), 31325, ST, "11", "GỘI", None, "Dầu gội", 1, 50, 40]],
            "c2": [c, [n(28), 31325, ST, "11", "GỘI", None, "Dầu gội", 3, 150, 120], [n(28), 31325, ST, "12", "LẠ", "999 - Mới", None, .5, 70, None]],
            # tháng trước bán nhiều hơn; ngày 27 chỉ có ở tháng 12 nên không đem so
            "c3": [c, *([n(1).replace(month=m), 31325, ST, "21", "BA RỌI", "Thịt gia cầm gia súc các loại", "Heo", q, q * 10, None] for m, q in ((11, 9), (12, 2))),
                   [n(1).replace(month=11), 31325, ST, "22", "NẠC", "Thịt gia cầm gia súc các loại", "Heo", 1, 5, None], [n(27), 31325, ST, "21", "BA RỌI", "Thịt gia cầm gia súc các loại", "Heo", 1, 7, None]],
            "r2": [["Ngày xuất", "Mã siêu thị", "Ngành hàng BHX", "Nhóm hàng", "Doanh thu"], [n(1), "31325 - " + ST, "Thịt", "Heo", 2], [n(1), "31325 - " + ST, "Hàng lạ", "", 9]],
            "h": [["Mã siêu thị", "Siêu thị", "Mã sản phẩm", "Tên sản phẩm", "SL Hủy", "Thành tiền", "Ngày hủy"],
                  [31325, ST, 77, "CÁ LÓC", .2, 900, "28/12/2026 21:00"], [31325, ST, "11", "GỘI", 1, 50, "27/12/2026 21:00"], [31325, ST, "78", "???", 1, 5, "01/12/2026"]],
            "k": [k, [31325, ST, "Mỹ phẩm các loại", "Dầu gội", "11   ", "GỘI", 1, 4000, "Đã duyệt", n(28)], [31325, ST, "Thực phẩm - Gia vị các loại", "Xúc xích", "13", "XX", -1, -20, "Đã duyệt", n(27)],
                  [31325, ST, "Thịt gia cầm gia súc các loại", "Heo", "14", "HEO", 1, 30, "Từ chối", n(28)], [31325, ST, "Rau củ các loại", "Rau", "15", "RAU", 1, 33, "Đã duyệt", n(28)]],
            "f": [["Tháng", "Mã siêu thị", "Ngành hàng", "DT FRESH tính giá vốn", "Giá vốn cơ bản lũy kế đến ngày hôm qua", "LN lũy kế"], [202612, 31325, "Thịt", 100, 90, 10]],
            "la": [["Cột", "Lạ"], [1, 2]],
            "trong": [],
            "loi": [["Mã siêu thị", "SL Hủy", "Ngày hủy"], [31325, 1, "28/12/2026"]],
        }
        with tempfile.TemporaryDirectory() as t:
            mf = {}
            for i, (ten, dong) in enumerate(tep.items()):
                wb = openpyxl.Workbook()
                for r in dong:
                    wb.active.append(r)
                wb.save(f"{t}/{ten}.xlsx")
                mf[ten + ".xlsx"] = {"luc": f"2026-12-28T{3 + i:02}:30:00.000Z", "ten": ten}
            (Path(t) / "cs.json").write_text(json.dumps(CS), "utf-8")
            gio = ["2026-12-28T09:00:00+07:00", "2026-12-28T20:05:00+07:00", "2026-12-28T22:05:00+07:00", "2026-12-29T10:00:00+07:00"]
            for moi in ({f for f in mf}, set(list(mf)[5:]), set()):
                with self.subTest(so_file_moi=len(moi)):
                    self.assertEqual(so_sanh(t, mf, moi, gio), [])


if __name__ == "__main__":
    unittest.main()
