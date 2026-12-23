# Trains the shared judge on what dump_learn.js wrote, each sound twice (follow-along takes only / with learned takes), and writes it for the browser.
#   python3 train_learn.py <out.json> [shift]
# The two last features say how many learned takes this word and the other words have: more takes always bring the nearest one closer, for wrong sounds too, and without these numbers the judge falls for that.
# shift moves every answer a little down or up (log odds); -0.55 keeps reactions to other words where they were with the judge before.
import json, sys, numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
DROP = [17, 18, 22, 23, 26]      # features the judge must not use
# Closer to this word's takes can only make this word likelier (-1: smaller is better, 1: larger is better).
# Without this the judge distrusted a sound that was almost the same as a learned take (hardly anybody in the training is that alike), and a player who says a word very evenly got stuck.
BETTER = {0: -1, 1: -1, 3: -1, 4: -1, 6: -1, 7: -1, 8: -1, 9: -1, 11: -1, 12: -1, 13: 1, 14: 1, 16: 1}
def load(name):
    X, info = [], []
    for k in range(4): X.append(np.fromfile(f"{name}.{k}.f32", np.float32).reshape(-1, 58)); info += json.load(open(f"{name}.{k}.json"))
    X = np.concatenate(X); few = np.c_[X[:, :28], np.zeros((len(X), 2), np.float32)]; more = X[:, 28:].copy()
    few[:, DROP] = 0; more[:, DROP] = 0
    return few, more, info
def odds(model, X):
    s = np.full(len(X), model["base"])
    for t in model["trees"]:
        f, th, l, r, leaf, v = (np.array(t[k]) for k in ("f", "th", "l", "r", "leaf", "v")); n = np.zeros(len(X), int)
        while True:
            i = np.where(leaf[n] == 0)[0]
            if not len(i): break
            k = n[i]; n[i] = np.where(X[i, f[k]] <= th[k], l[k], r[k])
        s += v[n]
    return s
def score(s, info):              # fresh sounds only, decided the way the engine does it, without the game's hints
    P = 1 / (1 + np.exp(-s)).reshape(-1, 4); sounds, n = {}, {k: [0, 0, 0] for k in ("cmd", "other", "noise")}
    for i in range(len(P)):
        a = info[4 * i]
        if not a[8] and a[2] in n: sounds.setdefault((a[0], a[7]), []).append(i)
    for calls in sounds.values():
        calls.sort(key=lambda i: info[4 * i][4])
        for i in calls:
            o = np.argsort(-P[i]); a, b = P[i][o[0]], P[i][o[1]]; top = info[4 * i + o[0]]; voice = top[6] or top[10] >= 0.5
            sure, ok = voice and a >= 0.7 and a - b >= 0.3, voice and a >= 0.3 and a - b >= 0.05
            if sure or i == calls[-1]: c = n[top[2]]; c[0] += 1; c[1] += bool(ok or sure); c[2] += bool(ok or sure) and top[3]; break
    c, o, z = n["cmd"], n["other"], n["noise"]
    return "right %.1f%%, wrong %.1f%%, reacts to other words %.1f%%, to noises %.1f%%" % (100 * c[2] / c[0], 100 * (c[1] - c[2]) / c[0], 100 * o[1] / o[0], 100 * z[1] / z[0])
if __name__ == "__main__":
    out, shift = sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else -0.55
    few, more, info = load("train"); y = np.array([r[3] for r in info]); kind = np.array([r[2] for r in info])
    use = np.array([not r[5] for r in info]) & (kind != "near"); has = use & (more[:, 28:].sum(1) > 0) & (kind != "none")      # a held word that goes on and the edges of a word are neither right nor wrong; the room is a short clip on repeat here, so nothing learned from it counts
    clf = HistGradientBoostingClassifier(max_iter=400, learning_rate=0.05, max_leaf_nodes=15, l2_regularization=1.0, min_samples_leaf=40, random_state=0, monotonic_cst=[BETTER.get(k, 0) for k in range(30)]).fit(np.r_[few[use], more[has]], np.r_[y[use], y[has]])
    six = lambda v: float("%.6g" % v) if np.isfinite(v) else 0.0; trees = []
    for (p,) in clf._predictors:
        n = p.nodes
        trees.append({"f": n["feature_idx"].tolist(), "th": [six(v) for v in n["num_threshold"]], "l": n["left"].tolist(), "r": n["right"].tolist(), "nl": n["missing_go_to_left"].astype(int).tolist(), "leaf": n["is_leaf"].astype(int).tolist(), "v": [six(v) for v in n["value"]]})
    model = {"base": float(np.ravel(clf._baseline_prediction)[0]) + shift, "trees": trees, "nfeat": 30}
    json.dump(model, open(out, "w"), separators=(",", ":"))
    few, more, info = load("dev"); print("dev, follow-along takes only:", score(odds(model, few), info)); print("dev, with learned takes:     ", score(odds(model, more), info))
