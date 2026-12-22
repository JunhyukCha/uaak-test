// The user's PC session (follow-along mode): rebuild the follow bank, replay the play part, show what the judge said at each cut
const fs = require("fs"), ort = require("/home/claude/eval/node_modules/onnxruntime-web"), V = require(process.env.VOICE || "/home/claude/bbet/voice.js");
ort.env.wasm.numThreads = 1;
function readWav(p) { const b = fs.readFileSync(p); let o = 12, pcm; while (o < b.length) { const id = b.toString("ascii", o, o + 4), sz = b.readUInt32LE(o + 4); if (id === "data") { pcm = new Float32Array(sz / 2); for (let i = 0; i < pcm.length; i++) pcm[i] = b.readInt16LE(o + 8 + 2 * i) / 32768; } o += 8 + sz + (sz & 1); } return pcm; }
(async () => {
  if (process.env.SET) for (const kv of process.env.SET.split(",")) { const [k, v] = kv.split("="); V.P[k] = +v; }
  const model = JSON.parse(fs.readFileSync(process.env.MODEL || "/home/claude/bbet/lib/follow.json"));
  const vad = await V.loadVad(ort, fs.readFileSync("/home/claude/eval/models/silero_vad_v5.onnx")), embed = await V.loadEmbed(ort, fs.readFileSync("/home/claude/eval/models/fingerprint.onnx"));
  const x = readWav("d3.wav"), info = JSON.parse(fs.readFileSync("d3.json")), T0 = info.startT, at = (t) => Math.round((t - T0) * 48000);
  const d1 = readWav("/home/claude/diag/d1.wav");
  const bank = V.createFollowBank(["우", "이"], model, ["우", "이", "팍", "벧"]);
  const embed2 = process.env.PRESET ? await V.loadEmbed(ort, fs.readFileSync(process.env.PRESET)) : null;
  const take = async (src, a) => { const w = src.slice(Math.max(0, a - 48000), a + Math.round(0.9 * 48000)); const eng = V.createEngine({ sampleRate: 48000, vad, embed, bank }); let got = null; eng.record((r) => (got = r)); for (let i = 0; i < w.length; i += 512) await eng.push(w.subarray(i, i + 512)); for (let j = 0; j < 100 && !got; j++) await new Promise((r) => setTimeout(r, 2)); return got; };
  // the user's own 팍 takes are in the file; 벧/우 takes are older than the 2-minute buffer, so clean in-game ones stand in; 이 from the earlier recording
  const plan = [["팍", x, at(69.72)], ["팍", x, at(70.8)], ["팍", x, at(71.88)], ["벧", x, at(104.88)], ["벧", x, at(121.18)], ["벧", x, at(139.03)], ["우", x, at(90.23)], ["우", x, at(94.81)], ["우", x, at(131.07)],
    ...[10.23, 11.19, 12.14].map((t) => ["이", d1, Math.round(t * 48000)])];
  for (const [k, src, a] of plan) { const r = await take(src, a); if (r) bank.add(k, r.tmpl, r.peak, false, r.embs, r.dur, r); else console.log("miss", k); }
  console.log("confused:", JSON.stringify(bank.tune().confused));
  const rows = []; bank.dump = (r) => rows.push(r); V.P.traceAll = true;
  const log = []; const eng = V.createEngine({ sampleRate: 48000, vad, embed, embed2, bank, onEvent: (e) => { if (e.type === "sound" || e.type === "cut") log.push(e); } });
  const a0 = at(76.5); for (let i = a0; i < x.length; i += 512) await eng.push(x.subarray(i, Math.min(x.length, i + 512)));
  await new Promise((r) => setTimeout(r, 50));
  const off = 76.5;
  for (const e of log) {
    const t = e.t + off;
    if (e.type === "cut") {
      const rr = rows.filter((r) => Math.abs(r.t - e.t) < 0.005);
      console.log(`  cut ${t.toFixed(2)} prev=${e.prev} -> ${e.l} p=${e.p.toFixed(2)} stage=${e.stage} | ` + rr.map((r) => `D${r.D}: ` + r.rows.map((q) => `${q.l}${V.gbm(model, q.x).toFixed(2)}`).join(" ")).join(" / "));
    } else console.log(`sound ${t.toFixed(2)} ${e.label} (guess ${e.guess} p=${(1 - e.d).toFixed(2)})${e.split ? " [cut part]" : ""}`);
  }
})();
