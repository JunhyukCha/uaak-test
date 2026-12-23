# Sessions to train the shared judge (lib/follow.json) and to try it on: per person 3 follow-along takes of 4 words, then a long play stream in which every word comes back many times, so there is something to learn from.
#   python3 gen_learn.py <train|dev> [part] [parts]   -> eval/learn_<train|dev>/<person>.json + .f32
# train: Speech Commands training speakers (sc_train.py) and AudioMNIST people 31-45, with noises of kinds the tests never use. dev: Speech Commands validation speakers and AudioMNIST 46-60. The 83 test people are in neither.
# In 6 of 10 sessions two of the words are held ones (stretched to about three times their length).
import json, os, sys, io, pickle, zipfile, glob, subprocess, random, numpy as np, soundfile as sf
from scipy.signal import resample_poly, fftconvolve
SET = sys.argv[1]; PART, PARTS = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, 1); OUT = f"/home/claude/eval/learn_{SET}"; os.makedirs(OUT, exist_ok=True)
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../eval/gen.py")).read().split("# Speech Commands: 53 different people")[0]
src = src.replace("    on = np.where(e > thr)[0]\n", "    on = np.where(e > thr)[0]\n    if not len(on): return 0, len(x)\n")
os.environ.update(GAMELIKE="1", OUT="/tmp/none"); g = {"__name__": "gen", "__file__": "gen.py"}; exec(src, g)
SR = 16000
if SET == "train":      # noises of kinds the test and dev sessions never use
    z = zipfile.ZipFile("/home/claude/data/raw/esc.zip"); used = set(g["esc_by"]); g["esc"] = {}; g["esc_by"].clear()
    for r in z.read("ESC-50-master/meta/esc50.csv").decode().split("\n")[1:]:
        if not r.strip(): continue
        f, _, _, cat = r.split(",")[:4]
        if cat in used: continue
        x, sr = sf.read(io.BytesIO(z.read("ESC-50-master/audio/" + f)), dtype="float32"); x = x.mean(1) if x.ndim > 1 else x
        g["esc"][f] = resample_poly(x, 160, 441).astype(np.float32); g["esc_by"][cat].append(f)
    g["EVENTS"][:] = sorted(g["esc_by"]); g["AMBIENT"][:] = sorted(g["esc_by"])
trim, level, background, span = g["trim"], g["level"], g["background"], g["span"]
def held(x):
    p = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", "16000", "-ac", "1", "-i", "-", "-af", "atempo=0.5,atempo=0.62,dynaudnorm=f=60:g=5", "-f", "f32le", "-ar", "16000", "-"], input=x.astype(np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(p.stdout, np.float32).copy()
people = []
rnd = random.Random(5)
if SET == "train":
    P = pickle.load(open("/home/claude/data/sc_train.pkl", "rb")); dec = lambda b: sf.read(io.BytesIO(b), dtype="float32")[0]
    for s in sorted(P):
        ws = P[s]; rep = sorted([w for w in ws if len(ws[w]) >= 5], key=lambda w: -len(ws[w])); cmd = rnd.sample(rep[:max(4, min(len(rep), 7))], 4)
        people.append((f"tr_{s}", {w: (ws[w], dec) for w in cmd}, [(b, dec) for w in sorted(ws) if w not in cmd for b in ws[w][:2]][:8]))
    lo, hi, reps = 31, 45, 5
else:
    sc = np.load("/home/claude/data/sc/sc_dev.npz"); good = json.load(open("/home/claude/data/sc/sc_devgood.json")); rd = lambda k: sc[k.replace("/", "|")]
    for s in sorted(good):
        ws = good[s]; rep = [w for w in sorted(ws) if len(ws[w]) >= 5]
        if len(rep) < 4: continue
        cmd = rnd.sample(rep, 4); people.append((f"sc_{s}", {w: (sorted(ws[w]), rd) for w in cmd}, [(k, rd) for w in sorted(ws) if w not in cmd for k in sorted(ws[w])[:2]][:8]))
    lo, hi, reps = 46, 60, 3
for spk in range(lo, hi + 1):
    rd = lambda f: resample_poly(sf.read(f, dtype="float32")[0], 1, 3).astype(np.float32)
    for r in range(reps):
        dg = rnd.sample(range(10), 6); order = rnd.sample(range(50), 24); f = lambda d, i: f"/home/claude/data/AudioMNIST2/data/{spk}/{d}_{spk}_{i}.wav"
        people.append((f"am_{spk}_{r}", {str(d): ([f(d, i) for i in order[:15]], rd) for d in dg[:4]}, [(f(d, i), rd) for d in dg[4:] for i in order[:4]]))
for k, (sid, takes, others) in enumerate(people):
    if k % PARTS != PART: continue
    rng = np.random.default_rng(100 + k); g["rng"].seed(k); g["nrng"] = np.random.default_rng(k); cond = g["conds"]()
    rir = g["room"]() if cond["reverb"] else None; wet = lambda x: x if rir is None else fftconvolve(x, rir)[: len(x) + len(rir) // 2].astype(np.float32)
    words = list(takes); long = words[:2] if rng.random() < 0.6 else []; form = lambda w, x: held(trim(x, 0.03)) if w in long else trim(x)
    meta = {"sid": sid, "cond": cond, "long": long, "enroll": [], "truth": []}; data = []; at = 0; clips = {w: [form(w, rd(b)) for b in L] for w, (L, rd) in takes.items()}
    for w in words:
        for c in clips[w][:3]:
            x = wet(level(c, rng.uniform(-16, -6))); s = background(cond["bg"], len(x) + int(1.6 * SR)); i = int(0.8 * SR); s[i:i + len(x)] += x; meta["enroll"].append([w, at, len(s)]); data.append(s); at += len(s)
    items = []
    for w in words:
        rest = list(enumerate(clips[w][3:])); n = max(9, len(rest)) if SET == "train" else max(8, len(rest))
        items += [("cmd", w, *rest[j % len(rest)]) for j in range(n)]
    items += [("other", "-", 0, trim(rd(b))) for b, rd in others] + [("noise", c, 0, g["noise_event"](c)) for c in rng.choice(g["EVENTS"], 8)]
    rng.shuffle(items); t = 1.5; placed = []
    for kind, lab, j, x in items:
        if kind != "noise":
            x = resample_poly(x, int(round(100 / rng.uniform(0.87, 1.15))), 100).astype(np.float32)
            if rng.random() < 0.3: x = np.tanh(x / (np.abs(x).max() + 1e-9) * rng.uniform(1.5, 4)).astype(np.float32)
        x = wet(level(x, rng.uniform(-13, -2) if kind != "noise" else rng.uniform(-20, -6))); a, b = span(x) if kind != "noise" else (0, len(x))
        placed.append((t, x)); meta["truth"].append({"kind": kind, "label": lab, "src": int(j), "t0": round(t + a / SR, 3), "t1": round(t + b / SR, 3)})
        t += len(x) / SR + (rng.uniform(-0.17, -0.08) if rng.random() < 0.3 else rng.uniform(0.3, 1.1))
    s = background(cond["bg"], int((t + 1) * SR))
    for t0, x in placed: i = int(t0 * SR); s[i:i + len(x)] += x[: max(0, len(s) - i)]
    meta["play"] = [at, len(s)]; data.append(s); np.concatenate(data).astype(np.float32).tofile(f"{OUT}/{sid}.f32"); json.dump(meta, open(f"{OUT}/{sid}.json", "w"))
print(SET, "sessions", len(people), "part", PART)
