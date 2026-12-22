// Runs the browser engine (voice.js) over the real-recording sessions, exactly as the page would
const fs = require("fs"), path = require("path"), ort = require("onnxruntime-web"), V = require("/home/claude/bbet/voice.js"), { readWav, up3 } = require("./wav.js");
ort.env.wasm.numThreads = 1;
(async () => {
  const root = process.env.ROOT || "/home/claude/eval/sessions3", RATE = +(process.env.RATE || 16000);
  const vad = await V.loadVad(ort, fs.readFileSync("/home/claude/eval/models/silero_vad_v5.onnx"));
  for (const kv of (process.env.SET || "").split(",").filter(Boolean)) { const [k, v] = kv.split("="); V.P[k] = isNaN(+v) ? (v === "true" ? true : v === "false" ? false : v) : +v; }
  const embed = process.env.EMB ? await V.loadEmbed(ort, fs.readFileSync(process.env.EMB)) : null;
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  const out = {}, fails = {}, traces = {}; const t = Date.now();
  for (const sid of fs.readdirSync(root).sort()) {
    if (only && !only.test(sid)) continue;
    const meta = JSON.parse(fs.readFileSync(path.join(root, sid, "meta.json")));
    const bank = V.createBank(); let fail = 0;
    for (const en of meta.enroll) {
      let x = readWav(path.join(root, sid, en.file)).data; if (RATE === 48000) x = up3(x);
      const eng = V.createEngine({ sampleRate: RATE, vad, embed, bank: V.createBank() });
      let got = null; eng.record((r) => { got = r; });
      for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
      for (let k = 0; k < 50 && !got; k++) await new Promise((r) => setTimeout(r, 2));
      if (got) bank.add(en.label, got.tmpl, got.peak, false, got.embs); else fail++;
    }
    bank.tune();
    let x = readWav(path.join(root, sid, "play.wav")).data; if (RATE === 48000) x = up3(x);
    const ev = [];
    const ends = [];
    const eng = V.createEngine({ sampleRate: RATE, vad, embed, bank, onEvent: (e) => { if (e.type === "sound") ev.push(e); if (e.type === "end") ends.push(e); } });
    for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
    await new Promise((r) => setTimeout(r, 5));
    out[sid] = ev.map((e) => ({ t: e.t, at: e.at, label: e.label, d1: e.d, d2: e.second, best: e.guess, stage: e.stage }));
    traces[sid] = ends.filter((x) => x.trace && x.trace.length).map((x) => ({ t: x.k0 / 100, fired: x.fired, trace: x.trace }));
    fails[sid] = fail; if (process.env.VERBOSE) console.log(sid, Math.round((Date.now() - t) / 1000));
  }
  fs.writeFileSync(process.env.OUTF || "/home/claude/eval/out/v2.json", JSON.stringify({ det: out, enrollFail: fails, traces }));
  console.log("sessions", Object.keys(out).length, "calibration takes missed", Object.values(fails).reduce((a, b) => a + b, 0), "in", Math.round((Date.now() - t) / 1000), "s");
})();
