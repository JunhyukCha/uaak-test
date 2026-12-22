# Builds test sessions from real recordings of many different people.
# Each session = one player: 3 calibration takes for each of 4 commands, then a play stream
# with the remaining takes, other words, everyday noises (breath, cough, claps, keys...) and room sound.
import numpy as np, json, os, random, glob, collections
from scipy.signal import fftconvolve, resample_poly
import soundfile as sf

SR = 16000
OUT = "/home/claude/eval/sessions_train3"
DISTINCT = os.environ.get("DISTINCT") == "1"
GAMELIKE = os.environ.get("GAMELIKE") == "1"
rng = random.Random(17)
nrng = np.random.default_rng(17)

esc = np.load("/home/claude/data/esc/esc_sel.npz")
esc_by = collections.defaultdict(list)
for k in esc.files:
    esc_by[k.split("|")[0]].append(k)
EVENTS = ["breathing", "coughing", "clapping", "keyboard_typing", "laughing", "sneezing", "mouse_click",
          "footsteps", "door_wood_knock", "drinking_sipping", "snoring", "can_opening"]
AMBIENT = ["rain", "wind", "vacuum_cleaner", "washing_machine", "engine", "clock_tick", "crying_baby", "dog", "pouring_water"]


ONSET = dict(bed="b", bird="b", backward="b", cat="k", dog="d", down="d", eight="ei", five="f", four="f", follow="f", forward="f",
             go="g", happy="h", house="h", learn="l", left="l", marvin="m", nine="n", no="n", off="o", on="o", one="w", wow="w",
             right="r", seven="s", six="s", stop="s", sheila="sh", three="th", tree="t", two="t", up="a", visual="v", yes="y", zero="z")
GVOW = dict(bed=("b", "e"), go=("g", "o"), up=("-", "uh"), wow=("w", "au"), yes=("y", "e"), no=("n", "o"), two=("t", "u"),
            tree=("t", "i"), dog=("d", "aw"), cat=("k", "ae"), one=("w", "uh"), eight=("-", "ei"), nine=("n", "ai"),
            right=("r", "ai"), down=("d", "au"), off=("-", "aw"), on=("-", "a"), bird=("b", "er"), left=("l", "e"),
            marvin=("m", "a"), learn=("l", "er"))
DONSET = {0: "z", 1: "w", 2: "t", 3: "th", 4: "f", 5: "f", 6: "s", 7: "s", 8: "ei", 9: "n"}


def db(x):
    return 20 * np.log10(np.max(np.abs(x)) + 1e-9)


def span(x):
    if not np.any(np.abs(x) > 1e-6): x = x + 1e-6
    """first and last 10 ms frame that carry the sound (clips have their own background)"""
    f = x[: len(x) // 160 * 160].reshape(-1, 160)
    e = 10 * np.log10((f ** 2).mean(1) + 1e-12)
    floor = np.percentile(e, 10)
    thr = max(e.max() - 32, floor + 9)
    on = np.where(e > thr)[0]
    if not len(on): return 0, len(x)
    return on[0] * 160, (on[-1] + 1) * 160


def trim(x, pad=0.08):
    a, b = span(x)
    a = max(0, a - int(pad * SR)); b = min(len(x), b + int(pad * SR))
    return x[a:b]


def room():
    rt = rng.uniform(0.15, 0.55)
    n = int(rt * SR)
    t = np.arange(n) / SR
    h = nrng.standard_normal(n) * np.exp(-6.9 * t / rt)
    h[0] = 1.0 / 0.35
    h[: int(0.004 * SR)] *= np.linspace(0, 1, int(0.004 * SR))
    h[0] = 3.0
    return (h / np.sqrt((h ** 2).sum())).astype(np.float32)


def pink(n):
    w = nrng.standard_normal(n)
    f = np.fft.rfft(w)
    f /= np.sqrt(np.arange(len(f)) + 1)
    p = np.fft.irfft(f, n)
    return (p / np.abs(p).max()).astype(np.float32)


def background(kind, n):
    if kind == "quiet":
        return pink(n) * 10 ** (-62 / 20)
    clip = esc[rng.choice(esc_by[kind])]
    reps = int(np.ceil(n / len(clip))) + 1
    b = np.tile(clip, reps)[:n]
    rms = np.sqrt((b ** 2).mean()) + 1e-9
    return (b / rms * 10 ** (rng.uniform(-44, -34) / 20)).astype(np.float32)


def level(x, peak_db):
    return (x / (np.max(np.abs(x)) + 1e-9) * 10 ** (peak_db / 20)).astype(np.float32)


def noise_event(cat):
    x = esc[rng.choice(esc_by[cat])]
    f = x[: len(x) // 160 * 160].reshape(-1, 160)
    e = (f ** 2).mean(1)
    c = int(np.argmax(e)) * 160
    L = int(rng.uniform(0.3, 1.1) * SR)
    a = max(0, c - L // 3)
    y = x[a:a + L].copy()
    y[:160] *= np.linspace(0, 1, 160); y[-160:] *= np.linspace(1, 0, 160)
    return y


def place(stream, x, t):
    i = int(t * SR)
    stream[i:i + len(x)] += x[: max(0, len(stream) - i)]


def build(sid, takes, others, cond):
    """takes: {label: [clips]} (first 3 calibrate), others: [clips] of words that are no command"""
    d = os.path.join(OUT, sid); os.makedirs(d, exist_ok=True)
    rir = room() if cond["reverb"] else None
    wet = lambda x: x if rir is None else fftconvolve(x, rir)[: len(x) + len(rir) // 2].astype(np.float32)
    meta = {"cond": cond, "enroll": [], "truth": []}
    # calibration takes, one file each, as the game records them: a moment of room sound around each
    for lab, clips in takes.items():
        for k, c in enumerate(clips[:3]):
            x = wet(level(trim(c), rng.uniform(-16, -6)))
            n = len(x) + int(1.6 * SR)
            s = background(cond["bg"], n)
            place(s, x, 0.8)
            a, b = span(x)
            f = f"enroll_{lab}_{k}.wav"
            sf.write(os.path.join(d, f), s, SR, subtype="FLOAT")
            meta["enroll"].append({"file": f, "label": lab, "t0": 0.8 + a / SR, "t1": 0.8 + b / SR})
    # the play stream
    items = [("cmd", lab, c) for lab, cl in takes.items() for c in cl[3:]]
    items += [("other", "-", c) for c in others]
    items += [("noise", cat, noise_event(cat)) for cat in rng.sample(EVENTS, cond["n_noise"])]
    rng.shuffle(items)
    t = 1.0
    placed = []
    for kind, lab, c in items:
        x = trim(c) if kind != "noise" else c
        if kind != "noise":
            sp = rng.uniform(0.82, 1.22)                        # tape-speed change: faster/slower and higher/lower at once
            up, dn = int(round(100 / sp)), 100
            x = resample_poly(x, up, dn).astype(np.float32)
            if rng.random() < 0.3: x = (np.tanh(x / (np.abs(x).max() + 1e-9) * rng.uniform(1.5, 4.0))).astype(np.float32)   # shouted, a bit crushed
        x = level(x, rng.uniform(-13, -2) if kind != "noise" else rng.uniform(-20, -6))
        x = wet(x)
        a, b = span(x) if kind != "noise" else (0, len(x))
        placed.append((t, x, kind, lab, t + a / SR, t + b / SR))
        # game-like: often the next sound follows with no pause at all (their 80 ms pads overlap)
        t += len(x) / SR + (rng.uniform(-0.17, -0.08) if rng.random() < 0.4 else rng.uniform(0.3, 1.2))
    n = int((t + 1.0) * SR)
    s = background(cond["bg"], n)
    for t0, x, kind, lab, a, b in placed:
        place(s, x, t0)
        meta["truth"].append({"kind": kind, "label": lab, "t0": round(a, 3), "t1": round(b, 3)})
    sf.write(os.path.join(d, "play.wav"), s, SR, subtype="FLOAT")
    json.dump(meta, open(os.path.join(d, "meta.json"), "w"), indent=1)


def conds():
    bg = "quiet" if rng.random() < 0.4 else rng.choice(AMBIENT)
    return {"bg": bg, "reverb": rng.random() < 0.5, "n_noise": rng.randint(4, 8)}



# --- training noise: ESC categories that the test sessions never use (events and backgrounds alike)
import io, pyarrow.parquet as pq
used = set(esc_by)
esc, esc_by = {}, collections.defaultdict(list)
for f in ("/home/claude/data/esc/0.parquet", "/home/claude/data/esc/1.parquet"):
    for r in pq.read_table(f, columns=["filename", "category", "audio"]).to_pylist():
        if r["category"] in used: continue
        x, sr = sf.read(io.BytesIO(r["audio"]["bytes"]), dtype="float32")
        if x.ndim > 1: x = x.mean(1)
        if sr != SR: x = resample_poly(x, SR, sr).astype(np.float32)
        esc[r["filename"]] = x; esc_by[r["category"]].append(r["filename"])
CATS = sorted(esc_by)
EVENTS[:] = CATS; AMBIENT[:] = CATS
print("training noise categories:", len(CATS))
# --- training people: Speech Commands train split (no overlap with the test people)
t = pq.read_table("/home/claude/data/sc/train.parquet").to_pylist()
spk = collections.defaultdict(lambda: collections.defaultdict(list))
for r in t:
    _, w, f = r["path"].split("/"); spk[f.split("_")[0]][w].append(r)
n = 0
dec = lambda r: sf.read(io.BytesIO(r["opus"]["bytes"]), dtype="float32")[0]
for s in sorted(spk):
    ws = spk[s]; rep = sorted([w for w in ws if len(ws[w]) >= 4], key=lambda w: -len(ws[w]))
    if len(rep) < 4 or len(ws) < 6: continue
    cmd = rng.sample(rep[: max(4, min(len(rep), 7))], 4)
    takes = {w: [dec(r) for r in sorted(ws[w], key=lambda r: r["path"])] for w in cmd}
    others = []
    for w in sorted(ws, key=lambda w: -len(ws[w])):
        if w not in cmd and len(others) < 6: others += [dec(r) for r in sorted(ws[w], key=lambda r: r["path"])[:2]]
    build(f"tr_{s}", takes, others, conds()); n += 1
print("training sessions", n)
