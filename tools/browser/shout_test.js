// 외친 말 in the real page, played with the keyboard: a word shows while the sound goes on and leaves after it, louder is bigger,
// and with four players shouting at once no word hides a blob, a star, a crate, a sign or the ground, and all of them stay under the limit in config.js.
//   node tools/browser/shout_test.js [folder for screenshots]        Needs playwright.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const SHOTS = process.argv[2], ROOT = path.join(__dirname, "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".wasm": "application/wasm", ".json": "application/json" };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }).listen(0);
(async () => {
  const b = await chromium.launch(), url = `http://localhost:${srv.address().port}/`, errs = [];
  const open = async (viewport, q = "") => { const pg = await (await b.newContext({ viewport })).newPage(); pg.on("pageerror", (e) => errs.push(String(e.stack || e).slice(0, 300)));
    await pg.route("**/*.onnx*", (r) => r.abort()); await pg.goto(url + q); await pg.waitForSelector("#w0");             // the sound models are not needed here
    await pg.click("#b3"); await pg.click("#list"); await pg.click("#b1"); await pg.waitForSelector(".test"); await pg.click("#b1"); await pg.waitForFunction(() => __uaak.mode === "play" && __uaak.P.ground); return pg; };
  const words = (pg) => pg.evaluate(() => __uaak.shouts.list.map((w) => ({ i: w.i, held: w.held, size: w.size, w: w.w, over: w.over })));

  // one player
  const pg = await open({ width: 1100, height: 700 });
  await pg.keyboard.down("ArrowRight"); await pg.waitForTimeout(250); const a = await words(pg); await pg.waitForTimeout(500); const later = await words(pg);
  assert(a.length === 1 && a[0].held && later.length === 1 && later[0].w > a[0].w + 20, "a held word grows while the key is down: " + JSON.stringify([a, later]));
  await pg.keyboard.press("Space"); await pg.waitForTimeout(100); const jump = await words(pg); assert(jump.length === 1 && !jump[0].held, "one word at a time: " + JSON.stringify(jump));
  await pg.waitForTimeout(1100); assert((await words(pg))[0].held, "the held word comes back when the short one is gone");
  await pg.keyboard.up("ArrowRight"); await pg.waitForTimeout(500); assert.deepStrictEqual(await words(pg), [], "gone after the key is let go");
  await pg.waitForFunction(() => __uaak.P.ground && !__uaak.P.dead); await pg.keyboard.press("Shift+Space"); await pg.waitForTimeout(100); const loud = await words(pg); assert(loud[0].size > jump[0].size * 1.25, `louder is bigger: ${jump[0].size} ${loud[0].size}`);
  await pg.close();

  // a slow computer: the picture is drawn 150 ms after its time, just when somebody shouts. The flower that opens there stays the size of a flower (42 units high at most 1.17 times as big, and a little more while it springs open)
  const late = async () => {
    const pg = await open({ width: 900, height: 600 }), high = await pg.evaluate(async () => {
      let queue = [], high = 0; requestAnimationFrame = (f) => queue.push(f); await new Promise((ok) => setTimeout(ok, 100));
      const flowers = Object.entries(ArtFrames.things).filter(([n]) => /^(bud|half|open|side)_/.test(n)).map(([, f]) => f), draw = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (i, ...a) { const { c, k } = Art.fit("things"); if (i === c && a.length === 8 && flowers.some((f) => Math.abs(f[0] * k - a[0]) < 0.01 && Math.abs(f[1] * k - a[1]) < 0.01)) high = Math.max(high, Math.abs(a[7])); return draw.call(this, i, ...a); };
      __uaak.shout(0, "right", 0.6, "우~"); for (let k = 0; k < 60; k++) { __uaak.hold(0, 0.6); const q = queue; queue = []; q.forEach((f) => f(performance.now() - 150)); await new Promise((ok) => setTimeout(ok, 16)); } return high;
    });
    await pg.close(); assert(high > 20 && high < 60, `a flower is ${Math.round(high)} units high on a slow computer`);
  };

  // four players at once, on a clock that only moves when told: the picture with the words against the same moment without them
  const crowd = async ([name, viewport]) => {
    const pg = await open(viewport, "?friends=3");
    const r = await pg.evaluate(async () => {
      const S = __uaak, draw = Shout.draw, out = [], cv = document.getElementById("game"), cx = cv.getContext("2d"); Friends.step = () => {};
      let now = performance.now(), queue = []; requestAnimationFrame = (f) => queue.push(f); await new Promise((ok) => setTimeout(ok, 100));      // the page's next frame already waits in the new queue
      const go = (frames, dt = 1000 / 60) => { while (frames--) { now += dt; const q = queue; queue = []; q.forEach((f) => f(now)); } };
      const said = [[["뿡", "jump"], ["코딱지", "jump"], ["꽥", "jump"], ["메롱", "jump"]], [["우와~", "right"], ["뿡", "action"], ["에이~", "left"], ["꾸엑", "jump"]]];
      for (const at of [330, 620, 1440, 2330]) for (const set of said) {
        S.stage.players.forEach((p, i) => { S.hush(i); Object.assign(p, { x: at - i * 55, y: 414, vx: 0, vy: 0, dead: 0, walk: 0, dash: 0 }); }); go(100);
        const shared = () => { const L = S.shouts.list.filter((w) => w.left >= 1); let over = 0; for (const a of L) for (const b of L) if (a.n < b.n) over = Math.max(over, Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) / Math.min(a.w * a.h, b.w * b.h)); return over; };
        set.forEach(([w, id], i) => S.shout(i, id, 1, w)); let over = 0; for (let k = 0; k < 18; k++) { go(1); over += shared(); }
        const grab = (f) => { Shout.draw = f; go(1, 0); return cx.getImageData(0, 0, cv.width, cv.height).data; };
        const none = grab(() => {}), front = grab((c) => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = "#f0f"; c.fillRect(0, 0, cv.width, cv.height); c.restore(); }), words = grab(draw);
        const off = (a, b, k) => Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]);
        let covered = 0, hidden = 0, solid = 0; const N = cv.width * cv.height;       // solid: what stays the same however the words look stands in front of them
        for (let k = 0; k < 4 * N; k += 4) { const mine = off(words, none, k) > 30, inFront = off(front, none, k) < 6; if (inFront) solid++; if (mine) covered++; if (mine && inFront) hidden++; }
        const n = S.shouts.list.length; for (let k = 18; k < 40; k++) { go(1); over += shared(); }
        out.push({ at, n, "words %": +(100 * covered / N).toFixed(2), "things in front %": +(100 * solid / N).toFixed(1), hidden, "two words share %": +(100 * over / 40).toFixed(1) });
      }
      return out;
    });
    if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `shout_${name}.png`) });
    await pg.close(); return r.map((x) => ({ name, ...x }));
  };
  const [, ...found] = (await Promise.all([late(), ...[["pc", { width: 1280, height: 720 }], ["phone", { width: 390, height: 780 }], ["phone-side", { width: 844, height: 390 }]].map(crowd)])).flat();
  console.table(found);
  for (const f of found) { const at = JSON.stringify(f); assert.strictEqual(f.n, 4, at); assert(f["words %"] < 6.5, at); assert(f["things in front %"] > 10, at); assert.strictEqual(f.hidden, 0, at); assert(f["two words share %"] < 25, at); }          // of the two that share the most, over the time they stand there: they may brush past each other while they find their spots
  assert.deepStrictEqual(errs, []); console.log("ok"); await b.close(); srv.close();
})().catch((e) => { console.error("FAILED", e.message); process.exit(1); });
