# Two versions of the engine in the simulated games, person by person: the mean difference and how far off it may be (95%).
#   python3 compare.py old0.json,old1.json new0.json,new1.json      files of play_sim.js (JSON_OUT), one per SEED, in the same order. Take 3 seeds or more: falls differ a lot from game to game.
# Why per person: somebody whose word is not heard says it again and again, so in a count of all shouts together a few stuck people outweigh the rest.
import json, sys, numpy as np
from collections import defaultdict
def plays(files):
    D = defaultdict(list)
    for f in files.split(","):
        for l in open(f):
            for c in json.loads(l)["plays"]: D[c["sid"]].append(c)
    return D
total = lambda C, k: sum(c.get(k, 0) for c in C)
part = lambda a, b: lambda C: 100 * total(C, a) / total(C, b) if total(C, b) else np.nan
minute = lambda k: lambda C: 60 * total(C, k) / total(C, "now")
def word(w):
    def f(C): n, r = np.sum([c["by"].get(w, [0, 0]) for c in C], 0); return 100 * r / n if n else np.nan
    return f
ROWS = {"heard right %": part("right", "cmd"), **{f"  {w} %": word(w) for w in ("jump", "right", "left", "action")}, "taken for another word %": part("wrong", "cmd"), "reacts to talk %": part("talkFire", "talk"), "reacts to noise %": part("noiseFire", "noise"),
        "odd moves / min": minute("odd"), "falls / min": minute("falls"), "finished %": lambda C: 100 * np.mean([c["done"] for c in C]), "seconds": lambda C: np.mean([c["sec"] for c in C]), "stars": lambda C: np.mean([c["stars"] for c in C])}
A, B = plays(sys.argv[1]), plays(sys.argv[2]); P = sorted(set(A) & set(B)); print(len(P), "people")
for name, f in ROWS.items():
    x, y = (np.array([f(D[p]) for p in P], float) for D in (A, B)); ok = ~np.isnan(x) & ~np.isnan(y); d = (y - x)[ok]
    print(f"{name:26s}{x[ok].mean():7.2f} -> {y[ok].mean():6.2f}   {d.mean():+.2f} ± {1.96 * d.std() / len(d) ** .5:.2f}")
