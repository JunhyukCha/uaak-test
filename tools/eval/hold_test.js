// How long does the engine think each held sound lasted (the calibration check needs >= 0.25 s)?
const fs = require("fs"), ort = require("onnxruntime-web"), V = require("/home/claude/bbet/voice.js"), { readWav, up3 } = require("./wav.js");
ort.env.wasm.numThreads = 1;
(async () => {
  const vad0 = await V.loadVad(ort, fs.readFileSync("models/silero_vad_v5.onnx"));
  const embed = await V.loadEmbed(ort, fs.readFileSync("models/fingerprint.onnx"));
  for (const f of fs.readdirSync("hold").filter((f) => f.endsWith(".wav")).sort()) {
    const x = up3(readWav("hold/" + f).data), probs = [];
    const vad = async (i, s) => { const r = await vad0(i, s); probs.push(r[0]); return r; };
    const eng = V.createEngine({ sampleRate: 48000, vad, embed, bank: V.createBank() });
    let got = null; eng.record((r) => { got = r; });
    for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
    for (let k = 0; k < 50 && !got; k++) await new Promise((r) => setTimeout(r, 2));
    const p = probs.slice(28, 28 + 40).map((v) => (v > 0.5 ? "#" : v > 0.25 ? "+" : "."));
    console.log(f, got ? `measured ${got.dur.toFixed(2)} s` : "NOT CAUGHT", " voice prob per 32 ms from 0.9 s:", p.join(""));
  }
})();
