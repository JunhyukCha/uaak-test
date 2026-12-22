# A small network that turns the first 0.1-0.3 s of a sound into a 128-number "fingerprint":
# the same sound (word) gives close fingerprints whoever says it, in any of 8 languages, in noise and echo.
# In the game the player's own calibration takes are the references; this only replaces how sounds are compared.
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F, json, time, sys, os, math
torch.set_num_threads(2); rng = np.random.default_rng(1); torch.manual_seed(1)
PRE = 15; MAXF = 34; NB = 26
d = np.load("/home/claude/eval/train/data.npz")
X = d["x"].astype(np.float32); Y = d["y"].astype(np.int64)
NC = int(Y.max()) + 1
print("clips", len(X), "classes", NC, flush=True)
P = 10.0 ** X                                     # mel power


def noise_bank(n=400):
    """room sounds to mix in (no ESC-50 here: that one is used by the tests). power per band, 80 frames"""
    out = []
    f = np.linspace(1, NB, NB)
    for i in range(n):
        kind = i % 5
        if kind == 0: shape = np.ones(NB)                       # white-ish
        elif kind == 1: shape = 1 / f                           # pink-ish
        elif kind == 2: shape = 1 / f ** 2                      # brown-ish (rumble)
        elif kind == 3: shape = np.exp(-((f - rng.uniform(1, NB)) ** 2) / rng.uniform(2, 20)) + 0.05  # hum / fan
        else: shape = None
        if shape is not None:
            T = 80; base = shape[None] * rng.uniform(0.5, 1.5, (T, NB)) ** 2
            out.append(base / base.mean())
        else:                                                   # babble: other people talking
            T = 80; b = np.zeros((T, NB))
            for _ in range(rng.integers(3, 7)):
                c = P[rng.integers(len(P))]; s = rng.integers(0, 20)
                seg = np.concatenate([c, c])[s:s + T]
                b += seg / (seg.mean() + 1e-12)
            out.append(b / b.mean())
    return np.stack(out).astype(np.float32)
NOISE = noise_bank()


def augment(p):
    """p: (60, NB) clean power -> (MAXF, NB) features as the engine makes them, plus a mask"""
    T = p.shape[0]
    # speed
    sp = rng.uniform(0.88, 1.12)
    idx = np.clip(np.arange(T) * sp, 0, T - 1)
    lo = np.floor(idx).astype(int); hi = np.minimum(lo + 1, T - 1); w = (idx - lo)[:, None]
    p = p[lo] * (1 - w) + p[hi] * w
    # echo: smear band energy over time
    if rng.random() < 0.5:
        rt = rng.uniform(0.12, 0.6); k = np.exp(-6.9 * np.arange(0, int(rt * 100)) * 0.01 / rt)
        wet = rng.uniform(0.1, 0.7)
        p = p + wet * np.stack([np.convolve(p[:, b], k)[:T] for b in range(NB)], 1) / k.sum()
    p = p * 10 ** rng.uniform(-1.5, 1.5)
    # room sound at 0..35 dB below the voice
    sig = p[PRE:PRE + 25].mean()
    snr = rng.uniform(0, 35) if rng.random() < 0.85 else 60
    nz = NOISE[rng.integers(len(NOISE))]; s0 = rng.integers(0, 80 - 1)
    nz = np.concatenate([nz, nz])[s0:s0 + T] * sig * 10 ** (-snr / 10)
    p = p + nz + sig * 1e-7
    nest = nz.mean(0) * rng.uniform(0.7, 1.4) + sig * 1e-7      # the engine's estimate of the room sound
    lm = np.log(np.maximum(p - 2 * nest, 0.05 * nest) + 1e-10)
    # which part: start a little early or late (the engine's start is not exact), decide after 100-300 ms
    j = int(rng.integers(-5, 6)); D = rng.uniform(100, 300); nf = int(D // 10) + 2
    a = max(0, PRE - 3 + j); b = min(T, PRE + j + nf)
    seg = lm[a:b]
    return seg


def norm(seg):
    seg = (seg - seg.mean()) / 3.0
    out = np.zeros((MAXF, NB), np.float32); m = np.zeros(MAXF, np.float32)
    L = min(MAXF, len(seg)); out[:L] = seg[:L]; m[:L] = 1
    return out, m


class Net(nn.Module):
    def __init__(s, emb=128):
        super().__init__()
        c = lambda i, o: nn.Sequential(nn.Conv2d(i, o, 3, padding=1), nn.BatchNorm2d(o), nn.ReLU())
        s.c1 = c(1, 32); s.c2 = c(32, 32); s.c3 = c(32, 64); s.c4 = c(64, 96)
        s.t = nn.Sequential(nn.Conv1d(96 * 6, 160, 3, padding=1), nn.BatchNorm1d(160), nn.ReLU())
        s.fc = nn.Linear(320, emb)
    def forward(s, x, m):                      # x (B, T, NB), m (B, T)
        h = x[:, None]
        h = s.c2(s.c1(h)); h = F.max_pool2d(h, (1, 2))
        h = s.c3(h); h = F.max_pool2d(h, (1, 2))
        h = s.c4(h)                            # (B, 96, T, 6)
        B, C, T, Fq = h.shape
        h = h.permute(0, 1, 3, 2).reshape(B, C * Fq, T)
        h = s.t(h)                             # (B, 160, T)
        mm = m[:, None]
        mean = (h * mm).sum(2) / mm.sum(2).clamp(min=1)
        mx = (h + (mm - 1) * 1e4).max(2).values
        e = s.fc(torch.cat([mean, mx], 1))
        return F.normalize(e, dim=1)


class AMSoftmax(nn.Module):
    def __init__(s, emb, n, m=0.25, sc=30.0):
        super().__init__(); s.W = nn.Parameter(torch.randn(n, emb) * 0.01); s.m = m; s.sc = sc
    def forward(s, e, y):
        cos = e @ F.normalize(s.W, dim=1).T
        cos = cos - s.m * F.one_hot(y, cos.shape[1])
        return F.cross_entropy(s.sc * cos, y)


if __name__ == "__main__":
    EPOCHS = int(os.environ.get("EPOCHS", "10")); BS = 256
    net = Net(); head = AMSoftmax(128, NC)
    opt = torch.optim.AdamW(list(net.parameters()) + list(head.parameters()), lr=2e-3, weight_decay=1e-4)
    steps = EPOCHS * (len(X) // BS); sched = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-3, total_steps=steps)
    t0 = time.time(); step = 0
    for ep in range(EPOCHS):
        perm = rng.permutation(len(X)); tot = 0; n = 0
        net.train()
        for i in range(0, len(perm) - BS + 1, BS):
            bi = perm[i:i + BS]
            xs, ms = zip(*(norm(augment(P[k])) for k in bi))
            xb = torch.from_numpy(np.stack(xs)); mb = torch.from_numpy(np.stack(ms)); yb = torch.from_numpy(Y[bi])
            loss = head(net(xb, mb), yb)
            opt.zero_grad(); loss.backward(); opt.step(); sched.step(); step += 1
            tot += loss.item(); n += 1
            if step % 100 == 0: print(f"ep {ep} step {step}/{steps} loss {tot / n:.3f} {time.time() - t0:.0f}s", flush=True)
        torch.save(net.state_dict(), "/home/claude/eval/train/net.pt")
        print(f"epoch {ep} done loss {tot / n:.3f} {time.time() - t0:.0f}s", flush=True)
