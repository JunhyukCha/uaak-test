# The user's own recordings, no calibration: d1 = 12 labelled takes, d2 = 53 in-game sounds
# (labelled with what the old calibrated engine guessed, which the user said was mostly right).
import numpy as np, json, sys, torch, os
from scipy.signal import resample_poly
sys.path.insert(0, "/home/claude/eval"); from feat import melpow
sys.path.insert(0, "/home/claude/eval/cls"); import cls5 as M
NAMES = ["우", "이", "팍", "벧", "-"]
def feats(x16, t, D, shift=0):
    k = int(round(t * 100)) + shift
    a0 = max(0, (k - 120) * 160); seg = x16[a0:(k + 40) * 160 + 400]
    mp = melpow(seg); kk = k - a0 // 160
    quiet = mp[max(0, kk - 100):max(1, kk - 10)]
    nest = np.percentile(quiet, 30, axis=0) + 1e-10
    lm = np.log(np.maximum(mp - 2 * nest, 0.05 * nest) + 1e-10)
    nf = int(D // 10) + 2
    return M.T.norm(lm[kk - 3:kk + nf])
def run(net, path, events):
    x = resample_poly(np.load(path), 1, 3).astype(np.float32)
    out = {}
    for D in (130, 200, 280):
        pr = M.predict(net, [feats(x, t, D) for t, _ in events])
        out[D] = pr
    return out
if __name__ == "__main__":
    net = M.Cls(); net.load_state_dict(torch.load(sys.argv[1] if len(sys.argv) > 1 else "cls5.pt"))
    d1 = json.load(open("/home/claude/diag/d1.json"))
    ev1 = [(e["t0"], e["key"]) for e in d1["log"] if e["ev"] == "take"]
    d2 = json.load(open("/home/claude/diag/d2.json"))
    ev2 = [(e["t"], e["guess"]) for e in d2["log"] if e["ev"] == "sound"]
    for name, path, ev in [("d1 takes", "/home/claude/diag/d1.npy", ev1), ("d2 game", "/home/claude/diag/d2.npy", ev2)]:
        out = run(net, path, ev)
        for D, pr in out.items():
            pred = [NAMES[i] for i in pr.argmax(1)]
            ok = sum(p == l for p, (_, l) in zip(pred, ev))
            print(f"{name} @{D}ms: {ok}/{len(ev)} agree;", " ".join(f"{l}>{p}{pr[i].max():.2f}" for i, (p, (_, l)) in enumerate(zip(pred, ev)) if p != l)[:400])
