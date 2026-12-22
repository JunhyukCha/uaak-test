# Room-noise "none" examples from the 27 ESC-50 categories the tests never use (tests use 23 others, all their clips)
import numpy as np, soundfile as sf, io, sys, collections
import pyarrow.parquet as pq
from scipy.signal import resample_poly
sys.path.insert(0, "/home/claude/eval"); from feat import melpow
used = set(k.split("|")[0] for k in np.load("/home/claude/data/esc/esc_sel.npz").files)
PRE, POST = 15, 45; X, CAT = [], []
for f in ["/home/claude/data/esc/0.parquet", "/home/claude/data/esc/1.parquet"]:
    for r in pq.read_table(f, columns=["category", "audio"]).to_pylist():
        if r["category"] in used: continue
        x, sr = sf.read(io.BytesIO(r["audio"]["bytes"]), dtype="float32")
        if x.ndim > 1: x = x.mean(1)
        x = resample_poly(x, 160, sr // 100).astype(np.float32) if sr != 16000 else x
        if np.abs(x).max() < 1e-3: continue
        mp = melpow(x); e = 10 * np.log10(mp.sum(1) + 1e-12); fl = np.percentile(e, 20)
        # up to 4 places where the sound jumps up (what would start a "sound" in the game)
        cand = [k for k in range(PRE, len(e) - POST) if e[k] - e[max(0, k - 5):k].min() > 8 and e[k] > fl + 10]
        picks = []
        for k in cand:
            if all(abs(k - p) > 40 for p in picks): picks.append(k)
            if len(picks) >= 4: break
        for k in picks:
            X.append(np.log10(mp[k - PRE:k + POST] + 1e-9).astype(np.float16)); CAT.append(r["category"])
print(len(X), collections.Counter(CAT).most_common(30))
np.savez("esc_win.npz", x=np.stack(X), c=np.array(CAT))
