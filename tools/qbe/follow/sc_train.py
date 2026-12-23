# Speech Commands training speakers (nobody from the validation or test lists) who said at least 4 words 5 times or more -> data/sc_train.pkl, for gen_learn.py. Reads data/raw/sc_full.tar.gz (see eval/prep_raw.py).
import tarfile, io, collections, pickle, soundfile as sf, numpy as np
R="/home/claude/data/raw/sc_full.tar.gz"
names=[]; lists=set()
t=tarfile.open(R,"r:gz")
data={}
for m in t:
    n=m.name.lstrip("./")
    if n in("validation_list.txt","testing_list.txt"): lists|=set(t.extractfile(m).read().decode().split())
    elif n.endswith(".wav") and "_nohash_" in n and not n.startswith("_"): data[n]=t.extractfile(m).read()
spk=collections.defaultdict(lambda: collections.defaultdict(list))
bad={p.split("/")[1].split("_")[0] for p in lists}
for p in sorted(data):
    w,f=p.split("/"); s=f.split("_")[0]
    if s in bad or p in lists: continue
    spk[s][w].append(p)
keep={s:dict(ws) for s,ws in spk.items() if sum(len(v)>=5 for v in ws.values())>=4 and len(ws)>=6}
out={s:{w:[data[p] for p in v] for w,v in ws.items()} for s,ws in keep.items()}
pickle.dump(out,open("/home/claude/data/sc_train.pkl","wb")); print("people",len(out))
