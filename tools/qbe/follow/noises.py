# Room sounds and noises to train the judge with, all free to use in a game that is sold, and none of a kind the tests use:
#   - ESC-10, the part of ESC-50 that is CC BY 3.0 (https://github.com/karolpiczak/ESC-50, Karol J. Piczak): its 5 kinds that are not in the tests. The rest of ESC-50 is non-commercial and must stay out of training.
#   - the room recordings of Speech Commands (_background_noise_, CC BY 4.0, Google)
#   - sounds made here from numbers: hum, keys, knocks, clinks, breath, beeps, music, rustling, squeaks
# load(used) -> { kind: [5 s of sound at 16 kHz, ...] }; used: the kinds of the tests
import io, os, subprocess, zipfile, numpy as np, soundfile as sf
from scipy.signal import resample_poly, butter, sosfilt
RAW, SR, N = "/home/claude/data/raw", 16000, 16000 * 5
def band(x, lo, hi): return sosfilt(butter(2, [lo, min(hi, 7900)], "band", fs=SR, output="sos"), x)
def ring(r, f, decay, n=8000): t = np.arange(n) / SR; return np.sin(2 * np.pi * f * t + r.uniform(0, 6)) * np.exp(-t / decay)
def put(y, x, t): i = int(t * SR); n = min(len(x), len(y) - i); y[i:i + n] += x[:n]
def times(r, lo, hi):                 # when things happen: a gap of lo..hi seconds between them
    t, out = r.uniform(0, hi), []
    while t < 4.9: out.append(t); t += r.uniform(lo, hi)
    return out
def hum(r): f = r.choice([50, 60]) * r.uniform(.98, 1.02); t = np.arange(N) / SR; return sum(np.sin(2 * np.pi * f * k * t + r.uniform(0, 6)) / k ** r.uniform(.6, 1.6) for k in range(1, 14)) * r.uniform(.05, .5) + band(r.standard_normal(N), r.uniform(60, 300), r.uniform(700, 4000)) * r.uniform(.2, 1)
def keys(r):
    y = np.zeros(N); f = r.uniform(1200, 3500)
    for t in times(r, .07, r.uniform(.15, .45)): put(y, band(r.standard_normal(700), 700, 7000) * np.exp(-np.arange(700) / r.uniform(40, 140)) * r.uniform(.4, 1) + ring(r, f * r.uniform(.8, 1.2), .004, 700) * .6, t)
    return y
def knock(r):
    y = np.zeros(N); f = r.uniform(90, 420)
    for t in times(r, .15, r.uniform(.4, 1.6)): put(y, sum(ring(r, f * k * r.uniform(.96, 1.04), r.uniform(.015, .06)) / k for k in (1, 1.6, 2.7, 4.1)) + band(r.standard_normal(8000), 200, 2500) * np.exp(-np.arange(8000) / 90) * .7, t)
    return y
def clink(r):
    y = np.zeros(N)
    for t in times(r, .2, r.uniform(.5, 1.8)): f = r.uniform(1500, 4200); put(y, sum(ring(r, f * k, r.uniform(.03, .25)) * r.uniform(.2, 1) for k in (1, 1.51, 1.83, 2.2) if f * k < 7600) * r.uniform(.4, 1), t)
    return y
def breath(r):
    y = np.zeros(N)
    for t in times(r, .8, 2): n = int(r.uniform(.3, 1.1) * SR); put(y, band(r.standard_normal(n), r.uniform(200, 900), r.uniform(1800, 6000)) * np.sin(np.linspace(0, np.pi, n)) ** r.uniform(.6, 2), t)
    return y
def beep(r):
    y = np.zeros(N); base = r.uniform(300, 1800)
    for t in times(r, .12, r.uniform(.3, 1.2)): n = int(r.uniform(.05, .35) * SR); w = np.sin(2 * np.pi * base * r.choice([1, 1.25, 1.5, 2]) * (1 + r.uniform(-.3, .3) * np.arange(n) / n) * np.arange(n) / SR); put(y, (np.sign(w) * .4 if r.random() < .4 else w) * np.minimum(1, np.minimum(np.arange(n), np.arange(n)[::-1]) / 80), t)
    return y
def music(r):
    y = np.zeros(N); beat = r.uniform(.22, .5); root = r.uniform(90, 260)
    for i, t in enumerate(np.arange(0, 4.8, beat)):
        chord = root * 2 ** (r.choice([0, 3, 5, 7, 8]) / 12)
        for k in (1, 1.26, 1.5, 2): put(y, sum(ring(r, chord * k * h, beat * .8, int(beat * 1.6 * SR)) / h for h in (1, 2, 3)) * .25, t)
        put(y, band(r.standard_normal(1600), *((40, 160) if i % 2 == 0 else (1500, 6500))) * np.exp(-np.arange(1600) / 300) * (3 if i % 2 == 0 else .6), t)
    return y
def rustle(r): e = np.interp(np.arange(N), np.arange(0, N, 800), r.gamma(.6, 1, N // 800)); return band(r.standard_normal(N), r.uniform(900, 2500), 7800) * e
def squeak(r):
    y = np.zeros(N)
    for t in times(r, .3, 1.5): n = int(r.uniform(.08, .5) * SR); f = np.linspace(r.uniform(500, 2500), r.uniform(500, 3500), n) * (1 + .03 * np.sin(np.arange(n) / SR * 2 * np.pi * r.uniform(5, 30))); p = np.cumsum(f) / SR * 2 * np.pi; put(y, (np.sin(p) + .5 * np.sin(2 * p) + .3 * np.sin(3 * p)) * np.hanning(n), t)
    return y
def load(used):
    out = {}; z = zipfile.ZipFile(f"{RAW}/esc.zip")
    for r in z.read("ESC-50-master/meta/esc50.csv").decode().split("\n")[1:]:
        c = r.strip().split(",")
        if len(c) < 5 or c[4] != "True" or c[3] in used: continue
        x, sr = sf.read(io.BytesIO(z.read("ESC-50-master/audio/" + c[0])), dtype="float32"); out.setdefault(c[3], []).append(resample_poly(x if x.ndim == 1 else x.mean(1), 160, 441))
    if not os.path.isdir(f"{RAW}/_background_noise_"):
        subprocess.run(["tar", "xzf", f"{RAW}/sc_full.tar.gz", "-C", RAW, "./_background_noise_"], check=True)
    for n in ("doing_the_dishes", "dude_miaowing", "exercise_bike", "running_tap"):
        x = sf.read(f"{RAW}/_background_noise_/{n}.wav", dtype="float32")[0]; out[n] = [x[i:i + N] for i in range(0, len(x) - N, N // 2)]
    for f in (hum, keys, knock, clink, breath, beep, music, rustle, squeak):
        r = np.random.default_rng(len(out)); out[f.__name__] = [f(r) for _ in range(40)]
    return {k: [(x / (np.abs(x).max() + 1e-9) * .5).astype(np.float32) for x in v] for k, v in out.items()}
