# People for play_sim.js: per person the 12 follow-along takes, more takes of the same four words to play with, other words, other people's words, noises and the sound of the room.
#   python3 play_people.py <test|dev> [part] [parts]   -> people_<test|dev>/<person>.json + .f32 (all sounds one after another, 16 kHz)
# test: the same 83 people as gen.py. dev: 73 other people (validation split of Speech Commands, AudioMNIST 31-60), to try numbers on.
# right and left are held words, so their takes are stretched to about three times their length (as in browser/match_test.js).
import json, os, sys, subprocess, runpy, numpy as np
from scipy.signal import resample_poly, fftconvolve
SET = sys.argv[1]; PART, PARTS = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, 1)
TAKES = int(os.environ.get("TAKES", 8))          # how many other takes of each word to play with, where a person has that many (AudioMNIST: up to 47); more than 8 go to their own folder
SHIFT = os.environ.get("SHIFT") == "1"          # everybody gets carried away: in the game each person is faster, higher and more shouted than in the follow-along, always in the same way
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = f"/home/claude/eval/people_{SET}" + (str(TAKES) if TAKES > 8 else "") + ("x" if SHIFT else ""); os.makedirs(OUT, exist_ok=True)
# gen.py knows how to read, cut and mix the recordings; its people are caught here instead of being written as sessions
os.environ.update(GAMELIKE="1", OUT="/tmp/none")
src = open(os.path.join(HERE, "gen.py")).read()
if SET == "dev":
    src = src.replace("sc/sc_test.npz", "sc/sc_dev.npz").replace("sc/sc_good.json", "sc/sc_devgood.json").replace("data/AudioMNIST/data", "data/AudioMNIST2/data").replace("random.Random(7)", "random.Random(77)").replace("default_rng(7)", "default_rng(77)")
src = src.replace("for r in range(10)]", f"for r in range({max(15, TAKES + 3)})]").replace("    on = np.where(e > thr)[0]\n", "    on = np.where(e > thr)[0]\n    if not len(on): return 0, len(x)\n")
g = {"__name__": "gen", "__file__": "gen.py"}; people = []
head, tail = src.split("# Speech Commands: 53 different people")
exec(head, g); g["build"] = lambda sid, takes, others, cond: people.append((sid, takes, others, cond)); exec("# Speech Commands: 53 different people" + tail, g)
SR, rng = 16000, np.random.default_rng(5)
trim, level, background = g["trim"], g["level"], g["background"]

def held(x):                      # a held word: the same take, stretched, its loudness evened out
    p = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", "16000", "-ac", "1", "-i", "-", "-af", "atempo=0.5,atempo=0.62,dynaudnorm=f=60:g=5", "-f", "f32le", "-ar", "16000", "-"], input=x.astype(np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(p.stdout, np.float32).copy()
def excited(x):                   # in the game a word comes out a little faster or slower, higher or lower, and sometimes shouted
    x = resample_poly(x, int(round(100 / (rng.uniform(0.94, 1.07) * (carried if SHIFT else 1)))), 100).astype(np.float32)
    if SHIFT: return np.tanh(x / (np.abs(x).max() + 1e-9) * rng.uniform(1.5, 3)).astype(np.float32)
    return np.tanh(x / (np.abs(x).max() + 1e-9) * rng.uniform(1.5, 3)).astype(np.float32) if rng.random() < 0.2 else x

for k, (sid, takes, others, cond) in enumerate(people):
    if k % PARTS != PART: continue
    rng = np.random.default_rng(1000 + k); g["rng"].seed(k); g["nrng"] = np.random.default_rng(k)
    rir = g["room"]() if cond["reverb"] else None; carried = 1.07 + 0.09 * (k * 0.618 % 1)
    wet = lambda x: x if rir is None else fftconvolve(x, rir)[: len(x) + len(rir) // 2].astype(np.float32)
    acts = dict(zip(["jump", "right", "left", "action"], takes)); out = {"sid": sid, "cond": cond, "words": acts, "enroll": [], "takes": {}, "others": [], "friends": [], "noise": []}; data = []; at = 0
    def put(x):
        global at
        x = np.asarray(x, np.float32); data.append(x); at += len(x); return [at - len(x), len(x)]
    out["bg"] = put(background(cond["bg"], 40 * SR))
    for act, w in acts.items():
        long = act in ("right", "left"); clips = [held(trim(c, 0.03)) if long else trim(c) for c in takes[w][:TAKES + 3]]
        for c in clips[:3]:
            x = wet(level(c, rng.uniform(-16, -6))); s = background(cond["bg"], len(x) + int(1.6 * SR)); i = int(0.8 * SR); s[i:i + len(x)] += x; out["enroll"].append([act, *put(s)])
        rest = clips[3:]; out["takes"][act] = []
        for j in range(max(6, len(rest))):          # the few people with only one or two takes left say them again, each time a bit differently
            c = excited(rest[j % len(rest)]); a, b = g["span"](c); out["takes"][act].append([*put(wet(level(c, 0))), int(a), int(b), j % len(rest)])
    for c in others[:8]: out["others"].append(put(wet(level(trim(c), 0))))
    for _ in range(8):
        o = people[rng.integers(len(people))]
        if o[0] != sid and o[2]: out["friends"].append(put(wet(level(trim(o[2][rng.integers(len(o[2]))]), 0))))
    for cat in g["EVENTS"]: out["noise"].append([cat, *put(wet(level(g["noise_event"](cat), 0)))])
    np.concatenate(data).tofile(f"{OUT}/{sid}.f32"); json.dump(out, open(f"{OUT}/{sid}.json", "w"))
print(SET, "people", len(people), "part", PART)
