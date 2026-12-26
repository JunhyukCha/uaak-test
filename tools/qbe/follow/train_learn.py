# Trains the two shared judges on what dump_learn.js wrote, each sound twice (follow-along takes only / with learned takes), and writes them for the browser.
#   python3 train_learn.py base <letters.json>                  first, once: how the 127 phone odds of the letter check become 64 numbers (they go together a lot: principal components, each made equally important). Needs `dump_learn.js base`
#   python3 train_learn.py <follow.json> <letters.json> [shift] [shift2]  the judge of sound alone (every look), and the one that also has the letters (the looks at 0.28 and 0.4 s), added to the letters.json of `base`
# The two last features say how many learned takes this word and the other words have: more takes always bring the nearest one closer, for wrong sounds too, and without these numbers the judge falls for that.
# shift, shift2 (with letters) move every answer a little down or up (log odds); -0.6 and -0.7 keep reactions to other words and noises where they were with the judge before (2026-12-26, on the dev people).
import json, sys, numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
DROP = [17, 18, 22, 23, 26]      # features the judge must not use
# Closer to this word's takes can only make this word likelier (-1: smaller is better, 1: larger is better).
# Without this the judge distrusted a sound that was almost the same as a learned take (hardly anybody in the training is that alike), and a player who says a word very evenly got stuck.
BETTER = {0: -1, 1: -1, 3: -1, 4: -1, 6: -1, 7: -1, 8: -1, 9: -1, 11: -1, 12: -1, 13: 1, 14: 1, 16: 1, 30: 1, 31: 1, 32: -1, 33: -1, 35: 1, 37: -1}
def load(name):                  # -> per row 30 features and 8 of the letters (nan before 0.28 s), with the follow-along takes only / with learned takes
    X, info = [], []
    for k in range(4): X.append(np.fromfile(f"{name}.{k}.f32", np.float32).reshape(-1, 74)); info += json.load(open(f"{name}.{k}.json"))
    X = np.concatenate(X); few = np.c_[X[:, :28], np.zeros((len(X), 2), np.float32), X[:, 58:66]]; more = np.c_[X[:, 28:58], X[:, 66:74]]
    few[:, DROP] = 0; more[:, DROP] = 0
    return few, more, info
def base(out, dim=64, first=5):      # first: the steps before this one are the room before the sound
    X = np.log(np.exp(np.concatenate([np.fromfile(f"base.{k}.f32", np.float32) for k in range(4)]).reshape(-1, 127).astype(np.float64)) + 1e-7); X -= X.mean(1, keepdims=True); mu = X.mean(0)
    U, S, V = np.linalg.svd(X - mu, full_matrices=False); W = V[:dim] / (S[:dim, None] / len(X) ** 0.5); print("steps", len(X), "kept %.1f%%" % (100 * (S[:dim] ** 2).sum() / (S ** 2).sum()))
    json.dump({"dim": dim, "from": first, "mu": [float("%.4g" % v) for v in mu], "W": [float("%.4g" % v) for v in W.ravel()]}, open(out, "w"), separators=(",", ":"))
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
            if info[4 * i][4] > 280 and not top[6]: sure = ok = False      # by then it is too late for a short word
            if sure or i == calls[-1] or (ok and info[4 * i][4] == 280): c = n[top[2]]; c[0] += 1; c[1] += bool(ok or sure); c[2] += bool(ok or sure) and top[3]; break
    c, o, z = n["cmd"], n["other"], n["noise"]
    return "right %.1f%%, wrong %.1f%%, reacts to other words %.1f%%, to noises %.1f%%" % (100 * c[2] / c[0], 100 * (c[1] - c[2]) / c[0], 100 * o[1] / o[0], 100 * z[1] / z[0])
def fit(X, y, shift):
    clf = HistGradientBoostingClassifier(max_iter=400, learning_rate=0.05, max_leaf_nodes=15, l2_regularization=1.0, min_samples_leaf=40, random_state=0, monotonic_cst=[BETTER.get(k, 0) for k in range(X.shape[1])]).fit(X, y)
    six = lambda v: float("%.6g" % v) if np.isfinite(v) else 0.0; trees = []
    for (p,) in clf._predictors:
        n = p.nodes
        trees.append({"f": n["feature_idx"].tolist(), "th": [six(v) for v in n["num_threshold"]], "l": n["left"].tolist(), "r": n["right"].tolist(), "nl": n["missing_go_to_left"].astype(int).tolist(), "leaf": n["is_leaf"].astype(int).tolist(), "v": [six(v) for v in n["value"]]})
    return {"base": float(np.ravel(clf._baseline_prediction)[0]) + shift, "trees": trees, "nfeat": X.shape[1]}
if __name__ == "__main__":
    if sys.argv[1] == "base": base(sys.argv[2]); sys.exit()
    out, out2, shift, shift2 = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else -0.6, float(sys.argv[4]) if len(sys.argv) > 4 else -0.7
    few, more, info = load("train"); y = np.array([r[3] for r in info]); kind = np.array([r[2] for r in info])
    use = np.array([not r[5] for r in info]) & (kind != "near"); has = use & (more[:, 28:30].sum(1) > 0) & (kind != "none")      # a held word that goes on and the edges of a word are neither right nor wrong; the room is a short clip on repeat here, so nothing learned from it counts
    known = lambda X: ~np.isnan(X[:, 30])      # looks where the letters were there too
    sound = fit(np.r_[few[use], more[has]][:, :30], np.r_[y[use], y[has]], shift); a, b = use & known(few), has & known(more); both = fit(np.r_[few[a], more[b]], np.r_[y[a], y[b]], shift2)
    json.dump(sound, open(out, "w"), separators=(",", ":")); json.dump({**{k: v for k, v in json.load(open(out2)).items() if k in ("dim", "from", "mu", "W")}, **both}, open(out2, "w"), separators=(",", ":"))
    few, more, info = load("dev")
    for name, X in (("follow-along takes only", few), ("with learned takes", more)):
        s = odds(sound, X); k = known(X); print("dev,", name, "| sound alone:", score(s, info)); s[k] = odds(both, X[k]); print("dev,", name, "| letters too:", score(s, info))
