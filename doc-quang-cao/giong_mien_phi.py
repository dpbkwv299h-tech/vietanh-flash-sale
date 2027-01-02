"""Tạo giọng đọc miền Nam miễn phí bằng VieNeu-TTS, chạy trên máy, không cần tài khoản.

    pip install vieneu==3.9.2
    python3 doc-quang-cao/giong_mien_phi.py loi-doc.txt giong.wav [--giong "Thục Đoan"] [--cham 1.1]

Lần đầu tự tải giọng (khoảng 600 MB) từ huggingface.co.
"""
import argparse
import os
import subprocess
import sys

MIEN_NAM = {
    "Thùy Dung": "nữ, đọc tin", "Thục Đoan": "nữ, kể chuyện", "Mỹ Duyên": "nữ, đọc truyện", "Kim Thanh": "nữ, đọc truyện",
    "Minh Triết": "nam, đọc tin", "Adam": "nam, tự nhiên", "Thái Sơn": "nam, kể chuyện", "Đức Trí": "nam, đọc truyện",
}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("loi", help="file lời đã qua doc_chu.py")
    p.add_argument("ra", help="file .wav")
    p.add_argument("--giong", default="Thục Đoan", choices=MIEN_NAM, help=str(MIEN_NAM))
    p.add_argument("--cham", type=float, default=1.0, help="lớn hơn 1 là đọc chậm lại (0.8-1.5)")
    p.add_argument("--bien-hoa", type=float, default=0.8, help="0.6 đều và chắc, 1.0 lên xuống nhiều nhưng dễ đọc sai hơn")
    a = p.parse_args()
    if not 0.8 <= a.cham <= 1.5:
        sys.exit("--cham từ 0.8 đến 1.5")
    if not 0.5 <= a.bien_hoa <= 1.1:
        sys.exit("--bien-hoa từ 0.5 đến 1.1")
    loi = " ".join(open(a.loi, encoding="utf-8").read().split())
    if not loi:
        sys.exit("File lời rỗng")

    # Kiểu tải xet đi qua máy chủ khác và bị treo khi mạng giới hạn tên miền
    os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
    try:
        from vieneu import Vieneu
    except ImportError:
        sys.exit("Chưa cài bộ đọc: pip install vieneu==3.9.2")
    may = Vieneu()
    may.save(may.infer(loi, voice=a.giong, temperature=a.bien_hoa, silence_p=0.4), a.ra)
    if a.cham != 1:
        tam = a.ra + ".tam.wav"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", a.ra, "-af", f"atempo={1 / a.cham}", tam], check=True)
        os.replace(tam, a.ra)
    print(f"{a.ra}: giọng {a.giong} ({MIEN_NAM[a.giong]}, miền Nam)")


if __name__ == "__main__":
    main()
