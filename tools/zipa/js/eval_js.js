// the browser code (phon.js + onnxruntime-web) on the same material as the Python test
const fs = require("fs"), ort = require("/home/claude/eval/node_modules/onnxruntime-web"), P = require("/home/claude/bbet/phon.js");
ort.env.wasm.numThreads = 1;
(async () => {
  const run = await P.loadPhon(ort, fs.readFileSync("/home/claude/zipa/m/model.int8.onnx"));
  const meta = JSON.parse(fs.readFileSync("clips.json")), buf = fs.readFileSync("clips.f32"), all = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  const S = ["우", "이", "팍", "벧"], res = []; let ms = 0;
  for (const m of meta) { const t = Date.now(); const L = await run(all.slice(m.off, m.off + m.n)); ms += Date.now() - t; res.push({ ...m, s: Object.fromEntries(S.map((w) => [w, P.score(L, w)])) }); }
  console.log("평균 처리 시간", Math.round(ms / meta.length), "ms (node wasm, 1 thread)");
  fs.writeFileSync("js_scores.json", JSON.stringify(res.map(({ off, n, ...r }) => r)));
  for (const thr of [-0.5, -0.8, -1.0, -1.5]) {
    const ok = (s, k) => s[k] >= thr && s[k] >= Math.max(...S.filter((j) => j !== k).map((j) => s[j]));
    const G = res.filter((r) => r.kind === "genuine"), W = res.filter((r) => r.kind === "wrong"), A = res.filter((r) => r.kind === "ak");
    console.log(`기준 ${thr}: 님 따라하기 통과 ${Math.round(100 * G.filter((r) => ok(r.s, r.label)).length / G.length)}% | 다른 말 통과 ` + S.map((k) => `${k} ${Math.round(100 * W.filter((r) => ok(r.s, k)).length / W.length)}%`).join(", ") + " | 악 통과 " + S.map((k) => `${k} ${A.filter((r) => ok(r.s, k)).length}/${A.length}`).join(", "));
  }
})();
