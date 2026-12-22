# Which accept rule? Judge trained on half of the training people, rules tried on the other half (and on the user's rows, only to look)
import json, numpy as np, sys
from sklearn.ensemble import HistGradientBoostingClassifier
sys.path.insert(0, "/home/claude/qbe/follow"); from train_follow import load
DROP = [17, 18, 22, 23, 26]
def segs(files, clf):
    out = []   # per segment: kind, truth label, list over stages of (labels, probs)
    for f in files:
        for s in json.load(open(f)):
            truth = s["truth"]; first = {}; by = {}
            for r in s["rows"]:
                t = r["t"]; m = next((i for i, tr in enumerate(truth) if tr["t0"] - 0.15 <= t <= tr["t1"]), None)
                if m is not None and (m not in first or first[m] == t): first[m] = t
                elif m is not None: m = -1
                X = np.array([x["x"] for x in r["rows"]], np.float32); X[:, DROP] = 0
                by.setdefault(t, {"m": m, "st": []})["st"].append(([x["l"] for x in r["rows"]], clf.predict_proba(X)[:, 1]))
            for t, v in by.items():
                m = v["m"]; kind = "none" if m is None else "tail" if m == -1 else truth[m]["kind"]
                out.append((kind, truth[m]["label"] if kind == "cmd" else None, v["st"]))
    return out
Xa, Ya, _, _ = load(["tr0.json", "t2_0.json"]); Xa[:, DROP] = 0
clf = HistGradientBoostingClassifier(max_iter=400, learning_rate=0.05, max_leaf_nodes=15, l2_regularization=1.0, min_samples_leaf=40, random_state=0).fit(Xa, Ya)
held = segs(["tr1.json", "t2_1.json"], clf); user = segs(["user_rows.json"], clf)
def run(S, a, b):
    c = {"cmd": [0, 0], "other": [0, 0], "noise": [0, 0], "none": [0, 0], "tail": [0, 0]}
    for kind, lab, st in S:
        fired = None
        for ls, p in st:
            o = np.argsort(-p); p1, p2 = p[o[0]], p[o[1]] if len(o) > 1 else 0
            if p1 >= a and p1 >= b * p2 + 0.0: fired = ls[o[0]]; break
        c[kind][1] += 1; c[kind][0] += int(fired is not None and (kind != "cmd" or fired == lab))
    return {k: v[0] / max(1, v[1]) for k, v in c.items()}
print("rule (p1 >= a and p1 >= b*p2): held-out training people | user")
for a in (0.5, 0.3, 0.2, 0.12, 0.08):
    for b in (1, 3, 6, 12):
        h = run(held, a, b); u = run(user, a, b)
        print(f"a={a:<5} b={b:<3} 명령 {100*h['cmd']:.0f}% 다른말 {100*h['other']:.0f}% 잡음 {100*h['noise']:.0f}% 꼬리 {100*h['tail']:.0f}% 빈곳 {100*h['none']:.0f}% || 님 {100*u['cmd']:.0f}%")
