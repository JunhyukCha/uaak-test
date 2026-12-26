// Two computers, one game (sync.js), without a browser: over a line that is slow, uneven and sometimes silent, with screens of different speed, both end with the very same game.
//   node tools/test/sync_test.js [ids, comma separated]
const assert = require("assert"), fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "../.."), Mini = require(path.join(ROOT, "mini.js")), Ride = require(path.join(ROOT, "ride.js")), Sync = require(path.join(ROOT, "sync.js"));
fs.readdirSync(path.join(ROOT, "games")).filter((f) => f.endsWith(".js")).forEach((f) => require(path.join(ROOT, "games", f)));
const only = process.argv[2] && process.argv[2].split(","), ALL = [...Mini.LEVELS, ...Ride.LEVELS].filter((l) => !only || only.includes(l.id || l.kind)), test = (name, f) => { f(); console.log("ok  " + name); };
const nameOf = (l) => l.id || l.kind, make = (l, seed) => (l.kind === "ride" ? Ride : Mini).createStage(l, 2, () => {}, Sync.dice(seed));

// the player at one of the two computers: looks at the game on that computer only and shouts what is needed there
function player(l, stage, i, say, mind, lag) {
  if (l.kind === "mini") return Mini.createRider(stage, i, { shout: (_, id, v) => say(["say", id, v, "퐁"]), hold: (_, v) => say(["hold", v]), hush: () => say(["off"]), sound: () => say(["on"]) }, { lag: 0.3, sloppy: 0.2, rnd: mind, only: l.share ? [["right", "left"], ["jump", "action"]][i] : null });
  let way = 0, rest = 0, hop = 0;
  return (dt) => { const w = Ride.pilot(stage, lag, way); rest -= dt; hop -= dt; if (!stage.car.go) return; if (!i) { if (w.steer !== way) { way = w.steer; say(way ? ["say", way > 0 ? "right" : "left", 0.6, "우~"] : ["off"]); } } else if (hop < 0 && w.jump) { hop = 0.5; say(["say", "jump", 0.8, "퐁"]); } else if (rest < 0 && w.action) { rest = 0.4; say(["say", "action", 0.8, "퐁"]); } };
}
// line(t): seconds a message sent at time t is on its way. fps: pictures a second here and there. gap: [from, to] while the guest's window is hidden
function both(l, seed, { line = () => 0.03, fps = [60, 60], gap = null, shout = true, lag = 0.1 } = {}) {
  const A = make(l, seed), B = make(l, seed), mind = Sync.dice(seed + 9), toB = [], toA = [], apart = []; let now = 0, lastA = 0, lastB = 0, end = null, behind = 0, longest = 0;
  const send = (list, last, m) => { const at = Math.max(last, now + line(now, mind)); list.push([at, JSON.stringify(m)]); return at; };      // in the order they were sent, as the line of net.js does
  const host = Sync.createHost(A, { send: (m) => { lastB = send(toB, lastB, m); } }), guest = Sync.createGuest(B, { onApart: (...a) => apart.push(a) });
  const pa = player(l, A, 0, (e) => host.sound(0, Sync.sound(e)), mind, 0), pb = player(l, B, 1, (e) => { lastA = send(toA, lastA, e); }, mind, lag); if (shout) host.sound(0, ["say", "action", 0.5, "퐁"]);
  let na = 0, nb = 0; const TA = 1 / fps[0], TB = 1 / fps[1];
  while (now < 400) {
    if (na <= nb) { now = na; na += TA; while (toA.length && toA[0][0] <= now) { const e = Sync.sound(JSON.parse(toA.shift()[1])); assert(e); host.sound(1, e); } host.advance(TA); if (shout) pa(TA); if (!end && A.done) { end = { n: host.steps, r: JSON.stringify(A.results()) }; } if (!shout && now > 3) break; }
    else {
      now = nb; nb += TB; while (toB.length && toB[0][0] <= now) guest.take(JSON.parse(toB.shift()[1]));
      if (!gap || now < gap[0] || now > gap[1]) { const k = guest.advance(gap && now - TB < gap[1] && now > gap[1] ? 0.033 : TB); if (shout) pb(TB); longest = Math.max(longest, k); if (now > 2 && !(gap && now > gap[0] && now < gap[1] + 1)) behind = Math.max(behind, host.steps - guest.steps); }
      if (end && guest.steps >= end.n) break;
    }
  }
  if (shout) { assert(end, nameOf(l) + " does not end"); assert.strictEqual(JSON.stringify(B.results()), end.r, `${nameOf(l)} ends differently`); } assert.deepStrictEqual(apart, [], nameOf(l));
  return { A, B, behind, longest, sec: now, stars: A.results().reduce((s, r) => s + r.stars, 0) };
}

test("the clock gives a screen of 60 pictures a second one step in each, whatever the small print of its times, and keeps the time on every other screen", () => {
  const c = Sync.clock(); for (let k = 0; k < 600; k++) assert.strictEqual(c(1 / 60 + (k % 3 - 1) * 0.0009), 1); const d = Sync.clock(); for (let k = 0; k < 300; k++) assert.strictEqual(d(1 / 30), 2);
  for (const fps of [48, 75, 100, 144, 165, 240]) { const e = Sync.clock(); let n = 0; for (let k = 0; k < fps * 10; k++) n += e(1 / fps); assert(Math.abs(n - 600) <= 1, `${fps}: ${n}`); }
});
test("from the other computer only sounds are taken: no other words, no numbers that break the game", () => {
  for (const no of [null, 5, "say", [], ["x"], ["say"], ["say", "constructor", 1, "a"], ["say", "fly", 1], { 0: "say" }]) assert.strictEqual(Sync.sound(no), null, JSON.stringify(no));
  assert.deepStrictEqual(Sync.sound(["say", "jump", 99, "<b>x"], (w) => w.replace(/[<>]/g, "")), ["say", "jump", 1, "bx"]); assert.deepStrictEqual(Sync.sound(["say", "left", null]), ["say", "left", 0.5, ""]); assert.deepStrictEqual(Sync.sound(["hold", -3, "x"]), ["hold", 0]); assert.deepStrictEqual(Sync.sound(["off", { a: 1 }]), ["off"]);
});
const table = {};
test("every game goes the same way on both, to the last star: next door, and far away over an uneven line with other screens", () => {
  for (const l of ALL) { const near = both(l, 3), far = both(l, 4, { line: (t, r) => 0.09 + r() * 0.06 + (Math.floor(t) % 7 === 3 ? 0.12 : 0), fps: [144, 50], lag: 0.4 }); table[l.name] = { "초": Math.round(near.sec), "별(가까이)": near.stars, "별(멀리)": far.stars, "뒤처짐(가까이, 초)": +(near.behind / 60).toFixed(2), "뒤처짐(멀리, 초)": +(far.behind / 60).toFixed(2) }; assert(near.behind <= 9, `${nameOf(l)}: ${near.behind} steps behind`); assert(far.behind <= 40, `${nameOf(l)}: ${far.behind} steps behind`); }
});
test("a guest whose window was hidden for 12 seconds catches up and still ends with the same game", () => { for (const l of ALL.slice(0, 6)) { const r = both(l, 5, { gap: [5, 17] }); assert(r.longest > 100 && r.behind <= 9, `${nameOf(l)}: ${r.longest} ${r.behind}`); } });
test("nothing moves before the first shout, on neither side", () => { for (const l of ALL) { const r = both(l, 6, { shout: false }); assert(r.A.t === 0 && r.B.t === 0, nameOf(l)); } });
test("a game that did go two ways is noticed", () => {
  const l = ALL[0], A = make(l, 1), B = make(l, 2), seen = []; const g = Sync.createGuest(B, { onApart: (n) => seen.push(n) }), h = Sync.createHost(A, { send: (m) => { if (m.c) m.c[1][0][2] += 1; g.take(m); } }); for (let k = 0; k < 200; k++) { h.advance(1 / 60); g.advance(1 / 60); } assert.strictEqual(seen.length, 1); assert(g.apart);
});
console.table(table);
