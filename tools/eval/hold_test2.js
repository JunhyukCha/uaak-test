// Held vowels where the voice detector loses interest after 0.3 s (forced), to check the loudness rule keeps the sound alive
const fs = require("fs"), ort = require("onnxruntime-web"), V = require("/home/claude/bbet/voice.js"), { readWav, up3 } = require("./wav.js");
ort.env.wasm.numThreads = 1;
(async () => {
  const vad0 = await V.loadVad(ort, fs.readFileSync("models/silero_vad_v5.onnx"));
  for (const f of fs.readdirSync("hold").filter((f) => f.endsWith(".wav")).sort()) {
    const x = up3(readWav("hold/" + f).data); let n = 0, firstOn = -1;
    const vad = async (i, s) => { const r = await vad0(i, s); n++; if (r[0] > 0.3 && firstOn < 0) firstOn = n; if (firstOn > 0 && n > firstOn + 10) r[0] *= 0.1; return r; };
    const eng = V.createEngine({ sampleRate: 48000, vad, bank: V.createBank() });
    let got = null; eng.record((r) => { got = r; });
    for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
    for (let k = 0; k < 50 && !got; k++) await new Promise((r) => setTimeout(r, 2));
    process.stdout.write(`${f} ${got ? got.dur.toFixed(2) : "none"}  `);
  }
  console.log();
})();
