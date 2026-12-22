// The user's own recordings: follow-along from the 12 takes in d1, then the in-game sounds in d2, through the real engine
const fs = require("fs"), ort = require("/home/claude/eval/node_modules/onnxruntime-web"), V = require(process.env.VOICE || "/home/claude/bbet/voice.js");
ort.env.wasm.numThreads = 1;
function readWav(p) { const b = fs.readFileSync(p); let o = 12, pcm; while (o < b.length) { const id = b.toString("ascii", o, o + 4), sz = b.readUInt32LE(o + 4); if (id === "data") { pcm = new Float32Array(sz / 2); for (let i = 0; i < pcm.length; i++) pcm[i] = b.readInt16LE(o + 8 + 2 * i) / 32768; } o += 8 + sz + (sz & 1); } return pcm; }
(async () => {
  if (process.env.SET) for (const kv of process.env.SET.split(",")) { const [k, v] = kv.split("="); V.P[k] = +v; }
  const model = JSON.parse(fs.readFileSync(process.env.MODEL));
  const vad = await V.loadVad(ort, fs.readFileSync("/home/claude/eval/models/silero_vad_v5.onnx")), embed = await V.loadEmbed(ort, fs.readFileSync("/home/claude/eval/models/fingerprint.onnx"));
  const d1 = readWav("/home/claude/diag/d1.wav"), m1 = JSON.parse(fs.readFileSync("/home/claude/diag/d1.json"));
  const bank = V.createFollowBank(["우", "이"], model, ["우", "이", "팍", "벧"]);
  if (process.env.TEXT) { const Ph = require("/home/claude/bbet/phon.js"), run = await Ph.loadPhon(ort, fs.readFileSync("/home/claude/bbet/lib/zipa.int8.onnx")); bank.textFn = async (a) => { const L = await run(a); return Object.fromEntries(["우", "이", "팍", "벧"].map((w) => [w, Ph.score(L, w)])); }; }
  const embed2 = process.env.PRESET ? await V.loadEmbed(ort, fs.readFileSync(process.env.PRESET)) : null;
  for (const e of m1.log.filter((e) => e.ev === "take")) {
    const a = Math.round((e.t0 - 1.0) * 48000), x = d1.slice(a, a + Math.round(1.9 * 48000));
    const eng = V.createEngine({ sampleRate: 48000, vad, embed, bank }); let got = null; eng.record((r) => (got = r));
    for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
    for (let j = 0; j < 100 && !got; j++) await new Promise((r) => setTimeout(r, 2));
    if (got) bank.add(e.key, got.tmpl, got.peak, false, got.embs, got.dur, got); else console.log("take missed", e.key, e.t0);
  }
  console.log("confused takes:", JSON.stringify(bank.tune().confused));
  const pcm = readWav("/home/claude/diag/d2.wav"), meta = JSON.parse(fs.readFileSync("/home/claude/diag/d2.json"));
  const truth = meta.log.filter((e) => e.ev === "sound").map((e) => [e.t, e.t >= 50 ? "팍" : e.guess]), log = [];
  const eng = V.createEngine({ sampleRate: 48000, vad, embed, embed2, bank, onEvent: (e) => { if (e.type === "sound") log.push(e); } });
  for (let i = 0; i < pcm.length; i += 512) await eng.push(pcm.subarray(i, i + 512));
  await new Promise((r) => setTimeout(r, 50));
  let ok = 0, wrong = 0, miss = 0, q = 0; const res = [], lat = [];
  for (const [t, l] of truth) {
    const e = log.find((x) => Math.abs(x.t - t) < 0.2);
    if (!e) { miss++; res.push(`${l}@${t.toFixed(1)}:없음`); continue; }
    if (e.label === l) { ok++; lat.push(e.at - e.t); } else if (e.label === "?") { q++; res.push(`${l}@${t.toFixed(1)}:?(${e.guess} ${(1 - e.d).toFixed(2)})`); } else { wrong++; res.push(`${l}@${t.toFixed(1)}:${e.label}`); }
  }
  const extra = log.filter((e) => e.label !== "?" && !truth.some(([t]) => Math.abs(e.t - t) < 0.2));
  lat.sort((a, b) => a - b);
  console.log(`님 게임 소리: ${ok}/${truth.length} 맞음, ${wrong} 틀림, ${q} '?', ${miss} 못 들음 | 판별 중간값 ${Math.round(lat[lat.length >> 1] * 1000)} ms | 엉뚱한 발동 ${extra.length}: ${extra.map((e) => e.label + "@" + e.t.toFixed(1)).join(" ")}`);
  if (process.env.VERBOSE) console.log("  ", res.join("  "));
})();
