// The rules without a browser: words, rounds and points, the stage with one and two players.   node tools/test/rules_test.js
const assert = require("assert"), W = require("../../words.js"), M = require("../../match.js"), S = require("../../stage.js"), Ride = require("../../ride.js"), Shout = require("../../shout.js"), V = require("../../voice.js"), { CONFIG } = require("../../config.js");
const test = (name, f) => { f(); console.log("ok  " + name); };

test("a new word is always easy to tell from the other three, and never one used before", () => {
  for (let k = 0; k < 500; k++) {
    let ws = W.pickWords(); assert(W.easyToTell(ws)); const used = [];
    for (const slot of M.plan(4)) {
      const w = W.pickFor(slot, ws, used); assert(!ws.includes(w) && !used.includes(w)); assert.strictEqual(W.ACTIONS[slot].long, W.HOLD.includes(w));
      used.push(w); ws = ws.map((x, i) => (i === slot ? w : x)); assert(W.easyToTell(ws), ws.join(" "));
    }
  }
});
test("a friend's word: what is taken and what is sent back", () => {
  const ws = ["벧", "우~", "이~", "팍"], no = (t, slot) => W.problem(t, slot, ws);
  assert.strictEqual(W.fit("엄마~~!", 1), "엄마~"); assert.strictEqual(W.fit("꾸엑~", 0), "꾸엑");
  for (const [t, slot] of [["우레렉", 0], ["바나나", 1], ["메롱", 2], ["뿡", 3], ["stop", 0], ["goʊ", 1]]) assert.strictEqual(no(t, slot), "", t);
  assert.match(no("  ", 0), /적어/); assert.match(no("ㅋㅋ", 0), /발음/); assert.match(no("코딱지폭발", 0), /길어/); assert.match(no("벧", 0), /똑같/);
  assert.match(no("빡", 0), /'팍'.*비슷/); assert.match(no("오~", 2), /'우~'.*비슷/);
});
test("every action changes once in four rounds, never the same one twice in a row", () => {
  for (let k = 0; k < 500; k++) { assert.deepStrictEqual(M.plan(4).sort(), [0, 1, 2, 3]); const p = M.plan(4, 9); assert.strictEqual(p.length, 9); p.forEach((x, i) => assert(i === 0 || x !== p[i - 1], p.join())); }
});
test("points", () => {
  assert.deepStrictEqual(M.score({ stars: 7, sec: 42.1, falls: 2 }), { star: 70, fast: 38, fall: -10, total: 98 });
  assert.strictEqual(M.score({ stars: 0, sec: 300, falls: 9 }).total, 0); assert.strictEqual(M.score({ stars: 5, sec: 300, falls: 20 }).total, 20); assert.strictEqual(M.score({ stars: 10, sec: 12, falls: 0 }).total, 150);
  const m = M.createMatch([2, 0], 2); m.give("메~", "friend"); assert.strictEqual(m.slot, 2);
  m.finish([{ stars: 1, sec: 30, falls: 0 }, { stars: 2, sec: 40, falls: 1 }]); assert(!m.over); assert.strictEqual(m.slot, 0);
  m.give("퐁", "list"); m.finish([{ stars: 3, sec: 80, falls: 0 }, { stars: 0, sec: 90, falls: 0 }]);
  assert(m.over); assert.strictEqual(m.total(0), 90); assert.strictEqual(m.total(1), 55); assert.deepStrictEqual(m.rounds.map((r) => r.word), ["메~", "퐁"]);
});
test("two stages in a round: played with the same word, both count, and the word changes only after the second", () => {
  const run = { stars: 3, sec: 40, falls: 0, fast: 30 }, ride = { stars: 2, sec: 70, falls: 1, fast: 62 }, m = M.createMatch([3, 1], 1, 2); m.give("팍", "list");
  assert.strictEqual(m.finish([run])[0].points.total, 70); assert.deepStrictEqual([m.round, m.stage, m.slot, m.card.word, m.total(0)], [0, 1, 3, "팍", 70]);
  assert.strictEqual(m.finish([ride])[0].points.total, 57); assert.deepStrictEqual([m.round, m.stage, m.slot, m.card, m.total(0), m.over], [1, 0, 1, null, 127, false]);
  m.give("오~", "friend"); m.finish([run]); m.finish([run]); assert(m.over); assert.strictEqual(m.points(m.rounds[1], 0), 140); assert.strictEqual(m.total(0), 267); assert.deepStrictEqual(m.rounds.map((r) => r.word), ["팍", "오~"]);
});
test("every stage, whatever its kind, is played with the same four keys and says what each does", () => {
  const keys = W.ACTIONS.map((a) => a.id).sort(); assert.deepStrictEqual(keys, ["action", "jump", "left", "right"]);
  for (const L of [...S.LEVELS, ...Ride.LEVELS]) { assert(L.name && L.tip && L.fast > 0); assert.deepStrictEqual(Object.keys(L.does).sort(), keys); for (const s of L.signs) for (const [, id] of s[1].matchAll(/\{(\w+)\}/g)) assert(keys.includes(id), s[1]); }
});
// a simple player that walks and jumps in time; every star can be reached and every stage can be finished
function run(stage, i) {
  const p = stage.players[i], L = stage.level; if (p.dead > 0 || p.goalT) return;
  if (p.walk !== 1) stage.command(i, "right", 0.6);
  if (!p.ground) return;
  const near = (x, a) => x - p.x > 0 && x - p.x < a;
  if (stage.crates.some((c) => !c.broken && near(c.x, 90)) && p.dash <= 0) stage.command(i, "action", 1);
  else if (L.ground.some(([, b]) => near(b, 40)) || L.blocks.some(([a]) => near(a, 90))) stage.command(i, "jump", 1);
}
S.LEVELS.forEach((level, n) => {
  test(`stage ${n + 1}: one player gets to the goal`, () => {
    const st = S.createStage(level, 1); for (let f = 0; f < 60 * 90 && !st.done; f++) { run(st, 0); st.step(1 / 60); }
    assert(st.done, "at x = " + st.players[0].x); assert.strictEqual(st.players[0].falls, 0);
  });
  test(`stage ${n + 1}: every star is over ground or a gap a jump can reach`, () => {
    for (const [x, h] of level.stars) {
      const under = level.blocks.find(([a, b]) => x > a && x < b), top = h - (under ? under[2] : 0), max = CONFIG.jump_big.value + S.R + S.STAR_R;   // loudest jump
      assert(top > 0 && top < max + S.R, `star at ${x}`);
    }
  });
  test(`stage ${n + 1}: two players, each with their own commands, falls and stars`, () => {
    const st = S.createStage(level, 2), [a, b] = st.players;
    for (let f = 0; f < 60 * 10; f++) { run(st, 0); st.step(1 / 60); }
    assert(a.x > 1000); assert.strictEqual(b.x, level.checkpoints[0] - 60); assert.strictEqual(b.heard, 0); assert(!st.done);
    for (let f = 0; f < 60 * 90 && !st.done; f++) { run(st, 0); run(st, 1); st.step(1 / 60); }
    assert(st.done); assert.strictEqual(a.stars + b.stars, st.stars.filter((s) => s.by >= 0).length); assert(st.results()[1].sec > st.results()[0].sec);
  });
});
// 욕조 타기: a rider who sees what is needed (Ride.pilot) but whose shouts are understood late, and whose sounds end late, as with a real voice
function rider(stage, i, { lag = 0, loud = 0.6, skip = "" } = {}) {
  const due = []; let way = 0, held = 0, wait = 0, t = 0; const later = (f, s) => due.push({ at: t + s, f });
  return (dt) => {
    t += dt; wait -= dt; held += dt; for (let k = due.length - 1; k >= 0; k--) if (due[k].at <= t) due.splice(k, 1)[0].f();
    const now = Ride.pilot(stage, lag, way), id = now.jump && skip !== "jump" ? "jump" : now.action && skip !== "action" ? "action" : "";
    if (id && wait <= 0) { if (way) { way = 0; later(() => stage.release(i), 0.1); } later(() => stage.command(i, id, loud), lag); wait = 0.45; }
    else if (way) { if (now.steer !== way && held > 0.25) { way = 0; later(() => stage.release(i), 0.1); wait = 0.12; } }
    else if (now.steer && wait <= 0) { way = now.steer; held = 0; const w = way; later(() => stage.command(i, w > 0 ? "right" : "left", loud), lag); }
  };
}
const ride = (level, count, riders, sec = 150, seen = {}) => { const st = Ride.createStage(level, count, (n) => { seen[n] = (seen[n] || 0) + 1; }), go = riders.map((o, i) => o && rider(st, i, o)); st.command(0, "jump", 0);
  for (let f = 0; f < 60 * sec && !st.done; f++) { go.forEach((g) => g && g(1 / 60)); st.step(1 / 60); } return st; };
Ride.LEVELS.forEach((level, n) => {
  const name = `bathtub ${n + 1}`, road = Ride.layRoad(level), g = CONFIG.gravity.value, air = (h) => 2 * Math.sqrt(2 * h / g), pace = (d) => CONFIG.ride_slow.value + (CONFIG.ride_fast.value - CONFIG.ride_slow.value) * d / level.goal;
  test(`${name}: quiet or loud, and understood 0.3 s late, one rider gets to the goal in 1 to 3 minutes without a fall`, () => {
    for (const loud of [0.1, 0.6, 1]) for (const lag of [0, 0.3]) { const st = ride(level, 1, [{ lag, loud }]), p = st.players[0]; assert(st.done, `loud ${loud}, lag ${lag}: at ${st.car.d}`); assert.strictEqual(p.falls, 0); assert(p.goalT > 50 && p.goalT < 180, String(p.goalT)); }
  });
  test(`${name}: at every gap the right moment to hop lasts 0.25 s or longer at an ordinary loudness, 0.15 s when quiet, far longer when loud`, () => {
    for (const [a, b] of level.gaps) { const v = pace(a), spare = (h) => (air(h) * v - (b - a)) / v; assert(spare(CONFIG.jump_small.value) + 28 / v > 0.15, `quiet at ${a}`); assert(spare(146) + 28 / v > 0.25, `normal at ${a}`); assert(spare(CONFIG.jump_big.value) > spare(CONFIG.jump_small.value) + 0.3); }
  });
  test(`${name}: stars lie on the road or over a gap; ducks and checkpoints on the road, checkpoints with room before the next thing`, () => {
    const gap = (d, near = 0) => level.gaps.some(([a, b]) => d > a - near && d < b); assert.strictEqual(level.stars.length, 10);
    for (const [d, off] of level.stars) assert(Math.abs(off) < road.width(d) / 2, `star at ${d}`);
    for (const d of level.checkpoints) { assert(!gap(d, 250), `checkpoint at ${d}`); assert(!level.ducks.some(([at, rows]) => at > d - 80 && at - d < 250 || d > at && d < at + rows * 72 + 40), `ducks right after ${d}`); assert(Math.abs(road.bend(d + 60)) < 0.45, `bend at ${d}`); }
    for (const [d, rows] of level.ducks) assert(!gap(d - 60) && !gap(d + rows * 72));
  });
  test(`${name}: from every checkpoint, standing still as after a fall, a quiet rider gets on to the next one`, () => {
    level.checkpoints.forEach((d, k) => { const st = Ride.createStage(level, 1), go = rider(st, 0, { loud: 0.1, lag: 0.2 }), to = level.checkpoints[k + 1] || level.goal; Object.assign(st.car, { d, x: road.mid(d), check: k, go: true }); let f = 0;
      while (st.car.d <= to && f++ < 60 * 60) { go(1 / 60); st.step(1 / 60); } assert(st.car.d > to && !st.players[0].falls, `from ${d}: ${st.players[0].falls} falls, at ${st.car.d}`); });
  });
  test(`${name}: nobody shouts, nothing rolls; "?" does not start it either`, () => {
    const st = Ride.createStage(level, 1); st.command(0, "?"); for (let f = 0; f < 600; f++) st.step(1 / 60); assert.strictEqual(st.car.d, level.checkpoints[0]); assert.strictEqual(st.t, 0); assert.strictEqual(st.players[0].unknown, 1);
    st.command(0, "action", 0.5); for (let f = 0; f < 60; f++) st.step(1 / 60); assert(st.car.d > 80);
  });
  test(`${name}: ducks nobody shouts at cost time but never close the road`, () => {
    const seen = {}, st = ride(level, 1, [{ skip: "action" }], 200, seen); assert(st.done); assert(seen.bump >= level.ducks.length * 2, `bumped ${seen.bump} times`); assert(st.players[0].goalT > ride(level, 1, [{}]).players[0].goalT + 4);
  });
  test(`${name}: a louder 액션 clears ducks from farther away`, () => {
    const gone = (loud) => { const st = Ride.createStage(level, 1); Object.assign(st.car, { d: level.ducks[0][0] - 190 }); st.command(0, "action", loud); return st.ducks.filter((k) => k.up).length; };
    assert(gone(0) > 0); assert.strictEqual(gone(1), level.ducks[0][1] * level.ducks[0][2]); assert(gone(0) < gone(1));
  });
  test(`${name}: off the road or into a gap is one fall for everybody in it, and it goes on from the last checkpoint`, () => {
    const st = Ride.createStage(level, 2), [a, b] = st.players; st.command(0, "right", 1); let f = 0; while (!a.falls && f++ < 600) st.step(1 / 60); assert.deepStrictEqual([a.falls, b.falls], [1, 1]); assert(st.car.x > road.width(st.car.d) / 2);
    f = 0; while (a.dead > 0 && f++ < 600) st.step(1 / 60); assert(Math.abs(f / 60 - CONFIG.respawn.value) < 0.05); assert(Math.abs(st.car.d - level.checkpoints[0]) < 5 && Math.abs(st.car.x) < 1); assert.strictEqual(a.walk, 0);
    const [g0] = level.gaps[0], k = level.checkpoints.filter((d) => d < g0).pop(), s2 = Ride.createStage(level, 1); Object.assign(s2.car, { d: g0 - 40, x: road.mid(g0), v: 200, go: true }); f = 0; while (!s2.players[0].falls && f++ < 120) s2.step(1 / 60);
    assert.strictEqual(s2.players[0].falls, 1); while (s2.players[0].dead > 0) s2.step(1 / 60); assert(Math.abs(s2.car.d - k) < 5, `back at ${s2.car.d}, not ${k}`);
  });
  test(`${name}: two riders against each other go straight, together they turn sharper than one`, () => {
    const turn = (ways) => { const st = Ride.createStage(level, 2); ways.forEach((w, i) => w && st.command(i, w, 0.2)); for (let f = 0; f < 45; f++) st.step(1 / 60); return st.car.x; };
    assert(Math.abs(turn(["left", "right"])) < 1e-6); assert(turn(["right", ""]) > 20); assert(turn(["right", "right"]) > turn(["right", ""]) * 1.2); assert(turn(["left", ""]) < -20);
  });
  test(`${name}: two riders share the work and both arrive; a star goes to whoever shouted last`, () => {
    const st = ride(level, 2, [{ skip: "action" }, { skip: "jump" }]), [a, b] = st.players; assert(st.done); assert.strictEqual(a.falls, 0); assert.strictEqual(a.goalT, b.goalT); assert.strictEqual(a.stars + b.stars, st.stars.filter((s) => s.by >= 0).length);
    const one = Ride.createStage(level, 2); one.command(0, "jump", 0); one.command(1, "jump", 0); for (let f = 0; f < 240; f++) one.step(1 / 60); assert.deepStrictEqual(one.players.map((p) => p.stars), [0, 1]);
  });
  test(`${name}: the same ride on a slow computer (20 frames a second)`, () => {
    const at = (dt) => { const st = Ride.createStage(level, 1); st.command(0, "jump", 0.5); for (let f = 0; f < Math.round(3 / dt); f++) st.step(dt); return st.car.d; }; assert(Math.abs(at(1 / 20) - at(1 / 120)) < 12, `${at(1 / 20)} ${at(1 / 120)}`);
  });
});
// what a place asks for (stage.fits) and how far the voice engine leans toward it
const KEYS = ["jump", "right", "left", "action"], top = (f) => KEYS.filter((k) => f[k] === Math.max(...KEYS.map((x) => f[x]))).join();
test("달리기 asks for the word that helps there: jump at a gap or a step, action at the crates, right on open ground, nothing after a fall or the goal", () => {
  const st = S.createStage(S.LEVELS[0], 2), [p, q] = st.players, at = (x, vx = 0, more = {}) => { Object.assign(p, { x, vx, face: 1, walk: 0, dead: 0, goalT: 0 }, more); return st.fits(0); };
  st.stars.forEach((s) => (s.by = 1));                      // the stars would ask for a jump too
  assert.strictEqual(top(at(300, 300, { walk: 1 })), "right"); assert.strictEqual(at(300).jump, 0); assert.strictEqual(at(300).action, 0);
  for (const [x, vx] of [[840, 0], [600, 300], [1720, 0], [2300, 0]]) assert.strictEqual(top(at(x, vx)), "jump", `x ${x}`);
  for (const x of [1350, 1400, 1470]) assert.strictEqual(top(at(x)), "action", `x ${x}`); st.crates.forEach((c) => (c.broken = true)); assert.strictEqual(at(1400).action, 0);
  st.stars[1].by = -1; assert.strictEqual(at(440).jump, 0.5); assert(at(700).left > 0);         // a high star ahead, and one left behind
  for (const more of [{ dead: 0.5 }, { goalT: 12 }]) assert.deepStrictEqual(at(840, 0, more), { jump: 0, right: 0, left: 0, action: 0 });
  Object.assign(q, { x: 300 }); at(840); assert.strictEqual(top(st.fits(1)), "right");          // each blob has its own place
});
test("욕조 타기 asks for the word that helps there: hop at a gap, action at the ducks, the side the road bends to, nothing before it rolls", () => {
  const L = Ride.LEVELS[0], st = Ride.createStage(L, 2), at = (d, off = 0) => { Object.assign(st.car, { d, x: st.road.mid(d) + off, v: 240, a: 0, go: true }); return st.fits(0); };
  assert.deepStrictEqual(st.fits(0), { jump: 0, right: 0, left: 0, action: 0 });
  for (const [a] of L.gaps) assert.strictEqual(at(a - 200).jump, 1, `gap ${a}`); assert.strictEqual(at(300).jump, 0);
  for (const [d] of L.ducks) assert.strictEqual(at(d - 250).action, 1, `ducks ${d}`); st.ducks.forEach((k) => (k.up = 1)); assert.strictEqual(at(L.ducks[0][0] - 250).action, 0);
  assert.strictEqual(top(at(1000)), "right"); assert.strictEqual(top(at(2200)), "left"); assert.strictEqual(top(at(300, 100)), "left"); assert.strictEqual(top(at(300, -100)), "right"); assert.deepStrictEqual(st.fits(0), st.fits(1));
});
test("every stage that says what fits asks for most of what a good player shouts there, and looking changes nothing", () => {
  const shouts = (st) => { let n = 0, ok = 0; const cmd = st.command; st.command = (i, id, loud) => { const was = JSON.stringify([st.players, st.stars]), f = st.fits(i); assert.strictEqual(JSON.stringify([st.players, st.stars]), was); if (KEYS.some((k) => f[k])) { n++; if (f[id] >= 0.5) ok++; } cmd(i, id, loud); }; return () => ok / n; };
  for (const L of S.LEVELS) { const st = S.createStage(L, 1), part = shouts(st); for (let f = 0; f < 60 * 90 && !st.done; f++) { run(st, 0); st.step(1 / 60); } assert(st.done && part() > 0.9, `${L.name}: ${part()}`); }
  for (const L of Ride.LEVELS) { const st = Ride.createStage(L, 1), part = shouts(st), go = rider(st, 0, { lag: 0.2 }); st.command(0, "jump", 0); for (let f = 0; f < 60 * 150 && !st.done; f++) { go(1 / 60); st.step(1 / 60); } assert(st.done && part() > 0.8, `${L.name}: ${part()}`); }
});
// the judge with made-up probabilities for the four sounds instead of a recording
const judge = async (p, fits) => {
  const logit = (v) => Math.log(v / (1 - v)), bank = V.createFollowBank(["right", "left"], { base: 0, trees: [{ f: [0, 0, 0, 0, 0, 0, 0], th: [1.5, 0.5, 2.5, 0, 0, 0, 0], l: [1, 3, 5, 0, 0, 0, 0], r: [2, 4, 6, 0, 0, 0, 0], nl: [0, 0, 0, 0, 0, 0, 0], leaf: [0, 0, 0, 1, 1, 1, 1], v: [0, 0, 0, ...KEYS.map((k) => logit(p[k] || 0.01))] }] });
  bank.features = () => KEYS.map((l, k) => ({ l, x: [k] })); if (fits) bank.fits = () => ({ jump: 0, right: 0, left: 0, action: 0, ...fits }); return bank.judge({}, 200);
};
const later = [];
const testLater = (name, f) => later.push(async () => { await f(); console.log("ok  " + name); });
testLater("an unclear word counts when it is the one that fits, and only then", async () => {
  const unclear = { jump: 0.2, action: 0.05 }, r = await judge(unclear, { jump: 1 }); assert(r.ok && r.l === "jump" && r.lean > 0);
  for (const f of [null, {}, { action: 1 }, { jump: 0.6, right: 0.6, left: 0.6, action: 0.6 }]) assert.strictEqual((await judge(unclear, f)).ok, false, JSON.stringify(f));
});
testLater("leaning has a limit: a sound that is hardly like the word stays out, a clear word counts wherever it is said", async () => {
  assert.strictEqual((await judge({ jump: 0.1 }, { jump: 1 })).ok, false);
  const r = await judge({ right: 0.75, jump: 0.1 }, { jump: 1 }); assert(r.ok && r.l === "right");
});
testLater("between two words that sound alike, the one that fits wins; without a game the judge says what it always said", async () => {
  const both = { jump: 0.4, action: 0.42 }; assert.strictEqual((await judge(both)).ok, false); let r = await judge(both, { jump: 1 }); assert(r.ok && r.l === "jump"); r = await judge(both, { action: 1 }); assert(r.ok && r.l === "action");
  r = await judge({ jump: 0.6 }); assert(Math.abs(r.p - 0.6) < 1e-9 && r.lean === 0); r = await judge({ jump: 0.6 }, {}); assert(Math.abs(r.p - 0.6) < 1e-9 && r.lean === 0);
});
testLater("learning while playing: an unclear word only when it fits, a clear one anywhere, never one that sounds like another word too", async () => {
  const bank = V.createFollowBank([], null), worth = async (p, fits) => bank.worth(await judge(p, fits));
  assert.strictEqual(await worth({ jump: 0.35 }, { jump: 1 }), true); assert.strictEqual(await worth({ jump: 0.35 }, { action: 1 }), false); assert.strictEqual(await worth({ jump: 0.6 }), false);
  assert.strictEqual(await worth({ jump: 0.9 }), true); assert.strictEqual(await worth({ jump: 0.9 }, { action: 1 }), true); assert.strictEqual(await worth({ jump: 0.9, action: 0.85 }), false);
  bank.playing = () => false; assert.strictEqual(await worth({ jump: 0.9 }, { jump: 1 }), false);
});
testLater("the follow-along takes always stay, only the last few learned ones are kept, and a word that was changed does not come back", async () => {
  const bank = V.createFollowBank([], null), take = (v) => ({ tmpl: [Float32Array.from({ length: 12 }, () => v)], peak: -20, embs: null, maxP: 1, loud: null }), all = () => bank.bank.jump.map((x) => x.t[0][0]);
  for (const v of [1, 2, 3]) bank.add("jump", take(v).tmpl, -20, false, null, 0.3); for (let v = 10; v < 20; v++) bank.learn("jump", take(v));
  assert.deepStrictEqual(all(), [1, 2, 3, 15, 16, 17, 18, 19]); bank.clear("jump"); bank.learn("jump", take(9)); assert.deepStrictEqual(bank.labels(), []);
});
test("the judge never holds it against a sound that it is closer to the player's takes, also when it is almost the same", () => {
  const model = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "../../lib/follow.json"))), D = 200;
  // the features of voice.js: d and f are distances (0 = the same), e is likeness (1 = the same); own takes 0.03 apart, the other words 0.12 away
  const p = (near, learned) => { const d = 0.05 * near, f = 14 * near, e = 1 - 0.4 * near; return V.gbm(model, [d, d + 0.01, 0.12, d / 0.12, d - 0.12, 0.03, d / 0.03, d / 0.025, d / 0.11, f, 18, f / 18, f / 6, e, e - 0.03, 0.3, e - 0.3, 0.8, e - 0.8, 0, 0, 0, 0, 0.9, D, 0, 0.3, 0.9, learned, learned]); };
  for (const learned of [0, 1, 3, 5]) { let last = 0; for (let near = 1; near >= 0; near -= 0.02) { const now = p(near, learned); assert(now >= last - 1e-9, `${learned} learned, distance ${near.toFixed(2)}: ${last} -> ${now}`); last = now; } assert(last > 0.8, `the same sound again, ${learned} learned: ${last}`); }
});
// the engine with made-up sounds: a hum over a quiet room, a voice detector that hears loudness, a judge that takes everything for "jump"
testLater("a sound is learned as it was heard, but not when the next one begins before it is all in", async () => {
  const learned = async (starts) => {
    const bank = V.createFollowBank([], { base: 3, trees: [] }); bank.features = () => [{ l: "jump", x: [] }]; bank.add("jump", [], -20, false, null, 0.3);
    const x = Float32Array.from({ length: 16000 * 3 }, (_, i) => 0.001 * Math.sin(i * 12.9898) * Math.sin(i * 78.233) + starts.reduce((a, t) => a + (i >= t * 16000 ? 0.3 * Math.exp(-(i / 16000 - t) * 14) : 0), 0) * Math.sin(i * 0.15) * Math.sin(i * 0.04));
    const eng = V.createEngine({ sampleRate: 16000, bank, vad: async (inp, st) => [inp.reduce((a, v) => Math.max(a, Math.abs(v)), 0) > 0.05 ? 1 : 0, st] });
    for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512)); await new Promise((r) => setTimeout(r, 5)); return bank.bank.jump.filter((t) => t.learned);
  };
  const one = await learned([1]); assert.strictEqual(one.length, 1); assert.strictEqual(one[0].t.length, V.P.tmplFrames);
  assert.strictEqual((await learned([1, 2])).length, 2); assert.strictEqual((await learned([1, 1.42])).length, 1);
});
// 외친 말, with letters as wide as they are high
const area = { x0: 0, x1: 960, y0: 60, y1: 534 }, blob = (x, y = S.GY - S.R) => ({ x, y, face: 1 }), wide = (t) => [...t].length;
const words = (say, players, sec = 0.3, walls = []) => { const sh = Shout.createShouts(wide); say(sh); for (let f = 0; f < sec * 60; f++) sh.step(1 / 60, players, area, walls); return sh; };
test("a shout is as big as it is loud: from shout_small to shout_big", () => {
  const size = (loud, text = "벧") => words((s) => s.say(0, text, { loud }), [blob(400)]).list[0].size;
  assert.strictEqual(size(0), CONFIG.shout_small.value); assert.strictEqual(size(0.5), (CONFIG.shout_small.value + CONFIG.shout_big.value) / 2); assert.strictEqual(size(1), CONFIG.shout_big.value);
  for (const t of ["벧", "꾸엑", "코딱지", "우레레렉"]) for (let l = 0; l < 1; l += 0.05) assert(size(l + 0.05, t) > size(l, t), `${t} at ${l}`);
});
test("one word per player: the next one takes its place, another player's word stays", () => {
  const sh = words((s) => { s.say(0, "벧"); s.say(1, "뿡"); s.say(0, "팍"); }, [blob(200), blob(600)]);
  assert.deepStrictEqual(sh.list.map((w) => [w.i, w.text]), [[1, "뿡"], [0, "팍"]]);
});
test("a short word leaves by itself, a held one when the sound ends, and it comes back after a short one in between", () => {
  const at = [blob(400)], run = (s, sec) => { for (let f = 0; f < sec * 60; f++) s.step(1 / 60, at, area); return s.list.map((w) => w.text).join(); };
  const sh = Shout.createShouts(wide); sh.say(0, "우", { held: true }); assert.strictEqual(run(sh, 5), "우");
  sh.say(0, "벧"); assert.strictEqual(run(sh, 0.5), "벧"); assert.strictEqual(run(sh, 0.5), "우"); sh.end(0); assert.strictEqual(run(sh, 0.3), "");
  sh.say(0, "우", { held: true }); sh.say(0, "벧"); sh.end(0); assert.strictEqual(run(sh, 1), "");
});
test("four players shouting as loud as they can side by side: under the limit, on the screen, not over each other, a sign or the ground", () => {
  const walls = [{ x: -600, y: S.GY, w: 2000, h: 300 }, { x: 420, y: S.GY - 118, w: 180, h: 48 }], at = [blob(400), blob(345), blob(455), blob(290)];
  const L = words((s) => ["벧", "코딱지", "꽥", "메롱"].forEach((t, i) => s.say(i, t, { loud: 1 })), at, 0.4, walls).list;
  const hit = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 3 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 3;
  assert.strictEqual(L.length, 4); assert(L.reduce((s, w) => s + w.w * w.h, 0) <= 960 * 474 * CONFIG.shout_room.value / 100 + 1);
  L.forEach((w, k) => { assert(w.x >= area.x0 && w.x + w.w <= area.x1 && w.y >= area.y0 && w.y + w.h <= area.y1, w.text); for (const o of [...L.slice(0, k), ...walls]) assert(!hit(w, o), w.text + " over " + (o.text || "a wall")); });
});
test("a jump right up to the buttons at the top: the blob never stands in front of its own word", () => {
  for (const top of [35, 60, 85, 130]) for (const [text, loud] of [["벧", 1], ["꾸엑", 1], ["우레레렉", 1], ["벧", 0.6]]) for (const back of [false, true]) {
    const st = S.createStage(S.LEVELS[0], 1), sh = Shout.createShouts(wide), p = st.players[0]; Object.assign(p, { x: 500, vx: back ? -300 : 300, face: back ? -1 : 1 });
    sh.say(0, text, { loud }); st.command(0, "jump", loud); let worst = 0;
    for (let f = 0; f < 45; f++) { st.step(1 / 60); sh.step(1 / 60, st.players, { ...area, y0: top }, [{ x: -600, y: S.GY, w: 1500, h: 300 }]);
      for (const w of sh.list) worst = Math.max(worst, Math.max(0, Math.min(w.x + w.w, p.x + S.R) - Math.max(w.x, p.x - S.R)) * Math.max(0, Math.min(w.y + w.h, p.y + S.R) - Math.max(w.y, p.y - S.R)) / (w.w * w.h)); }
    assert(worst < 0.03, `${text} at ${loud}, top ${top}: ${Math.round(worst * 100)}% of the word is behind the blob`);
  }
});
(async () => { for (const f of later) await f(); })().catch((e) => { console.error(e); process.exit(1); });
