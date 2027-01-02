"""Tạo giọng đọc miền Nam miễn phí bằng VieNeu-TTS, chạy trên máy, không cần tài khoản.

    pip install vieneu==3.9.2
    python3 doc-quang-cao/giong_mien_phi.py loi-doc.txt giong.wav [--giong "Mỹ Duyên"] [--cham 1.1]

Lời đối đáp: mỗi dòng bắt đầu bằng tên giọng và dấu hai chấm, ví dụ "Adam: Chợ đâu mà đông vậy ta?"
Lần đầu tự tải giọng (khoảng 600 MB) từ huggingface.co.
"""
import argparse
import os
import subprocess
import sys
import wave

MIEN_NAM = {
    "Thùy Dung": "nữ, đọc tin", "Thục Đoan": "nữ, kể chuyện", "Mỹ Duyên": "nữ, đọc truyện", "Kim Thanh": "nữ, đọc truyện",
    "Minh Triết": "nam, đọc tin", "Adam": "nam, tự nhiên", "Thái Sơn": "nam, kể chuyện", "Đức Trí": "nam, đọc truyện",
}


def quang_cao(tep, so_chu):
    """Chỉnh giọng theo lối đọc quảng cáo bán hàng: bỏ nghỉ thừa, khoảng 4 chữ/giây, cao và sáng hơn."""
    def ff(loc):
        tam = tep + ".tam.wav"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", tep, "-af", loc, tam], check=True)
        os.replace(tam, tep)

    ff("silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.3:stop_threshold=-45dB:stop_silence=0.25")
    with wave.open(tep) as w:
        nhanh = min(1.25, max(1.0, 4.1 * w.getnframes() / w.getframerate() / so_chu))
    ff(f"rubberband=tempo={nhanh:.3f}:pitch={2 ** (1 / 12):.4f}:formant=preserved:pitchq=quality,"
       "highpass=f=90,equalizer=f=3200:t=q:w=1:g=3,acompressor=threshold=-20dB:ratio=3:attack=8:release=120:makeup=2")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("loi", help="file lời đã qua doc_chu.py")
    p.add_argument("ra", help="file .wav")
    p.add_argument("--giong", default="Mỹ Duyên", choices=MIEN_NAM, help=str(MIEN_NAM))
    p.add_argument("--cham", type=float, default=1.0, help="lớn hơn 1 là đọc chậm lại (0.8-1.5)")
    p.add_argument("--bien-hoa", type=float, default=0.8, help="0.6 đều và chắc, 1.0 lên xuống nhiều nhưng dễ đọc sai hơn")
    p.add_argument("--quang-cao", action="store_true", help="lối đọc quảng cáo bán hàng: nhanh, cao, sáng giọng")
    a = p.parse_args()
    if not 0.8 <= a.cham <= 1.5:
        sys.exit("--cham từ 0.8 đến 1.5")
    if not 0.5 <= a.bien_hoa <= 1.1:
        sys.exit("--bien-hoa từ 0.5 đến 1.1")
    dong = [d.strip() for d in open(a.loi, encoding="utf-8") if d.strip()]
    tach = [d.partition(":") for d in dong]
    if any(t[0].strip() in MIEN_NAM and t[1] for t in tach):
        sai = [d for d, t in zip(dong, tach) if t[0].strip() not in MIEN_NAM or not t[2].strip()]
        if sai:
            sys.exit("Dòng thiếu tên giọng hoặc lời: " + sai[0])
        luot = [(t[0].strip(), t[2].strip()) for t in tach]
    else:
        luot = [(a.giong, " ".join(dong))]
    if not dong:
        sys.exit("File lời rỗng")

    # Kiểu tải xet đi qua máy chủ khác và bị treo khi mạng giới hạn tên miền
    os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
    try:
        from vieneu import Vieneu
    except ImportError:
        sys.exit("Chưa cài bộ đọc: pip install vieneu==3.9.2")
    may = Vieneu()
    import numpy as np
    nghi = np.zeros(int(0.2 * 48000), np.float32)
    doan = []
    for giong, loi in luot:
        doan += [may.infer(loi, voice=giong, temperature=a.bien_hoa, silence_p=0.4), nghi]
    may.save(np.concatenate(doan[:-1]), a.ra)
    if a.quang_cao:
        quang_cao(a.ra, sum(len(l.split()) for _, l in luot))
    if a.cham != 1:
        tam = a.ra + ".tam.wav"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", a.ra, "-af", f"atempo={1 / a.cham}", tam], check=True)
        os.replace(tam, a.ra)
    print(f"{a.ra}: giọng " + ", ".join(f"{g} ({MIEN_NAM[g]})" for g in dict(luot)))


if __name__ == "__main__":
    main()
