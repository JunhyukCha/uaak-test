// 골라 하기 and the small games in the real page, on a clock that only moves when told: every game has a picture to choose it by, says what the four words do, can be played to its points,
// and the shouted words stay small and on the screen, on a computer and on a phone, alone and with three friends. Then a whole match: every round brings two games not seen before.
//   node tools/browser/games_test.js [ids, comma separated, or all] [folder for screenshots]        Needs playwright.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const [IDS = "all", SHOTS] = process.argv.slice(2), ROOT = path.join(__dirname, "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".wasm": "application/wasm", ".json": "application/json" };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }).listen(0);
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (viewport, q = "") => {
    const pg = await (await b.newContext({ viewport, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage(); pg.on("pageerror", (e) => errs.push(String(e.stack || e).slice(0, 300)));
    await pg.route("**/*.onnx*", (r) => r.abort()); await pg.goto(`http://localhost:${srv.address().port}/${q}`); await pg.waitForSelector("#w0");             // the sound models are not needed here
    await pg.evaluate(async () => { let now = performance.now(), queue = []; requestAnimationFrame = (f) => queue.push(f); await new Promise((ok) => setTimeout(ok, 100)); window.go = (n, dt = 1000 / 30) => { while (n--) { now += dt; const q = queue; queue = []; q.forEach((f) => f(now)); } }; });
    return pg;
  };
  // plays the stage on the screen: sec seconds with the picture, looking at the words in every one, then the rest without it
  const play = (pg, sec) => pg.evaluate((sec) => {
    const S = __uaak, st = S.stage, out = { most: 0, off: 0, shown: 0 }, real = Shout.draw; let view;
    Shout.draw = (cx, ...a) => { const m = cx.getTransform(); view = { x: -m.e / m.a, y: -m.f / m.a, w: cx.canvas.width / m.a, h: cx.canvas.height / m.a }; return real(cx, ...a); };
    const bot = Mini.createRider(st, 0, { shout: (i, id, loud) => S.shout(i, id, loud, S.SOUNDS.find((s) => s.id === id).key), hold: S.hold, hush: S.hush }); S.shout(0, "action", 0.6, S.SOUNDS[3].key);
    for (let k = 0; k < sec * 30 && S.mode === "play" && !st.done; k++) { bot(1 / 30); go(1); const L = S.shouts.list.filter((w) => !w.at); if (!L.length) continue; out.shown++; out.most = Math.max(out.most, 100 * L.reduce((s, w) => s + w.w * w.h, 0) / (view.w * view.h));
      for (const w of L) if (w.x < view.x - 1 || w.y < view.y - 1 || w.x + w.w > view.x + view.w + 1 || w.y + w.h > view.y + view.h + 1) out.off++; }
    Shout.draw = real; for (let k = 0; k < 160 * 30 && !st.done; k++) { bot(1 / 30); Friends.step(st, 0, 1 / 30, { shout: (i, id, loud) => st.command(i, id, loud), hold: st.hold, hush: st.release }); st.step(1 / 30); } go(150); return { ...out, sec: Math.round(S.P.goalT), stars: S.P.stars, oops: S.P.falls };
  }, sec);

  const all = async ([where, viewport, q, part]) => {
    const pg = await open(viewport, q), found = {}; await pg.click("#more"); await pg.click("#freekeys"); await pg.waitForSelector(".games");
    const list = await pg.evaluate(() => Mini.LEVELS.map((l) => ({ id: l.id, name: l.name, tip: l.tip, does: Object.values(l.does), limit: l.limit })));
    if (part[0] === 0) {
      await pg.waitForFunction((n) => { const c = [...document.querySelectorAll(".games canvas")]; return c.length === n && c.every((x) => { const d = x.getContext("2d").getImageData(0, 0, x.width, x.height).data, seen = new Set(); for (let i = 0; i < d.length; i += 404) seen.add(d[i] * 65536 + d[i + 1] * 256 + d[i + 2]); return seen.size > 4; }); }, list.length + 2, { timeout: 20000 });
      assert(await pg.$eval("#card", (e) => e.scrollWidth <= e.clientWidth + 1), where + ": the list is wider than the screen"); if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `${where}_list.jpg`), type: "jpeg", quality: 88 });
    }
    for (const l of list.filter((x, i) => i % part[1] === part[0] && (IDS === "all" || IDS.split(",").includes(x.id)))) {
      await pg.click(`.games button:has(b:text-is("${l.name}"))`); const card = await pg.innerText("#card"); assert(card.includes(l.name) && card.includes(l.tip) && l.does.every((d) => card.includes(d)), card);
      assert(await pg.$eval("#card", (e) => e.scrollWidth <= e.clientWidth + 1), `${where} ${l.id}: the card is wider than the screen`);
      await pg.click("#b1"); assert(await pg.$eval("#chips", (e) => e.getBoundingClientRect().right <= innerWidth + 1), `${where} ${l.id}: the four words do not fit`);
      if (SHOTS) { await pg.evaluate(() => go(2)); }
      const r = await play(pg, 9); assert(r.shown > 20 || where !== "pc", `${where} ${l.id}: ${JSON.stringify(r)}`); assert(r.most < 6.5 && r.off === 0 && r.sec <= l.limit + 1, `${where} ${l.id}: ${JSON.stringify(r)}`); found[l.id] = { ...r, most: +r.most.toFixed(1) };
      await pg.waitForSelector(".sheet"); assert((await pg.innerText(".big")).endsWith("점") && (await pg.innerText(".sheet")).includes(l.name)); await pg.click("#b2"); assert.match(await pg.innerText(`.games button:has(b:text-is("${l.name}"))`), /최고 \d+점/);
    }
    await pg.close(); return found;
  };
  // a match by keyboard: the first round is 달리기 and 욕조 타기, after that new games every time
  const match = async () => {
    const pg = await open({ width: 1000, height: 640 }), names = []; await pg.click("#b3");
    for (let round = 0; ; round++) {
      await pg.click("#list"); await pg.click("#b1");
      for (let leg = 0; leg < 2; leg++) { await pg.waitForSelector(".test"); await pg.click("#b1"); names.push(await pg.evaluate(() => __uaak.stage.level.name)); await pg.evaluate(() => { const st = __uaak.stage; __uaak.shout(0, "right", 0.6, "우~"); go(5); st.players.forEach((p) => (p.goalT = p.goalT || 30)); go(200); }); }
      await pg.waitForSelector(".sheet"); const text = await pg.innerText("#card"); for (const n of names.slice(-2)) assert(text.includes(n), text); const over = /최종/.test(await pg.innerText("#b1")); await pg.click("#b1"); if (over) break;
    }
    await pg.waitForFunction(() => { const i = document.querySelector("#scene img"); return i && i.complete && i.naturalWidth > 1000; }, null, { timeout: 5000 }); assert.match(await pg.innerText("#card"), /게임 끝![\s\S]*4판/);      // the last points stand before a big picture
    assert.deepStrictEqual(names.slice(0, 2), ["달리기", "욕조 타기"]); assert(names.length >= 6 && new Set(names).size === names.length, names.join()); await pg.close(); return names;
  };
  const PC = { width: 1280, height: 720 }, PHONE = { width: 390, height: 780 };
  const [names, ...rows] = await Promise.all([match(), ...[["pc", PC, "", [0, 2]], ["pc", PC, "", [1, 2]], ["phone-4", PHONE, "?friends=3", [0, 2]], ["phone-4", PHONE, "?friends=3", [1, 2]]].map(all)]);
  for (const [name, r] of [["pc", { ...rows[0], ...rows[1] }], ["phone, 4 players", { ...rows[2], ...rows[3] }]]) { console.log(name); console.table(r); }
  console.log("a match:", names.join(", ")); assert.deepStrictEqual(errs, []); console.log("ok"); await b.close(); srv.close();
})().catch((e) => { console.error("FAILED", e.message); process.exit(1); });
