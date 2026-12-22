// how the player's own takes score against the rest (leave one out), per stage: user vs a few test people
const fs = require("fs"), path = require("path"), ort = require("/home/claude/eval/node_modules/onnxruntime-web"), V = require("/home/claude/bbet/voice.js"), { readWav } = require("/home/claude/eval/wav.js");
ort.env.wasm.numThreads = 1;
function readWav16(p) { const b = fs.readFileSync(p); let o = 12, pcm; while (o < b.length) { const id = b.toString("ascii", o, o + 4), sz = b.readUInt32LE(o + 4); if (id === "data") { pcm = new Float32Array(sz / 2); for (let i = 0; i < pcm.length; i++) pcm[i] = b.readInt16LE(o + 8 + 2 * i) / 32768; } o += 8 + sz + (sz & 1); } return pcm; }
(async () => {
  const model = JSON.parse(fs.readFileSync(process.argv[2])), root = process.argv[3], nS = +(process.argv[4] || 30);
  const vad = await V.loadVad(ort, fs.readFileSync("/home/claude/eval/models/silero_vad_v5.onnx")), embed = await V.loadEmbed(ort, fs.readFileSync("/home/claude/eval/models/fingerprint.onnx"));
  const take = async (x, rate, bank) => { const eng = V.createEngine({ sampleRate: rate, vad, embed, bank }); let got = null; eng.record((r) => (got = r)); for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512)); for (let j = 0; j < 100 && !got; j++) await new Promise((r) => setTimeout(r, 2)); return got; };
  const med = (v) => v.length ? v[v.length >> 1] : NaN, show = (o) => P => Object.entries(o).map(([D, v]) => `${D}:${med(v).toFixed(2)}`).join(" ");
  { const d1 = readWav16("/home/claude/diag/d1.wav"), m1 = JSON.parse(fs.readFileSync("/home/claude/diag/d1.json")), bank = V.createFollowBank(["우", "이"], model);
    for (const e of m1.log.filter((e) => e.ev === "take")) { const a = Math.round((e.t0 - 1.0) * 48000), r = await take(d1.slice(a, a + Math.round(1.9 * 48000)), 48000, bank); if (r) bank.add(e.key, r.tmpl, r.peak, false, r.embs, r.dur, r); }
    bank.tune(); const s = bank.selfScores(); console.log("user LOO median p:", Object.entries(s).map(([D, v]) => `${D}:${med(v).toFixed(2)} (min ${v[0].toFixed(2)})`).join(" ")); }
  const all = [];
  for (const sid of fs.readdirSync(root).sort().slice(0, nS)) {
    const meta = JSON.parse(fs.readFileSync(path.join(root, sid, "meta.json"))), bank = V.createFollowBank([], model);
    for (const e of meta.enroll) { const r = await take(readWav(path.join(root, sid, e.file)).data, 16000, bank); if (r) bank.add(e.label, r.tmpl, r.peak, false, r.embs, r.dur, r); }
    bank.tune(); const s = bank.selfScores(); all.push(med(s[280]));
  }
  all.sort((a, b) => a - b); console.log(root.split("/").pop(), "per-person LOO median p at 280 ms: 10/50/90%", [0.1, 0.5, 0.9].map((q) => all[Math.floor(q * (all.length - 1))].toFixed(2)).join(" "));
})();
