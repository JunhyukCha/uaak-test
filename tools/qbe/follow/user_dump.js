// the user's in-game sounds: judge rows of the true sound, to compare with what the judge saw in training
const fs = require("fs"), ort = require("/home/claude/eval/node_modules/onnxruntime-web"), V = require("/home/claude/bbet/voice.js");
ort.env.wasm.numThreads = 1;
function readWav(p) { const b = fs.readFileSync(p); let o = 12, pcm; while (o < b.length) { const id = b.toString("ascii", o, o + 4), sz = b.readUInt32LE(o + 4); if (id === "data") { pcm = new Float32Array(sz / 2); for (let i = 0; i < pcm.length; i++) pcm[i] = b.readInt16LE(o + 8 + 2 * i) / 32768; } o += 8 + sz + (sz & 1); } return pcm; }
(async () => {
  const model = JSON.parse(fs.readFileSync(process.argv[2]));
  const vad = await V.loadVad(ort, fs.readFileSync("/home/claude/eval/models/silero_vad_v5.onnx")), embed = await V.loadEmbed(ort, fs.readFileSync("/home/claude/eval/models/fingerprint.onnx"));
  const d1 = readWav("/home/claude/diag/d1.wav"), m1 = JSON.parse(fs.readFileSync("/home/claude/diag/d1.json"));
  const bank = V.createFollowBank(["우", "이"], model);
  for (const e of m1.log.filter((e) => e.ev === "take")) {
    const a = Math.round((e.t0 - 1.0) * 48000), x = d1.slice(a, a + Math.round(1.9 * 48000));
    const eng = V.createEngine({ sampleRate: 48000, vad, embed, bank }); let got = null; eng.record((r) => (got = r));
    for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
    for (let j = 0; j < 100 && !got; j++) await new Promise((r) => setTimeout(r, 2));
    if (got) bank.add(e.key, got.tmpl, got.peak, false, got.embs, got.dur, got);
  }
  bank.tune(); const rows = []; bank.dump = (r) => rows.push(r); V.P.traceAll = true;
  const pcm = readWav("/home/claude/diag/d2.wav"), meta = JSON.parse(fs.readFileSync("/home/claude/diag/d2.json"));
  const truth = meta.log.filter((e) => e.ev === "sound").map((e) => ({ t0: e.t - 0.05, t1: e.t + 0.4, kind: "cmd", label: e.t >= 50 ? "팍" : e.guess }));
  const eng = V.createEngine({ sampleRate: 48000, vad, embed, bank });
  for (let i = 0; i < pcm.length; i += 512) await eng.push(pcm.subarray(i, i + 512));
  await new Promise((r) => setTimeout(r, 50));
  fs.writeFileSync("user_rows.json", JSON.stringify([{ sid: "user", rows, truth, ev: [] }]));
  // takes themselves, scored leave-one-out
  console.log("LOO:", JSON.stringify(Object.fromEntries(Object.entries(bank.selfScores()).map(([D, v]) => [D, v.map((x) => +x.toFixed(2))]))));
})();
