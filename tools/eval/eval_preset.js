// 83 people's game-like sessions (their own words, other words, room noises): with the preset model, every one of those
// is NOT one of our four sounds, so anything that fires a command is a false trigger.
const fs = require("fs"), path = require("path"), ort = require("onnxruntime-web"), V = require("/home/claude/bbet/voice.js"), { readWav } = require("./wav.js");
ort.env.wasm.numThreads = 1;
(async () => {
  const root = process.env.ROOT || "/home/claude/eval/sessions3";
  for (const kv of (process.env.SET || "").split(",").filter(Boolean)) { const [k, v] = kv.split("="); V.P[k] = +v; }
  const vad = await V.loadVad(ort, fs.readFileSync("/home/claude/eval/models/silero_vad_v5.onnx"));
  const embed = await V.loadEmbed(ort, fs.readFileSync(process.env.MODEL || "/home/claude/eval/cls/js/preset_e1.onnx"));
  const cnt = {}, add = (k, f) => { cnt[k] = cnt[k] || { n: 0, cmd: 0, q: 0, by: {} }; cnt[k].n++; if (f) { if (f.label === "?") cnt[k].q++; else { cnt[k].cmd++; cnt[k].by[f.label] = (cnt[k].by[f.label] || 0) + 1; } } };
  let secs = 0, fires = 0; const words = {};
  for (const sid of fs.readdirSync(root).sort()) {
    const meta = JSON.parse(fs.readFileSync(path.join(root, sid, "meta.json")));
    const x = readWav(path.join(root, sid, "play.wav")).data; secs += x.length / 16000;
    const ev = [], bank = V.createPresetBank(["우", "이", "팍", "벧"], ["우", "이"]);
    const eng = V.createEngine({ sampleRate: 16000, vad, embed, bank, onEvent: (e) => { if (e.type === "sound") ev.push(e); } });
    for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
    await new Promise((r) => setTimeout(r, 5));
    fires += ev.filter((e) => e.label !== "?").length;
    for (const tr of meta.truth) {
      const f = ev.find((e) => e.t >= tr.t0 - 0.15 && e.t <= tr.t1);
      const kind = tr.kind === "noise" ? "noise" : "word";
      add(kind, f);
      if (kind === "word" && f && f.label !== "?") words[tr.label] = (words[tr.label] || 0) + 1;
    }
  }
  for (const [k, v] of Object.entries(cnt)) console.log(`${k}: ${v.n}, fired a command ${(100 * v.cmd / v.n).toFixed(1)}% ${JSON.stringify(v.by)}, '?' ${(100 * v.q / v.n).toFixed(1)}%`);
  console.log("commands fired per minute of play:", (fires / secs * 60).toFixed(2), "| words that fired most:", Object.entries(words).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([w, n]) => w + ":" + n).join(" "));
})();
