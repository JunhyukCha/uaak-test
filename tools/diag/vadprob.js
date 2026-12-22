const fs = require("fs"), ort = require("/home/claude/eval/node_modules/onnxruntime-web"), V = require("/home/claude/bbet/voice.js");
ort.env.wasm.numThreads = 1;
function readWav(p) { const b = fs.readFileSync(p); let o = 12, pcm; while (o < b.length) { const id = b.toString("ascii", o, o + 4), sz = b.readUInt32LE(o + 4); if (id === "data") { pcm = new Float32Array(sz / 2); for (let i = 0; i < pcm.length; i++) pcm[i] = b.readInt16LE(o + 8 + 2 * i) / 32768; } o += 8 + sz + (sz & 1); } return pcm; }
(async () => {
  const vad0 = await V.loadVad(ort, fs.readFileSync("/home/claude/eval/models/silero_vad_v5.onnx")); const probs = [];
  const vad = async (i, s) => { const r = await vad0(i, s); probs.push(r[0]); return r; };
  const embed = await V.loadEmbed(ort, fs.readFileSync("/home/claude/eval/cls/js/preset_e1.onnx"));
  const eng = V.createEngine({ sampleRate: 48000, vad, embed, bank: V.createPresetBank(["우","이","팍","벧"],["우","이"]), onEvent: () => {} });
  const pcm = readWav("d1.wav"); for (let i = 0; i < pcm.length; i += 512) await eng.push(pcm.subarray(i, i + 512));
  for (const t of [3.11, 6.61, 10.23, 11.19, 12.14]) { const a = Math.floor(t * 16000 / 512) - 2, b = a + 14; console.log(t, probs.slice(a, b).map((p) => p.toFixed(2)).join(" ")); }
})();
