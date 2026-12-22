# Scores an engine's commands against what was really said.
import json, sys, glob, os, numpy as np, collections
import os
root = os.environ.get("ROOT", "/home/claude/eval/sessions")
def score(det, sids=None, verbose=False):
    n = collections.Counter(); lat = []; per = {}
    for sid in sorted(det):
        if sids and sid not in sids: continue
        meta = json.load(open(f"{root}/{sid}/meta.json"))
        ds = [d for d in det[sid] if d["label"] != "?"]
        used = set()
        s = collections.Counter()
        for tr in meta["truth"]:
            hit = [i for i, d in enumerate(ds) if tr["t0"] - 0.15 <= d["t"] <= tr["t1"] + 0.05]
            used.update(hit)
            if tr["kind"] == "cmd":
                s["cmd"] += 1
                if not hit: s["missed"] += 1
                elif ds[hit[0]]["label"] == tr["label"]:
                    s["right"] += 1; lat.append((ds[hit[0]]["at"] - tr["t0"]) * 1000)
                    if len(hit) > 1: s["double"] += 1
                else: s["wrong"] += 1
            else:
                s[tr["kind"]] += 1
                if hit: s["false_" + tr["kind"]] += 1
        s["false_silence"] = len(ds) - len(used)
        dur = max(t["t1"] for t in meta["truth"]) + 1
        s["minutes"] = dur / 60
        per[sid] = s; n.update(s)
    r = {
        "commands": n["cmd"],
        "right %": round(100 * n["right"] / n["cmd"], 1),
        "wrong %": round(100 * n["wrong"] / n["cmd"], 1),
        "missed %": round(100 * n["missed"] / n["cmd"], 1),
        "double %": round(100 * n["double"] / n["cmd"], 1),
        "noise -> command %": round(100 * n["false_noise"] / max(1, n["noise"]), 1),
        "other word -> command %": round(100 * n["false_other"] / max(1, n["other"]), 1),
        "phantom per min": round(n["false_silence"] / n["minutes"], 2),
        "delay ms median/90%": [round(float(np.median(lat))), round(float(np.percentile(lat, 90)))] if lat else None,
    }
    return r, per
if __name__ == "__main__":
    d = json.load(open(sys.argv[1]))
    det = d["det"]
    r, per = score(det)
    print(json.dumps(r, ensure_ascii=False))
    for g in ("sc_", "am_"):
        print(" ", g, json.dumps(score(det, {s for s in det if s.startswith(g)})[0], ensure_ascii=False))
    for c in ("quiet", "noisy"):
        ss = {s for s in det if (json.load(open(f"{root}/{s}/meta.json"))["cond"]["bg"] == "quiet") == (c == "quiet")}
        print(" ", c, json.dumps(score(det, ss)[0], ensure_ascii=False))
    if "enrollFail" in d: print("  calibration takes not caught:", sum(d["enrollFail"].values()), "of", 83 * 12)
