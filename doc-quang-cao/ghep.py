"""Ghép file giọng đọc thành file phát loa siêu thị (cần ffmpeg).

    python3 doc-quang-cao/ghep.py giong.mp3 ra.mp3 [--nhac nhac.mp3] [--lap 2] [--khong-chuong | --spot]

Chuông báo, giọng đọc (lặp được), nhạc nền tự nhỏ lại khi có giọng, âm lượng đều -16 LUFS.
"""
import argparse
import os
import subprocess
import sys

MAU = "aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo"


def dai(tep):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "format=duration",
                        "-of", "csv=p=0", tep], capture_output=True, text=True)
    try:
        return float(r.stdout)
    except ValueError:
        sys.exit(f"Không đọc được âm thanh: {tep} {r.stderr.strip()}")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("giong")
    p.add_argument("ra")
    p.add_argument("--nhac", help="nhạc nền có quyền sử dụng")
    p.add_argument("--lap", type=int, default=1, help="số lần đọc lời (1-5)")
    p.add_argument("--nghi", type=float, default=1.5, help="giây nghỉ giữa hai lần đọc")
    p.add_argument("--khong-chuong", action="store_true")
    p.add_argument("--spot", action="store_true", help="kiểu quảng cáo: bỏ chuông, nhạc dạo trước 2 giây và kết sau 3 giây, nhạc rõ hơn")
    a = p.parse_args()
    if a.spot and not a.nhac:
        sys.exit("--spot cần --nhac")
    if not 1 <= a.lap <= 5:
        sys.exit("--lap từ 1 đến 5")
    if os.path.realpath(a.ra) in (os.path.realpath(a.giong), os.path.realpath(a.nhac or a.giong)):
        sys.exit("File ra trùng file vào")

    lan = dai(a.giong)
    chuong = 2.0 if a.spot else 0 if a.khong_chuong else 1.8
    ket = 3.0 if a.spot else 1.5
    tong = chuong + a.lap * lan + (a.lap - 1) * a.nghi + ket
    vao = ["-i", a.giong]
    loc, doan = [], []
    if a.spot:
        loc.append(f"anullsrc=r=44100:cl=stereo:d={chuong},{MAU}[chuong]")
        doan.append("[chuong]")
    elif chuong:
        loc.append("aevalsrc='0.25*sin(2*PI*659*t)*exp(-3*t)+0.25*gte(t,0.5)*sin(2*PI*523*(t-0.5))*exp(-3*(t-0.5))'"
                   f":s=44100:d={chuong},{MAU}[chuong]")
        doan.append("[chuong]")
    loc.append(f"[0:a]{MAU},loudnorm=I=-16:TP=-1.5:LRA=11,{MAU},asplit={a.lap}"
               + "".join(f"[g{i}]" for i in range(a.lap)))
    for i in range(a.lap):
        nghi = a.nghi if i < a.lap - 1 else ket
        loc.append(f"[g{i}]apad=pad_dur={nghi}[d{i}]")
        doan.append(f"[d{i}]")
    loc.append("".join(doan) + f"concat=n={len(doan)}:v=0:a=1[loi]")
    cuoi = "[loi]"
    if a.nhac:
        dai(a.nhac)
        vao += ["-stream_loop", "-1", "-i", a.nhac]
        loc.append("[loi]asplit[loi1][loi2]")
        loc.append(f"[1:a]{MAU},atrim=0:{tong},loudnorm=I={-19 if a.spot else -26}:TP=-3,{MAU},"
                   f"afade=t=in:d=1,afade=t=out:st={tong - 1.5}:d=1.5[nen]")
        loc.append(f"[nen][loi2]sidechaincompress=threshold=0.03:ratio={3 if a.spot else 6}:attack=50:release=600[nho]")
        loc.append("[loi1][nho]amix=inputs=2:duration=first:normalize=0[tron]")
        cuoi = "[tron]"
    loc.append(f"{cuoi}alimiter=limit=0.84:level=0[ra]")
    os.makedirs(os.path.dirname(os.path.abspath(a.ra)), exist_ok=True)
    r = subprocess.run(["ffmpeg", "-y", "-v", "error", *vao, "-filter_complex", ";".join(loc), "-map", "[ra]",
                        "-map_metadata", "-1", "-t", f"{tong}", "-ar", "44100", "-b:a", "192k", a.ra])
    if r.returncode:
        sys.exit("ffmpeg lỗi, chưa có file ra")
    print(f"{a.ra}: {dai(a.ra):.1f} giây, mỗi lần đọc {lan:.1f} giây, lặp {a.lap}")


if __name__ == "__main__":
    main()
