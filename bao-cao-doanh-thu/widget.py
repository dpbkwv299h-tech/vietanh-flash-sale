"""Rút data.json của trang báo cáo thành data.json nhỏ cho widget iPhone.

Dùng: python3 widget.py trang/data.json <thư mục widget>/data.json
Hai file này là số liệu kinh doanh: không đưa lên GitHub.
"""
import json
import sys
from datetime import datetime, timedelta, timezone


def rut(d, bay_gio=None):
    bay_gio = bay_gio or datetime.now(timezone.utc)
    rt = d.get("rt") or {}
    ngay = rt.get("ngay") or ""
    nay = rt.get("nay") or {}
    theo = {x["d"]: x for x in rt.get("ngay_ds") or []}
    if ngay and nay:
        theo[ngay] = nay
    gio = (rt["moc"][-1]["luc"] if rt.get("moc") else "") if ngay else ""
    # Giống trang báo cáo: file xuất trong ngày, trước 22h thì ngày đó còn đang bán
    dang = gio[:10] == ngay and gio[11:13] < "22" if gio else False
    cot, tuan = [], None
    if ngay:
        g = datetime.strptime(ngay, "%Y-%m-%d")
        for i in range(7, -1, -1):
            k = (g - timedelta(days=i)).strftime("%Y-%m-%d")
            if k in theo:
                cot.append({"d": k, "v": round(theo[k]["dt"])})
        tuan = theo.get((g - timedelta(days=7)).strftime("%Y-%m-%d"))
    ng = d.get("ng") or {}
    ds = ng.get("ds") or []
    tong = lambda k: round(sum(x.get(k) or 0 for x in ds))
    hai = {x["de"]: x for x in (d.get("fm") or {}).get("hai") or []}
    con = lambda de: round(hai[de]["con"]) if de in hai and hai[de].get("con") is not None else None
    return {
        "at": bay_gio.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "day": ngay,
        "time": gio[11:16] if dang else "",
        "rev": round(nay.get("dt") or 0),
        "bills": round(nay.get("b") or 0),
        "online": round(nay.get("on") or 0),
        "lastWeek": round(tuan["dt"]) if tuan else 0,
        "days": cot,
        "month": ng.get("thang") or 0,
        "monthRev": tong("nay"),
        "monthSame": tong("nay_so"),
        "prevSame": tong("truoc_so"),
        "forecast": tong("du_kien"),
        "easyLeft": con(True),
        "hardLeft": con(False),
        # ngày chưa có file ghi 0 để cột vẫn đúng chỗ
        "monthDays": [round(theo.get(f"{ngay[:8]}{i:02d}", {}).get("dt") or 0)
                      for i in range(1, int(ngay[8:10]) + 1)] if ngay else [],
    }


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8") as f:
        kq = rut(json.load(f))
    with open(sys.argv[2], "w", encoding="utf-8") as f:
        json.dump(kq, f, ensure_ascii=False)
    print(json.dumps(kq, ensure_ascii=False))
