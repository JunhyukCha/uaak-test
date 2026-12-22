# Windows (log10 mel power, 15 frames before the start + 45 after) for every generated piece,
# made exactly like the fingerprint training data, plus real-people "bed" and "pak" from the existing set.
import numpy as np, soundfile as sf, json, sys, collections
sys.path.insert(0, "/home/claude/eval"); from feat import melpow
PRE, POST = 15, 45
def onset(x):
    f = x[: len(x) // 160 * 160].reshape(-1, 160); e = 10 * np.log10((f ** 2).mean(1) + 1e-12)
    thr = max(e.max() - 32, np.percentile(e, 10) + 9); on = np.where(e > thr)[0]
    return int(on[0]) if len(on) else None
def window(x):
    k = onset(x)
    if k is None or np.abs(x).max() < 1e-3: return None
    y = np.concatenate([np.zeros(PRE * 160, np.float32), x, np.zeros(POST * 160 + 400, np.float32)])
    seg = y[k * 160: k * 160 + (PRE + POST - 1) * 160 + 400]
    mp = melpow(seg)[: PRE + POST]
    return None if len(mp) < PRE + POST else np.log10(mp + 1e-9).astype(np.float16)
LAB = {"u": 0, "ee": 1, "pak": 2, "bet": 3, "neg": 4}
P = json.load(open("/home/claude/tts/pieces.json"))
cache = {}; X, Y, V, KEEP = [], [], [], []
for i, p in enumerate(P):
    if p["rel"] < -18: continue                      # breaths / faint leftovers
    g = p["gen"]
    if g not in cache: cache[g] = sf.read(f"/home/claude/tts/wav/{g}.wav", dtype="float32")[0]
    x = cache[g][int(p["a"] * 16000): int(p["b"] * 16000)]
    w = window(x)
    if w is None: continue
    X.append(w); Y.append(LAB[p["label"]]); V.append(p["voice"]); KEEP.append(i)
print("tts pieces", len(X), collections.Counter(Y))
np.savez("tts_win.npz", x=np.stack(X), y=np.array(Y, np.int64), v=np.array(V), idx=np.array(KEEP))
