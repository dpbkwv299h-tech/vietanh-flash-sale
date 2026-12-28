import unittest
from datetime import datetime, timezone

from widget import rut

LUC = datetime(2026, 1, 9, 5, 0, tzinfo=timezone.utc)


def mau(gio):
    ds = [{"d": f"2026-01-{i:02d}", "dt": i * 100, "b": i, "on": 0} for i in range(1, 9) if i != 5]
    return {"rt": {"ngay": "2026-01-09", "nay": {"d": "2026-01-09", "dt": 50, "b": 2, "on": 1},
                   "ngay_ds": ds, "moc": [{"luc": f"2026-01-09T{gio}+07:00"}]},
            "ng": {"thang": 1, "ds": [{"nay": 3, "nay_so": 2, "truoc_so": 4, "du_kien": 9}]},
            "fm": {"hai": [{"de": True, "con": 5}, {"de": False, "con": -7}]}}


class TestWidget(unittest.TestCase):
    def test_ngay_dang_ban(self):
        k = rut(mau("17:30"), LUC)
        self.assertEqual((k["time"], k["rev"], k["lastWeek"]), ("17:30", 50, 200))
        self.assertEqual(k["monthDays"], [100, 200, 300, 400, 0, 600, 700, 800, 50])
        self.assertEqual((k["easyLeft"], k["hardLeft"]), (5, -7))
        self.assertEqual(k["at"], "2026-01-09T05:00:00Z")

    def test_het_ngay_va_thieu_file(self):
        self.assertEqual(rut(mau("22:05"), LUC)["time"], "")
        k = rut({}, LUC)
        self.assertEqual((k["day"], k["days"], k["easyLeft"]), ("", [], None))


if __name__ == "__main__":
    unittest.main()
