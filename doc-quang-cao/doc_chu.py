"""Đổi lời quảng cáo sang chữ để máy đọc đúng giá, ngày, đơn vị.

    python3 doc-quang-cao/doc_chu.py loi.txt          # in ra lời đã đổi
    echo "Dừa xiêm 9.500đ/trái" | python3 doc-quang-cao/doc_chu.py -

Số chưa biết cách đọc thì giữ nguyên và báo ở stderr, mã thoát 2.
"""
import re
import sys

CHU_SO = "không một hai ba bốn năm sáu bảy tám chín".split()
DON_VI = {"kg": "ký", "g": "gam", "gr": "gam", "ml": "mi li lít", "l": "lít", "lít": "lít"}


def _ba_so(n, du_tram):
    tram, chuc, le = n // 100, n // 10 % 10, n % 10
    ra = []
    if tram or du_tram:
        ra.append(CHU_SO[tram] + " trăm")
    if chuc == 0:
        if le:
            ra.append(("lẻ " if ra else "") + CHU_SO[le])
    else:
        ra.append("mười" if chuc == 1 else CHU_SO[chuc] + " mươi")
        if le:
            ra.append("lăm" if le == 5 else "mốt" if le == 1 and chuc > 1 else CHU_SO[le])
    return " ".join(ra)


def doc_so(n):
    """55000 -> 'năm mươi lăm ngàn'. Dùng cho số dưới 1.000 tỷ."""
    if n == 0:
        return "không"
    ra = []
    for bac, ten in ((10**9, "tỷ"), (10**6, "triệu"), (10**3, "ngàn"), (1, "")):
        phan = n // bac
        n %= bac
        if phan:
            ra.append((_ba_so(phan, bool(ra)) + " " + ten).strip())
    return " ".join(ra)


def _so(s):
    """'55.000' -> 55000; '1,5' -> 'một phẩy năm'."""
    if "," in s:
        nguyen, le = s.split(",")
        return doc_so(int(nguyen.replace(".", ""))) + " phẩy " + " ".join(CHU_SO[int(c)] for c in le)
    return doc_so(int(s.replace(".", "")))


def _ngay(d, m, y=None):
    d, m = int(d), int(m)
    if not (1 <= d <= 31 and 1 <= m <= 12):
        return None
    chu = ("mùng " if d <= 10 else "") + doc_so(d) + " tháng " + ("tư" if m == 4 else doc_so(m))
    return chu + (" năm " + doc_so(int(y)) if y else "")


SO = r"(?<![\w.,/])(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)"


def doi(loi):
    def ngay(m):
        return _ngay(*m.groups()) or m.group(0)

    loi = re.sub(r"(?<![\d./])(\d{1,2})/(\d{1,2})(?:/(\d{4}))?(?![\d/])", ngay, loi)
    loi = re.sub(r"(?<![\d:])(\d{1,2})(?:h|:|g(?=\d))(\d{2})?(?![\w:])",
                 lambda m: doc_so(int(m[1])) + " giờ" + (" " + doc_so(int(m[2])) if m[2] and int(m[2]) else ""), loi)
    # Khoảng số: 5-10, 5–10
    loi = re.sub(r"(?<=\d)\s*[-–]\s*(?=\d)", " đến ", loi)
    loi = re.sub(SO + r"\s*(?:đồng|vnđ|vnd|đ|₫)(?!\w)", lambda m: _so(m[1]) + " đồng", loi, flags=re.I)
    loi = re.sub(SO + r"\s*k(?!\w)", lambda m: _so(m[1]) + " ngàn đồng", loi, flags=re.I)
    loi = re.sub(SO + r"\s*%", lambda m: _so(m[1]) + " phần trăm", loi)
    loi = re.sub(SO + r"\s*(kg|gr|g|ml|lít|l)(?!\w)", lambda m: _so(m[1]) + " " + DON_VI[m[2].lower()], loi, flags=re.I)
    loi = re.sub(r"\s*/\s*(kg|gr|g|ml|l)(?!\w)", lambda m: " một " + DON_VI[m[1].lower()], loi, flags=re.I)
    loi = re.sub(r"(?<=[^\W\d])\s*/\s*(?=[^\W\d])", " một ", loi)
    # Số 0 đứng đầu là số điện thoại hoặc mã: đọc từng chữ số
    loi = re.sub(r"(?<![\w.,/])0[\d. ]{7,}\d(?!\w)", lambda m: " ".join(CHU_SO[int(c)] for c in m[0] if c.isdigit()), loi)
    loi = re.sub(SO + r"(?![\w/%]|[.,]\d)", lambda m: _so(m[1]), loi)
    return loi


def main():
    if len(sys.argv) != 2:
        sys.exit("Cách dùng: python3 doc_chu.py <loi.txt hoặc ->")
    loi = sys.stdin.read() if sys.argv[1] == "-" else open(sys.argv[1], encoding="utf-8").read()
    ra = doi(loi)
    print(ra.strip())
    con = re.findall(r"\S*\d\S*", ra)
    if con:
        print("Chưa biết đọc, hãy tự viết thành chữ: " + ", ".join(con), file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
