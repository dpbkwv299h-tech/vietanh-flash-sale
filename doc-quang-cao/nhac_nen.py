"""Tạo nhạc nền quảng cáo vui tươi, tự soạn bằng máy nên không vướng bản quyền (cần numpy).

    python3 doc-quang-cao/nhac_nen.py nhac.wav
"""
import sys
import wave

import numpy as np

SR, NHIP = 44100, 60 / 112  # 112 nhịp/phút
HOP_AM = [(48, 64, 67, 72), (43, 62, 67, 71), (45, 64, 69, 72), (41, 65, 69, 72)]  # C G Am F
GIAI_DIEU = [[76, 79, 84, 79], [74, 79, 83, 79], [76, 81, 84, 81], [77, 81, 84, 86]]


def not_nhac(midi, giay, tat, hai=(1, .4, .15)):
    t = np.arange(int(giay * SR)) / SR
    f = 440 * 2 ** ((midi - 69) / 12)
    s = sum(a * np.sin(2 * np.pi * f * (i + 1) * t) for i, a in enumerate(hai))
    return s * np.exp(-tat * t) * np.minimum(1, t / .004)


def main():
    if len(sys.argv) != 2:
        sys.exit("Cách dùng: python3 nhac_nen.py <ra.wav>")
    rng = np.random.default_rng(1)
    dai = int(32 * NHIP * SR)
    nen = np.zeros(dai)

    def dat(am, nhip, to):
        i = int(nhip * NHIP * SR)
        # Phần dư vòng lại đầu để nối lặp không bị khựng
        np.add.at(nen, np.arange(i, i + len(am)) % dai, am * to)

    lac = rng.standard_normal(int(.06 * SR)) * np.exp(-70 * np.arange(int(.06 * SR)) / SR)
    lac = np.diff(lac, prepend=0)
    t = np.arange(int(.25 * SR)) / SR
    trong = np.sin(2 * np.pi * (50 * t + 6 * (1 - np.exp(-t * 30)))) * np.exp(-14 * t)
    t = np.arange(int(.15 * SR)) / SR
    vo = rng.standard_normal(len(t)) * np.exp(-30 * t)
    for o in range(8):
        am, dieu, b = HOP_AM[o % 4], GIAI_DIEU[o % 4], o * 4
        for k in (0, 1.5, 2, 3.5):
            dat(not_nhac(am[0], .6, 5), b + k, .30)
        for k in (.5, 1.5, 2.5, 3.5):
            for n in am[1:]:
                dat(not_nhac(n, .4, 9), b + k, .10)
        for k, n in enumerate(dieu):
            dat(not_nhac(n, 1.0, 5, (1, 0, .3)), b + k + (.5 if o >= 4 and k % 2 else 0), .13)
        for k in range(4):
            dat(trong, b + k, .35 if k % 2 == 0 else .15)
            dat(lac, b + k + .5, .12)
        for k in (1, 3):
            dat(vo, b + k, .07)
    am = (nen / np.abs(nen).max() * .8 * 32767).astype("<i2")
    with wave.open(sys.argv[1], "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(am.tobytes())


if __name__ == "__main__":
    main()
