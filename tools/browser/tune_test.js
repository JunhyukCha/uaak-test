// 조절판 in the real page, played with the keyboard: opens, a slider changes the jump at once, 저장 survives a reload, 원래대로 undoes it.
//   node tools/browser/tune_test.js [folder for screenshots]        Needs playwright.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const SHOTS = process.argv[2], ROOT = path.join(__dirname, "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".wasm": "application/wasm", ".json": "application/json" };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }).listen(0);
(async () => {
  const b = await chromium.launch(), url = `http://localhost:${srv.address().port}/`, errs = [];
  const open = async (viewport, q = "") => { const pg = await (await b.newContext({ viewport, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage(); pg.on("pageerror", (e) => errs.push(String(e.stack || e).slice(0, 300)));
    await pg.route("**/*.onnx*", (r) => r.abort()); await pg.goto(url + q); await pg.waitForSelector("#w0"); return pg; };          // the sound models are not needed here
  const play = async (pg) => { await pg.click("#b3"); await pg.click("#list"); await pg.click("#b1"); await pg.waitForSelector(".test"); await pg.click("#b1"); await pg.waitForFunction(() => __uaak.mode === "play" && __uaak.P.ground); };
  const jump = (pg) => pg.evaluate(() => new Promise((ok) => { const P = __uaak.P, y0 = P.y; let top = 0, left = false;       // how high the loudest jump gets
    dispatchEvent(new KeyboardEvent("keydown", { key: " ", shiftKey: true }));
    const t = setInterval(() => { top = Math.max(top, y0 - P.y); if (!P.ground) left = true; else if (left) { clearInterval(t); ok(top); } }, 4); }));
  const slide = (pg, k, v) => pg.$eval(`#tune input[data-key=${k}]`, (e, v) => { e.value = v; e.dispatchEvent(new Event("input")); }, v);
  const num = (pg, k) => pg.$eval(`#tune input[data-key=${k}]`, (e) => +e.value);

  const pg = await open({ width: 1100, height: 700 });
  await pg.focus("#w0"); await pg.keyboard.press("Backquote"); assert(!(await pg.$("#tune")), "the panel must not open while a word is typed");
  await play(pg);
  const before = await jump(pg); assert(Math.abs(before - 249) < 15, "jump " + before);
  await pg.click("#gear"); await pg.click("#tune-open"); assert(await pg.isVisible("#tune")); assert(!(await pg.isVisible("#gear-box")), "the box of the cogwheel closes");
  await slide(pg, "jump_big", 350); const higher = await jump(pg); assert(Math.abs(higher - 350) < 20, "jump " + higher);
  await slide(pg, "gravity", 1500); const floaty = await jump(pg); assert(Math.abs(floaty - 350) < 20, "gravity must not change the height: " + floaty);
  // a real drag, then the arrow keys and the space bar belong to the game again
  const box = await (await pg.$("#tune input[data-key=walk_fast]")).boundingBox(); await pg.mouse.move(box.x + box.width * 0.4, box.y + 12); await pg.mouse.down(); await pg.mouse.move(box.x + box.width * 0.7, box.y + 12, { steps: 4 }); await pg.mouse.up();
  const fast = await num(pg, "walk_fast"); assert(fast > 600, "walk_fast " + fast);
  const x0 = await pg.evaluate(() => __uaak.P.x); await pg.keyboard.down("ArrowRight"); await pg.waitForTimeout(400); await pg.keyboard.up("ArrowRight");
  assert(await pg.evaluate(() => __uaak.P.x) > x0 + 20, "the arrow key must move the blob"); assert.strictEqual(await num(pg, "walk_fast"), fast);
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, "tune_open.png") });
  await pg.click("#tune .btns button:first-child"); await pg.waitForFunction(() => /저장했어요/.test(document.querySelector("#tune p").textContent));
  assert.match(await pg.$eval("#tune textarea", (e) => e.value), /jump_big 249 → 350[\s\S]*gravity 2300 → 1500/); assert.match(await pg.innerText("#tune-open"), /●/); assert(await pg.$eval("#gear", (e) => e.classList.contains("mark")), "the cogwheel tells that a number was changed");
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, "tune_saved.png") });
  await pg.keyboard.press("Space"); await pg.waitForFunction(() => !__uaak.P.ground, null, { timeout: 2000 });     // jumps, does not press 저장 again
  await pg.reload(); await pg.waitForSelector("#w0"); await play(pg); const kept = await jump(pg); assert(Math.abs(kept - 350) < 20, "after a reload " + kept);
  await pg.keyboard.press("Backquote"); assert(await pg.isVisible("#tune")); await pg.click("#tune .btns button:last-child");
  const back = await jump(pg); assert(Math.abs(back - 249) < 15, "after 원래대로 " + back); assert.strictEqual(await pg.innerText("#tune-open"), "조절판");
  await pg.keyboard.press("Backquote"); assert(!(await pg.isVisible("#tune")));
  await pg.reload(); await pg.waitForSelector("#w0"); assert.strictEqual(await pg.evaluate(() => Config.CONFIG.jump_big.value), 249);

  const ph = await open({ width: 390, height: 780 }, "?tune"); assert(await ph.isVisible("#tune"), "?tune opens it"); await ph.click("#tune .top button"); await play(ph); await ph.click("#gear"); await ph.click("#tune-open");
  const w = await ph.$eval("#tune", (e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight * 0.75; }); assert(w, "the panel fits a phone and leaves the blob in sight");
  if (SHOTS) await ph.screenshot({ path: path.join(SHOTS, "tune_phone.png") });
  assert.deepStrictEqual(errs, []);
  console.log(`ok  jump ${before.toFixed(0)} -> ${higher.toFixed(0)} with the slider, ${floaty.toFixed(0)} with less gravity, ${kept.toFixed(0)} after a reload, ${back.toFixed(0)} after 원래대로; no page error`);
  await b.close(); srv.close();
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
