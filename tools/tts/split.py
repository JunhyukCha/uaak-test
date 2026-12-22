# Cut a generated line into its separate sounds by the quiet gaps between them
import numpy as np, soundfile as sf, sys, json, os
def split(x, sr=16000, min_gap=0.12, min_len=0.06, pad=0.08):
    f = x[: len(x) // 160 * 160].reshape(-1, 160); e = 10 * np.log10((f ** 2).mean(1) + 1e-12)
    floor = np.percentile(e, 10); thr = max(floor + 12, e.max() - 40)
    on = e > thr; segs = []; i = 0; n = len(on); gap = int(min_gap * 100)
    while i < n:
        if on[i]:
            j = i
            while j < n:
                if on[j]: j += 1; continue
                k = j
                while k < n and not on[k] and k - j < gap: k += 1
                if k < n and on[k] and k - j < gap: j = k; continue
                break
            if (j - i) / 100 >= min_len: segs.append((max(0, i / 100 - pad), min(n / 100, j / 100 + pad), round(float(e[i:j].max()), 1)))
            i = j
        else: i += 1
    return segs
if __name__ == "__main__":
    for p in sys.argv[1:]:
        x, sr = sf.read(p, dtype="float32"); s = split(x)
        print(os.path.basename(p), len(x) / sr, "s ->", len(s), "pieces:", [f"{a:.2f}-{b:.2f}" for a, b, _ in s])
