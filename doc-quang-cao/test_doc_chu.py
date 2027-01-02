import unittest

from doc_chu import doc_so, doi


class DocChu(unittest.TestCase):
    def test_so(self):
        for n, chu in {
            5: "năm", 10: "mười", 15: "mười lăm", 21: "hai mươi mốt", 101: "một trăm lẻ một",
            110: "một trăm mười", 1005: "một ngàn không trăm lẻ năm", 9500: "chín ngàn năm trăm",
            55000: "năm mươi lăm ngàn", 559000: "năm trăm năm mươi chín ngàn",
            1000000: "một triệu", 1250000: "một triệu hai trăm năm mươi ngàn",
            2027: "hai ngàn không trăm hai mươi bảy",
        }.items():
            self.assertEqual(doc_so(n), chu)

    def test_loi(self):
        for vao, ra in {
            "55.000đ/kg": "năm mươi lăm ngàn đồng một ký",
            "9.500đ/trái": "chín ngàn năm trăm đồng một trái",
            "giá 99k.": "giá chín mươi chín ngàn đồng.",
            "55000đ": "năm mươi lăm ngàn đồng",
            "giảm 30%": "giảm ba mươi phần trăm",
            "hộp 220g": "hộp hai trăm hai mươi gam",
            "chai 1,5L": "chai một phẩy năm lít",
            "đến 05/01/2027": "đến mùng năm tháng một năm hai ngàn không trăm hai mươi bảy",
            "hết ngày 15/4": "hết ngày mười lăm tháng tư",
            "từ 7h đến 21h30": "từ bảy giờ đến hai mươi mốt giờ ba mươi",
            "từ 08:00": "từ tám giờ",
            "mua 2 tặng 1, 101 Phạm Văn Chiêu": "mua hai tặng một, một trăm lẻ một Phạm Văn Chiêu",
            "gọi 0901 234 567": "gọi không chín không một hai ba bốn năm sáu bảy",
            "5-10 phút": "năm đến mười phút",
            "còn 30.000đ, mua ngay.": "còn ba mươi ngàn đồng, mua ngay.",
        }.items():
            self.assertEqual(doi(vao), ra)

    def test_khong_doan(self):
        self.assertIn("3M", doi("keo 3M"))
        self.assertIn("45/13", doi("45/13"))


if __name__ == "__main__":
    unittest.main()
