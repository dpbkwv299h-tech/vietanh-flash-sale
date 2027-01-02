"""Tạo giọng đọc tiếng Việt miễn phí bằng Piper, chạy trên máy, không cần tài khoản.

    pip install piper-tts
    python3 doc-quang-cao/giong_mien_phi.py loi-doc.txt giong.wav [--cham 1.1]

Lần đầu tải giọng (khoảng 60 MB) từ huggingface.co về doc-quang-cao/giong/.
"""
import argparse
import os
import subprocess
import sys
import urllib.request

TEN = "vi_VN-vais1000-medium"
NGUON = "https://huggingface.co/rhasspy/piper-voices/resolve/main/vi/vi_VN/vais1000/medium/"
THU_MUC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "giong")


def tai_giong():
    os.makedirs(THU_MUC, exist_ok=True)
    for duoi in (".onnx", ".onnx.json"):
        dich = os.path.join(THU_MUC, TEN + duoi)
        if os.path.exists(dich):
            continue
        try:
            urllib.request.urlretrieve(NGUON + TEN + duoi, dich + ".tam")
        except OSError as e:
            sys.exit(f"Không tải được giọng ({e}). Cần mở mạng tới huggingface.co.")
        os.replace(dich + ".tam", dich)
    return os.path.join(THU_MUC, TEN + ".onnx")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("loi", help="file lời đã qua doc_chu.py")
    p.add_argument("ra", help="file .wav")
    p.add_argument("--cham", type=float, default=1.1, help="lớn hơn 1 là đọc chậm lại")
    a = p.parse_args()
    loi = " ".join(open(a.loi, encoding="utf-8").read().split())
    if not loi:
        sys.exit("File lời rỗng")
    r = subprocess.run([sys.executable, "-m", "piper", "-m", tai_giong(), "-f", a.ra, "--length-scale", str(a.cham),
                        "--sentence-silence", "0.4"], input=loi, text=True)
    if r.returncode:
        sys.exit("Piper lỗi. Đã chạy pip install piper-tts chưa?")
    print(a.ra)


if __name__ == "__main__":
    main()
