// 욕조 타기: everybody sits in one bathtub without a brake that rolls down a winding mountain road, seen from above.
// Takes the same four commands as stage.js, tells what happened through the same kind of fx(name, player, data) and ends in the same results(); only what the four do is different:
//   오른쪽 / 왼쪽 turn the tub while the sound goes on (louder: sharper), 점프 hops over a broken road (louder: farther), 액션 scares the ducks off the road (louder: from farther away).
// The tub never stops, so a bend lasts as long as the sound has to. No screen, no sound and no microphone in here. Also runs in node (tools/test/).
(function (root) {
  "use strict";
  const { tune } = root.Config || require("./config.js"), { R, STAR_R } = root.Stage || require("./stage.js");
  // Everything is placed by d, how far down the road it is, and off, how far right of the middle of the road. On the screen the road runs up: x is right, y = -d.
  const LEVELS = [{
    kind: "ride", name: "욕조 타기", tip: "브레이크가 없어요. 길 밖으로 나가면 떨어져요!",
    does: { jump: "점프", right: "오른쪽", left: "왼쪽", action: "오리 쫓기" },
    fast: 62,                                      // seconds that still get all the points for being fast
    // d, x of the middle, width: straight in between, with the corners rounded off
    road: [[-500, 0, 300], [800, 0, 300], [1600, 400, 280], [1900, 400, 280], [2700, 0, 270], [4700, 0, 260], [6100, -840, 260], [7800, -840, 250], [8600, -360, 240], [8720, -360, 150], [9280, -360, 150],
      [9400, -360, 240], [9950, -360, 240], [10550, 0, 240], [10680, 0, 240], [11280, -360, 240], [11410, -360, 240], [12010, 0, 250], [14400, 0, 270]],
    gaps: [[3180, 3270], [6600, 6700], [7000, 7110], [9520, 9650], [13040, 13150], [13440, 13550]],
    ducks: [[3800, 3, 4], [7450, 3, 4], [12420, 4, 4]],           // d of the first row, rows, ducks in a row
    // d, the words painted on the road, and which way it bends there
    signs: [[190, "외치면 출발!"], [690, "{right}~", 1], [1790, "{left}~", -1], [3030, "{jump}!"], [3650, "{action}!"], [4590, "{left}~~~~", -1], [6450, "{jump}!"], [6860, "{jump}!"], [7300, "{action}!"],
      [7730, "{right}~", 1], [9360, "크게 {jump}!!"], [9850, "{right}~", 1], [10615, "{left}~", -1], [11345, "{right}~", 1], [12270, "{action}!"], [12890, "{jump}!"], [13290, "{jump}!"]],
    stars: [[470, 0], [1250, 55], [2350, -55], [3225, 0], [4220, 85], [5500, -60], [7055, 0], [9000, 45], [9585, 0], [10980, -45]],      // d, off
    goal: 13860,
    checkpoints: [0, 2820, 3440, 4330, 6230, 7170, 8630, 9720, 12080, 12760],
  }];
  const ROW = 72, LIP = 14, HANG = 0.09;           // between two rows of ducks; how far the middle of the tub may be over an edge, and for how many seconds, before it falls
  const SEE = 1.1, BEND = 0.6;                     // fits(): seconds ahead in which a gap or ducks already ask for their word, and how far ahead the road is looked at for turning
  const POND = 240, POOL = 130;                    // from the goal to the middle of the hot spring at the end, and its size
  const TUB = [null, { w: 88, l: 116, seats: [[0, 6]] }, { w: 88, l: 160, seats: [[0, -24], [0, 36]] }, { w: 138, l: 150, seats: [[0, -26], [-30, 34], [30, 34]] }, { w: 138, l: 154, seats: [[-30, -24], [30, -24], [-30, 36], [30, 36]] }];     // by how many sit in it
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, soon = (rate, dt) => 1 - Math.exp(-rate * dt);

  // the road as a table: the middle and the width every STEP units, corners rounded over 2 x SOFT
  function layRoad(level) {
    const STEP = 20, SOFT = 120, from = level.road[0][0], N = Math.floor((level.road[level.road.length - 1][0] - from) / STEP), n = SOFT / STEP;
    const raw = (d, k) => { let i = 1; while (i < level.road.length - 1 && level.road[i][0] < d) i++; const a = level.road[i - 1], b = level.road[i]; return mix(a[k], b[k], clamp((d - a[0]) / (b[0] - a[0]), 0, 1)); };
    const table = (k) => Array.from({ length: N + 1 }, (_, i) => { let s = 0; for (let j = -n; j <= n; j++) s += raw(from + (i + j) * STEP, k); return s / (2 * n + 1); });
    const X = table(1), W = table(2), at = (T, d) => { const u = clamp((d - from) / STEP, 0, N - 1e-6), i = Math.floor(u); return mix(T[i], T[i + 1], u - i); };
    const mid = (d) => at(X, d), width = (d) => at(W, d), end = level.goal + 40, parts = [];
    let a = from; for (const [g0, g1] of level.gaps) { parts.push([a, g0]); a = g1; } parts.push([a, end]);          // the pieces of road between the gaps
    return { mid, width, bend: (d) => Math.atan((mid(d + STEP) - mid(d - STEP)) / (2 * STEP)), parts, end };
  }

  function createStage(level, count = 1, fx = () => {}) {
    const road = layRoad(level), tub = TUB[Math.min(count, TUB.length - 1)];
    const players = Array.from({ length: count }, (_, i) => ({ i, x: 0, y: 0, vx: 0, vy: 0, face: 1, ground: true, walk: 0, loud: 0, squash: 0, mouth: "smile", mouthT: 0, wob: 0, dead: 0, falls: 0, stars: 0, heard: 0, unknown: 0, goalT: 0, low: 0 }));
    // go: rolling (the first word starts it), a: where the nose points (0 = up the screen), z: height over the road, lead: who shouted last
    const car = { d: level.checkpoints[0], x: road.mid(level.checkpoints[0]), v: 0, a: 0, z: 0, vz: 0, go: false, dead: 0, edge: 0, check: 0, buffered: 0, lead: 0, last: false, wet: false };
    const ducks = level.ducks.flatMap(([d, rows, n]) => Array.from({ length: rows * n }, (_, k) => { const row = Math.floor(k / n), at = d + row * ROW; return { d: at, x: road.mid(at) + ((k % n) - (n - 1) / 2 + (row % 2 ? 0.18 : -0.18)) * (road.width(at) - 44) / n, up: 0, vx: 0, vd: 0, face: (k + row) % 2 ? 1 : -1 }; }));
    const stars = level.stars.map(([d, off]) => ({ d, x: road.mid(d) + off, y: -d, by: -1 }));
    let t = 0;

    // what each sound does
    function command(i, id, loud) {
      const p = players[i]; p.heard++;
      if (id === "?") { p.unknown++; p.wob = 1; p.mouth = "wave"; p.mouthT = 0.5; fx("huh", p); return; }
      car.go = true; car.lead = i;
      if (id === "jump") {
        p.mouth = "o"; p.mouthT = 0.35;
        if (car.dead > 0) return;
        if (car.z > 0) car.buffered = { p, loud, t: 0.15 }; else hop(p, loud);
      } else if (id === "right" || id === "left") {
        p.walk = id === "right" ? 1 : -1; p.face = p.walk; p.loud = loud; p.mouth = id === "right" ? "pucker" : "grin"; p.mouthT = 9;
      } else if (id === "action") {
        p.mouth = "teeth"; p.mouthT = 0.45; p.squash = -0.4;
        if (car.dead > 0) return;
        const reach = mix(tune.ride_shoo_small, tune.ride_shoo_big, loud); fx("honk", p, { x: car.x, y: -car.d, reach });
        for (const k of ducks) if (!k.up && Math.hypot(k.x - car.x, k.d - car.d) < reach) shoo(k);
      }
    }
    const onset = (i) => { const p = players[i]; p.squash = 0.7; if (p.mouthT < 0.1) { p.mouth = "o"; p.mouthT = 0.15; } };
    const hold = (i, loud) => { const p = players[i]; if (p.walk) p.loud = p.loud * 0.8 + loud * 0.2; };
    const release = (i) => { const p = players[i]; if (p.walk) { p.walk = 0; p.mouthT = 0.2; } };

    function hop(p, loud) {
      const v = (h) => Math.sqrt(2 * tune.gravity * h);
      car.vz = mix(v(tune.jump_small), v(tune.jump_big), loud); car.edge = 0; for (const q of players) q.squash = -0.5; fx("jump", p, loud);
    }
    function shoo(k) { const dx = k.x - car.x, dd = k.d - car.d, l = Math.hypot(dx, dd) || 1; k.up = 1e-6; k.vx = (dx / l) * 260 + Math.sign(dx || 1) * 140; k.vd = (dd / l) * 200 + 120; k.face = Math.sign(k.vx); fx("quack", players[car.lead], { x: k.x, y: -k.d }); }
    // Everybody in the tub steers it: two shouting the same way turn it sharper, two shouting against each other cancel out.
    // In a bend the tub does not turn further in than the road does once it is on the inside (ride_help), so a sound as long as the bend gets through it. Straight on, holding a sound for too long still runs it off the road.
    function steer() {
      let sum = 0; for (const p of players) if (p.walk) sum += p.walk * mix(tune.ride_turn_small, tune.ride_turn_big, p.loud);
      const want = clamp(sum, -tune.ride_turn_big, tune.ride_turn_big) * Math.PI / 180, dir = Math.sign(want), bend = road.bend(car.d + 30) * dir;
      if (!dir || bend < 0.12) return want;
      const inside = (car.x - road.mid(car.d)) / (road.width(car.d) / 2) * dir, free = Math.abs(want), most = bend + clamp((0.5 - inside) / 0.8, 0, 1) * free;
      return dir * mix(free, Math.min(free, most), tune.ride_help);
    }
    function fall() {
      car.dead = tune.respawn; car.buffered = 0;
      for (const p of players) { p.dead = car.dead; p.falls++; p.walk = 0; p.mouth = "o"; p.mouthT = tune.respawn; }
      fx("fall", players[car.lead]);
    }
    function roll(dt) {
      if (car.dead > 0) {
        car.dead -= dt; for (const p of players) p.dead = Math.max(0, car.dead);
        if (car.dead <= 0) { const d = level.checkpoints[car.check]; Object.assign(car, { d, x: road.mid(d), v: 0, a: 0, z: 40, vz: 0, dead: 0, edge: 0 }); }
        return;
      }
      if (!car.go) return;
      t += dt;
      const full = car.wet ? 0 : mix(tune.ride_slow, tune.ride_fast, clamp(car.d / level.goal, 0, 1)), want = car.last ? 0 : steer();
      car.v += (full - car.v) * soon(car.wet ? 9 : 1.8, dt);
      car.a += (want - car.a) * soon(want ? tune.ride_grip : tune.ride_back, dt);
      car.d += Math.cos(car.a) * car.v * dt; car.x += Math.sin(car.a) * car.v * dt;
      if (car.z > 0 || car.vz > 0) {
        car.vz -= tune.gravity * dt; car.z += car.vz * dt;
        if (car.z <= 0) { car.z = car.vz = 0; for (const p of players) p.squash = 0.8; if (car.last) { car.wet = true; fx("splash", players[0], { x: car.x, y: -car.d }); } else fx("land", players[0]); }
      }
      if (car.last) { car.x += (road.mid(level.goal) - car.x) * soon(4, dt); return; }
      if (car.buffered) { car.buffered.t -= dt; if (!car.z) { hop(car.buffered.p, car.buffered.loud); car.buffered = 0; } else if (car.buffered.t <= 0) car.buffered = 0; }
      for (const k of ducks) if (!k.up && car.z < 34 && Math.abs(k.d - car.d) < tub.l / 2 - 4 && Math.abs(k.x - car.x) < tub.w / 2 + 12) {      // bumped into a duck: the tub bounces back, that duck is gone
        car.v = -170; car.a *= 0.3; shoo(k); for (const p of players) { p.squash = 0.9; p.wob = 0.6; } fx("bump", players[car.lead], { x: k.x, y: -k.d }); break; }
      const over = Math.abs(car.x - road.mid(car.d)) > road.width(car.d) / 2 + LIP || level.gaps.some(([a, b]) => car.d > a + LIP && car.d < b - LIP);
      car.edge = !car.z && over ? car.edge + dt : 0; if (car.edge > HANG) { fall(); return; }
      for (const s of stars) if (s.by < 0 && Math.hypot(s.x - car.x, s.d - car.d) < tub.w / 2 + STAR_R) { s.by = car.lead; players[car.lead].stars++; fx("star", players[car.lead], s); }       // it goes to whoever shouted last
      while (car.check < level.checkpoints.length - 1 && car.d > level.checkpoints[car.check + 1]) car.check++;
      if (car.d > level.goal) { car.last = true; car.a = 0; car.vz = Math.sqrt(2 * tune.gravity * 160); car.v = (level.goal + POND - car.d) * tune.gravity / (2 * car.vz); for (const p of players) { p.goalT = t; p.walk = 0; p.mouth = "o"; p.mouthT = 1.2; } fx("goal", players[0]); }      // the last hop, into the hot spring
    }
    function sit() {                               // where everybody's head is now
      const c = Math.cos(car.a), s = Math.sin(car.a);
      for (const p of players) { const [x, y] = tub.seats[p.i % tub.seats.length]; p.x = car.x + x * c - y * s; p.y = -car.d + x * s + y * c - car.z * 0.5; p.ground = !car.z; p.low = -car.d + tub.l / 2 + 14 - p.y; }      // low: from the head down to where the tub ends
    }
    function step(dt) {
      roll(dt);
      for (const k of ducks) if (k.up && k.up < 3) { k.up += dt; k.x += k.vx * dt; k.d += k.vd * dt; }
      for (const p of players) { p.squash += (0 - p.squash) * Math.min(1, dt * 10); p.wob = Math.max(0, p.wob - dt * 1.6); if (p.mouthT > 0) { p.mouthT -= dt; if (p.mouthT <= 0) p.mouth = "smile"; } }
      sit();
    }
    // What this piece of road asks for, from 0 (nothing here does) to 1 (now is the time), as in stage.js. It is the same for everybody in the tub, except that a sound that is steering now may go on.
    function fits(i) {
      const out = { jump: 0, right: 0, left: 0, action: 0 }; if (!car.go || car.dead > 0 || car.last) return out;
      const v = Math.max(car.v, 60), at = car.d + v * BEND, off = (road.mid(at) - car.x - Math.sin(car.a) * v * BEND / 2) / (road.width(at) / 2);
      if (level.gaps.some(([a]) => a > car.d - LIP && a - car.d < v * SEE)) out.jump = 1;
      if (ducks.some((k) => !k.up && k.d > car.d && k.d - car.d < v * SEE + tune.ride_shoo_small / 2)) out.action = 1;
      out[off > 0 ? "right" : "left"] = clamp((Math.abs(off) - 0.1) / 0.4, 0, 1);
      const way = players[i].walk > 0 ? "right" : "left"; if (players[i].walk) out[way] = Math.max(out[way], 0.3);
      return out;
    }
    sit();
    return { kind: "ride", outro: 1.7, level, road, tub, car, players, ducks, stars, command, onset, hold, release, step, fits,       // outro: seconds from the goal to the points
      get t() { return t; },
      get done() { return players.every((p) => p.goalT > 0); },
      results: () => players.map((p) => ({ stars: p.stars, sec: p.goalT, falls: p.falls, heard: p.heard, unknown: p.unknown, fast: level.fast })) };
  }

  // What a careful rider would shout right now: { steer: -1 | 0 | 1, jump, action }. For the made-up friends (friends.js) and the tests.
  // lag: seconds until the shout is understood; steering: the way this rider is shouting already (0 = not)
  function pilot(stage, lag = 0, steering = 0) {
    const c = stage.car, v = Math.max(c.v, 60), d = c.d + Math.cos(c.a) * v * lag, x = c.x + Math.sin(c.a) * v * lag, see = d + v * 0.3;
    const off = (stage.road.mid(see) - x - Math.sin(c.a) * v * 0.12) / (stage.road.width(see) / 2), dir = Math.sign(off);
    return { steer: Math.abs(off) > (steering === dir ? 0.06 : 0.3) ? dir : 0,
      jump: !c.z && stage.level.gaps.some(([a]) => a > d - 10 && a - d < v * 0.1 + 6), action: stage.ducks.some((k) => !k.up && k.d > d && k.d - d < 210) };
  }
  const api = { LEVELS, POND, POOL, createStage, layRoad, pilot };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Ride = api;
})(typeof window !== "undefined" ? window : globalThis);
