// The rules without a browser: words, rounds and points, the stage with one and two players.   node tools/test/rules_test.js
const assert = require("assert"), W = require("../../words.js"), M = require("../../match.js"), S = require("../../stage.js"), Shout = require("../../shout.js"), { CONFIG } = require("../../config.js");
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
// a simple player that walks and jumps in time; every star can be reached and every stage can be finished
function run(stage, i) {
  const p = stage.players[i], L = stage.level; if (p.dead > 0 || p.goalT) return;
  if (p.walk !== 1) stage.command(i, "right", 0.6);
  if (!p.ground) return;
  const near = (x, a) => x - p.x > 0 && x - p.x < a;
  if (stage.crates.some((c) => !c.broken && near(c.x, 90)) && p.dash <= 0) stage.command(i, "butt", 1);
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
