# "Is this take the sound written as X?"  universal phone recognizer (ZIPA small, CC BY 4.0) + the written sound turned into IPA
import numpy as np, onnxruntime as ort, torch, soundfile as sf, json, os, itertools
from lhotse.features.kaldi.extractors import Fbank, FbankConfig
from scipy.signal import resample_poly
ext = Fbank(FbankConfig(num_filters=80, dither=0.0, snip_edges=False))
sess = ort.InferenceSession("/home/claude/zipa/m/model.int8.onnx", providers=["CPUExecutionProvider"])
vocab = [l.split()[0] for l in open("/home/claude/zipa/m/tokens.txt")]; tid = {v: i for i, v in enumerate(vocab)}
def logprobs(x):
    f = ext.extract_batch([torch.from_numpy(x.astype(np.float32))], sampling_rate=16000)[0]; f = np.asarray(f, np.float32)
    o = sess.run(None, {"x": f[None], "x_lens": np.array([f.shape[0]], np.int64)}); return o[0][0][: int(o[1][0])]
# loose sound classes: a written sound allows its close neighbours (aspiration, voicing, vowel quality nearby)
CLS = {"p": "pb", "b": "bp", "t": "tdʔ", "d": "dt", "k": "kgʔ", "g": "gk", "a": "aɐɑʌ", "e": "eɛə", "ɛ": "ɛeæ", "i": "iɪ", "u": "uʊɯo", "o": "oɔu", "ʌ": "ʌəɐa", "ɯ": "ɯuɨ",
       "s": "sɕʃ", "tɕ": "tɕʨ", "l": "lɾɹr", "ɾ": "ɾlɹr", "r": "rɾlɹ", "m": "m", "n": "nŋ", "ŋ": "ŋn", "h": "hɦ", "w": "w", "j": "j"}
OPT = set("ʰːʔ▁")   # may be there or not
def units(ipa):        # -> list of (set of token ids, optional?)
    out = []
    for ch in ipa:
        if ch not in tid: continue
        s = {tid[c] for c in CLS.get(ch, ch) if c in tid}; out.append((sorted(s), ch in OPT))
    return out
def viterbi(L, U):     # best CTC path through the units (blank between, optional units may be skipped), log prob
    T = L.shape[0]; S = [0]; opt = [False]; em = [None]
    for s, o in U: S += [1, 0]; opt += [o, False]; em += [s, None]
    n = len(S); NEG = -1e9; D = np.full(n, NEG); D[0] = L[0, 0]
    def e(t, j): return L[t, 0] if S[j] == 0 else L[t, em[j]].max()
    # allow starting in the first unit, or after skipping optional ones
    j = 1
    while j < n:
        D[j] = e(0, j)
        if not opt[j]: break
        j += 2
    for t in range(1, T):
        P = D.copy(); D = np.full(n, NEG)
        for j in range(n):
            best = P[j]
            if j >= 1: best = max(best, P[j - 1])
            k = j - 2   # jump over a blank (different units), and over skippable optional units
            while k >= 1 and S[j] == 1:
                best = max(best, P[k]) if (em[k] != em[j]) else best
                if not opt[k]: break
                k -= 2
            if S[j] == 1 and j >= 2:
                k = j - 2
                while k >= 0 and (k == 0 or opt[k]):   # skip optional units right before
                    best = max(best, P[k - 1] if k >= 1 else P[0]); k -= 2
                    if k < 0: break
            D[j] = best + e(t, j)
    # end in the last unit or the final blank, or after skipping trailing optional units
    ends = [n - 1, n - 2]; j = n - 2
    while j >= 1 and opt[j]: ends += [j - 1, j - 2]; j -= 2
    return max(D[k] for k in ends if k >= 0)
def score(L, ipa):     # per frame, how far the best path for this sound is from the free best path (0 = perfect)
    return (viterbi(L, units(ipa)) - L.max(1).sum()) / len(L)
SOUNDS = {"우": ["u"], "이": ["i"], "팍": ["pʰak", "pʰa"], "벧": ["pet", "pe"]}
if __name__ == "__main__":
    res = {"genuine": [], "wrong": [], "ak": []}
    d1 = resample_poly(np.load("/home/claude/diag/d1.npy"), 1, 3); m1 = json.load(open("/home/claude/diag/d1.json"))
    for e in m1["log"]:
        if e["ev"] == "take": res["genuine"].append((e["key"], logprobs(d1[int((e["t0"] - 0.1) * 16000):int((e["t1"] + 0.15) * 16000)])))
    d3 = resample_poly(np.load("/home/claude/diag3/d3.npy"), 1, 3); m3 = json.load(open("/home/claude/diag3/d3.json")); T0 = m3["startT"]
    for e in m3["log"]:
        if e["ev"] == "take" and e["t0"] > T0 + 0.2: res["genuine"].append((e["key"], logprobs(d3[int((e["t0"] - T0 - 0.1) * 16000):int((e["t1"] - T0 + 0.15) * 16000)])))
    root = "/home/claude/eval/sessions3"
    for sid in sorted(os.listdir(root)):
        m = json.load(open(f"{root}/{sid}/meta.json"))
        for e in m["enroll"]:
            z, _ = sf.read(f"{root}/{sid}/{e['file']}", dtype="float32"); res["wrong"].append((e["label"], logprobs(z[int((e["t0"] - 0.1) * 16000):int((e["t1"] + 0.15) * 16000)])))
    for s in json.load(open("/home/claude/qbe/check/ak/ak.json")):
        z, _ = sf.read("/home/claude/qbe/check/ak/" + s["file"], dtype="float32"); res["ak"].append(("악", logprobs(z[max(0, int((s["t0"] - 0.05) * 16000)):int((s["t0"] + 0.45) * 16000)])))
    np.save("lp.npy", np.array(res, dtype=object), allow_pickle=True); print({k: len(v) for k, v in res.items()})
