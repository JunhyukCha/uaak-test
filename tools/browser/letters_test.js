// The letter check in its own thread (phon_worker.js), in a real browser: it is there when the page is ready, it answers while the picture goes on moving, and when the thread cannot start the page still gets ready (then only the follow-along uses it, not the game).
//   node tools/browser/letters_test.js      15 seconds
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert"), ROOT = path.join(__dirname, "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".wasm": "application/wasm", ".json": "application/json" };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }).listen(0);
(async () => {
  const b = await chromium.launch(), open = async (block) => {
    const pg = await b.newPage(), errs = []; pg.on("pageerror", (e) => errs.push(String(e))); pg.on("response", (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errs.push(r.status() + " " + r.url()); });
    if (block) await pg.route("**/phon_worker.js", (r) => r.fulfill({ contentType: "text/javascript", body: "throw new Error('no thread')" }));
    await pg.goto(`http://localhost:${srv.address().port}/`); await pg.waitForFunction(() => /완료|못/.test((document.getElementById("prep") || {}).textContent || ""), null, { timeout: 60000 });
    return { pg, errs, text: await pg.innerText("#prep"), letters: await pg.evaluate(() => !!__uaak.bank.letters) };
  };
  try {
    const a = await open(false); assert.match(a.text, /완료/); assert(a.letters, "no letters in the game although the thread works");
    const { ms, worst, steps } = await a.pg.evaluate(async () => {
      const run = await Phon.loadPhonApart(new URL("phon_worker.js", location.href).href, new Uint8Array(await (await fetch("lib/zipa.int8.onnx")).arrayBuffer())), ms = []; let worst = 0, last = performance.now(), on = true, steps = 0;
      requestAnimationFrame(function f(t) { worst = Math.max(worst, t - last); last = t; if (on) requestAnimationFrame(f); });
      for (let i = 0; i < 20; i++) { const x = new Float32Array(Voice.letterLen(280)).map(() => Math.random() * 0.1), t = performance.now(); steps = Voice.lettersOf(await run(x), __uaak.bank.letters).length; ms.push(performance.now() - t); }
      on = false; return { ms: ms.sort((x, y) => x - y)[10], worst, steps };
    });
    assert(steps > 10, "steps " + steps); assert(worst < 90, `the picture stood still for ${Math.round(worst)} ms`); assert.deepEqual(a.errs, []); console.log(`ok   its own thread: ${Math.round(ms)} ms for a sound, longest time between two pictures ${Math.round(worst)} ms`); await a.pg.close();
    const c = await open(true); assert.match(c.text, /완료/); assert(!c.letters, "without a thread the game must not wait for the letters"); assert((await c.pg.evaluate(() => __uaak.log)).some((e) => e.ev === "phon-here")); console.log("ok   no thread: the page gets ready all the same, and the game does without the letters");
  } catch (e) { console.log("FAIL", String(e.stack || e).split("\n").slice(0, 4).join("\n")); process.exitCode = 1; }
  await b.close(); srv.close();
})();
