// The user's own follow-along (d1 takes) as the bank; other people's words and noises (83 sessions) as input:
// none of these is the user's 우/이/팍/벧, so every command that fires is a false trigger
const fs = require("fs"), path = require("path"), ort = require("/home/claude/eval/node_modules/onnxruntime-web"), V = require("/home/claude/bbet/voice.js"), { readWav } = require("/home/claude/eval/wav.js");
ort.env.wasm.numThreads = 1;
function readWav16(p) { const b = fs.readFileSync(p); let o = 12, pcm; while (o < b.length) { const id = b.toString("ascii", o, o + 4), sz = b.readUInt32LE(o + 4); if (id === "data") { pcm = new Float32Array(sz / 2); for (let i = 0; i < pcm.length; i++) pcm[i] = b.readInt16LE(o + 8 + 2 * i) / 32768; } o += 8 + sz + (sz & 1); } return pcm; }
(async () => {
  if (process.env.SET) for (const kv of process.env.SET.split(",")) { const [k, v] = kv.split("="); V.P[k] = +v; }
  const model = JSON.parse(fs.readFileSync("/home/claude/bbet/lib/follow.json"));
  const vad = await V.loadVad(ort, fs.readFileSync("/home/claude/eval/models/silero_vad_v5.onnx")), embed = await V.loadEmbed(ort, fs.readFileSync("/home/claude/eval/models/fingerprint.onnx"));
  const embed2 = process.env.PRESET ? await V.loadEmbed(ort, fs.readFileSync(process.env.PRESET)) : null;
  const d1 = readWav16("/home/claude/diag/d1.wav"), m1 = JSON.parse(fs.readFileSync("/home/claude/diag/d1.json"));
  const bank = V.createFollowBank(["우", "이"], model, ["우", "이", "팍", "벧"]);
  if (process.env.TEXT) { const Ph = require("/home/claude/bbet/phon.js"), run = await Ph.loadPhon(ort, fs.readFileSync("/home/claude/bbet/lib/zipa.int8.onnx")); bank.textFn = async (a) => { const L = await run(a); return Object.fromEntries(["우", "이", "팍", "벧"].map((w) => [w, Ph.score(L, w)])); }; }
  for (const e of m1.log.filter((e) => e.ev === "take")) {
    const a = Math.round((e.t0 - 1.0) * 48000), x = d1.slice(a, a + Math.round(1.9 * 48000));
    const eng = V.createEngine({ sampleRate: 48000, vad, embed, bank }); let got = null; eng.record((r) => (got = r));
    for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
    for (let j = 0; j < 100 && !got; j++) await new Promise((r) => setTimeout(r, 2));
    if (got) bank.add(e.key, got.tmpl, got.peak, false, got.embs, got.dur, got);
  }
  bank.tune();
  const root = "/home/claude/eval/sessions3", c = { word: [0, 0], noise: [0, 0] }; let fires = 0, secs = 0;
  const [sh, nsh] = (process.env.SHARD || "0/1").split("/").map(Number);
  for (const sid of fs.readdirSync(root).sort().filter((_, i) => i % nsh === sh)) {
    const meta = JSON.parse(fs.readFileSync(path.join(root, sid, "meta.json"))), x = readWav(path.join(root, sid, "play.wav")).data, ev = [];
    const eng = V.createEngine({ sampleRate: 16000, vad, embed, embed2, bank, onEvent: (e) => { if (e.type === "sound" && e.label !== "?") ev.push(e); } });
    for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
    await new Promise((r) => setTimeout(r, 5)); secs += x.length / 16000; fires += ev.length;
    for (const tr of meta.truth) { const k = tr.kind === "noise" ? "noise" : "word"; c[k][1]++; if (ev.some((e) => e.t >= tr.t0 - 0.15 && e.t <= tr.t1)) c[k][0]++; }
  }
  fs.writeFileSync(process.env.OUT || "/dev/stdout", JSON.stringify({ c, fires, secs }) + "\n");
})();
