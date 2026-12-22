# Exact-start test (same as oracle.py) with the trained fingerprints instead of MFCC-DTW
import numpy as np, soundfile as sf, json, os, sys, collections, torch
sys.path.insert(0, "/home/claude/eval"); sys.path.insert(0, "/home/claude/eval/train")
os.environ.setdefault("EPOCHS", "0")
from feat import melpow
import importlib.util
spec = importlib.util.spec_from_file_location("netdef", "/home/claude/eval/train/netdef.py"); nd = importlib.util.module_from_spec(spec); spec.loader.exec_module(nd)
net = nd.Net(); net.load_state_dict(torch.load(sys.argv[2] if len(sys.argv) > 2 else "/home/claude/eval/train/net.pt")); net.eval()
root = sys.argv[1]
Ds = [130, 200, 280]


def feat(mp, k0, noise, D):
    nf = D // 10 + 2
    seg = np.log(np.maximum(mp[max(0, k0 - 3): k0 + nf] - 2 * noise, 0.05 * noise) + 1e-10)
    x, m = nd.norm(seg)
    with torch.no_grad():
        return net(torch.from_numpy(x[None]), torch.from_numpy(m[None]))[0].numpy()


res = collections.defaultdict(lambda: [0, 0])
for sid in sorted(os.listdir(root)):
    meta = json.load(open(f"{root}/{sid}/meta.json"))
    tm = {D: [] for D in Ds}
    for e in meta["enroll"]:
        x, _ = sf.read(f"{root}/{sid}/{e['file']}", dtype="float32")
        mp = melpow(x); k0 = int(round(e["t0"] * 100)) - 2
        noise = np.percentile(mp[max(0, k0 - 70):max(5, k0 - 30)], 30, axis=0) + 1e-10
        for D in Ds: tm[D].append((e["label"], feat(mp, k0, noise, D)))
    x, _ = sf.read(f"{root}/{sid}/play.wav", dtype="float32"); mp = melpow(x)
    cond = "quiet" if meta["cond"]["bg"] == "quiet" else "noisy"
    for tr in meta["truth"]:
        if tr["kind"] != "cmd": continue
        k0 = int(round(tr["t0"] * 100)) - 2
        noise = np.percentile(mp[max(0, k0 - 70):max(5, k0 - 30)], 30, axis=0) + 1e-10
        for D in Ds:
            q = feat(mp, k0, noise, D)
            per = collections.defaultdict(list)
            for l, t in tm[D]: per[l].append(float(q @ t))
            best = max(per, key=lambda l: np.mean(sorted(per[l])[-2:]))
            for k in ((D, "all"), (D, cond)):
                res[k][0] += best == tr["label"]; res[k][1] += 1
for (D, c), (a, n) in sorted(res.items()): print(f"first {D} ms {c:5s}: {100 * a / n:.1f}% of {n}")
