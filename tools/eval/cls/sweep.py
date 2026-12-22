# Accept rule: best of the four commands, accepted when its probability >= thr. Sweep thr: user recall vs false triggers.
import numpy as np, json, sys, torch
sys.path.insert(0, "/home/claude/eval/cls"); import cls5 as M, test_user as U
net = M.Cls(); net.load_state_dict(torch.load(sys.argv[1])); NAMES = U.NAMES
d1 = json.load(open("/home/claude/diag/d1.json")); ev1 = [(e["t0"], e["key"]) for e in d1["log"] if e["ev"] == "take"]
d2 = json.load(open("/home/claude/diag/d2.json")); ev2 = [(e["t"], e["guess"]) for e in d2["log"] if e["ev"] == "sound"]
# in d2 the user was saying 팍 from 50 s on (old engine guessed other things there)
ev2 = [(t, "팍" if t >= 50 else l) for t, l in ev2]
vi = np.where(~M.tr)[0]
for D in (130, 200, 280):
    o1 = U.run(net, "/home/claude/diag/d1.npy", ev1)[D]; o2 = U.run(net, "/home/claude/diag/d2.npy", ev2)[D]
    pt = M.predict(net, [M.fixed(M.TP[k], D, seed=k) for k in vi]); yt = M.TY[vi]
    pn = M.predict(net, [M.fixed(M.T.P[k], D, seed=int(k)) for k in M.NEG_VAL[:2000]])
    line = []
    for thr in (0.15, 0.25, 0.35, 0.5):
        def acc(pr, labels):
            c = pr[:, :4].argmax(1); p = pr[np.arange(len(pr)), c]
            return np.mean([(p[i] >= thr) and NAMES[c[i]] == labels[i] for i in range(len(pr))])
        a1 = acc(o1, [l for _, l in ev1]); a2 = acc(o2, [l for _, l in ev2])
        cm = yt < 4; at = acc(pt[cm], [NAMES[y] for y in yt[cm]])
        fp_w = np.mean(pn[:, :4].max(1) >= thr); fp_t = np.mean(pt[~cm][:, :4].max(1) >= thr)
        line.append(f"thr {thr}: d1 {a1:.2f} d2 {a2:.2f} ttsval {at:.2f} | words->cmd {fp_w:.3f} ttsneg->cmd {fp_t:.2f}")
    print(f"@{D}ms\n  " + "\n  ".join(line), flush=True)
