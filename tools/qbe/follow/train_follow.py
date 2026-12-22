# Train the shared judge on the engine's own feature rows (other people only), export it for the browser
import json, sys, glob, numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
def load(files):
    X, Y, G, K = [], [], [], []
    for f in files:
        for s in json.load(open(f)):
            truth = s["truth"]; first = {}
            for r in s["rows"]:
                t = r["t"]; m = next((i for i, tr in enumerate(truth) if tr["t0"] - 0.15 <= t <= tr["t1"]), None)
                if m is not None and (m not in first or first[m] == t): first[m] = t
                else: m = m if m is None else -1          # a later part of an already-counted sound (its tail): not a command
                kind = "none" if m is None else "tail" if m == -1 else truth[m]["kind"]
                for row in r["rows"]:
                    X.append(row["x"]); Y.append(int(kind == "cmd" and row["l"] == truth[m]["label"])); G.append(s["sid"]); K.append(kind)
    return np.array(X, np.float32), np.array(Y), np.array(G), np.array(K)
if __name__ == "__main__":
    X, Y, G, K = load(sorted(glob.glob(sys.argv[1])))
    import os
    for c in [int(v) for v in os.environ.get("DROP", "").split(",") if v]: X[:, c] = 0   # features the judge must not use
    print("rows", X.shape, "positives", Y.sum(), {k: int((K == k).sum()) for k in set(K)})
    clf = HistGradientBoostingClassifier(max_iter=400, learning_rate=0.05, max_leaf_nodes=15, l2_regularization=1.0, min_samples_leaf=40, random_state=0).fit(X, Y)
    trees = []
    for (p,) in clf._predictors:
        n = p.nodes
        trees.append({"f": n["feature_idx"].tolist(), "th": [float(v) for v in n["num_threshold"]], "l": n["left"].tolist(), "r": n["right"].tolist(),
                      "nl": n["missing_go_to_left"].astype(int).tolist(), "leaf": n["is_leaf"].astype(int).tolist(), "v": [float(v) for v in n["value"]]})
    model = {"base": float(np.ravel(clf._baseline_prediction)[0]), "trees": trees, "nfeat": int(X.shape[1])}
    json.dump(model, open(sys.argv[2], "w"))
    np.save(sys.argv[2] + ".check.npy", np.c_[X[:200], clf.predict_proba(X[:200])[:, 1]])
    print("saved", sys.argv[2], len(trees), "trees")
