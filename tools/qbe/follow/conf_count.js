const fs = require("fs"), path = require("path"), ort = require("/home/claude/eval/node_modules/onnxruntime-web"), V = require("/home/claude/bbet/voice.js"), { readWav } = require("/home/claude/eval/wav.js");
ort.env.wasm.numThreads = 1;
(async () => {
  const model = JSON.parse(fs.readFileSync("/home/claude/bbet/lib/follow.json")), root = "/home/claude/eval/sessions3";
  const vad = await V.loadVad(ort, fs.readFileSync("/home/claude/eval/models/silero_vad_v5.onnx")), embed = await V.loadEmbed(ort, fs.readFileSync("/home/claude/eval/models/fingerprint.onnx"));
  let n = 0, flagged = 0;
  for (const sid of fs.readdirSync(root).sort()) {
    const meta = JSON.parse(fs.readFileSync(path.join(root, sid, "meta.json"))), bank = V.createFollowBank([], model);
    for (const e of meta.enroll) { const x = readWav(path.join(root, sid, e.file)).data, eng = V.createEngine({ sampleRate: 16000, vad, embed, bank }); let got = null; eng.record((r) => (got = r)); for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512)); for (let j = 0; j < 100 && !got; j++) await new Promise((r) => setTimeout(r, 2)); if (got) bank.add(e.label, got.tmpl, got.peak, false, got.embs, got.dur, got); }
    n++; if (bank.tune().confused.length) flagged++;
  }
  console.log(`83명 중 "너무 비슷해요"가 뜨는 사람: ${flagged}/${n}`);
})();
