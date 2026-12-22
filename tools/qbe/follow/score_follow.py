import json, sys, glob, numpy as np
c = {"cmd_ok": 0, "cmd_wrong": 0, "cmd_q": 0, "cmd_miss": 0, "cmd": 0, "other": 0, "other_fire": 0, "noise": 0, "noise_fire": 0}; lat = []; secs = 0; extra = 0
for f in sorted(glob.glob(sys.argv[1])):
    for s in json.load(open(f)):
        ev = s["ev"]; used = set()
        for tr in s["truth"]:
            e = next((i for i, x in enumerate(ev) if tr["t0"] - 0.15 <= x["t"] <= tr["t1"] and i not in used), None)
            if e is not None: used.add(e)
            x = ev[e] if e is not None else None
            if tr["kind"] == "cmd":
                c["cmd"] += 1
                if x is None: c["cmd_miss"] += 1
                elif x["label"] == tr["label"]: c["cmd_ok"] += 1; lat.append(x["at"] - x["t"])
                elif x["label"] == "?": c["cmd_q"] += 1
                else: c["cmd_wrong"] += 1
            else:
                c[tr["kind"]] += 1; c[tr["kind"] + "_fire"] += int(x is not None and x["label"] != "?")
        extra += sum(1 for i, x in enumerate(ev) if i not in used and x["label"] != "?")
pc = lambda a, b: f"{100 * c[a] / max(1, c[b]):.0f}%"
print(f"명령어 맞음 {pc('cmd_ok','cmd')} · 틀림 {pc('cmd_wrong','cmd')} · ? {pc('cmd_q','cmd')} · 못 들음 {pc('cmd_miss','cmd')} | 다른 말 오작동 {pc('other_fire','other')} · 잡음 오작동 {pc('noise_fire','noise')} | 엉뚱한 곳 발동 {extra}회 | 판별 중간값 {1000*np.median(lat) if lat else 0:.0f} ms")
