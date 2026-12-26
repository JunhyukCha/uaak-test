// The last look of the sound engine (voice.js, letters) without a browser or models: tones instead of words, made-up answers instead of the letter check. 2 seconds.
//   node tools/test/voice_test.js
const V = require("../../voice.js"), fs = require("fs"), path = require("path"), assert = require("assert");
const SR = 16000, model = JSON.parse(fs.readFileSync(path.join(__dirname, "../../lib/follow.json")));
const TONES = { jump: 300, right: 700, left: 1500, action: 3000 }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
let seed = 1; const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.002;
const tone = (f, sec) => { const x = new Float32Array(Math.round((sec + 1.6) * SR)).map(noise), a = 0.8 * SR; for (let i = 0; i < sec * SR; i++) x[a + i] += 0.3 * Math.min(1, i / 80, (sec * SR - i) / 80) * (Math.sin((2 * Math.PI * f * i) / SR) + 0.4 * Math.sin((4 * Math.PI * f * i) / SR)); return x; };
const vad = async (x, s) => [Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length) > 0.02 ? 0.95 : 0.02, s];
const embed = async (x) => { const e = new Float32Array(26); for (let i = 0; i < 34 * 26; i++) e[i % 26] += x[i]; const n = Math.hypot(...e) || 1; return e.map((v) => v / n); };
const spec = (k) => Array.from({ length: 22 }, () => Float32Array.from({ length: 4 }, (_, i) => +(i === k)));      // "letters" of word k
// the letters say yes to the word whose letters are the same (feature 30: how alike they are on average)
const yes = { base: 0, trees: [{ f: [30, 0, 0], th: [0.5, 0, 0], l: [1, 0, 0], r: [2, 0, 0], nl: [1, 0, 0], leaf: [0, 1, 1], v: [0, -3, 3] }] };
async function send(eng, x, real) { for (let i = 0; i < x.length; i += 512) { await eng.push(x.subarray(i, i + 512)); if (real) await wait(real); } await wait(5); }
async function setup(letters, { old = false } = {}) {      // a bank with 3 takes of each tone, and an engine that listens with it
  const bank = V.createFollowBank(["right", "left"], model); bank.letters = letters && yes; let k = 0;
  for (const [l, f] of Object.entries(TONES)) { for (let n = 0; n < 3; n++) {
    let got = null; const eng = V.createEngine({ sampleRate: SR, vad, embed, bank, letters: letters && (async () => spec(k)) }); eng.record((r) => (got = r)); await send(eng, tone(f * (1 + 0.01 * n), 0.3)); assert(got, "no take of " + l);
    if (old) { got.tmpl = got.tmpl.slice(0, 45); delete got.embs[400]; delete got.loud[400]; got.z = null; }
    bank.add(l, got.tmpl, got.peak, false, got.embs, got.dur, got); } k++; }
  bank.tune(); const heard = [], errors = [], asked = [];
  const eng = V.createEngine({ sampleRate: SR, vad, embed, bank, letters: letters && ((x) => { asked.push(x.length); return letters(x); }), onEvent: (e) => { if (e.type === "sound") heard.push(e); if (e.type === "error") errors.push(e); } });
  return { bank, eng, heard, asked, errors };
}
const tests = {
  async "a clear sound is decided early and never asks the letters"() { const s = await setup(async () => spec(0)); V.P.learn = 0; await send(s.eng, tone(300, 0.3)); assert.equal(s.heard[0].label, "jump"); assert(s.heard[0].stage < 2); assert.equal(s.asked.length, 0); },
  async "at 0.28 s a word the sound judge is clear enough about does not wait for the letters"() {
    const s = await setup(async () => spec(2)); V.P.fSure = 2; V.P.learn = 0; await send(s.eng, tone(300, 0.3)); assert.deepEqual(s.asked, []); assert.deepEqual(s.heard.map((e) => [e.label, e.stage, e.letters]), [["jump", 2, undefined]]); },
  async "an unclear sound asks once, with its whole 0.28 s even when it is over sooner, and the letters decide"() {
    const s = await setup(async () => spec(2)); V.P.fSure = 2; V.P.learn = 0; await send(s.eng, tone(500, 0.15)); assert.deepEqual(s.asked, [7440]); assert.equal(s.heard.length, 1); assert.equal(s.heard[0].label, "left"); assert.equal(s.heard[0].stage, 2); assert(s.heard[0].letters >= 0); },
  async "a held word still unclear at 0.28 s is looked at once more at 0.4 s"() {
    const s = await setup(async (x) => spec(x.length > 7440 ? 1 : 9)); V.P.fSure = 2; V.P.learn = 0; await send(s.eng, tone(500, 0.6)); assert.deepEqual(s.asked, [7440, 9360]); assert.deepEqual(s.heard.map((e) => [e.label, e.stage]), [["right", 3]]); },
  async "a short word is never decided that late: better not at all"() {
    const s = await setup(async (x) => spec(x.length > 7440 ? 0 : 9)); V.P.fSure = 2; V.P.learn = 0; await send(s.eng, tone(500, 0.6)); assert.equal(s.asked.length, 2); assert(s.heard.every((e) => e.label === "?")); },
  async "no answer: the sound judge decides alone, after a short wait"() { const s = await setup(() => new Promise(() => {})); V.P.fSure = V.P.zClear = 2; V.P.zWait = 60; const t = Date.now(); await send(s.eng, tone(300, 0.3)); await wait(80); assert(s.asked.length); assert.equal(s.heard[0].label, "jump"); assert.equal(s.heard[0].letters, undefined); assert(Date.now() - t < 1500); },
  async "an error in the letters is told, and the sound counts all the same"() { const s = await setup(async () => { throw new Error("broken"); }); V.P.fSure = V.P.zClear = 2; await send(s.eng, tone(300, 0.3)); assert.equal(s.heard[0].label, "jump"); assert(s.errors.length); },
  async "too slow a phone: left out after a while, and tried again later"() { const s = await setup(async () => { await wait(60); return spec(0); }); V.P.fSure = V.P.zClear = 2; V.P.zSlow = 30; for (let n = 0; n < 16; n++) { await send(s.eng, tone(300, 0.3)); await wait(65); } assert.equal(s.heard.length, 16); assert(s.asked.length >= 2 && s.asked.length <= 8, "asked " + s.asked.length); },
  async "words saved before there were letters still work"() { const s = await setup(null, { old: true }); s.bank.letters = yes; V.P.fSure = V.P.zClear = 2; for (const [l, f] of Object.entries(TONES)) { await send(s.eng, tone(f, 0.3)); assert.equal(s.heard.pop().label, l); } },
  async "a sound learned while playing brings its letters along"() { const s = await setup(async () => spec(0)); for (let n = 0; n < 2; n++) await send(s.eng, tone(300, 0.5)); const more = s.bank.bank.jump.filter((x) => x.learned); assert(more.length && more.every((x) => x.z[280].length === 22 && x.z[400].length === 22)); },
};
(async () => { let bad = 0; const was = { ...V.P }; for (const [name, run] of Object.entries(tests)) { Object.assign(V.P, was); try { await run(); console.log("ok  ", name); } catch (e) { bad++; console.log("FAIL", name, "\n     ", String(e.stack || e).split("\n").slice(0, 4).join("\n      ")); } } process.exit(bad ? 1 : 0); })();
