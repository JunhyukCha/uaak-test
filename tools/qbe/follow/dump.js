// Runs the real engine with the follow-along bank: enroll from each session's 12 takes, then play; every judge call is dumped
// (one feature row per sound) so the shared judge can be trained on exactly what the browser computes.
const fs = require("fs"), path = require("path"), ort = require(process.env.ORT || "/home/claude/eval/node_modules/onnxruntime-web"), V = require(process.env.VOICE || "/home/claude/bbet/voice.js"), { readWav } = require("/home/claude/eval/wav.js");
ort.env.wasm.numThreads = 1;
const [root, out, shard = "0", nsh = "1"] = process.argv.slice(2);
const MODEL = process.env.MODEL ? JSON.parse(fs.readFileSync(process.env.MODEL)) : null;
if (process.env.SET) for (const kv of process.env.SET.split(",")) { const [k, v] = kv.split("="); V.P[k] = +v; }
const LONG = (process.env.LONG || "").split(",").filter(Boolean);
async function enrollTake(vad, embed, bank, x, letters) {
  const eng = V.createEngine({ sampleRate: 16000, vad, embed, letters, bank }); let got = null; eng.record((r) => (got = r));
  for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
  for (let j = 0; j < 1000 && !got; j++) await new Promise((r) => setTimeout(r, 2));
  return got;
}
(async () => {
  const vad = await V.loadVad(ort, fs.readFileSync("/home/claude/eval/models/silero_vad_v5.onnx")), embed = await V.loadEmbed(ort, fs.readFileSync("/home/claude/eval/models/fingerprint.onnx")), letters = await require("../../letters")(ort, V, path.dirname(process.env.VOICE || path.join(__dirname, "../../../voice.js")));
  const res = [];
  const sids = fs.readdirSync(root).sort().filter((_, i) => i % +nsh === +shard);
  for (const sid of sids) {
    const meta = JSON.parse(fs.readFileSync(path.join(root, sid, "meta.json")));
    const bank = V.createFollowBank(LONG, MODEL); bank.letters = letters.model; let fail = 0;
    for (const e of meta.enroll) {
      const r = await enrollTake(vad, embed, bank, readWav(path.join(root, sid, e.file)).data, letters.run);
      if (r) bank.add(e.label, r.tmpl, r.peak, false, r.embs, r.dur, r); else fail++;
    }
    bank.tune();
    const rows = [], ev = []; bank.dump = (r) => rows.push(r);
    V.P.traceAll = !MODEL || process.env.TRACE === "1";
    const eng = V.createEngine({ sampleRate: 16000, vad, embed, letters: letters.run, bank, onEvent: (e) => { if (e.type === "sound") ev.push({ t: e.t, at: e.letters === undefined ? e.at : e.at + 0.06 - e.letters / 1000, label: e.label, guess: e.guess, p: 1 - e.d }); } });
    const x = readWav(path.join(root, sid, "play.wav")).data;
    for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
    for (let i = 0; i < 6; i++) { if (V.serial) await V.serial(() => {}); await new Promise((r) => setTimeout(r, 5)); }
    res.push({ sid, fail, rows, ev, truth: meta.truth });
    if (res.length % 20 === 0) console.error(shard, res.length, "/", sids.length);
  }
  fs.writeFileSync(out, JSON.stringify(res));
  console.log("done", out, res.length); process.exit(0);
})();
