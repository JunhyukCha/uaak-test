# Rebuilds the two test-material files gen.py reads, from public recordings:
#   data/sc/sc_test.npz   every clip of the Speech Commands v2 test split (as parquet: columns path, label, opus)
#   data/esc/esc_sel.npz  23 ESC-50 categories (all 40 clips each) at 16 kHz; the other 27 are kept for training only
import io, os, sys, collections, numpy as np, soundfile as sf, pyarrow.parquet as pq
D = "/home/claude/data"; OUT = sys.argv[1] if len(sys.argv) > 1 else D
CATS = """breathing brushing_teeth can_opening clapping clock_tick coughing crying_baby dog door_wood_knock drinking_sipping engine footsteps
glass_breaking keyboard_typing laughing mouse_click pouring_water rain sneezing snoring vacuum_cleaner washing_machine wind""".split()
def read(b):
    x, sr = sf.read(io.BytesIO(b), dtype="float32"); x = x.mean(1) if x.ndim > 1 else x
    if sr == 16000: return x
    n = len(x) * 16000 // sr   # linear interpolation, as the published scores were measured with
    return np.interp(np.arange(n) * sr / 16000, np.arange(len(x)), x).astype(np.float32)
os.makedirs(f"{OUT}/sc", exist_ok=True); os.makedirs(f"{OUT}/esc", exist_ok=True)
sc = {r["path"].replace("/", "|"): read(r["opus"]["bytes"]) for r in pq.read_table(f"{D}/sc/test.parquet").to_pylist()}
np.savez(f"{OUT}/sc/sc_test.npz", **sc); print("speech commands test clips", len(sc))
n = collections.Counter(); esc = {}
for f in ("0", "1"):
    for r in pq.read_table(f"{D}/esc/{f}.parquet", columns=["category", "audio"]).to_pylist():
        c = r["category"]
        if c in CATS: esc[f"{c}|{n[c]}"] = read(r["audio"]["bytes"]); n[c] += 1
np.savez(f"{OUT}/esc/esc_sel.npz", **esc); print("noise clips", len(esc))
