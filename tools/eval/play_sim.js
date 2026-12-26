// Whole stages played by voice without a browser: real people's recordings (play_people.py) go through the real engine and steer the real stages, with friends talking and noises in between.
// The player here decides from what is on the stage what to shout, sometimes too early or too late, sometimes just for fun; so whether the game's guess (stage.fits) is right comes out of the play itself.
//   node play_sim.js <test|dev> [NAME=VALUE,... numbers of voice.js P]     OFF: SET lean=0.   LETTERS=0 without the letter check at the last look (a slow phone). PEOPLE=40 fewer people, STAGE=run|ride only one stage, SEED=1 other luck, CAP=60 seconds a stage, JSON_OUT=file every play (compare two with compare.py), ORT=<module> another runtime
const fs = require("fs"), path = require("path"), { fork } = require("child_process"), E = "/home/claude/eval", REPO = process.env.REPO || path.join(__dirname, "../..");
const SR = 16000, CH = 512, DT = CH / SR, KINDS = (process.env.STAGE || "run,ride").split(","), CAP = +process.env.CAP || 120;
const LAG = 0.05;      // how long the letter check takes in the browser (phon_worker.js)
const IDS = ["jump", "right", "left", "action"], HELD = { right: 1, left: 1 };
const rand = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Every person counts the same, however many times they had to shout. fit / odd: the word was / was not the one the stage asked for just then
function show(name, plays) {
  const sum = (l, k) => l.reduce((s, c) => s + (c[k] || 0), 0), pc = (a, b) => { const l = plays.filter((c) => c[b]); return (l.length ? 100 * l.reduce((s, c) => s + (c[a] || 0) / c[b], 0) / l.length : 0).toFixed(1) + "%"; };
  const lat = plays.flatMap((c) => c.lat).sort((x, y) => x - y), n = plays.length || 1, min = plays.reduce((s, c) => s + c.now, 0) / 60;
  return `${name.padEnd(6)} 맞음 ${pc("right", "cmd")} 틀림 ${pc("wrong", "cmd")} ? ${pc("unsure", "cmd")} 못들음 ${pc("missed", "cmd")} | 상황에 맞는 말 ${pc("fitRight", "fitCmd")} 틀림 ${pc("fitWrong", "fitCmd")}, 다른 말(${pc("oddCmd", "cmd")}) ${pc("oddRight", "oddCmd")} 틀림 ${pc("oddWrong", "oddCmd")} | 헛반응: 딴말 ${pc("talkFire", "talk")} 잡음 ${pc("noiseFire", "noise")} 말끝 ${pc("extra", "cmd")} 그 밖 ${(sum(plays, "nowhere") / min).toFixed(2)}/분, 이 중 엉뚱한 동작 ${(sum(plays, "odd") / min).toFixed(2)}/분 | 판정 ${Math.round(1000 * (lat[lat.length >> 1] || 0))}ms | 추락 ${(sum(plays, "falls") / min).toFixed(2)}/분 끝까지 ${(100 * sum(plays, "done") / n).toFixed(0)}% ${(sum(plays, "sec") / n).toFixed(1)}초 별 ${(sum(plays, "stars") / n).toFixed(1)}`;
}

async function worker([set, part, parts, setting]) {
  const V = require(path.join(REPO, "voice.js")), Stage = require(path.join(REPO, "stage.js")), Ride = require(path.join(REPO, "ride.js")), ort = require(process.env.ORT || E + "/node_modules/onnxruntime-web"); ort.env.wasm.numThreads = 1;
  for (const kv of setting.split(",").filter(Boolean)) { const [k, v] = kv.split("="); V.P[k] = +v; }
  const model = JSON.parse(fs.readFileSync(process.env.MODEL || path.join(REPO, "lib/follow.json"))), vad = await V.loadVad(ort, fs.readFileSync(path.join(REPO, "lib/silero_vad_v5.onnx"))), embed = await V.loadEmbed(ort, fs.readFileSync(path.join(REPO, "lib/fingerprint.onnx"))), letters = await require("../letters")(ort, V, REPO);
  const dir = `${E}/people_${set}`, all = fs.readdirSync(dir).filter((f) => f.endsWith(".json") && new RegExp(process.env.ONLY || "").test(f)).sort(), step = Math.max(1, all.length / (+process.env.PEOPLE || all.length)), sids = []; for (let i = 0; i < all.length; i += step) sids.push(all[Math.floor(i)]);
  const plays = []; let skipped = 0;
  for (const [n, file] of sids.entries()) {
    if (n % parts !== part) continue;
    const who = JSON.parse(fs.readFileSync(path.join(dir, file))), raw = fs.readFileSync(path.join(dir, who.sid + ".f32")), pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), clip = ([a, n]) => pcm.subarray(a, a + n);
    const bank = V.createFollowBank(["right", "left"], model); bank.letters = letters.model;
    for (const [act, a, len] of who.enroll) {
      const x = clip([a, len]), eng = V.createEngine({ sampleRate: SR, vad, embed, letters: letters.run, bank }); let got = null; eng.record((r) => (got = r));
      for (let i = 0; i < x.length; i += CH) await eng.push(x.subarray(i, i + CH)); for (let j = 0; j < 2000 && !got; j++) await new Promise((r) => setTimeout(r, 1));
      if (got) bank.add(act, got.tmpl, got.peak, false, got.embs, got.dur, got);
    }
    if (IDS.some((id) => !(bank.bank[id] || []).length)) { skipped++; continue; }      // the game would ask again
    bank.tune();
    // learning during play: a sound must never be compared with a take made from the very same recording (a real player never says a word twice alike), so those takes are hidden for it
    const judged = bank.features, learned = bank.learn, note = (bank.note = { truth: [], now: 0, good: 0, bad: 0 }), at = (t) => note.truth.findLast((x) => t >= x.t0 - 0.15 && t <= x.t1 + 0.1);
    bank.features = (q, D, skip) => {
      const x = q.m && q.m.t != null ? at(q.m.t) : null, kept = {}; if (x && x.kind === "cmd") for (const l in bank.bank) { kept[l] = bank.bank[l]; bank.bank[l] = kept[l].filter((k) => k.src !== x.src || k.word !== x.id); }
      const r = judged(q, D, skip); for (const l in kept) bank.bank[l] = kept[l]; return r;
    };
    bank.learn = (l, r) => {
      const x = at(r.t0), ok = x && x.kind === "cmd" && x.id === l; if (process.env.ORACLE && !ok) return; note[ok ? "good" : "bad"]++;
      learned(l, r); const k = bank.bank[l][bank.bank[l].length - 1]; if (x && x.kind === "cmd") { k.src = x.src; k.word = x.id; }
    };
    for (const [turn, kind] of KINDS.entries()) { const c = await play({ V, vad, embed, letters, bank, who, clip, Ride, stage: (kind === "ride" ? Ride : Stage), kind, rnd: rand(1000 * n + (kind === "ride" ? 7 : 3) + 7919 * (+process.env.SEED || 0) + 101 * (turn >> 1)) }); plays.push({ sid: who.sid, bg: who.cond.bg, kind, turn, good: note.good, bad: note.bad, ...c }); note.good = note.bad = 0; }
  }
  process.send({ plays, skipped }, () => process.exit(0));
}

async function play({ V, vad, embed, letters, bank, who, clip, Ride, stage: Rules, kind, rnd }) {
  const any = (a, b) => a + rnd() * (b - a), pick = (l) => l[Math.floor(rnd() * l.length)], db = (v) => 10 ** (v / 20), bg = clip(who.bg);
  const st = Rules.createStage(Rules.LEVELS[0], 1), me = st.players[0], truth = (bank.note.truth = []), events = [], on = [];      // on: the sounds in the air now
  let now = 0, said = null, quiet = 0;
  bank.fits = () => st.fits(0);
  const late = [], hears = (e) => {
    if (e.type === "sound") { events.push({ t: e.t, at: e.at, label: e.label, guess: e.guess, fit: e.label === "?" ? 0 : st.fits(0)[e.label] }); if (e.label === "?") st.command(0, "?"); else st.command(0, e.label, e.loud); }
    else if (e.type === "onset") st.onset(0); else if (e.type === "hold") st.hold(0, e.loud); else if (e.type === "end") st.release(0);
  };
  const eng = V.createEngine({ sampleRate: SR, vad, embed, letters: letters.run, bank, onEvent: (e) => {      // an answer of the letter check comes a little later, and what follows it waits for it
    const slow = e.type === "sound" && e.letters !== undefined; if (slow) e.at += LAG - e.letters / 1000;
    if (slow || late.length) late.push({ due: slow ? now + LAG : now, e }); else hears(e);
  } });
  const start = (x, gain) => { const s = { x, i: 0, gain, off: Infinity }; on.push(s); return s; };
  function say(id, gain, fun) {
    const [a, n, v0, v1, src] = pick(who.takes[id]), s = start(clip([a, n]), db(gain)), f = st.fits(0);
    said = { id, src, s, t0: now + v0 / SR, t1: now + v1 / SR, end: now + v1 / SR }; truth.push(Object.assign(said, { kind: "cmd", label: id, fits: f[id] >= 0.5 && f[id] === Math.max(...IDS.map((k) => f[k])), fun: !!fun }));
  }
  const long = () => (said ? now - said.t0 : 0);      // how long the word has been going on; nobody lets go of a held word at once, but gives up after a while when nothing happens
  function hush() { if (said && said.s.off === Infinity && long() > 0.3) { said.s.off = said.s.i; said.t1 = said.end = Math.min(said.t1, now + 0.05); } }
  const player = (kind === "ride" ? rider : runner)({ st, me, Ride, say, hush, any, rnd, long, now: () => now, talking: () => (said && now < said.end ? said.id : ""), since: () => (said ? now - said.end : 9) });
  let next = any(3, 7); const buf = new Float32Array(CH);
  while (now < CAP && !st.done) {
    if (now > 1.5) player();                       // the engine has been listening to the room for a while when a stage starts
    if (now > next && (!said || now > said.end + 0.3)) {      // a friend talks, the player talks to them, something makes a noise
      const k = rnd(), talk = k < 0.55, x = clip(k < 0.3 && who.others.length ? pick(who.others) : talk ? pick(who.friends) : pick(who.noise).slice(1)); start(x, db(k < 0.3 ? any(-16, -6) : talk ? any(-24, -10) : any(-20, -6)));
      truth.push({ kind: talk ? "talk" : "noise", t0: now, t1: now + x.length / SR }); next = now + x.length / SR + any(2, 7);
    }
    const at = Math.round(now * SR);
    for (let i = 0; i < CH; i++) buf[i] = bg[(at + i) % bg.length];
    for (const s of on) { const n = Math.min(CH, s.x.length - s.i); for (let i = 0; i < n; i++) { const past = s.i + i - s.off; buf[i] += s.x[s.i + i] * s.gain * (past > 0 ? Math.exp(-past / 190) : 1); } s.i += CH; if (s.i >= s.x.length || s.i > s.off + 1600) s.x = null; }
    for (let i = on.length - 1; i >= 0; i--) if (!on[i].x) on.splice(i, 1);
    await eng.push(buf); now += DT; while (late.length && late[0].due <= now) hears(late.shift().e); st.step(DT / 2); st.step(DT / 2);
    if (said && HELD[said.id] && now > said.t0 + 0.15 && now < said.t1 + 0.1 && me.walk === (said.id === "right" ? 1 : -1)) said.goes = true;      // said again before the last one had ended: it simply goes on
  }
  await new Promise((r) => setTimeout(r, 2));
  const c = { now, cmd: 0, falls: me.falls, stars: me.stars, sec: st.done ? me.goalT : CAP, done: st.done ? 1 : 0, lat: [] }, used = new Set(), up = (k) => (c[k] = (c[k] || 0) + 1);
  const cmds = truth.filter((x) => x.kind === "cmd" && x.t1 < now - 0.4);
  for (const x of cmds) {
    const hit = events.findIndex((e, i) => !used.has(i) && e.t >= x.t0 - 0.15 && e.t <= x.t1 + 0.02), e = events[hit]; up("cmd"); up(x.fits ? "fitCmd" : "oddCmd"); if (e) used.add(hit);
    x.e = e && e.label === x.label ? e : null; x.got = !e ? (x.goes ? "right" : "missed") : e.label === x.label ? "right" : e.label === "?" ? "unsure" : "wrong"; up(x.got); if (x.got === "right") { if (e) c.lat.push(e.at - e.t); up(x.fits ? "fitRight" : "oddRight"); } if (x.got === "wrong") up(x.fits ? "fitWrong" : "oddWrong");
  }
  for (const [i, e] of events.entries()) if (!used.has(i) && e.label !== "?" && cmds.some((x) => e.t >= x.t0 - 0.15 && e.t <= x.t1 + 0.25)) { up("extra"); used.add(i); }      // one shout, two commands
  for (const x of truth) if (x.kind !== "cmd" && x.t1 < now - 0.4) { up(x.kind); if (events.some((e, i) => { if (used.has(i) || e.label === "?" || e.t < x.t0 - 0.1 || e.t > x.t1 + 0.1) return false; used.add(i); return true; })) up(x.kind + "Fire"); }
  for (const [i, e] of events.entries()) if (!used.has(i) && e.label !== "?") up("nowhere");
  c.by = {}; for (const x of cmds) { const b = (c.by[x.label] = c.by[x.label] || [0, 0]); b[0]++; if (x.got === "right") b[1]++; }
  const mine = new Set(cmds.map((x) => x.e)); for (const e of events) if (e.label !== "?" && !mine.has(e) && e.fit < 0.5) up("odd");      // a command nobody gave that is of no use there either
  return c;
}

// 달리기: hold right, let go before an edge and jump, break the crates, sometimes go for a star, sometimes shout for fun
function runner({ st, me: p, say, hush, any, rnd, long, now, talking, since }) {
  const edges = [[900, 130], [1780, 210], [2354, 60]]; let late = any(0.22, 0.46), fun = any(4, 14), pause = 0; const wants = st.stars.map(() => rnd() < 0.6), tried = new Set();
  return () => {
    if (p.dead > 0 || p.goalT) { hush(); return; }
    const k = edges.findIndex((v) => v[0] > p.x - 20), d = k < 0 ? 9999 : edges[k][0] - p.x, id = talking(), go = (a, g, f) => { say(a, g, f); pause = any(0.12, 0.4); late = any(0.22, 0.46); };
    const star = st.stars.findIndex((s, i) => s.by < 0 && wants[i] && !tried.has(i) && p.y - s.y > 60 && s.x > p.x && s.x - p.x < Math.max(60, p.vx * (0.4 + late)));
    const dud = HELD[id] && long() > 0.6 && !p.walk;               // the blob does not move: stop, breathe, say it again
    if (HELD[id]) { if ((id === "right" && (d < p.vx * late || (star >= 0 && p.ground))) || (id === "left" && d > 230 && d < 9000) || dud) { hush(); pause = dud ? any(0.25, 0.5) : any(0.02, 0.1); } return; }
    if (id || since() < pause) return;
    const crate = st.crates.some((c) => !c.broken && c.x > p.x && c.x - p.x < 150);
    if (k === 2 && !p.ground && d < 200) return go("right", any(-10, -5));
    if (!p.ground) return;
    if (k === 2 && d < 110) return go("jump", any(-8, -4));
    if (d < p.vx * (late + 0.08) && p.vx > edges[k][1]) return go("jump", any(-9, -4));
    if (crate) return go("action", any(-14, -6));
    if (d < 100) return go("left", any(-12, -6));
    if (star >= 0) { tried.add(star); return go("jump", p.y - st.stars[star].y > 140 ? any(-8, -4) : any(-14, -7)); }
    if (now() > fun && d > 260) { fun = now() + any(6, 16); const r = rnd(); return go(r < 0.55 ? "jump" : r < 0.85 ? "action" : "left", any(-15, -5), true); }
    go("right", any(-12, -5));
  };
}
// 욕조 타기: what a careful rider would shout (Ride.pilot), with a reaction time, and now and then something for fun
function rider({ st, me: p, Ride, say, hush, any, rnd, long, now, talking, since }) {
  let way = 0, lag = any(0.2, 0.42), fun = any(5, 16), pause = 0;
  return () => {
    const c = st.car, id = talking(), n = Ride.pilot(st, lag, way), gap = st.level.gaps.find(([a]) => a > c.d), g = gap ? (gap[0] - c.d) / Math.max(120, c.v) : 99, go = (a, v, f) => { say(a, v, f); pause = any(0.08, 0.4); lag = any(0.2, 0.42); };
    if (!HELD[id]) way = 0;
    if (c.dead > 0 || c.last) { hush(); return; }
    const dud = way && long() > 0.6 && p.walk !== way;
    if (way) { if (n.steer !== way || g < 0.95 || n.action || dud) { hush(); way = 0; pause = dud ? any(0.25, 0.5) : any(0.02, 0.15); } return; }
    if (id || since() < pause) return;
    if (!c.go) return go("action", any(-14, -6));
    if (g < 0.35 + lag && !c.z) return go("jump", any(-9, -4));
    if (n.action) return go("action", any(-10, -4));
    if (n.steer && g > 1.2) { way = n.steer; return go(way > 0 ? "right" : "left", any(-12, -5)); }
    if (now() > fun && g > 1.8) { fun = now() + any(8, 20); go(rnd() < 0.6 ? "jump" : "action", any(-15, -5), true); }
  };
}

if (process.send) worker(JSON.parse(process.argv[2])); else (async () => {
  const [set = "dev", ...settings] = process.argv.slice(2), parts = +process.env.PARTS || 4;
  for (const setting of settings.length ? settings : [""]) {
    const t0 = Date.now(), got = await Promise.all(Array.from({ length: parts }, (_, k) => new Promise((ok) => { const w = fork(__filename, [JSON.stringify([set, k, parts, setting])]); let r = null; w.on("message", (m) => (r = m)); w.on("exit", () => ok(r)); })));
    if (got.some((r) => !r)) { console.log("!! a part failed, no result for", setting); process.exitCode = 1; continue; }
    const plays = got.flatMap((r) => r.plays), left = got.reduce((s, r) => s + r.skipped, 0);
    console.log(`== ${set} ${setting || "(voice.js as it is)"}: ${plays.length} plays, ${Math.round((Date.now() - t0) / 1000)} s${left ? `, ${left} people without all takes left out` : ""}`);
    for (const k of new Set(KINDS)) console.log(show(k, plays.filter((c) => c.kind === k)));
    if (KINDS.length > 2) for (let t = 0; t < KINDS.length; t += 2) console.log(show("판 " + (t / 2 + 1), plays.filter((c) => c.turn >> 1 === t / 2)));
    { const g = plays.reduce((s, c) => s + c.good, 0), b = plays.reduce((s, c) => s + c.bad, 0); if (g + b) console.log(`       배운 소리: 한 사람이 1분에 ${((g + b) / (plays.reduce((s, c) => s + c.now, 0) / 60)).toFixed(1)}개, 이 중 잘못 배운 것 ${(100 * b / (g + b)).toFixed(1)}%`); }
    if (KINDS.length > 1) { console.log(show("all", plays)); console.log(show("quiet", plays.filter((c) => c.bg === "quiet"))); console.log(show("noisy", plays.filter((c) => c.bg !== "quiet"))); }
    if (process.env.JSON_OUT) fs.appendFileSync(process.env.JSON_OUT, JSON.stringify({ set, setting, plays }) + "\n");
  }
})();
