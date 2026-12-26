// 욕조 타기 in the real page, played with the keyboard on a clock that only moves when told: it follows 달리기 with the same four words, the card in between says what changed,
// both stages count, and a shouted word never covers the road still to come, a duck, a star or the tub.
//   node tools/browser/ride_test.js [folder for screenshots]        Needs playwright.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const SHOTS = process.argv[2], ROOT = path.join(__dirname, "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".wasm": "application/wasm", ".json": "application/json" };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }).listen(0);
(async () => {
  const b = await chromium.launch(), url = `http://localhost:${srv.address().port}/`, errs = [];
  const open = async (viewport, q = "", only = false) => {
    const pg = await (await b.newContext({ viewport, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage(); pg.on("pageerror", (e) => errs.push(String(e.stack || e).slice(0, 300)));
    await pg.route("**/*.onnx*", (r) => r.abort()); await pg.goto(url + q); await pg.waitForSelector("#w0");             // the sound models are not needed here
    if (only) { await pg.click("#more"); await pg.click("#freekeys"); await pg.click('.games button:has-text("욕조 타기")'); } else { await pg.click("#b3"); await pg.click("#list"); await pg.click("#b1"); }
    await pg.waitForSelector(".test"); await pg.click("#b1"); await pg.waitForFunction(() => __uaak.mode === "play" && __uaak.P.ground);
    await pg.evaluate(async () => {                       // from here on time only passes in go(); keys come from a careful rider (Ride.pilot)
      let now = performance.now(), queue = []; requestAnimationFrame = (f) => queue.push(f); await new Promise((ok) => setTimeout(ok, 100));
      let n = 0; for (const part of ["under", "over"]) { const real = RideDraw[part]; RideDraw[part] = (...a) => { if (window.whole || n++ % 12 < 2) real(...a); }; }      // one picture in six is enough: the words do not depend on it
      window.go = (n, dt = 1000 / 60) => { while (n--) { now += dt; const q = queue; queue = []; q.forEach((f) => f(now)); } };
      const key = (type, k, shiftKey = false) => dispatchEvent(new KeyboardEvent(type, { key: k, shiftKey })), KEY = { 1: "ArrowRight", "-1": "ArrowLeft" };
      window.drive = (to, each) => { let way = 0, wait = 0, left = 60 * 200; const st = __uaak.stage;
        while (st.car.d < to && !st.car.last && left--) { if (!st.car.go) key("keydown", "x"); const n = Ride.pilot(st, 0, way); wait--;
          if (n.steer !== way) { if (way) key("keyup", KEY[way]); way = n.steer; if (way) key("keydown", KEY[way]); }
          if (wait <= 0 && (n.jump || n.action)) { key("keydown", n.jump ? " " : "x", true); wait = 30; }
          go(1); if (each) each(st); }
        if (way) key("keyup", KEY[way]); return st.car.d; };
    });
    return pg;
  };
  const shot = async (pg, name) => { await pg.evaluate(() => { window.whole = true; go(1); }); await pg.screenshot({ path: path.join(SHOTS, name) }); await pg.evaluate(() => { window.whole = false; }); };
  const text = (pg, s) => pg.$eval(s, (e) => e.innerText.replace(/\s*\n\s*/g, " | "));

  // one round: 달리기, the card in between, 욕조 타기, the points, and then a new word
  const round = async () => {
    const pg = await open({ width: 1280, height: 720 }), words = await pg.evaluate(() => __uaak.SOUNDS.map((s) => s.key)), head = words[3];
    assert.match(await text(pg, "#chips"), /박치기/);
    await pg.evaluate(() => { Object.assign(__uaak.P, { x: 3140, stars: 4 }); __uaak.shout(0, "right", 0.6, "우~"); go(60); }); await pg.waitForSelector(".test");       // (the run itself is played by match_test.js)
    const card = await text(pg, "#card"); assert.match(card, /다음은 욕조 타기!/); assert(card.includes(`'${head}'`) && card.includes("오리 쫓기"), card);
    assert.deepStrictEqual(await pg.$$eval(".test b", (l) => l.map((e) => e.textContent)), words, "the words stay the same"); assert.deepStrictEqual(await pg.$$eval(".test .new b", (l) => l.map((e) => e.textContent)), [head], "only what 액션 does is new");
    if (SHOTS) await shot(pg, "ride_card.png");
    await pg.click("#b1"); assert.match(await text(pg, "#chips"), /오리 쫓기/); await pg.evaluate(() => go(120)); assert.strictEqual(await pg.evaluate(() => __uaak.stage.car.d), 0, "it waits for the first shout");
    const at = await pg.evaluate(() => { const d = drive(1e9); go(30); return { d, falls: __uaak.P.falls, stars: __uaak.P.stars, sec: __uaak.P.goalT }; }); assert(at.falls === 0 && at.sec > 50 && at.sec < 90, JSON.stringify(at));
    await pg.evaluate(() => go(60)); if (SHOTS) await shot(pg, "ride_goal.png");
    await pg.waitForSelector(".sheet"); const [sum, a, c] = await pg.evaluate(() => [document.querySelector("#big, .big").textContent, ...[...document.querySelectorAll(".sheet dd")].map((e) => +e.textContent)]);
    assert.strictEqual(sum, `${a + c}점`); assert(a >= 90 && c >= 50 + at.stars * 10 - 5, `${a} ${c}`); if (SHOTS) await shot(pg, "ride_points.png");
    await pg.click("#b1"); assert.match(await text(pg, "#card"), /2번째 판.*말이 바뀌어요/); await pg.click("#home"); await pg.waitForSelector("#free");
    await pg.close(); return `달리기 ${a} + 욕조 ${c}, ${at.sec.toFixed(1)} s, ${at.stars} stars`;
  };

  // what the shouted words cover, all the way down the road
  const cover = async ([name, viewport, q]) => {
    const pg = await open(viewport, q, true);
    const r = await pg.evaluate(() => {
      const out = { name: "", most: 0, ahead: 0, off: 0, shown: 0 }, real = Shout.draw; let view;
      Shout.draw = (cx, ...a) => { const m = cx.getTransform(); view = { x: -m.e / m.a, y: -m.f / m.a, w: cx.canvas.width / m.a, h: cx.canvas.height / m.a }; return real(cx, ...a); };
      const hit = (w, x, y, W, H) => Math.max(0, Math.min(w.x + w.w, x + W) - Math.max(w.x, x)) * Math.max(0, Math.min(w.y + w.h, y + H) - Math.max(w.y, y));
      const look = (st) => { const L = __uaak.shouts.list.filter((w) => !w.at); if (!L.length || st.car.dead > 0) return; out.shown++;
        out.most = Math.max(out.most, 100 * L.reduce((s, w) => s + w.w * w.h, 0) / (view.w * view.h));
        for (const w of L) { if (w.x < view.x - 1 || w.y < view.y - 1 || w.x + w.w > view.x + view.w + 1 || w.y + w.h > view.y + view.h + 1) out.off++;
          let on = 0; for (let d = st.car.d + st.tub.l / 2; d < st.car.d + 800; d += 20) on += hit(w, st.road.mid(d) - st.road.width(d) / 2, -d - 20, st.road.width(d), 20);
          for (const k of st.ducks) if (!k.up) on += hit(w, k.x - 24, -k.d - 24, 48, 44); for (const s of st.stars) if (s.by < 0 && s.d > st.car.d) on += hit(w, s.x - 20, s.y - 20, 40, 40);
          out.ahead = Math.max(out.ahead, 100 * on / (w.w * w.h)); } };
      const falls = () => __uaak.P.falls; drive(1200, look); return new Promise((ok) => { setTimeout(() => { drive(1e9, look); out.falls = falls(); ok(out); }, 0); });
    });
    if (SHOTS) { await pg.click("#restart"); for (const d of [1100, 3560, 8800]) { await pg.evaluate((d) => drive(d), d); await shot(pg, `ride_${name}_${d}.png`); } }
    await pg.close(); return { ...r, name };
  };
  const [one, ...found] = await Promise.all([round(), ...[["pc", { width: 1280, height: 720 }, ""], ["pc-4", { width: 1280, height: 720 }, "?friends=3"], ["phone", { width: 390, height: 780 }, ""], ["phone-4", { width: 390, height: 780 }, "?friends=3"]].map(cover)]);
  console.log(one); console.table(found);
  for (const f of found) { const at = JSON.stringify(f); assert(f.shown > 600 && f.falls === 0, at); assert(f.most < 6.5, at); assert(f.ahead < 3, at); assert.strictEqual(f.off, 0, at); }
  assert.deepStrictEqual(errs, []); console.log("ok"); await b.close(); srv.close();
})().catch((e) => { console.error("FAILED", e.message); process.exit(1); });
