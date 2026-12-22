# Physical check of each piece: vowel formants F1/F2 from the loudest 60 ms (우: low F1 low F2, 이: low F1 high F2, 팍(아): high F1, 벧(에): mid F1 high-mid F2)
import numpy as np, soundfile as sf, sys, os
from scipy.signal import lfilter, resample_poly
from split import split
def lpc(x, p):
    r = np.correlate(x, x, "full")[len(x) - 1: len(x) + p]; a = np.zeros(p + 1); a[0] = 1; e = r[0]
    for i in range(1, p + 1):
        k = -(r[i] + np.dot(a[1:i], r[i - 1:0:-1])) / e; a[1:i + 1] = a[1:i + 1] + k * a[i - 1::-1][:i]; e *= 1 - k * k
    return a
def formants(x, sr=16000):
    y = resample_poly(x, 11, 16); fs = 11000
    f = y[: len(y) // 110 * 110].reshape(-1, 110); e = (f ** 2).mean(1); k = int(np.argmax(np.convolve(e, np.ones(6), "same")))
    seg = y[max(0, (k - 3) * 110): (k + 3) * 110]; seg = lfilter([1, -0.97], 1, seg) * np.hanning(len(seg))
    r = np.roots(lpc(seg, 12)); r = r[np.imag(r) > 0]; fr = np.angle(r) * fs / (2 * np.pi); bw = -np.log(np.abs(r)) * fs / np.pi
    fr = sorted(f for f, b in zip(fr, bw) if 200 < f < 4000 and b < 600)
    return (int(fr[0]), int(fr[1])) if len(fr) >= 2 else (0, 0)
if __name__ == "__main__":
    for p in sys.argv[1:]:
        x, _ = sf.read(p, dtype="float32")
        print(os.path.basename(p), " ".join("%d/%d" % formants(x[int(a * 16000): int(b * 16000)]) for a, b, _ in split(x)))
