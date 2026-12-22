// In-game judging by spelling only (no follow-along): the player's words are 우, 이, 팍, 벧
const fs = require("fs"), path = require("path"), ort = require("/home/claude/eval/node_modules/onnxruntime-web"), V = require("/home/claude/bbet/voice.js"), Ph = require("/home/claude/bbet/phon.js"), { readWav } = require("/home/claude/eval/wav.js");
ort.env.wasm.numThreads = 1;
function readWav16(p) { const b = fs.readFileSync(p); let o = 12, pcm; while (o < b.length) { const id = b.toString("ascii", o, o + 4), sz = b.readUInt32LE(o + 4); if (id === "data") { pcm = new Float32Array(sz / 2); for (let i = 0; i < pcm.length; i++) pcm[i] = b.readInt16LE(o + 8 + 2 * i) / 32768; } o += 8 + sz + (sz & 1); } return pcm; }
const WORDS = ["우", "이", "팍", "벧"], LONG = ["우", "이"];
(async () => {
  if (process.env.SET) for (const kv of process.env.SET.split(",")) { const [k, v] = kv.split("="); V.P[k] = +v; }
  const vad = await V.loadVad(ort, fs.readFileSync("/home/claude/eval/models/silero_vad_v5.onnx")), run = await Ph.loadPhon(ort, fs.readFileSync("/home/claude/bbet/lib/zipa.int8.onnx"));
  let calls = 0, ms = 0;
  const scoreFn = async (a) => { const t = Date.now(); const L = await run(a); const r = Object.fromEntries(WORDS.map((w) => [w, Ph.score(L, w)])); ms += Date.now() - t; calls++; return r; };
  const play = async (x, rate) => { const bank = V.createTextBank(WORDS, LONG, scoreFn), ev = []; const eng = V.createEngine({ sampleRate: rate, vad, bank, onEvent: (e) => { if (e.type === "sound" || e.type === "cut") ev.push(e); } }); for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512)); await new Promise((r) => setTimeout(r, 50)); return ev; };
  const what = process.argv[2];
  if (what === "d2") {
    const x = readWav16("/home/claude/diag/d2.wav"), meta = JSON.parse(fs.readFileSync("/home/claude/diag/d2.json"));
    const truth = meta.log.filter((e) => e.ev === "sound").map((e) => [e.t, e.t >= 50 ? "팍" : e.guess]), log = (await play(x, 48000)).filter((e) => e.type === "sound");
    let ok = 0, wrong = 0, q = 0, miss = 0; const lat = [], bad = [];
    for (const [t, l] of truth) { const e = log.find((y) => Math.abs(y.t - t) < 0.2); if (!e) { miss++; bad.push(`${l}@${t.toFixed(1)}:없음`); continue; } if (e.label === l) { ok++; lat.push(e.at - e.t); } else if (e.label === "?") { q++; bad.push(`${l}@${t.toFixed(1)}:?(${e.guess})`); } else { wrong++; bad.push(`${l}@${t.toFixed(1)}:${e.label}`); } }
    const extra = log.filter((e) => e.label !== "?" && !truth.some(([t]) => Math.abs(e.t - t) < 0.2)); lat.sort((a, b) => a - b);
    console.log(`님 게임 소리: ${ok}/${truth.length} 맞음, ${wrong} 틀림, ${q} '?', ${miss} 못 들음 | 판별(소리 기준) 중간값 ${Math.round(lat[lat.length >> 1] * 1000)} ms + 계산 평균 ${Math.round(ms / calls)} ms | 엉뚱한 발동 ${extra.length}`);
    if (process.env.VERBOSE) console.log("  ", bad.join("  "));
  } else if (what === "d3") {
    const x = readWav16("/home/claude/diag3/d3.wav"), T0 = JSON.parse(fs.readFileSync("/home/claude/diag3/d3.json")).startT, a0 = Math.round((76.5 - T0) * 48000);
    const ev = await play(x.subarray(a0), 48000), snd = ev.filter((e) => e.type === "sound");
    console.log(`님 PC 파일(우~벧 시험): 우~ 뒤 벧 잡힘 ${snd.filter((e) => e.split && e.label === "벧").length}, 전체 ${JSON.stringify(snd.reduce((m, e) => ((m[e.label] = (m[e.label] || 0) + 1), m), {}))}`);
  } else if (what === "ff") {
    const root = "/home/claude/eval/sessions3", c = { word: [0, 0], noise: [0, 0] }; let fires = 0, secs = 0;
    const [sh, nsh] = (process.env.SHARD || "0/1").split("/").map(Number);
    for (const sid of fs.readdirSync(root).sort().filter((_, i) => i % nsh === sh)) {
      const meta = JSON.parse(fs.readFileSync(path.join(root, sid, "meta.json"))), x = readWav(path.join(root, sid, "play.wav")).data, ev = (await play(x, 16000)).filter((e) => e.type === "sound" && e.label !== "?");
      secs += x.length / 16000; fires += ev.length;
      for (const tr of meta.truth) { const k = tr.kind === "noise" ? "noise" : "word"; c[k][1]++; if (ev.some((e) => e.t >= tr.t0 - 0.15 && e.t <= tr.t1)) c[k][0]++; }
    }
    fs.writeFileSync(process.env.OUT, JSON.stringify({ c, fires, secs }));
  }
})();
