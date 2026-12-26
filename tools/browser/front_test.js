// The first screen and what stands around the cards, in the real page: the four friends in the picture shout the words that are typed, everything fits the screen and works with the keyboard alone,
// every card shows its button without scrolling, also in the low window of a small laptop and on a phone with its address bar in sight, a tool pressed during a game does not take the space bar away from 점프, every picture is there, and nothing moves for people who asked for less movement.
//   node tools/browser/front_test.js [folder for screenshots]        Needs playwright.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const SHOTS = process.argv[2], ROOT = path.join(__dirname, "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".wasm": "application/wasm", ".json": "application/json" };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] }), url = `http://localhost:${srv.address().port}/`, errs = [];
  const open = async (viewport, more = {}, models = false) => {
    const pg = await (await b.newContext({ viewport, deviceScaleFactor: SHOTS ? 2 : 1, ...more })).newPage(); pg.on("pageerror", (e) => errs.push(String(e.stack || e).slice(0, 300))); pg.on("response", (r) => r.status() >= 400 && errs.push(`${r.status()} ${r.url()}`));
    if (!models) await pg.route("**/*.onnx*", (r) => r.abort());
    else await pg.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { const ac = new AudioContext({ sampleRate: 48000 }), out = ac.createMediaStreamDestination(), n = ac.createBuffer(1, 96000, 48000), d = n.getChannelData(0), s = ac.createBufferSource(); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.0008; s.buffer = n; s.loop = true; s.connect(out); s.start(); return out.stream; }; });      // a microphone in a quiet room
    await pg.goto(url); await pg.waitForSelector("#w0"); await pg.waitForFunction(() => { const i = document.querySelector("#scene img"); return i.complete && i.naturalWidth > 1000; }); return pg;      // most of this needs no sound models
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

  // the cards of a whole game, with a microphone (then the card before a stage is at its tallest): on every kind of screen each one fits, long words stay on one line inside their note, and a word that lights up is not cut at the side
  const LOW = [[1920, 950], [1366, 650], [1280, 600], [1000, 640], [844, 340], [667, 331], [390, 664], [360, 640]];
  const cards = async () => {
    const pg = await open({ width: 1366, height: 650 }, {}, true), seen = [];
    const fits = async (name) => { for (const [width, height] of LOW) { await pg.setViewportSize({ width, height }); await pg.waitForTimeout(60);
      const r = await pg.evaluate(() => { const c = document.getElementById("card"), box = c.getBoundingClientRect(), out = [...c.querySelectorAll("button,input,.test div,dt,dd")].filter((e) => e.checkVisibility()).filter((e) => { const r = e.getBoundingClientRect(); return r.left < box.left || r.right > box.right || r.bottom > innerHeight; }); for (const e of c.querySelectorAll(".test b")) { const r = e.getBoundingClientRect(), n = e.parentElement.getBoundingClientRect(); if (r.left < n.left || r.right > n.right) out.push(e); } return { more: c.scrollHeight - c.clientHeight, out: out.map((e) => e.id || e.textContent.slice(0, 20)) }; });
      if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `card_${name}_${width}.png`) }); assert(r.more <= 2 && !r.out.length, `${name} at ${width}x${height}: ${r.more} px of the card are out of sight, ${r.out.join(", ") || "nothing"} sticks out`); } seen.push(name); await pg.setViewportSize({ width: 1366, height: 650 }); };
    const go = (id) => pg.$eval("#" + id, (e) => e.click()), end = () => pg.waitForFunction(() => __uaak.mode === "play").then(() => pg.evaluate(() => __uaak.stage.players.forEach((p) => { p.stars = 7; p.goalT = 41; })));
    await pg.waitForFunction(() => /완료/.test(document.getElementById("prep").textContent), null, { timeout: 40000 });
    for (const [i, w] of ["우당탕탕", "오오~", "아이야~", "꽥"].entries()) await pg.fill("#w" + i, w);
    await go("same"); await pg.waitForSelector(".dots", { timeout: 40000 }); await fits("follow-along"); await go("home");
    await pg.evaluate(() => { const D = Voice.P.stages, v = (n, q) => Float32Array.from({ length: n }, (_, i) => Math.sin(i * (q + 1) * 1.7 + q)); __uaak.SOUNDS.forEach((s, q) => { for (let k = 0; k < 3; k++) __uaak.bank.add(s.key, Array.from({ length: 60 }, (_, f) => v(12, q + f * 0.01 + k * 0.001)), -20, false, Object.fromEntries(D.map((d) => [d, v(64, q)])), 0.4, { maxP: 0.95, loud: Object.fromEntries(D.map((d) => [d, 10])) }); }); });      // takes made of numbers: nobody has to shout here
    await go("b2"); await pg.waitForSelector("#list", { timeout: 40000 }); await fits("choose"); await go("friend"); await fits("write"); await go("back"); await go("keep"); await pg.waitForSelector(".test .play");
    for (const at of [0, 3]) { await pg.evaluate((at) => document.querySelectorAll(".test div").forEach((e, i) => e.classList.toggle("hit", i === at)), at); await fits(at ? "ready, the last word" : "ready, the first word"); }
    await go("b1"); await pg.waitForFunction(() => __uaak.mode === "play");
    for (const [width, height] of LOW) { await pg.setViewportSize({ width, height }); await pg.waitForTimeout(60); assert.deepStrictEqual(await pg.$$eval(".chip b,.chip small", (l) => l.filter((e) => { const r = e.getBoundingClientRect(), c = e.closest(".chip").getBoundingClientRect(); return r.left < c.left || r.right > c.right || (e.tagName === "SMALL" && r.height > 24); }).map((e) => e.textContent)), [], `over a game at ${width}x${height}`); assert(await pg.$eval("#gear", (e) => e.getBoundingClientRect().right <= innerWidth), `the cogwheel is out of sight at ${width}x${height}`); if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `over_${width}.png`) }); }
    await pg.setViewportSize({ width: 1366, height: 650 }); await end(); await pg.waitForSelector(".test", { timeout: 20000 }); await fits("between"); await go("b1"); await end(); await pg.waitForSelector(".sheet", { timeout: 20000 }); await fits("round");
    for (let n = 0; n < 6; n++) { if (n % 2 === 0) { await go("b1"); await pg.waitForSelector("#keep"); await go("keep"); } await pg.waitForSelector(".test"); await go("b1"); await end(); await pg.waitForSelector(n % 2 ? ".sheet" : ".test", { timeout: 20000 }); }
    await go("b1"); await fits("last points"); await pg.close(); return seen;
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
    await pg.waitForTimeout(300); const one = await face(); await pg.waitForTimeout(400); const seen = new Set(one.split(",")).size; assert(seen > 20, "no friends at the card"); assert(one === await face(), "the friends at the card move"); assert.strictEqual(await pg.evaluate(() => document.getAnimations().length), 0); await pg.close(); return seen;
  };
  // the line of the friends lives: on a PC three inks take turns. A phone does not even fetch the other two, and for who asked for less movement there is one
  const inks = async ([name, more, count]) => {
    const pg = await open({ width: 1000, height: 640 }, more); await pg.waitForFunction(() => Art.loaded); if (count > 1) await pg.waitForFunction(() => Art.CAST.every((n) => Art.has(`char_${n}_1`) && Art.has(`char_${n}_2`)), null, { timeout: 8000 }); else await pg.waitForTimeout(600);
    const seen = await pg.evaluate(() => (Art.size(2), [0, 1, 2, 3]).map((i) => {
      const c = document.createElement("canvas"), x = c.getContext("2d"), clock = performance.now, all = new Set(); c.width = c.height = 300; x.setTransform(2, 0, 0, 2, 150, 270);
      for (let t = 0; t < 780; t += 65) { performance.now = () => t; x.clearRect(-75, -135, 150, 150); Art.friend(x, i, "idle", 0, 0); all.add(c.toDataURL()); } performance.now = clock; return all.size * +x.getImageData(0, 0, 300, 300).data.some((v) => v); }));
    assert.deepStrictEqual(seen, [count, count, count, count], `${name}: how many inks each friend has`); assert.strictEqual(await pg.evaluate(() => performance.getEntriesByType("resource").filter((e) => /char_\w+_\d/.test(e.name)).length), count > 1 ? 8 : 0, name + ": pictures of the other inks"); await pg.close();
  };
  await Promise.all([keys(), calm(), cards(), ...[["a pc", {}, 3], ["a phone", { hasTouch: true, isMobile: true }, 1], ["less movement", { reducedMotion: "reduce" }, 1]].map(inks), ...[["pc", { width: 1280, height: 720 }], ["wide", { width: 2560, height: 1080 }], ["phone", { width: 390, height: 780 }, { hasTouch: true, isMobile: true }], ["phone-side", { width: 844, height: 390 }, { hasTouch: true, isMobile: true }], ["phone-side-low", { width: 844, height: 340 }, { hasTouch: true, isMobile: true }], ["tablet", { width: 820, height: 1180 }, { hasTouch: true, isMobile: true }], ["laptop", { width: 1366, height: 650 }]].map(look)]);
  assert.deepStrictEqual(errs, []); console.log(`ok  the first screen on seven sizes of screen, the cards of a game on ${LOW.length}, with the keyboard alone, without movement, and the friends' line lives on a pc only`); await b.close(); srv.close();
})().catch((e) => { console.error("FAILED", e.message); process.exit(1); });
