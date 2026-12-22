# Training material for a "first fraction of a second" sound comparer:
# real words from thousands of people in 8 languages (Speech Commands train split + 7 languages of MSWC).
# Speakers of the test sets are not in here (Speech Commands train/test are split by speaker; AudioMNIST is not used).
# Stored as mel power around each word's start (0.15 s before to 0.45 s after), float16 log10.
import numpy as np, soundfile as sf, io, glob, os, sys, collections, json
import pyarrow.parquet as pq
sys.path.insert(0, "/home/claude/eval")
from feat import melpow
SR = 16000; PRE, POST = 15, 45            # frames kept before / after the start


def onset(x):
    f = x[: len(x) // 160 * 160].reshape(-1, 160)
    e = 10 * np.log10((f ** 2).mean(1) + 1e-12)
    thr = max(e.max() - 32, np.percentile(e, 10) + 9)
    on = np.where(e > thr)[0]
    return int(on[0]) if len(on) else None


def window(x):
    k = onset(x)
    if k is None or np.abs(x).max() < 1e-3: return None
    y = np.concatenate([np.zeros(PRE * 160, np.float32), x, np.zeros(POST * 160 + 400, np.float32)])
    seg = y[k * 160: k * 160 + (PRE + POST - 1) * 160 + 400]
    mp = melpow(seg)[: PRE + POST]
    if len(mp) < PRE + POST: return None
    # where the clip had zeros (padding), put a faint floor instead of -inf
    return np.log10(mp + 1e-9).astype(np.float16)


out_x, out_y, out_src = [], [], []
classes = {}
def cls(name):
    if name not in classes: classes[name] = len(classes)
    return classes[name]

# Speech Commands train split (35 English words, ~2600 people)
t = pq.read_table("/home/claude/data/sc/train.parquet").to_pylist()
for i, r in enumerate(t):
    w = r["path"].split("/")[1]
    if w == "_background_noise_": continue
    try: x, sr = sf.read(io.BytesIO(r["opus"]["bytes"]), dtype="float32")
    except Exception: continue
    if x.ndim > 1: x = x.mean(1)
    m = window(x)
    if m is None: continue
    out_x.append(m); out_y.append(cls("en:" + w)); out_src.append(0)
print("speech commands", len(out_x), flush=True)

# MSWC: words with at least 20 recordings
for lang in ["ta", "ka", "vi", "zh-CN", "ar", "mn", "id"]:
    files = glob.glob(f"/home/claude/data/mswc/x/{lang}/*.wav")
    byw = collections.defaultdict(list)
    for p in files: byw[os.path.basename(p).split("_common_voice")[0]].append(p)
    n0 = len(out_x)
    for w, ps in byw.items():
        if len(ps) < 20: continue
        for p in ps[:150]:
            x, sr = sf.read(p, dtype="float32")
            m = window(x)
            if m is None: continue
            out_x.append(m); out_y.append(cls(lang + ":" + w)); out_src.append(1)
    print(lang, len(out_x) - n0, flush=True)

np.savez("/home/claude/eval/train/data.npz", x=np.stack(out_x), y=np.array(out_y, np.int32), src=np.array(out_src, np.int8))
json.dump(classes, open("/home/claude/eval/train/classes.json", "w"), ensure_ascii=False)
print("total", len(out_x), "classes", len(classes))
