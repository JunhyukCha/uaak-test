# One written word, no other sounds to compare with: which absolute measure separates "said it" from "said something else"?
import numpy as np, sys
sys.path.insert(0, "/home/claude/zipa")
from tc_eval import variants, ctc_viterbi
from textcheck import tid, CLS
TOK = [l.split()[0] for l in open("/home/claude/zipa/m/tokens.txt")]
res = np.load("lp.npy", allow_pickle=True).item()
FORMS = {"우": ["▁u"], "이": ["▁i"], "팍": ["▁pʰak", "▁pʰa"], "벧": ["▁pet", "▁pe"]}
def measures(L, forms):
    free = L.max(1).sum(); ns = max(1, int((np.exp(L[:, 0]) < 0.5).sum())); best = None
    for f in forms:
        for u in variants(f):
            d = ctc_viterbi(L, u) - free; nu = max(1, sum(1 for x in u if x != (tid["▁"],)))
            m = (d / ns, d / nu, d)
            if best is None or m[2] > best[2]: best = m
    return best
def per(L, forms):          # phone error rate of what the recognizer wrote down vs the written sound (loose classes, ▁/ʰ/ː ignored)
    p = L.argmax(1); h = []; prev = -1
    for t in p:
        if t != prev and t != 0 and TOK[t] not in ("▁", "ʰ", "ː"): h.append(TOK[t])
        prev = t
    best = 9
    for f in forms:
        tgt = [c for c in f if c not in "▁ʰː"]
        D = np.arange(len(h) + 1, dtype=float)
        for i, c in enumerate(tgt, 1):
            P = D.copy(); D[0] = i
            for j, x in enumerate(h, 1):
                D[j] = min(P[j] + 1, D[j - 1] + 1, P[j - 1] + (0 if x in CLS.get(c, c) else 1))
        best = min(best, D[-1] / max(1, len(tgt)))
    return best
G = [(k, L) for k, L in res["genuine"]]; W = [L for _, L in res["wrong"]]; A = [L for _, L in res["ak"]]
names = ["점수/소리 프레임(지금)", "점수/글자 수", "점수 합"]
mg = [measures(L, FORMS[k]) for k, L in G]
mw = {k: [measures(L, FORMS[k]) for L in W] for k in FORMS}; ma = {k: [measures(L, FORMS[k]) for L in A] for k in FORMS}
pg = [per(L, FORMS[k]) for k, L in G]; pw = {k: [per(L, FORMS[k]) for L in W] for k in FORMS}; pa = {k: [per(L, FORMS[k]) for L in A] for k in FORMS}
for i, n in enumerate(names):
    for q in (0.9, 0.8):
        thr = np.quantile([m[i] for m in mg], 1 - q)
        print(f"{n}: 님 소리 {int(q*100)}% 통과 기준 {thr:.2f} → 다른 말 통과 " + ", ".join(f"{k} {100*np.mean([m[i] >= thr for m in mw[k]]):.0f}%" for k in FORMS) + " | 악 통과 " + ", ".join(f"{k} {sum(m[i] >= thr for m in ma[k])}/{len(A)}" for k in FORMS))
for thr in (0.34, 0.5, 0.67):
    print(f"받아 적은 발음 틀린 비율 ≤ {thr}: 님 소리 통과 {100*np.mean([x <= thr for x in pg]):.0f}% → 다른 말 통과 " + ", ".join(f"{k} {100*np.mean([x <= thr for x in pw[k]]):.0f}%" for k in FORMS) + " | 악 통과 " + ", ".join(f"{k} {sum(x <= thr for x in pa[k])}/{len(A)}" for k in FORMS))
print("님 소리 받아 적은 틀린 비율:", [(k, round(x, 2)) for (k, _), x in zip(G, pg)])
print("--- 게임처럼 소리 4개가 있을 때: 글자당 점수 기준 + 넷 중 1등")
S = list(FORMS)
gs = [{j: measures(L, FORMS[j])[1] for j in S} for _, L in G]; ws = [{j: measures(L, FORMS[j])[1] for j in S} for L in W]; as_ = [{j: measures(L, FORMS[j])[1] for j in S} for L in A]
for thr in (-0.8, -1.13, -1.5):
    ok = lambda s, k: s[k] >= thr and s[k] >= max(s[j] for j in S if j != k)
    print(f"기준 {thr}: 님 소리 통과 {100*np.mean([ok(s, k) for (k, _), s in zip(G, gs)]):.0f}% → 다른 말 통과 " + ", ".join(f"{k} {100*np.mean([ok(s, k) for s in ws]):.0f}%" for k in S) + " | 악 통과 " + ", ".join(f"{k} {sum(ok(s, k) for s in as_)}/{len(A)}" for k in S))
print("--- 글자당 점수 기준 + 넷 중 1등은 예전 방식(프레임당)으로")
gf = [{j: measures(L, FORMS[j])[0] for j in S} for _, L in G]; wf = [{j: measures(L, FORMS[j])[0] for j in S} for L in W]; af = [{j: measures(L, FORMS[j])[0] for j in S} for L in A]
for thr in (-1.13, -1.5):
    ok = lambda u, f, k: u[k] >= thr and f[k] >= max(f[j] for j in S if j != k)
    print(f"기준 {thr}: 님 소리 통과 {100*np.mean([ok(u, f, k) for (k, _), u, f in zip(G, gs, gf)]):.0f}% → 다른 말 통과 " + ", ".join(f"{k} {100*np.mean([ok(u, f, k) for u, f in zip(ws, wf)]):.0f}%" for k in S) + " | 악 통과 " + ", ".join(f"{k} {sum(ok(u, f, k) for u, f in zip(as_, af))}/{len(A)}" for k in S))
