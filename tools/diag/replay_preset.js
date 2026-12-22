// The user's recordings through the real engine with the preset model (no calibration at all)
const fs = require("fs"), ort = require("/home/claude/eval/node_modules/onnxruntime-web"), V = require(process.env.VOICE || "/home/claude/bbet/voice.js");
ort.env.wasm.numThreads = 1;
function readWav(p) { const b = fs.readFileSync(p); let o = 12, pcm; while (o < b.length) { const id = b.toString("ascii", o, o + 4), sz = b.readUInt32LE(o + 4); if (id === "data") { pcm = new Float32Array(sz / 2); for (let i = 0; i < pcm.length; i++) pcm[i] = b.readInt16LE(o + 8 + 2 * i) / 32768; } o += 8 + sz + (sz & 1); } return pcm; }
(async () => {
  const model = process.env.MODEL || "/home/claude/eval/cls/js/preset_e1.onnx";
  if (process.env.SET) for (const kv of process.env.SET.split(",")) { const [k, v] = kv.split("="); V.P[k] = +v; }
  const vad = await V.loadVad(ort, fs.readFileSync("/home/claude/eval/models/silero_vad_v5.onnx")), embed = await V.loadEmbed(ort, fs.readFileSync(model));
  const tot = { ok: 0, n: 0, wrong: 0, miss: 0, q: 0 };
  for (const name of ["d1", "d2"]) {
    const pcm = readWav(`/home/claude/diag/${name}.wav`), meta = JSON.parse(fs.readFileSync(`/home/claude/diag/${name}.json`));
    let truth = name === "d1" ? meta.log.filter((e) => e.ev === "take").map((e) => [e.t0, e.key]) : meta.log.filter((e) => e.ev === "sound").map((e) => [e.t, e.t >= 50 ? "팍" : e.guess]);
    const bank = V.createPresetBank(["우", "이", "팍", "벧"], ["우", "이"]), log = [];
    const eng = V.createEngine({ sampleRate: 48000, vad, embed, bank, onEvent: (e) => { if (e.type === "sound") log.push(e); if (e.type === "error") console.log("ERROR", e.error); } });
    for (let i = 0; i < pcm.length; i += 512) await eng.push(pcm.subarray(i, i + 512));
    await new Promise((r) => setTimeout(r, 50));
    const res = []; let ok = 0, wrong = 0, miss = 0, q = 0;
    for (const [t, l] of truth) {
      const e = log.find((x) => Math.abs(x.t - t) < 0.2);
      if (!e) { miss++; res.push(`${l}@${t.toFixed(1)}:없음`); continue; }
      if (e.label === l) ok++; else if (e.label === "?") { q++; res.push(`${l}@${t.toFixed(1)}:?(${e.guess} ${(1 - e.d).toFixed(2)})`); } else { wrong++; res.push(`${l}@${t.toFixed(1)}:${e.label}`); }
    }
    const extra = log.filter((e) => !truth.some(([t]) => Math.abs(e.t - t) < 0.2));
    console.log(`${name}: ${ok}/${truth.length} right, ${wrong} wrong, ${q} '?', ${miss} not heard; delay median ${(log.map((e) => e.at - e.t).sort((a, b) => a - b)[log.length >> 1] * 1000).toFixed(0)} ms; other sounds fired: ${extra.map((e) => e.label + "@" + e.t.toFixed(1)).join(" ")}`);
    if (process.env.VERBOSE) console.log("  ", res.join("  "));
    tot.ok += ok; tot.n += truth.length;
  }
})();
