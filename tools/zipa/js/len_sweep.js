// run the phone model on every input length from 0.02 s to 3.6 s and report any that fail
const fs = require("fs"), ort = require("/home/claude/eval/node_modules/onnxruntime-web"), P = require("/home/claude/bbet/phon.js");
ort.env.wasm.numThreads = 1;
(async () => {
  const run = await P.loadPhon(ort, fs.readFileSync("/home/claude/bbet/lib/zipa.int8.onnx"));
  const buf = fs.readFileSync("clips.f32"), all = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  const bad = []; let n = 0;
  for (let len = 320; len <= 16000 * 3.6; len += 160 * (len < 16000 ? 1 : 3)) {
    n++;
    try { const L = await run(all.slice(5000, 5000 + len)); if (!L.length) bad.push([len, "empty"]); }
    catch (e) { bad.push([len, String(e.message || e).slice(0, 120)]); }
  }
  console.log("lengths tried", n, "failed", bad.length); console.log(bad.slice(0, 15));
})();
