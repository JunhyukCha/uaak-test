const fs = require("fs"), ort = require("/home/claude/eval/node_modules/onnxruntime-web"), P = require("/home/claude/bbet/phon.js");
ort.env.wasm.numThreads = 1;
(async () => {
  const run = await P.loadPhon(ort, fs.readFileSync("/home/claude/zipa/m/model.int8.onnx"));
  const meta = JSON.parse(fs.readFileSync("clips.json")), buf = fs.readFileSync("clips.f32"), all = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  const S = ["우", "이", "팍", "벧"], res = [];
  for (const m of meta) { const L = await run(all.slice(m.off, m.off + m.n)); res.push({ ...m, s: Object.fromEntries(S.map((w) => [w, P.score(L, w)])) }); }
  const G = res.filter((r) => r.kind === "genuine"), W = res.filter((r) => r.kind === "wrong"), A = res.filter((r) => r.kind === "ak");
  for (const thr of [-0.9, -1.1, -1.3]) for (const comp of [false, true]) {
    const ok = (s, k) => s[k] >= thr && (!comp || s[k] >= Math.max(...S.filter((j) => j !== k).map((j) => s[j])));
    console.log(`기준 ${thr}${comp ? " + 넷 중 1등" : " (단어 하나)"}: 님 소리 통과 ${Math.round(100 * G.filter((r) => ok(r.s, r.label)).length / G.length)}% | 다른 말 통과 ` + S.map((k) => `${k} ${Math.round(100 * W.filter((r) => ok(r.s, k)).length / W.length)}%`).join(", ") + " | 악 통과 " + S.map((k) => `${k} ${A.filter((r) => ok(r.s, k)).length}/${A.length}`).join(", "));
  }
})();
