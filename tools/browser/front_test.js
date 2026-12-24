// The first screen and what stands around the cards, in the real page: the four friends in the picture shout the words that are typed, everything fits the screen and works with the keyboard alone,
// a tool pressed during a game does not take the space bar away from 점프, every picture is there, and nothing moves for people who asked for less movement.
//   node tools/browser/front_test.js [folder for screenshots]        Needs playwright.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const SHOTS = process.argv[2], ROOT = path.join(__dirname, "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".wasm": "application/wasm", ".json": "application/json" };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }).listen(0);
(async () => {
  const b = await chromium.launch(), url = `http://localhost:${srv.address().port}/`, errs = [];
  const open = async (viewport, more = {}) => {
    const pg = await (await b.newContext({ viewport, deviceScaleFactor: SHOTS ? 2 : 1, ...more })).newPage(); pg.on("pageerror", (e) => errs.push(String(e.stack || e).slice(0, 300))); pg.on("response", (r) => r.status() >= 400 && errs.push(`${r.status()} ${r.url()}`));
    await pg.route("**/*.onnx", (r) => r.abort()); await pg.goto(url); await pg.waitForSelector("#w0"); await pg.waitForFunction(() => { const i = document.querySelector("#scene img"); return i.complete && i.naturalWidth > 1000; }); return pg;      // the sound models are not needed here
  };
  const flying = (pg) => pg.$$eval("#scene text", (l) => l.map((e) => e.textContent)), typed = (pg) => pg.evaluate(() => __uaak.SOUNDS.map((s, i) => document.getElementById("w" + i).value.replace(/~/g, "") + (s.long ? "~" : "!")));

  // every kind of screen: the words are the player's own, the start button is there without scrolling, nothing sticks out at the side
  const look = async ([name, viewport, more]) => {
    const pg = await open(viewport, more); assert.deepStrictEqual(await flying(pg), await typed(pg), name);
    await pg.fill("#w0", "꽥"); await pg.fill("#w1", "이야"); assert.deepStrictEqual((await flying(pg)).slice(0, 2), ["꽥!", "이야~"], name + ": a word that is typed flies in the picture"); await pg.click("#roll"); assert.deepStrictEqual(await flying(pg), await typed(pg), name + " after 다시 뽑기");
    const fit = () => pg.evaluate(() => { const c = document.getElementById("card"); return { side: c.scrollWidth - c.clientWidth, out: [...c.querySelectorAll("button,input,.board")].filter((e) => e.offsetParent).filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).map((e) => e.id || e.className) }; });
    assert.deepStrictEqual(await fit(), { side: 0, out: [] }, name); assert(await pg.$eval("#b2", (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), name + ": 게임 시작 is not in sight"); if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `front_${name}.png`) });
    await pg.click("#more"); assert.deepStrictEqual(await fit(), { side: 0, out: [] }, name + ", 더 보기"); await pg.close();
  };

  // with the keyboard alone: 더 보기 and back, then into a game; there a tool is pressed with the mouse and the space bar still jumps
  const keys = async () => {
    const pg = await open({ width: 1280, height: 720 }), at = () => pg.evaluate(() => document.activeElement.id);
    await pg.focus("#more"); await pg.keyboard.press("Enter"); assert(await pg.isVisible("#freekeys") && !(await pg.isVisible("#b2"))); assert.strictEqual(await at(), "less"); await pg.keyboard.press("Enter"); assert(await pg.isVisible("#b2") && !(await pg.isVisible("#freekeys"))); assert.strictEqual(await at(), "more");
    for (const id of ["b3", "list", "b1"]) { await pg.waitForSelector("#" + id); await pg.focus("#" + id); await pg.keyboard.press("Enter"); } await pg.waitForSelector(".test"); await pg.focus("#b1"); await pg.keyboard.press("Enter");
    const stands = () => pg.waitForFunction(() => __uaak.mode === "play" && __uaak.P.ground); await stands(); assert(!(await pg.isVisible("#scene")) && (await pg.isVisible("#hud")));
    for (const id of ["restart", "gear"]) { await pg.click("#" + id); await stands(); await pg.keyboard.press("Space"); await pg.waitForFunction(() => !__uaak.P.ground, null, { timeout: 2000 }); } assert(await pg.isVisible("#gear-box"), "the space bar does not press the cogwheel again");
    await pg.click("#recal"); await pg.waitForSelector("#w0"); assert(await pg.isVisible("#scene") && !(await pg.isVisible("#hud")), "back on the first screen"); await pg.close();
  };

  // less movement: nothing on the first screen moves, and at a card the friends stand still
  const calm = async () => {
    const pg = await open({ width: 1000, height: 640 }, { reducedMotion: "reduce" }); assert.strictEqual(await pg.evaluate(() => document.getAnimations().length), 0);
    await pg.click("#b3"); await pg.waitForSelector("#list"); await pg.waitForFunction(() => Art.loaded); const face = () => pg.evaluate(() => { const c = document.getElementById("game"), r = document.getElementById("card").getBoundingClientRect(), k = c.width / innerWidth, w = r.width * k; return c.getContext("2d").getImageData(r.left * k + w * 0.15, Math.max(0, r.top * k - 60), w * 0.7, 40).data.join(); });
    await pg.waitForTimeout(300); const one = await face(); await pg.waitForTimeout(400); const seen = new Set(one.split(",")).size; assert(seen > 20, "no friends at the card"); assert.strictEqual(await pg.evaluate(() => document.getAnimations().length), 0); await pg.close(); return seen;
  };
  await Promise.all([keys(), calm(), ...[["pc", { width: 1280, height: 720 }], ["wide", { width: 2560, height: 1080 }], ["phone", { width: 390, height: 780 }, { hasTouch: true, isMobile: true }], ["phone-side", { width: 844, height: 390 }, { hasTouch: true, isMobile: true }], ["tablet", { width: 820, height: 1180 }, { hasTouch: true, isMobile: true }]].map(look)]);
  assert.deepStrictEqual(errs, []); console.log("ok  the first screen on five sizes of screen, with the keyboard alone, and without movement"); await b.close(); srv.close();
})().catch((e) => { console.error("FAILED", e.message); process.exit(1); });
