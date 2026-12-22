# Preset-sound recognizer: u / ee / pak / bet / none from the first 0.1-0.3 s after a sound starts.
# Body starts from the fingerprint network (965 words, 8 languages); trained on generated voices (40 people,
# 8 languages) + real "bed"/"pak" recordings, against ~130k other words and synthetic room noise.
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F, json, time, sys, os
sys.path.insert(0, "/home/claude/eval/train"); import train as T
torch.set_num_threads(2); rng = np.random.default_rng(7); torch.manual_seed(7)
NB = T.NB; PRE = T.PRE
C = json.load(open("/home/claude/eval/train/classes.json"))
VAL_VOICES = {"Sense", "Taejin", "Jessica", "Bill", "Kohey", "Isai", "Xiaoyu", "Tanvi"}
t = np.load("/home/claude/eval/cls/tts_win.npz")
TP = 10.0 ** t["x"].astype(np.float32); TY = t["y"]; TV = t["v"]
tr = np.array([v not in VAL_VOICES for v in TV])
# real people: Speech Commands "bed" -> bet, MSWC Indonesian "pak" -> pak; everything else is "none"
bed = np.where(T.Y == C["en:bed"])[0]; pak = np.where(T.Y == C["id:pak"])[0]
neg = np.where((T.Y != C["en:bed"]) & (T.Y != C["id:pak"]))[0]
vr = np.random.default_rng(3); vr.shuffle(neg); NEG_VAL = neg[:3000]; NEG_TR = neg[3000:]
bed_tr, bed_val = bed[:1400], bed[1400:]; pak_tr, pak_val = pak[:130], pak[130:]
DROP_T = set(np.load("/home/claude/eval/cls/drop_tts.npy").tolist()) if os.path.exists("/home/claude/eval/cls/drop_tts.npy") and os.environ.get("CLEAN", "1") == "1" else set()
DROP_C = set(np.load("/home/claude/eval/cls/drop_cls.npy").tolist()) if os.path.exists("/home/claude/eval/cls/drop_cls.npy") and os.environ.get("CLEAN", "1") == "1" else set()
EP = 10.0 ** np.load("/home/claude/eval/cls/esc_win.npz")["x"].astype(np.float32) if os.path.exists("/home/claude/eval/cls/esc_win.npz") else None
ESC_FRAC = float(os.environ.get("ESC_FRAC", "0.15"))
byc = {c: np.array([k for k in np.where(tr & (TY == c))[0] if k not in DROP_T]) for c in range(5)}
if DROP_C: NEG_TR = NEG_TR[~np.isin(T.Y[NEG_TR], list(DROP_C))]
NONE_FRAC = float(os.environ.get("NONE_FRAC", "0.5")); BED_FRAC = float(os.environ.get("BED_FRAC", "0.35"))


def vtlp_eq(p):
    """speaker size (band warp) and microphone colour (tilt, low/high cut)"""
    a = rng.uniform(0.85, 1.18); b = np.arange(NB)
    src = np.clip(b / a, 0, NB - 1); lo = np.floor(src).astype(int); hi = np.minimum(lo + 1, NB - 1); w = src - lo
    p = p[:, lo] * (1 - w) + p[:, hi] * w
    g = rng.uniform(-6, 6) * (b - 13) / 13
    if rng.random() < 0.4: g = g - np.where(b < 3, rng.uniform(0, 15) * (3 - b) / 3, 0)
    if rng.random() < 0.3: k = rng.integers(17, 23); g = g - np.where(b > k, rng.uniform(5, 25), 0)
    return p * 10 ** (g / 10)


def noise_only():
    """a burst of room sound / thump with no voice: must come out as none"""
    nz = T.NOISE[rng.integers(len(T.NOISE))]; s0 = rng.integers(0, 20)
    p = np.concatenate([nz, nz])[s0:s0 + 60].copy()
    env = np.ones(60) * 1e-3; a = PRE; L = rng.integers(5, 40)
    env[a:a + L] = np.exp(-np.arange(L) / rng.uniform(3, 30))
    return p * env[:, None]


JUNC = float(os.environ.get("JUNC", "0"))
def junction(kind, p):
    """the sound starts right out of another sound (우~이~, 우~팍): the frames before it are the end of a held sound"""
    pool = byc[rng.choice([0, 1, 0, 1, 4])]; a = TP[pool[rng.integers(len(pool))]]
    s = rng.integers(PRE + 10, PRE + 28); tail = a[s - PRE:s]                     # 15 frames from inside the other sound
    g = 10 ** rng.uniform(-0.6, 0.6); q = p.copy(); q[:PRE] = tail * g
    w = np.linspace(1, 0, 4)[:, None]; q[PRE:PRE + 4] = q[PRE:PRE + 4] + w * tail[-4:] * g   # short overlap
    return q
def continuation(kind):
    """a window that starts in the middle of one held sound: same sound (우/이), or nothing for a 팍/벧's tail"""
    c = rng.choice([0, 1, 2, 3]); pool = byc[c]; p = TP[pool[rng.integers(len(pool))]]
    sh = rng.integers(6, 22); q = np.concatenate([p[sh:], np.repeat(p[-1:], sh, 0)])
    return q, (c if c < 2 else 4)


def sample(kind):
    if kind < 4:
        if kind == 3 and rng.random() < BED_FRAC: return T.P[bed_tr[rng.integers(len(bed_tr))]]
        if kind == 2 and rng.random() < 0.15: return T.P[pak_tr[rng.integers(len(pak_tr))]]
        return TP[byc[kind][rng.integers(len(byc[kind]))]]
    r = rng.random()
    if r < 0.12: return TP[byc[4][rng.integers(len(byc[4]))]]
    if r < 0.18: return noise_only()
    if EP is not None and r < 0.18 + ESC_FRAC: return EP[rng.integers(len(EP))]
    return T.P[NEG_TR[rng.integers(len(NEG_TR))]]


def make(p):
    return T.norm(T.augment(vtlp_eq(p)))


class Cls(nn.Module):
    def __init__(s):
        super().__init__(); s.body = T.Net()
        s.head = nn.Sequential(nn.Linear(128, 128), nn.ReLU(), nn.Dropout(0.2), nn.Linear(128, 5))
    def forward(s, x, m):
        return s.head(s.body(x, m) * 8.0)


def fixed(p, D, j=0, snr=25, seed=0):
    """deterministic features for checking: pink room sound at snr dB, start on time, decide after D ms"""
    r = np.random.default_rng(seed); Tn = p.shape[0]
    sig = p[PRE:PRE + 25].mean(); f = np.linspace(1, NB, NB)
    nz = (1 / f)[None] * r.uniform(0.6, 1.4, (Tn, NB)) ** 2; nz = nz / nz.mean() * sig * 10 ** (-snr / 10)
    q = p + nz + sig * 1e-7; nest = nz.mean(0) + sig * 1e-7
    lm = np.log(np.maximum(q - 2 * nest, 0.05 * nest) + 1e-10)
    nf = int(D // 10) + 2; a = max(0, PRE - 3 + j); b = min(Tn, PRE + j + nf)
    return T.norm(lm[a:b])


def predict(net, items):
    net.eval(); out = []
    with torch.no_grad():
        for i in range(0, len(items), 512):
            xs, ms = zip(*items[i:i + 512])
            out.append(F.softmax(net(torch.from_numpy(np.stack(xs)), torch.from_numpy(np.stack(ms))), 1).numpy())
    return np.concatenate(out)


def report(net):
    vi = np.where(~tr)[0]; res = {}
    for D in (130, 200, 280):
        pr = predict(net, [fixed(TP[k], D, seed=k) for k in vi]); y = TY[vi]
        cmd = y < 4; acc = (pr[cmd].argmax(1) == y[cmd]).mean(); negok = (pr[~cmd].argmax(1) == 4).mean()
        pn = predict(net, [fixed(T.P[k], D, seed=int(k)) for k in NEG_VAL[:1500]]); fp = (pn.argmax(1) != 4).mean()
        pb = predict(net, [fixed(T.P[k], D, seed=int(k)) for k in bed_val]); bacc = (pb.argmax(1) == 3).mean()
        jt = [k for k in vi if TY[k] < 4][:200]; rj = np.random.default_rng(5)
        def jfix(k):
            a = TP[vi[rj.integers(len(vi))]]; q = TP[k].copy(); q[:PRE] = a[PRE + 10:PRE + 25]; return fixed(q, D, seed=int(k))
        pj = predict(net, [jfix(k) for k in jt]); jacc = (pj[:, :4].argmax(1) == TY[jt]).mean() * 0 + np.mean([(p[:4].argmax() == y and p[:4].max() > 0.2) for p, y in zip(pj, TY[jt])])
        res[D] = dict(junc=round(float(jacc), 3), tts_cmd=round(float(acc), 3), tts_neg_ok=round(float(negok), 3), words_fp=round(float(fp), 3), bed=round(float(bacc), 3))
    return res


if __name__ == "__main__":
    STEPS = int(os.environ.get("STEPS", "1500")); BS = 256; OUT = os.environ.get("OUT", "cls5.pt")
    net = Cls(); net.body.load_state_dict(torch.load("/home/claude/eval/train/net.pt"))
    LRB = float(os.environ.get("LR_BODY", "0"))      # 0 = body frozen (keeps the fingerprint's speaker/mic-independence)
    for p_ in net.body.parameters(): p_.requires_grad = LRB > 0
    groups = [{"params": net.head.parameters(), "max_lr": 2e-3}] + ([{"params": net.body.parameters(), "max_lr": LRB}] if LRB > 0 else [])
    opt = torch.optim.AdamW([{"params": g["params"]} for g in groups], lr=1e-3, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, [g["max_lr"] for g in groups], total_steps=STEPS, pct_start=0.15)
    print("train tts", int(tr.sum()), "val tts", int((~tr).sum()), flush=True)
    t0 = time.time(); tot = 0; n = 0
    for step in range(1, STEPS + 1):
        net.train()
        if LRB == 0: net.body.eval()
        kinds = np.where(rng.random(BS) < NONE_FRAC, 4, rng.integers(0, 4, BS))
        items = []
        for i, k in enumerate(kinds):
            r = rng.random()
            if JUNC > 0 and r < JUNC * 0.35:                       # mid-sound windows
                q, kk = continuation(k); kinds[i] = kk; items.append(make(q))
            elif JUNC > 0 and k < 4 and r < JUNC:                   # a command right after another sound
                items.append(make(junction(k, sample(k))))
            else:
                items.append(make(sample(k)))
        xs, ms = zip(*items)
        logit = net(torch.from_numpy(np.stack(xs)), torch.from_numpy(np.stack(ms)))
        loss = F.cross_entropy(logit, torch.from_numpy(kinds.astype(np.int64)), label_smoothing=0.05)
        opt.zero_grad(); loss.backward(); opt.step(); sched.step(); tot += loss.item(); n += 1
        if step % 100 == 0:
            print(f"step {step}/{STEPS} loss {tot / n:.3f} {time.time() - t0:.0f}s", flush=True); tot = 0; n = 0
        if step % 500 == 0 or step == STEPS:
            torch.save(net.state_dict(), OUT); print(step, json.dumps(report(net)), flush=True)
