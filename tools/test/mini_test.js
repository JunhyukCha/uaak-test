// The small games (games/) without a browser: every one can be finished by somebody who is understood late, ends by itself, waits for the first shout, and never breaks whatever is shouted.
//   node tools/test/mini_test.js [ids, comma separated]        A table of how each game goes comes with it: seconds, stars, what went wrong.
const assert = require("assert"), fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "../.."), Mini = require(path.join(ROOT, "mini.js"));
const FILES = fs.readdirSync(path.join(ROOT, "games")).filter((f) => f.endsWith(".js")).map((f) => f.slice(0, -3)); FILES.forEach((f) => require(path.join(ROOT, "games", f)));
const only = process.argv[2] && process.argv[2].split(","), ALL = Mini.LEVELS, L = only ? ALL.filter((l) => only.includes(l.id)) : ALL, KEYS = ["jump", "right", "left", "action"], none = { jump: 0, right: 0, left: 0, action: 0 };
const test = (name, f) => { f(); console.log("ok  " + name); };
const dice = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };      // the same game every time
// jobs: who looks after which words where everybody steers the same thing
const JOBS = { 1: [null], 2: [["right", "left"], ["jump", "action"]], 3: [["right", "left"], ["jump"], ["action"]], 4: [["right"], ["left"], ["jump"], ["action"]] };
function play(level, { seed = 1, count = 1, lag = 0.22, sloppy = 0.15, dt = 1 / 60, how = "pilot", loud = null, each = null } = {}) {
  const rnd = dice(seed * 7919), seen = [], st = Mini.createStage(level, count, (n) => seen.push(n), rnd), mind = dice(seed + 77);
  const out = { shout: (i, id, v) => { if (each) each(st, i, id); st.command(i, id, v); }, hold: (i, v) => st.hold(i, v), hush: (i) => st.release(i), sound: (i) => st.onset(i) };
  const bots = st.players.map((p) => Mini.createRider(st, p.i, out, { lag, sloppy, loud, rnd: mind, only: level.share ? JOBS[count][p.i] : null }));
  st.command(0, "action", 0.5); let left = (level.limit + 5) / dt, moved = 0;
  while (!st.done && left-- > 0) {
    const was = st.players[0]; moved = Math.max(moved, Math.abs(was.vx)); st.step(dt);
    if (how === "pilot") bots.forEach((b) => b(dt)); else if (how === "wild" && mind() < dt * 2) { const i = Math.floor(mind() * count), id = KEYS.concat("?")[Math.floor(mind() * 5)]; st.onset(i); st.release(i); st.command(i, id, mind()); }
    for (const p of st.players) assert(Number.isFinite(p.x) && Number.isFinite(p.y) && p.stars <= Mini.STARS, `${level.id}: ${p.x} ${p.y} ${p.stars}`);
  }
  assert(st.done, `${level.id} does not end`); for (let k = 0; k < 90; k++) st.step(dt);       // it stands still at the end without breaking
  const r = st.results(); return { sec: r[0].sec, stars: r[0].stars, all: r.reduce((a, p) => a + p.stars, 0), falls: r.reduce((a, p) => a + p.falls, 0), heard: r[0].heard, seen };
}
const SEEDS = [1, 2, 3, 4, 5, 6], mean = (rows, k) => rows.reduce((a, r) => a + r[k], 0) / rows.length;

test("every game is a file of its own, listed on the page, with a name nobody else has, one line about it, and something to do for all four words", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), listed = [...html.matchAll(/<script src="games\/(\w+)\.js">/g)].map((m) => m[1]);
  assert.deepStrictEqual([...listed].sort(), [...FILES].sort()); assert.deepStrictEqual(ALL.map((l) => l.id).sort(), [...FILES].sort()); assert.strictEqual(new Set(ALL.map((l) => l.name)).size, ALL.length); assert(ALL.length >= 20);
  for (const l of ALL) { assert.deepStrictEqual(Object.keys(l.does).sort(), [...KEYS].sort(), l.id); assert(KEYS.every((k) => l.does[k].length <= 14), l.id); assert(l.name.length <= 9 && l.tip.length <= 40 && l.oops.length <= 5, l.id); assert(l.stars.length === Mini.STARS && l.fast < l.limit && l.limit <= 150, l.id); }
});
test("nothing moves and no time passes before the first shout, and looking (pilot, fits) changes nothing", () => {
  for (const l of L) { const st = Mini.createStage(l, 2, () => {}, dice(5)), was = JSON.stringify(st.players); for (let k = 0; k < 120; k++) { st.step(1 / 60); assert.deepStrictEqual(st.fits(0), none); } assert(st.t === 0 && !st.done && JSON.stringify(st.players) === was, l.id);
    st.command(0, "jump", 0.6); for (let k = 0; k < 200; k++) st.step(1 / 60); const all = () => JSON.stringify(st.players, (k, v) => (k === "plan" ? 0 : v)), now = all(); for (const lag of [0, 0.3, 1]) { st.pilot(0, lag); st.fits(1); } assert.strictEqual(all(), now, l.id); }       // plan: what a pilot thought of last
});
const table = {};
test("somebody with one mouth, understood 0.22 s late, finishes every game in time with most of the stars; at 0.35 s it still goes well", () => {
  for (const l of L) {
    const a = SEEDS.map((seed) => play(l, { seed })), b = SEEDS.map((seed) => play(l, { seed, lag: 0.35, sloppy: 0.2 }));
    table[l.name] = { "초": +mean(a, "sec").toFixed(0), "별": +mean(a, "stars").toFixed(1), "실수": +mean(a, "falls").toFixed(1), "외침": +mean(a, "heard").toFixed(0), "늦은 사람 초": +mean(b, "sec").toFixed(0), "별 ": +mean(b, "stars").toFixed(1), "실수 ": +mean(b, "falls").toFixed(1) };
    assert(mean(a, "stars") >= 6.5 && mean(b, "stars") >= 5, `${l.id}: ${JSON.stringify(table[l.name])}`); assert(mean(a, "sec") >= 15 && mean(a, "sec") < l.limit * 0.9, `${l.id}: ${JSON.stringify(table[l.name])}`);
  }
});
test("up to four play together: everybody has something to do, and the stars are shared or each their own", () => {
  for (const l of L) for (const count of [2, 3, 4]) { const r = [1, 2, 3].map((seed) => play(l, { seed, count, lag: 0.3, sloppy: 0.2 })); table[l.name][`${count}명 별`] = +mean(r, "all").toFixed(0); assert(mean(r, "all") >= 5, `${l.id} with ${count}: ${mean(r, "all")}`); }
});
test("whatever is shouted, however loud, alone or four at once: no game breaks, and every one is over at its limit; standing still is over at the limit too", () => {
  for (const l of L) { for (const count of [1, 4]) for (const seed of [1, 2, 3]) play(l, { seed, count, how: "wild" }); const r = play(l, { how: "nobody" }); assert(r.sec <= l.limit + 0.1, l.id); table[l.name]["아무렇게나 별"] = +mean([1, 2, 3, 4].map((seed) => play(l, { seed, how: "wild" })), "stars").toFixed(1); }
});
test("a voice that is always quiet, always loud or always the same in between can still play", () => {
  for (const l of L) for (const loud of [0.15, 0.55, 1]) { const r = [1, 2, 3].map((seed) => play(l, { seed, loud })); table[l.name][loud < 0.5 ? "작게만 별" : loud < 1 ? "보통만 별" : "크게만 별"] = +mean(r, "stars").toFixed(1); assert(mean(r, "stars") >= 2, `${l.id} at ${loud}: ${mean(r, "stars")}`); }
});
test("on a slow computer (20 pictures a second) a game goes the same way", () => {
  for (const l of L) { const a = mean(SEEDS.map((seed) => play(l, { seed })), "stars"), b = mean(SEEDS.map((seed) => play(l, { seed, dt: 1 / 20 })), "stars"); assert(b > a - 3, `${l.id}: ${a} ${b}`); }
});
test("a game that tells the judge of the sounds what fits (clear) is right about most of what a player shouts; the others say nothing", () => {
  for (const l of L) { let n = 0, ok = 0; const each = (st, i, id) => { const f = st.fits(i); if (KEYS.some((k) => f[k])) { n++; if (f[id] >= 0.5) ok++; } }; SEEDS.forEach((seed) => play(l, { seed, lag: 0.3, sloppy: 0.2, each })); if (l.clear) { table[l.name]["맞는 말"] = Math.round(ok / n * 100) + "%"; assert(ok / n >= 0.8, `${l.id}: ${ok / n}`); } else assert.strictEqual(n, 0, l.id); }
});
console.table(table);
