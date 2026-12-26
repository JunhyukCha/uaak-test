// 친구랑 둘이 in two real browsers' worth of pages: one opens a room, the other comes in through the link, both write a word for the other, play the same two games a round and see the same points, each from their own side.
// Also: every card fits every kind of screen, each hears the other's microphone, and what happens when a friend leaves, comes back, comes third, has an old link or another version of the game.
//   node tools/browser/duo_test.js [folder for screenshots]        ONLY=game,voices,trouble: some of its three parts. Needs playwright. The server that introduces the two (0.peerjs.com) is played by the test: nothing leaves this computer. So whether two homes find each other is NOT tested here.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const SHOTS = process.argv[2], ROOT = path.join(__dirname, "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".wasm": "application/wasm", ".json": "application/json" };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }).listen(0);
const LOW = [[1920, 950], [1366, 650], [1280, 600], [1000, 640], [844, 340], [667, 331], [390, 664], [360, 640]];
(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] }), home = `http://localhost:${srv.address().port}/`, errs = [];
  const at = new Map();                                        // who is at the server: name -> its line
  const server = (ws) => {
    const id = new URL(ws.url()).searchParams.get("id"); at.set(id, ws); setTimeout(() => ws.send(JSON.stringify({ type: "OPEN" })), 10); ws.onClose(() => at.get(id) === ws && at.delete(id));
    ws.onMessage((t) => { const m = JSON.parse(t); if (m.type === "HEARTBEAT") return; const to = at.get(m.dst); if (to) to.send(JSON.stringify({ ...m, src: id })); else ws.send(JSON.stringify({ type: "EXPIRE", src: m.dst, dst: id })); });
  };
  const open = async (url, { mic = 0, viewport = { width: 1000, height: 640 }, script = null } = {}) => {
    const pg = await (await b.newContext({ viewport, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage(); pg.on("pageerror", (e) => errs.push(String(e.stack || e).slice(0, 300)));
    await pg.routeWebSocket(/^wss:\/\/0\.peerjs\.com/, server); await pg.route(mic ? "**/zipa*" : "**/*.onnx*", (r) => r.abort());
    if (mic) await pg.addInitScript((hz) => { navigator.mediaDevices.getUserMedia = async () => { const ac = new AudioContext({ sampleRate: 48000 }), out = ac.createMediaStreamDestination(), o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = hz; g.gain.value = 0.2; o.connect(g); g.connect(out); o.start(); return out.stream; }; }, mic);
    if (script) await pg.route("**/match.js", async (r) => { const q = await r.fetch(); r.fulfill({ response: q, body: script(await q.text()) }); });
    await pg.goto(url); return pg;
  };
  const press = (pg, id) => pg.waitForSelector("#" + id).then(() => pg.$eval("#" + id, (e) => e.click())), text = (pg) => pg.$eval("#card", (e) => e.innerText.replace(/\s*\n\s*/g, " | ")), two = (A, B, f) => Promise.all([f(A), f(B)]);
  const says = (pg, re) => pg.waitForFunction((s) => new RegExp(s).test(document.getElementById("card").innerText), re.source, { timeout: 30000 });
  const room = async (keys = "b2", o = {}) => { const A = await open(home, o); await press(A, "duo"); await press(A, keys); await A.waitForSelector("#url", { timeout: 30000 }); return [A, await A.inputValue("#url")]; };

  const seen = [];
  async function fits(pg, name) { await pg.waitForTimeout(250); for (const [width, height] of LOW) { await pg.setViewportSize({ width, height }); await pg.waitForTimeout(60);
      const r = await pg.evaluate(() => { const c = document.getElementById("card"), box = c.getBoundingClientRect(), out = [...c.querySelectorAll("button,input,.pair div,.duel>*")].filter((e) => e.checkVisibility()).filter((e) => { const r = e.getBoundingClientRect(); return r.left < box.left || r.right > box.right || r.bottom > innerHeight; }).map((e) => e.id || e.innerText); return { more: Math.max(c.scrollHeight - c.clientHeight, c.scrollWidth - c.clientWidth), out }; });
      if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `duo_${name}_${width}.png`) }); if (r.more > 2 || r.out.length) errs.push(`${name} at ${width}x${height}: ${r.more} px of the card are out of sight, ${r.out.join(", ") || "nothing"} sticks out`); } seen.push(name); await pg.setViewportSize({ width: 1366, height: 650 }); }

  // a whole game by keyboard
  const game = async () => {
    const size = { width: 1366, height: 650 }, [A, link] = await (async () => { const pg = await open(home, { viewport: size }); await press(pg, "duo"); await fits(pg, "door"); await press(pg, "b2"); await pg.waitForSelector("#url"); return [pg, await pg.inputValue("#url")]; })(); await fits(A, "room");
    assert.match(link, /\?room=[a-z0-9]{12}$/); const B = await open(link, { viewport: size }); assert.match(await text(B), /친구가 불렀어요/); await fits(B, "invited"); await press(B, "b2"); await two(A, B, (p) => p.waitForSelector(".pair")); await fits(A, "together"); await fits(B, "together, guest");
    const words = (p) => p.evaluate(() => __uaak.SOUNDS.map((s) => s.key)); assert((await text(A)).replace(/\s+/g, " ").includes((await words(B)).join(" ")) && (await text(B)).replace(/\s+/g, " ").includes((await words(A)).join(" ")), "each sees the other's words");
    await A.evaluate(() => { Config.CONFIG.gravity.value = 900; }); assert(!(await B.$("#b1")), "only the one with the room begins"); await press(A, "b1");
    const names = [], play = async (leg) => {
      await two(A, B, (p) => p.waitForSelector(".test")); await press(B, "b1"); if (!names.length) { await says(B, /친구를 기다리는 중/); assert.strictEqual(await B.evaluate(() => __uaak.mode), "calibrate", "nobody begins alone"); await fits(B, "waiting"); } await press(A, "b1"); await two(A, B, (p) => p.waitForFunction(() => __uaak.mode === "play"));
      const [a, c] = await two(A, B, (p) => p.evaluate(() => ({ name: __uaak.stage.level.name, me: __uaak.stage.me, n: __uaak.stage.players.length, gravity: Config.tune.gravity }))); assert.deepStrictEqual([a, c], [{ ...a, me: 0, n: 2, gravity: 2300 }, { ...a, me: 1, n: 2, gravity: 2300 }], "the same game on both, with the numbers of config.js"); names.push(a.name);
      if (names.length <= 2) {                                  // both shout for a while: the same thing happens on both screens, and each sees the word of the other
        await A.keyboard.press("x"); const word = (await words(B))[0].replace("~", ""), other = A.waitForFunction((w) => __uaak.shouts.list.some((s) => s.i === 1 && s.text === w), word, { timeout: 8000 });
        for (let k = 0; k < 7; k++) { await A.keyboard.down("ArrowRight"); await B.keyboard.press("Space"); await A.waitForTimeout(220); await A.keyboard.up("ArrowRight"); await B.keyboard.down("ArrowLeft"); await B.waitForTimeout(220); await B.keyboard.up("ArrowLeft"); await B.keyboard.press("x"); } await other;
        if (SHOTS) await two(A, B, async (p) => p.screenshot({ path: path.join(SHOTS, `duo_play${names.length}_${p === A ? "host" : "guest"}.png`) })); await A.waitForTimeout(600);
        const s = (p) => p.evaluate(() => ({ steps: __uaak.duo.sync.steps, apart: __uaak.duo.sync.apart, heard: __uaak.stage.players.map((q) => q.heard) })), [x, y] = await two(A, B, s); assert(!y.apart && x.steps > 120 && Math.abs(x.steps - y.steps) < 15, JSON.stringify([x, y])); assert.deepStrictEqual(x.heard, y.heard, "every shout counted on both"); assert(x.heard[0] >= 8 && x.heard[1] >= 14, JSON.stringify(x.heard));
        for (const id of ["restart", "tune-open"]) assert(!(await A.isVisible("#" + id)), id + " is not for two"); await press(A, "gear"); assert(await A.isVisible("#fvoice"));
      }
      await A.evaluate((n) => __uaak.stage.players.forEach((p, i) => { p.goalT = 41; p.stars = i ? 3 : 4 + n % 3; }), names.length);             // the host counts: only its numbers are changed, and both get them
    };
    for (let round = 0; round < 4; round++) {
      await two(A, B, (p) => p.waitForSelector("#nw")); if (!round) { await fits(A, "write"); await A.fill("#nw", "ㅋㅋ"); await press(A, "use"); assert.match(await A.innerText("#werr"), /발음/); }
      const given = await two(A, B, async (p) => { await press(p, "any"); const w = await p.inputValue("#nw"); await press(p, "use"); return w; }); await two(A, B, (p) => p.waitForSelector("#big")); assert((await text(A)).includes(given[1]) && (await text(B)).includes(given[0]), "each gets the word of the other"); if (!round) await fits(B, "given"); await two(A, B, (p) => press(p, "b1"));
      await play(0); await play(1); await two(A, B, (p) => p.waitForSelector(".duel")); const [a, c] = await two(A, B, (p) => p.innerText("#big")); assert.strictEqual(c, a.split(" : ").reverse().join(" : "), "the same points, each from their own side"); assert((await text(B)).includes(`친구가 지어 준 말 '${(await words(B)).find((w) => w.startsWith(given[0]))}'`), await text(B)); if (!round) await fits(A, "points"); await two(A, B, (p) => press(p, "b1"));
    }
    await two(A, B, (p) => says(p, /게임 끝!/)); assert.match(await text(A), /내가 이겼어요/); assert.match(await text(B), /친구가 이겼어요/); await fits(A, "last points"); assert.strictEqual(new Set(names).size, 8, names.join()); assert.strictEqual(names[0], "욕조 타기");
    await two(A, B, (p) => press(p, "b1")); await two(A, B, (p) => p.waitForSelector("#nw")); assert.match(await text(B), /1번째 판/); console.log("a game of two:", names.join(", "));      // 한 게임 더
    await press(B, "home"); await B.waitForSelector("#w0"); assert(!B.url().includes("room")); await says(A, /친구가 나갔어요/); assert.strictEqual(await B.evaluate(() => Config.tune.gravity), 2300); await press(A, "home"); await A.waitForSelector("#w0"); assert.strictEqual(await A.evaluate(() => [Config.tune.gravity, document.body.className].join()), "900,", "alone the player's own numbers are back");
    await A.close(); await B.close(); return names.length + " games";
  };

  // microphones: each hears the other's, not its own; the friend sees how far the follow-along is; off is off
  const voices = async () => {
    const [A, link] = await room("b1", { mic: 440 }), B = await open(link, { mic: 1000 }); await press(B, "b1"); await two(A, B, (p) => says(p, /말해 보세요/));
    const pitch = (p) => p.evaluate(async () => { for (let k = 0; k < 100 && !__uaak.duo.line.ear.srcObject; k++) await new Promise((ok) => setTimeout(ok, 100)); const ac = new AudioContext({ sampleRate: 48000 }), an = ac.createAnalyser(); an.fftSize = 8192; ac.createMediaStreamSource(__uaak.duo.line.ear.srcObject).connect(an); const d = new Float32Array(an.frequencyBinCount); let top = 0; for (let k = 0; k < 40 && !top; k++) { await new Promise((ok) => setTimeout(ok, 150)); an.getFloatFrequencyData(d); const i = d.indexOf(Math.max(...d)); if (d[i] > -60) top = i * 48000 / 8192; } return top; });
    const [a, c] = await two(A, B, pitch); assert(Math.abs(a - 1000) < 20 && Math.abs(c - 440) < 20, `heard ${a} and ${c} Hz`);
    const off = () => A.evaluate(() => [__uaak.duo.line.ear.muted, document.querySelector(".fvoice").textContent]); assert.deepStrictEqual(await off(), [false, "친구 목소리: 켜짐"]); await A.click(".fvoice"); assert.deepStrictEqual(await off(), [true, "친구 목소리: 꺼짐"]); await fits(A, "together, with microphones");
    await A.close(); await says(B, /나갔어요|끊겼어요/); await B.close(); return "the voices of both arrive";
  };

  const trouble = async () => {
    const [A, link] = await room(), B = await open(link); await press(B, "b2"); await two(A, B, (p) => p.waitForSelector(".pair"));
    const C = await open(link); await press(C, "b2"); await says(C, /이미 두 명/); assert(await A.$(".pair"), "a third one does not disturb the two"); await C.close();
    const D = await open(home + "?room=abcdefghjkmn"); await press(D, "b2"); await says(D, /그 방이 없어요/); await D.close(); const E = await open(home + "?room=%3Cb%3E"); assert(await E.waitForSelector("#w0")); await E.close();
    await B.reload(); await says(A, /친구가 나갔어요/); await press(A, "b1"); await A.waitForSelector("#url"); assert.strictEqual(await A.inputValue("#url"), link); await press(B, "b2"); await two(A, B, (p) => p.waitForSelector(".pair"));             // the same link again
    await press(A, "b2"); await two(A, B, (p) => p.waitForSelector(".test")); assert(!/지어/.test(await text(B)), "지금 말 그대로: nobody writes a word"); await two(A, B, (p) => press(p, "b1")); await two(A, B, (p) => p.waitForFunction(() => __uaak.mode === "play")); await B.keyboard.press("x"); await A.waitForFunction(() => __uaak.stage.t > 0.5);
    await A.evaluate(() => { window.__uaak.duo.line.send = () => {}; }); await says(B, /끊겼어요/); await B.close(); await A.close();      // silence
    const [F, other] = await room(), G = await open(other, { script: (s) => s.replace("star: 10", "star: 11") }); await press(G, "b2"); await two(F, G, (p) => says(p, /게임이 달라요/)); await F.close(); await G.close(); return "leaving, coming back, a third, a dead link, silence, another version";
  };
  const parts = { game, voices, trouble }, only = process.env.ONLY ? process.env.ONLY.split(",") : Object.keys(parts), done = await Promise.all(only.map((k) => parts[k]()));
  assert.deepStrictEqual(errs, []); console.log(`ok  ${done.join("; ")}; ${seen.length} cards on ${LOW.length} sizes of screen`); await b.close(); srv.close();
})().catch((e) => { console.error("FAILED", String(e.stack || e).slice(0, 1200)); process.exit(1); });
