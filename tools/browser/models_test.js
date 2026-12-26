// The sound models in the real page: every one is asked for as soon as the page opens, nobody has to press a button or wait at the start buttons for the big one (발음 확인 모델),
// only the first follow-along waits for it, it is never unpacked in the middle of a game, and what was fetched once is not fetched again, not even after a deploy has given every file a new date.
//   node tools/browser/models_test.js        40 s. Needs playwright.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const ROOT = path.join(__dirname, "../.."), BIG = "zipa.int8.onnx", ALL = ["fingerprint.onnx", "follow.json", "letters.json", "silero_vad_v5.onnx", BIG].sort();
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".wasm": "application/wasm", ".json": "application/json" };

// a site of its own for every test: hold(name) keeps a file back (its first half is sent) until let(name); deploy() gives every file a new date, as GitHub Pages does
async function site(swap = {}) {
  const held = {}, asked = []; let date = 1;
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")), name = path.basename(f), tag = `W/"${date}-${name}"`; if (ALL.includes(name)) asked.push(name);
    fs.readFile(f, async (e, d) => {
      if (e) { r.writeHead(404); return r.end(); }
      if (q.headers["if-none-match"] === tag) { r.writeHead(304, { etag: tag }); return r.end(); }
      if (swap[name]) d = swap[name](d);
      r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", etag: tag, "cache-control": "max-age=0", "content-length": d.length });
      if (held[name]) { r.write(d.subarray(0, d.length >> 1)); await held[name].wait; r.end(d.subarray(d.length >> 1)); } else r.end(d);
    });
  }).listen(0); await new Promise((ok) => srv.on("listening", ok));
  return { url: `http://localhost:${srv.address().port}/`, asked, deploy() { date++; asked.length = 0; }, close: () => srv.close(),
    hold(name) { let go; held[name] = { wait: new Promise((ok) => (go = ok)) }; held[name].go = go; }, let(name) { held[name].go(); delete held[name]; } };
}
(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] }), errs = [];
  const open = async (s, ctx, before) => {
    ctx = ctx || (await b.newContext({ viewport: { width: 1280, height: 720 } })); const pg = await ctx.newPage(); pg.on("pageerror", (e) => errs.push(String(e.stack || e).slice(0, 300)));
    if (before) await pg.addInitScript(before); await pg.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { const ac = new AudioContext({ sampleRate: 48000 }), out = ac.createMediaStreamDestination(); return out.stream; };      // a microphone in a silent room
      let o; window.__made = []; Object.defineProperty(window, "ort", { configurable: true, get: () => o, set: (v) => { o = v; const make = v.InferenceSession.create; v.InferenceSession.create = function (x, ...a) { window.__made.push({ size: x.length, mode: window.__uaak && __uaak.mode }); return make.call(this, x, ...a); }; } });
      const send = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m, ...a) { if (m && m.model) window.__made.push({ size: m.model.length, mode: window.__uaak && __uaak.mode }); return send.call(this, m, ...a); }; });      // the big one is unpacked in its own thread
    await pg.goto(s.url); await pg.waitForSelector("#w0"); return pg;
  };
  const prep = (pg) => pg.$eval("#prep", (e) => e.textContent), ready = (pg) => pg.waitForFunction(() => /완료/.test((document.getElementById("prep") || {}).textContent), null, { timeout: 40000 }), until = async (f, what, ms = 8000) => { for (const t = Date.now(); !f(); ) { if (Date.now() - t > ms) assert.fail(what); await new Promise((ok) => setTimeout(ok, 30)); } };
  const takes = (pg) => pg.evaluate(() => { const D = Voice.P.stages, v = (n, q) => Float32Array.from({ length: n }, (_, i) => Math.sin(i * (q + 1) * 1.7 + q)); __uaak.SOUNDS.forEach((s, q) => { for (let k = 0; k < 3; k++) __uaak.bank.add(s.key, Array.from({ length: 60 }, (_, f) => v(12, q + f * 0.01 + k * 0.001)), -20, false, Object.fromEntries(D.map((d) => [d, v(64, q)])), 0.4, { maxP: 0.95, loud: Object.fromEntries(D.map((d) => [d, 10])) }); }); });      // takes made of numbers: nobody has to shout here
  const big = fs.statSync(path.join(ROOT, "lib", BIG)).size, tests = {
    "every model is asked for when the page opens, the big one does not wait for the small ones": async () => {
      const s = await site(); s.hold("silero_vad_v5.onnx"); s.hold(BIG); await open(s);
      await until(() => s.asked.includes(BIG), "the big model waits for something else: only " + s.asked + " asked for"); await until(() => s.asked.length === ALL.length, "asked for: " + s.asked); assert.deepStrictEqual([...s.asked].sort(), ALL); s.close();
    },
    "게임 시작 does not wait for the big model, the first word to follow does": async () => {
      const s = await site(); s.hold(BIG); const pg = await open(s); await pg.waitForFunction(() => /모델 \d+%/.test(document.getElementById("prep").textContent), null, { timeout: 20000 }); assert.match(await prep(pg), /먼저 시작/);
      await pg.click("#b2"); await pg.waitForSelector("#keep", { timeout: 3000 }); await pg.click("#keep");
      await pg.waitForSelector("#part", { timeout: 6000 }); assert.match(await pg.$eval("#part", (e) => e.textContent), /^\d+%$/); assert(!(await pg.$(".dots")), "nobody can follow along before the check is there");
      await pg.click("#home"); await pg.waitForSelector("#w0"); await pg.click("#same"); await pg.waitForSelector("#part", { timeout: 6000 });      // away and back again while it waits
      s.let(BIG); await pg.waitForSelector(".dots", { timeout: 20000 }); s.close();
    },
    "with sounds kept from before a game starts at once, and the big model is unpacked only after it": async () => {
      const s = await site(); s.hold(BIG); const pg = await open(s); await pg.waitForFunction(() => /모델 \d+%/.test(document.getElementById("prep").textContent), null, { timeout: 20000 }); await takes(pg);
      await pg.click("#same"); await pg.waitForSelector(".test", { timeout: 3000 }); await pg.click("#b1"); await pg.waitForFunction(() => __uaak.mode === "play");
      s.let(BIG); await pg.waitForTimeout(2500); const made = () => pg.evaluate((big) => __made.filter((m) => m.size === big).map((m) => m.mode), big); assert.deepStrictEqual(await made(), [], "unpacked in the middle of the game");
      await pg.evaluate(() => __uaak.stage.players.forEach((p) => (p.goalT = 41))); await pg.waitForFunction((big) => __made.some((m) => m.size === big), big, { timeout: 8000 }); assert.notStrictEqual((await made())[0], "play"); s.close();
    },
    "a second visit fetches no model again, not even after a deploy": async () => {
      const s = await site(), ctx = await b.newContext(), pg = await open(s, ctx); await ready(pg); assert.deepStrictEqual([...s.asked].sort(), ALL);
      await pg.waitForFunction(async (n) => (await (await caches.open("uaak-models")).keys()).length === n, ALL.length, { timeout: 10000 }); await pg.close();
      s.deploy(); const t = Date.now(), again = await open(s, ctx); await ready(again); assert.deepStrictEqual(s.asked, []); console.log(`      second visit: all ready in ${((Date.now() - t) / 1000).toFixed(1)} s`); s.close();
    },
    "a file that is not the one in the table is used but not kept": async () => {
      const s = await site({ "follow.json": (d) => Buffer.concat([d, Buffer.from("\n")]) }), pg = await open(s); await ready(pg); await pg.waitForTimeout(1500);
      assert.deepStrictEqual((await pg.evaluate(async () => (await (await caches.open("uaak-models")).keys()).map((k) => new URL(k.url).pathname.split("/").pop()))).sort(), ALL.filter((n) => n !== "follow.json")); s.close();
    },
  };
  Object.assign(tests, {
    "a browser that keeps nothing still gets every model": async () => {
      const s = await site(), pg = await open(s, null, () => Object.defineProperty(window, "caches", { value: undefined })); await ready(pg); assert.deepStrictEqual([...s.asked].sort(), ALL); s.close();
    },
    "a big model that does not work is dropped, and the follow-along goes on without it": async () => {
      const s = await site({ [BIG]: (d) => d.subarray(0, 1000) }), pg = await open(s); await pg.waitForFunction(() => /못 받았어요/.test(document.getElementById("prep").textContent), null, { timeout: 20000 });
      await pg.click("#same"); await pg.waitForSelector(".dots", { timeout: 8000 }); assert.strictEqual(s.asked.filter((n) => n === BIG).length, 2, "asked for once more on the way"); s.close();
    },
  });
  let bad = 0; for (const [name, f] of Object.entries(tests)) await f().then(() => console.log("ok  " + name), (e) => { bad++; console.log("BAD " + name + "\n    " + String(e.message).split("\n").slice(0, 4).join("\n    ")); });
  if (errs.length) { bad++; console.log("page errors:", errs); }
  await b.close(); process.exit(bad ? 1 : 0);
})();
