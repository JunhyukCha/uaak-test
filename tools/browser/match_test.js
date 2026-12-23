// A whole game by voice, with real people's recordings: friend's word -> say it 3 times -> 달리기 -> the same words in 욕조 타기 -> points; then every round a new word and two other games. No page error.
//   node tools/browser/match_test.js <folder of Speech Commands words> [speaker id] [folder for screenshots]
// ROUNDS=1 plays only the first round. GAMES=fishing,volley (ids of games/, or names) plays those in 골라 하기 instead of a match. The folder is the unpacked speech_commands_test_set_v0.02 (stop/, no/, ... with <speaker>_nohash_<n>.wav). Needs playwright and ffmpeg.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const [REC, WHO = "4c6167ca", SHOTS] = process.argv.slice(2), ROOT = path.join(__dirname, "../..");
const ROUNDS = +process.env.ROUNDS || 99;
// per action: the word at the start and the word the friend gives, written in IPA; held words are stretched so that they last
const WORDS = { jump: ["stɑp", "ʌp"], right: ["noʊ", "goʊ"], left: ["jɛs", "lɛft"], action: ["raɪt", "daʊn"] };
const FILE = { "stɑp": "stop", "lɛft": "left", "noʊ": "no", "goʊ": "go", "jɛs": "yes", "ʌp": "up", "raɪt": "right", "daʊn": "down" };
const IDS = ["jump", "right", "left", "action"], ACT = { 점프: "jump", 오른쪽: "right", 왼쪽: "left", 액션: "action" };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" };

function recordings(word, held) {      // every take of this speaker as raw 48 kHz floats, silence trimmed
  const dir = path.join(REC, FILE[word]);
  return fs.readdirSync(dir).filter((f) => f.startsWith(WHO)).sort().map((f) => execFileSync("ffmpeg", ["-v", "error", "-i", path.join(dir, f), "-af",
    "silenceremove=start_periods=1:start_threshold=-38dB,areverse,silenceremove=start_periods=1:start_threshold=-38dB,areverse" + (held ? ",atempo=0.5,atempo=0.6,dynaudnorm=f=60:g=5" : "") + ",loudnorm=I=-20", "-ar", "48000", "-ac", "1", "-f", "f32le", "-"], { maxBuffer: 1e8 }).toString("base64"));
}
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }).listen(0);

(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const pg = await (await b.newContext({ viewport: { width: 1000, height: 640 } })).newPage(), errs = [];
  pg.on("pageerror", (e) => errs.push(String(e.stack || e).slice(0, 300)));
  await pg.addInitScript(() => {       // a microphone that says what the test tells it to, over a quiet room
    let ac, out; const V = (window.__takes = {});
    navigator.mediaDevices.getUserMedia = async () => {
      ac = new AudioContext({ sampleRate: 48000 }); out = ac.createMediaStreamDestination();
      const n = ac.createBuffer(1, 96000, 48000), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.0008;
      const s = ac.createBufferSource(); s.buffer = n; s.loop = true; s.connect(out); s.start(); return out.stream;
    };
    let now = null; window.__saying = () => !!now;
    window.__say = (w, k, gain = 1) => { const list = V[w], x = Float32Array.from(new Float32Array(Uint8Array.from(atob(list[k % list.length]), (c) => c.charCodeAt(0)).buffer));
      const buf = ac.createBuffer(1, x.length, 48000); buf.copyToChannel(x, 0); const s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = gain;
      s.buffer = buf; s.connect(g); g.connect(out); s.start(); __uaak.log.push({ ev: "say", w, at: __uaak.engine ? __uaak.engine.time : 0, x: __uaak.P.x }); now = { s, g }; const me = now; s.onended = () => { if (now === me) now = null; }; return buf.duration; };
    window.__hush = () => { if (!now || now.hushed) return; now.hushed = true; const t = ac.currentTime; now.g.gain.setTargetAtTime(0, t, 0.012); now.s.stop(t + 0.06); };
  });
  await pg.goto(`http://localhost:${srv.address().port}/`); await pg.waitForSelector("#w0");
  for (const id of IDS) for (const w of WORDS[id]) await pg.evaluate(([w, r]) => { window.__takes[w] = r; }, [w, recordings(w, id === "right" || id === "left")]);
  const now = Object.fromEntries(IDS.map((id) => [id, WORDS[id][0]])), held = (id) => id === "right" || id === "left";
  for (let i = 0; i < 4; i++) await pg.fill("#w" + i, now[IDS[i]] + (held(IDS[i]) ? "~" : ""));
  const shot = (n) => (SHOTS ? pg.screenshot({ path: path.join(SHOTS, `voice_${n}.png`) }) : null), text = (s) => pg.$eval(s, (e) => e.innerText.replace(/\s*\n\s*/g, " | ")).catch(() => "");
  const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(0).padStart(4) + "s";
  if (process.env.PLAN) await pg.evaluate((o) => { Match.plan = () => o; }, process.env.PLAN.split(",").map(Number));   // e.g. PLAN=1,0,3,2: which action changes in which round
  let k = 0, taught = 0;
  if (process.env.GAMES) { await picked(process.env.GAMES.split(",")); await b.close(); srv.close(); process.exit(errs.length ? 1 : 0); }
  await pg.click("#b2");
  for (let round = 0; round < ROUNDS; round++) {
    await pg.waitForSelector("#friend", { timeout: 60000 });
    const id = ACT[(await pg.innerText("h2")).match(/'(.+?)'/)[1]];
    if (round === 1) {                    // take a word from the list, then ask for another one on the follow-along card: the same action again
      await pg.click("#list"); await pg.waitForSelector("#b1"); await pg.click("#b1"); await pg.waitForSelector("#swap"); await pg.waitForTimeout(300); await pg.click("#swap"); await pg.waitForSelector("#friend");
      if (ACT[(await pg.innerText("h2")).match(/'(.+?)'/)[1]] !== id) throw new Error("another word was given to another action");
    }
    await pg.click("#friend"); await pg.fill("#nw", WORDS[id][1]); await pg.click("#use"); now[id] = WORDS[id][1]; await pg.click("#b1");
    const { asked, tries } = await follow();
    taught += asked.length;
    console.log(at(), `round ${round + 1}: ${id} -> ${now[id]} | asked to say ${asked.join(", ")} (${tries} takes for ${asked.length * 3})`);
    const judged = await pg.evaluate(() => Object.keys(__uaak.bank.bank)); if (judged.length !== 4) throw new Error("the judge knows " + judged);
    if (!round) { await pg.evaluate((w) => __say(w, 1), now.jump); await pg.waitForTimeout(900); await shot("ready"); console.log(at(), "   ready card heard:", await text("#tres")); }
    await pg.click("#b1");
    const did = { jump: 0, right: 0, left: 0, action: 0 }, shown = new Set(), kinds = await pg.evaluate(() => __uaak.match.stages);
    for (let leg = 0; leg < kinds; leg++) {
      const kind = await pg.evaluate(() => __uaak.stage.kind); await ({ run, ride, mini })[kind](round, did, shown);
      console.log(at(), `   ${await pg.evaluate(() => __uaak.stage.level.name)}:`, await pg.evaluate(() => { const r = __uaak.stage.results()[0]; return `${r.sec.toFixed(1)} s, ${r.stars} stars, ${r.falls} falls`; }));
      if (leg + 1 < kinds) {                // the same words, another stage: nothing to say three times again
        await pg.waitForSelector(".test"); if (await pg.$(".dots")) throw new Error("the second stage must not ask to follow along again");
        if (!round) { await pg.evaluate((w) => __say(w, 1), now.action); await pg.waitForTimeout(900); await shot("between"); console.log(at(), "   between:", await text("#card")); }
        await pg.click("#b1");
      }
    }
    for (const a of IDS) if (did[a] > 1 && !shown.has(now[a])) errs.push(`"${now[a]}" was said ${did[a]} times and never showed on the stage: ${[...shown].join(" ")}`);      // 외친 말
    await pg.waitForSelector(".sheet"); await pg.waitForTimeout(200); if (!round) await shot("score");
    console.log(at(), "   said", JSON.stringify(did), "| shown", [...shown].join(" "), "|", await text("#card"));
    const over = /최종/.test(await pg.innerText("#b1")); await pg.click("#b1");
    if (over) { await shot("final"); console.log(at(), "   " + (await text("#card"))); break; }
  }
  // 3번 외치기: say the word on the card until the card is gone
  async function follow() {
    const asked = []; let tries = 0;
    for (;;) {
      const s = await pg.evaluate(() => ({ dots: document.querySelectorAll(".dots span").length, big: (document.getElementById("big") || {}).textContent, msg: (document.getElementById("msg") || {}).textContent, done: !!document.querySelector(".test, .games"), ok: /너무 비슷해요/.test(document.getElementById("card").innerText), saying: __saying(), voice: __uaak.engine && __uaak.engine.inVoice, rec: __uaak.engine && __uaak.engine.recording }));
      if (s.done) break;
      if (s.ok) { console.log(at(), "   too alike:", await text("h2")); await pg.click("#b1"); }
      else if (s.dots && s.rec && !s.saying && !s.voice) { const w = s.big.replace(/[~!]/g, ""); if (asked[asked.length - 1] !== w) { asked.push(w); await pg.waitForTimeout(300); } await pg.evaluate(([w, k]) => __say(w, k), [w, k++]); if (++tries > 80) throw new Error("follow-along does not end: " + s.msg); await pg.waitForTimeout(500); }
      await pg.waitForTimeout(80);
    }
    return { asked, tries };
  }
  // 골라 하기: four words, 3 times each, then one game after another
  async function picked(games) {
    await pg.click("#free"); const { asked, tries } = await follow(); console.log(at(), `asked to say ${asked.join(", ")} (${tries} takes for ${asked.length * 3})`);
    for (const g of games) {
      const name = await pg.evaluate((g) => (Mini.LEVELS.find((l) => l.id === g) || { name: g }).name, g), did = { jump: 0, right: 0, left: 0, action: 0 }, shown = new Set();
      await pg.click(`.games button:has(b:text-is("${name}"))`); await pg.click("#b1"); await ({ run, ride, mini })[await pg.evaluate(() => __uaak.stage.kind)](g, did, shown); await pg.waitForSelector(".sheet"); await shot("score_" + g);
      console.log(at(), `   ${name}: said ${JSON.stringify(did)} |`, await pg.evaluate(() => { const r = __uaak.stage.results()[0]; return `${r.sec.toFixed(1)} s, ${r.stars} stars, ${r.falls} oops, heard ${r.heard}, ${r.unknown} not understood`; })); await pg.click("#b2");
    }
    console.log("errors:", errs.length ? errs : "none");
  }
  // one of the small games, by voice only: what its pilot would shout, LATE seconds ahead
  async function mini(round, did, shown) {
    const LATE = 0.3, from = Date.now(); let way = 0, wait = 0, pic = false;
    for (;;) {
      const s = await pg.evaluate((late) => { const st = __uaak.stage, n = __uaak.mode === "play" && st.go ? st.pilot(0, late) : {}; return { mode: __uaak.mode, go: st.go, t: st.t, steer: 0, ...n, saying: __saying(), voice: __uaak.engine.inVoice, words: __uaak.shouts.list.map((w) => w.text) }; }, LATE);
      if (s.mode !== "play") break;
      s.words.forEach((w) => shown.add(w)); if (Date.now() - from > 300000) throw new Error("the game does not end");
      if (s.t > 6 && s.words.length && !pic) { pic = true; await shot("mini_" + round + (await pg.evaluate(() => "_" + __uaak.stage.level.id))); }
      const say = async (a, loud = 0.5) => { did[a]++; await pg.evaluate(([w, k, g]) => __say(w, k, g), [now[a], k++, 0.7 + 3.3 * loud * loud]); wait = Date.now() + 350; };
      if (!s.saying) way = 0;
      if (way) { if (s.steer !== way || s.jump || s.action) { way = 0; await pg.evaluate(() => __hush()); } }
      else if (s.saying || s.voice || Date.now() < wait) { /* let the last sound end */ }
      else if (!s.go) await say("action");
      else if (s.jump) await say("jump", s.jump);
      else if (s.action) await say("action", s.action);
      else if (s.steer) { way = s.steer; await say(way > 0 ? "right" : "left", s.loud); }
      await pg.waitForTimeout(25);
    }
  }
  async function run(round, did, shown) {
    // the stage, by voice only: walk, let go before an edge (x, the speed it takes), jump; 박치기 at the crates
    const edges = [[900, 110], [1780, 190], [2354, 60]], from = Date.now(); let pic = false, traced = 0, last = "";
    for (;;) {
      const s = await pg.evaluate(() => ({ mode: __uaak.mode, x: __uaak.P.x, vx: __uaak.P.vx, g: __uaak.P.ground, dead: __uaak.P.dead, crates: __uaak.stage.crates.filter((c) => !c.broken).length, saying: __saying(), voice: __uaak.engine.inVoice, words: __uaak.shouts.list.map((w) => w.text) }));
      if (s.mode !== "play") break;
      s.words.forEach((w) => shown.add(w));
      if (process.env.TRACE && Date.now() - traced > 400) { traced = Date.now(); console.log(at(), JSON.stringify(s)); }
      if (Date.now() - from > 300000) throw new Error("stuck in the stage at x = " + s.x);
      if (s.x > 1000 && s.words.length && !pic) { pic = true; await shot("play" + (round + 1)); }
      const say = async (a, gain) => { did[a]++; last = a; await pg.evaluate(([w, k, g]) => __say(w, k, g), [now[a], k++, gain]); }, e = edges.findIndex((v) => v[0] > s.x - 20), d = e < 0 ? 9999 : edges[e][0] - s.x;
      if (s.dead > 0) { /* wait */ }
      else if (s.saying) { if (last === "right" && d < s.vx * 0.34) await pg.evaluate(() => __hush()); }
      else if (e === 2 && !s.g && last === "jump") await say("right", 2.2);      // onto the step
      else if (e === 2 && s.g && d < 100) await say("jump", 4);
      else if (!s.g || (s.voice && d > s.vx * 0.34)) { /* let the last sound end (a jump comes straight after the walking sound) */ }
      else if (s.crates && s.x > 1370 && s.x < 1500) await say("action", 1);
      else if (d < s.vx * 0.4 && s.vx > edges[e][1]) await say("jump", 4);
      else if (d < 90) await say("left", 2);            // too slow for the gap: back up and run again
      else await say("right", 2.2);
      await pg.waitForTimeout(25);
    }
  }
  // 욕조 타기, by voice only: a word understood LATE seconds after it starts; a held one is let go when the road no longer needs it, and before a hop
  async function ride(round, did, shown) {
    const LATE = 0.3, from = Date.now(); let way = 0, wait = 0, pic = false;
    for (;;) {
      const s = await pg.evaluate(([way, late]) => { const st = __uaak.stage, c = st.car, gap = st.level.gaps.find(([a]) => a > c.d), n = __uaak.mode === "play" ? Ride.pilot(st, late, way) : {};
        return { mode: __uaak.mode, d: c.d, dead: c.dead, go: c.go, last: c.last, z: c.z, ...n, gap: gap ? (gap[0] - c.d) / Math.max(120, c.v) : 99, saying: __saying(), voice: __uaak.engine.inVoice, words: __uaak.shouts.list.map((w) => w.text) }; }, [way, LATE]);
      if (s.mode !== "play") break;
      s.words.forEach((w) => shown.add(w));
      if (Date.now() - from > 300000) throw new Error("stuck on the road at d = " + s.d);
      if (s.d > 1100 && s.words.length && !pic) { pic = true; await shot("ride" + (round + 1)); }
      const say = async (a, gain) => { did[a]++; await pg.evaluate(([w, k, g]) => __say(w, k, g), [now[a], k++, gain]); wait = Date.now() + 350; };
      if (!s.saying) way = 0;
      if (s.dead > 0 || s.last) { if (s.saying) await pg.evaluate(() => __hush()); }
      else if (way) { if (s.steer !== way || s.gap < 0.95 || s.action) { way = 0; await pg.evaluate(() => __hush()); } }
      else if (s.saying || s.voice || Date.now() < wait) { /* let the last sound end */ }
      else if (!s.go) await say("action", 1);
      else if (s.gap < 0.6 && !s.z) await say("jump", 3);
      else if (s.action) await say("action", 2);
      else if (s.steer && s.gap > 1.2) { way = s.steer; await say(way > 0 ? "right" : "left", 2); }
      await pg.waitForTimeout(25);
    }
  }
  // back to the first screen: the follow-along of the last words is kept, only a new word is asked for
  const kept = await pg.evaluate(() => { document.getElementById("home").click(); return { words: __uaak.SOUNDS.map((s) => s.key), saved: Object.keys(JSON.parse(localStorage.getItem("uaak-follow-v2")).bank) }; });
  // reload and start again: only the new word is asked for; leaving in the middle of it goes back to the first screen and stays there
  await pg.reload(); await pg.waitForFunction(() => /완료/.test(document.getElementById("prep").textContent), null, { timeout: 60000 });
  await pg.click("#b2"); await pg.waitForSelector("#list"); await pg.click("#list"); await pg.waitForSelector("#b1"); await pg.click("#b1"); await pg.waitForSelector("#home", { timeout: 10000 });
  const again = (await text("#card")).slice(0, 5); await pg.click("#home"); await pg.waitForTimeout(3000);
  console.log("after a reload the new game asks for:", again, "| back on the first screen:", !!(await pg.$("#w0")));
  if (!again.startsWith("1 / 1") || !(await pg.$("#w0"))) errs.push("the follow-along was not kept, or the first screen was replaced");
  const log = await pg.evaluate(() => __uaak.log.filter((e) => /error|failed/.test(e.ev)).slice(0, 5));
  console.log("words kept:", kept.words.join(" "), "| saved follow-along for all:", kept.words.every((w) => kept.saved.includes(w)) && kept.saved.length === 4, "| words said 3 times:", taught, "| errors:", errs.length ? errs : "none", log.length ? log : "");
  await b.close(); srv.close(); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
