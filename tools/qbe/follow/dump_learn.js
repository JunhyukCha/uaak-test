// Runs the real engine over the sessions of gen_learn.py and writes down every judge call twice: as the judge sees it with the 3 follow-along takes only, and with 1-5 takes per word learned from the play stream as well.
//   node dump_learn.js base          -> base.<0-3>.f32: what the letter check hears in 1,500 sounds of the training people (log odds of 127 phones per step), for `train_learn.py base`
//   node dump_learn.js <train|dev>   -> <train|dev>.<0-3>.f32 (per sound and word: 28 features, the same 28 with learned takes, learned takes of this word, of the others, then for the last two looks 8 of the letters and the same 8 with learned takes) + .json (what it was)
// Takes are learned as in the game, mistakes included, by the judge in lib/follow.json (MODEL=<file>: by another one). ORT=<module>: another runtime than onnxruntime-web, e.g. the native one, 2.5 times as fast. A sound never meets a learned take that was made from the very same recording.
const fs = require("fs"), path = require("path"), { fork } = require("child_process"), E = "/home/claude/eval", REPO = path.join(__dirname, "../../.."), SR = 16000;
const rand = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
async function worker([set, part, parts]) {
  const V = require(REPO + "/voice.js"), ort = require(process.env.ORT || E + "/node_modules/onnxruntime-web"); ort.env.wasm.numThreads = 1;
  const model = JSON.parse(fs.readFileSync(process.env.MODEL || REPO + "/lib/follow.json")), vad = await V.loadVad(ort, fs.readFileSync(REPO + "/lib/silero_vad_v5.onnx")), embed = await V.loadEmbed(ort, fs.readFileSync(REPO + "/lib/fingerprint.onnx"));
  const base = set === "base", { model: letters, run, phon } = await require("../../letters")(ort, V); if (base) set = "train";
  const dir = `${E}/learn_${set}`, files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort(), num = [], info = []; let good = 0, bad = 0;
  Object.assign(V.P, { learn: 1, learnMax: 8, traceAll: true });
  for (const [n, file] of files.entries()) {
    if (n % parts !== part) continue;
    const m = JSON.parse(fs.readFileSync(path.join(dir, file))), raw = fs.readFileSync(path.join(dir, m.sid + ".f32")), pcm = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), rnd = rand(n + 1);
    if (base) {                          // cut like the last look of the engine
      if (n % 3) continue;
      for (const t of m.truth.filter((x) => x.kind !== "noise").slice(0, 10)) { const a = m.play[0] + Math.round(t.t0 * SR) - V.LETTER_PRE, L = await phon(pcm.slice(a, a + V.letterLen(400))); L.slice(5).forEach((x) => num.push(...x)); }
      continue;
    }
    const bank = V.createFollowBank(m.long, model); bank.letters = letters && { ...letters, trees: null };      // what is learned here is up to the sound judge alone
    for (const [l, a, len] of m.enroll) { const x = pcm.subarray(a, a + len), eng = V.createEngine({ sampleRate: SR, vad, embed, letters: run, bank }); let got = null; eng.record((r) => (got = r));
      for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512)); for (let j = 0; j < 2000 && !got; j++) await new Promise((r) => setTimeout(r, 1)); if (got) bank.add(l, got.tmpl, got.peak, false, got.embs, got.dur, got); }
    if (Object.keys(bank.bank).length < 4 || Object.values(bank.bank).some((v) => v.length < 2)) continue;
    bank.tune(); const calc = bank.features, learn = bank.learn, at = (t) => m.truth.findIndex((x) => t >= x.t0 - 0.15 && t <= x.t1), first = {}, ls = Object.keys(bank.bank);
    bank.worth = (r) => r.raw >= 0.5;
    bank.learn = (l, r) => { const k = at(r.t0), x = m.truth[k]; const ok = x && x.kind === "cmd" && x.label === l; ok ? good++ : bad++; learn(l, r); const b = bank.bank[l][bank.bank[l].length - 1]; b.src = x && x.kind === "cmd" ? x.label + x.src : ""; b.ok = ok; };
    bank.features = (q, D, skip) => {
      const t = q.m.t, k = at(t), x = m.truth[k], full = {}, cnt = {}; let part = 0; if (k >= 0) { if (first[k] === undefined) first[k] = t; part = first[k] === t ? 0 : 1; }
      for (const l of ls) { full[l] = bank.bank[l]; bank.bank[l] = full[l].filter((b) => !b.learned); }
      const r0 = calc(q, D, skip), z0 = q.z && bank.letterFeatures(q.z, D), max = 1 + Math.floor(rnd() * 5);
      for (const l of ls) { const g = full[l].filter((b) => b.learned && !(x && x.kind === "cmd" && b.src === x.label + x.src)).slice(-max); cnt[l] = g.length; bank.bank[l] = bank.bank[l].concat(g); }
      const any = Object.values(cnt).some(Boolean), r1 = any ? calc(q, D, skip) : r0, z1 = any && q.z ? bank.letterFeatures(q.z, D) : z0, none = Array(8).fill(NaN); for (const l of ls) bank.bank[l] = full[l];
      const near = !x && m.truth.some((c) => c.kind === "cmd" && (t < c.t0 ? c.t0 - t : t - c.t1) < 0.45);      // the start or the end of a word, outside its marked time: neither right nor wrong
      const kind = !x ? (near ? "near" : "none") : x.kind === "cmd" ? (part ? "tail" : "cmd") : x.kind;
      r0.forEach((r, i) => { num.push(...r.x.slice(0, 28), ...r1[i].x.slice(0, 28), cnt[r.l], ls.filter((l) => l !== r.l).reduce((s, l) => s + cnt[l], 0) / 3, ...(z0 ? z0[i] : none), ...(z1 ? z1[i] : none)); info.push([n, r.l, kind, kind === "cmd" && r.l === x.label ? 1 : 0, D, kind === "tail" && r.l === x.label && m.long.includes(r.l) ? 1 : 0, m.long.includes(r.l) ? 1 : 0, +t.toFixed(2), q.m.split, m.cond.bg === "quiet" ? 1 : 0, q.m.maxP]); });
      return r0;
    };
    const eng = V.createEngine({ sampleRate: SR, vad, embed, letters: run, bank }), x = pcm.subarray(m.play[0], m.play[0] + m.play[1]);
    for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512)); for (let i = 0; i < 6; i++) { await V.serial(() => {}); await new Promise((r) => setTimeout(r, 2)); }
  }
  if (base) set = "base";
  fs.writeFileSync(`${set}.${part}.f32`, Buffer.from(Float32Array.from(num).buffer)); fs.writeFileSync(`${set}.${part}.json`, JSON.stringify(info)); console.log(set, part, "rows", info.length, "learned", good, "wrong", bad); process.exit(0);
}
if (process.send) worker(JSON.parse(process.argv[2])); else for (let k = 0; k < 4; k++) fork(__filename, [JSON.stringify([process.argv[2], k, 4])]);
