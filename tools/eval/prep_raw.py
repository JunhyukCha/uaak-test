# The same test material as prep_test_data.py, from the original archives, plus other people to try numbers on. Put these into data/raw/ first:
#   sc_full.tar.gz  https://storage.googleapis.com/download.tensorflow.org/data/speech_commands_v0.02.tar.gz (2.4 GB)
#   esc.zip         https://codeload.github.com/karolpiczak/ESC-50/zip/refs/heads/master
#   amnist.zip      https://codeload.github.com/soerenab/AudioMNIST/zip/refs/heads/master
# -> sc_test.npz, esc_sel.npz, AudioMNIST (people 1-30); for trying numbers: sc_dev.npz + sc_devgood.json (validation speakers, the judge was not trained on them), AudioMNIST2 (people 31-60)
import collections, io, json, os, tarfile, zipfile, numpy as np, soundfile as sf
R = "/home/claude/data/raw"; D = "/home/claude/data"
CATS = """breathing brushing_teeth can_opening clapping clock_tick coughing crying_baby dog door_wood_knock drinking_sipping engine footsteps
glass_breaking keyboard_typing laughing mouse_click pouring_water rain sneezing snoring vacuum_cleaner washing_machine wind""".split()
def read(b):
    x, sr = sf.read(io.BytesIO(b), dtype="float32"); x = x.mean(1) if x.ndim > 1 else x
    if sr == 16000: return x
    n = len(x) * 16000 // sr
    return np.interp(np.arange(n) * sr / 16000, np.arange(len(x)), x).astype(np.float32)
z = zipfile.ZipFile(f"{R}/esc.zip"); rows = z.read("ESC-50-master/meta/esc50.csv").decode().split("\n")[1:]
n = collections.Counter(); esc = {}; os.makedirs(f"{D}/esc", exist_ok=True)
for r in rows:
    if not r.strip(): continue
    f, _, _, cat = r.split(",")[:4]
    if cat in CATS: esc[f"{cat}|{n[cat]}"] = read(z.read("ESC-50-master/audio/" + f)); n[cat] += 1
np.savez(f"{D}/esc/esc_sel.npz", **esc); print("noise clips", len(esc))
z = zipfile.ZipFile(f"{R}/amnist.zip")
for m in z.namelist():
    p = m.split("/")
    if len(p) == 4 and p[1] == "data" and p[3].endswith(".wav"):
        out = f"{D}/{'AudioMNIST' if int(p[2]) <= 30 else 'AudioMNIST2'}/data/{p[2]}"; os.makedirs(out, exist_ok=True)
        open(f"{out}/{p[3]}", "wb").write(z.read(m))
print("AudioMNIST ok")
good = json.load(open(f"{D}/sc/sc_good.json")); want = {p for d in good.values() for v in d.values() for p in v}
t = tarfile.open(f"{R}/sc_full.tar.gz", "r:gz"); test, dev, lists = {}, {}, {}
for m in t:
    n_ = m.name.lstrip("./")
    if n_ in ("validation_list.txt", "testing_list.txt"): lists[n_] = set(t.extractfile(m).read().decode().split())
spk = collections.defaultdict(lambda: collections.defaultdict(list))
for p in sorted(lists["validation_list.txt"]): w, f = p.split("/"); spk[f.split("_")[0]][w].append(p)
dgood = {s: {w: v for w, v in ws.items() if len(v) >= 4} for s, ws in spk.items()}; dgood = {s: ws for s, ws in dgood.items() if len(ws) >= 4}
dwant = {p for ws in dgood.values() for v in ws.values() for p in v}
t = tarfile.open(f"{R}/sc_full.tar.gz", "r:gz")
for m in t:
    n_ = m.name.lstrip("./"); k = "speech_commands_v2/" + n_
    if k in want: test[k.replace("/", "|")] = read(t.extractfile(m).read())
    elif n_ in dwant: dev[k.replace("/", "|")] = read(t.extractfile(m).read())
np.savez(f"{D}/sc/sc_test.npz", **test); np.savez(f"{D}/sc/sc_dev.npz", **dev)
json.dump({s: {w: ["speech_commands_v2/" + p for p in v] for w, v in ws.items()} for s, ws in dgood.items()}, open(f"{D}/sc/sc_devgood.json", "w"))
print("test clips", len(test), "of", len(want), "| dev clips", len(dev), "people", len(dgood))
