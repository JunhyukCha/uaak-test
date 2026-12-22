import numpy as np, itertools, sys
sys.path.insert(0, "/home/claude/zipa")
from textcheck import tid, CLS, OPT
def variants(ipa):
    U = [(tuple(sorted({tid[c] for c in CLS.get(ch, ch) if c in tid})), ch in OPT) for ch in ipa if ch in tid]
    opt = [i for i, (_, o) in enumerate(U) if o]
    for keep in itertools.product([0, 1], repeat=len(opt)):
        drop = {i for i, k in zip(opt, keep) if not k}; yield [u for i, (u, _) in enumerate(U) if i not in drop]
def ctc_viterbi(L, units):
    T = len(L); n = 2 * len(units) + 1; NEG = -1e9
    E = np.full((T, n), 0.0); E[:, 0::2] = L[:, [0]]
    for k, u in enumerate(units): E[:, 2 * k + 1] = L[:, list(u)].max(1)
    D = np.full(n, NEG); D[0] = E[0, 0]; D[1] = E[0, 1]
    skip = np.array([j % 2 == 1 and j >= 3 and units[(j - 1) // 2] != units[(j - 3) // 2] for j in range(n)])
    for t in range(1, T):
        a = D; b = np.concatenate([[NEG], D[:-1]]); c = np.concatenate([[NEG, NEG], D[:-2]]); c = np.where(skip, c, NEG)
        D = np.maximum(np.maximum(a, b), c) + E[t]
    return max(D[-1], D[-2])
def score(L, forms):
    free = L.max(1).sum(); ns = max(1, int((np.exp(L[:, 0]) < 0.5).sum()))   # frames where something is being said
    return max((ctc_viterbi(L, u) - free) / ns for f in forms for u in variants(f))
SOUNDS = {"우": ["▁u"], "이": ["▁i"], "팍": ["▁pʰak", "▁pʰa"], "벧": ["▁pet", "▁pe"]}
if __name__ == "__main__":
    res = np.load("lp.npy", allow_pickle=True).item()
    S = lambda L: {k: score(L, f) for k, f in SOUNDS.items()}
    G = [(k, S(L)) for k, L in res["genuine"]]; W = [S(L) for _, L in res["wrong"]]; A = [S(L) for _, L in res["ak"]]
    print("님 따라하기 점수:", [(k, round(s[k], 2), max(s, key=s.get)) for k, s in G])
    for thr in (-0.5, -1.0, -1.5, -2.0, -3.0):
        for margin in (0.0, 0.3):
            ok = lambda s, k: s[k] >= thr and s[k] >= max(v for j, v in s.items() if j != k) - margin
            g = np.mean([ok(s, k) for k, s in G]); w = {k: np.mean([ok(s, k) for s in W]) for k in SOUNDS}; a = {k: sum(ok(s, k) for s in A) for k in SOUNDS}
            print(f"기준 {thr}, 여유 {margin}: 님 따라하기 통과 {100*g:.0f}% | 다른 말 통과 " + ", ".join(f"{k} {100*v:.0f}%" for k, v in w.items()) + " | 악 통과 " + ", ".join(f"{k} {v}/{len(A)}" for k, v in a.items()))
