// 미니 골프: the blob is the ball. 오른쪽/왼쪽 turn the arrow, 액션 hits it, 점프 lifts it over a wall or the water; how loud it is decides how far. Five holes.
(function (root) {
  "use strict";
  const { add } = root.Mini || require("../mini.js");
  const N = { turn: 90, hit: [170, 660], roll: 1.15, stop: 16, lob: [110, 360], air: 0.8, ball: 15, cup: 24, catch: 460, par: 3, most: 7 };        // turn: degrees a second, once the sound has gone on for a while; par: strokes that still give two stars
  // walls and water: [x, y, w, h]; the field is 40..680 by 60..480
  const HOLES = [
    { tee: [140, 270], cup: [560, 270], walls: [], water: [], sand: [[330, 120, 60], [360, 420, 50]] },
    { tee: [130, 390], cup: [580, 160], walls: [[330, 190, 30, 290]], water: [], sand: [[540, 330, 55]] },
    { tee: [130, 270], cup: [590, 270], walls: [], water: [[300, 60, 110, 420]], sand: [] },
    { tee: [120, 130], cup: [590, 410], walls: [[230, 60, 30, 260], [430, 220, 30, 260]], water: [], sand: [[340, 420, 45]] },
    { tee: [360, 420], cup: [360, 130], walls: [[180, 270, 130, 28], [410, 270, 130, 28]], water: [[40, 60, 120, 420], [560, 60, 120, 420]], sand: [], mill: [360, 284, 46] },
  ];
  add({
    id: "golf", name: "미니 골프", tip: "화살표를 돌리고, 크게 외칠수록 세게 쳐요!", does: { jump: "띄워 치기", right: "시계 방향", left: "반대 방향", action: "치기 (크게 = 세게)" }, fast: 55, limit: 140, oops: "퐁당",
    make(g) {
      let n = 0, wait = 0, hole = HOLES[0];
      const inBox = (x, y, [a, b, w, h], m = 0) => x > a - m && x < a + w + m && y > b - m && y < b + h + m;
      const aim = (p) => { p.a = Math.atan2(hole.cup[1] - p.y, hole.cup[0] - p.x); };
      const tee = () => { hole = HOLES[n]; wait = 0; for (const p of g.players) { Object.assign(p, { x: hole.tee[0] + (p.i % 2) * 34, y: hole.tee[1] + (p.i >> 1) * 34 + (p.i % 2) * 8, vx: 0, vy: 0, z: 0, fly: 0, shots: 0, in: false, sink: 0, plan: null }); aim(p); } }; tee();
      const moving = (p) => p.fly > 0 || Math.hypot(p.vx, p.vy) > 0;
      const shoot = (b, id, loud) => { const c = Math.cos(b.a), s = Math.sin(b.a); if (id === "action") { const v = g.mix(...N.hit, loud); b.vx = c * v; b.vy = s * v; } else { const v = g.mix(...N.lob, loud) / N.air; b.vx = c * v; b.vy = s * v; b.fly = N.air; } b.from = [b.x, b.y]; };
      // one ball, a little further; says what happened. Also used to think shots through.
      function roll(b, dt, t) {
        if (b.fly > 0) { b.fly = Math.max(0, b.fly - dt); b.z = Math.sin(Math.PI * (1 - b.fly / N.air)) * 70; if (!b.fly) { b.z = 0; b.vx *= 0.3; b.vy *= 0.3; } }
        const r = N.ball; b.x += b.vx * dt; let hit = "";
        const walls = hole.walls.concat(hole.mill ? [[hole.mill[0] - 14 + Math.sin(t * 1.6) * hole.mill[2], hole.mill[1] - 14, 28, 28]] : []), solid = () => (b.z < 26 ? walls.find((w) => inBox(b.x, b.y, w, r)) : null);
        let w = solid(); if (w) { b.x = b.vx > 0 ? w[0] - r : w[0] + w[2] + r; b.vx *= -0.75; hit = "wall"; }
        b.y += b.vy * dt; w = solid(); if (w) { b.y = b.vy > 0 ? w[1] - r : w[1] + w[3] + r; b.vy *= -0.75; hit = "wall"; }
        for (const [k, v, lo, hi] of [["x", "vx", 40 + r, 680 - r], ["y", "vy", 60 + r, 480 - r]]) if (b[k] < lo || b[k] > hi) { b[k] = g.clamp(b[k], lo, hi); b[v] *= -0.75; hit = "wall"; }
        if (b.fly) return hit;
        if (hole.water.some((q) => inBox(b.x, b.y, q))) return "water";
        const speed = Math.hypot(b.vx, b.vy), d = Math.hypot(b.x - hole.cup[0], b.y - hole.cup[1]); if (d < N.cup && speed < N.catch) return "cup";
        const slow = Math.exp(-N.roll * (hole.sand.some(([x, y, q]) => Math.hypot(b.x - x, b.y - y) < q) ? 4 : 1) * dt); b.vx *= slow; b.vy *= slow; if (Math.hypot(b.vx, b.vy) < N.stop) b.vx = b.vy = 0;
        return hit;
      }
      const sink = (p) => { p.in = true; p.vx = p.vy = 0; p.sink = 0.01; g.star(p, hole.cup[0], hole.cup[1] - 20, p.shots <= N.par ? 2 : 1); if (p.shots === 1) g.say(p, hole.cup[0], hole.cup[1] - 60, "한 방에!"); };
      function think(p) {                      // the best shot from here: tried out in the head
        let best = { a: p.a, id: "action", loud: 0.5 }, least = 1e9;
        for (let i = 0; i < 48; i++) for (const id of ["action", "jump"]) for (const loud of [0.08, 0.25, 0.45, 0.65, 0.85, 1]) {
          const b = { x: p.x, y: p.y, vx: 0, vy: 0, z: 0, fly: 0, a: i / 48 * Math.PI * 2 }; shoot(b, id, loud); let cost = 0, out = "", k = 0;
          while (k++ < 160 && (b.fly || b.vx || b.vy)) { out = roll(b, 1 / 30, g.t + k / 30); if (out === "cup" || out === "water") break; }
          const turn = Math.abs(Math.atan2(Math.sin(b.a - p.a), Math.cos(b.a - p.a))), blocked = hole.walls.some((w) => { for (let u = 0; u <= 1; u += 0.05) if (inBox(g.mix(b.x, hole.cup[0], u), g.mix(b.y, hole.cup[1], u), w, N.ball)) return true; return false; });
          cost = (out === "cup" ? 0 : out === "water" ? 5000 : 200 + Math.hypot(b.x - hole.cup[0], b.y - hole.cup[1]) + (blocked ? 250 : 0)) + turn * 40; if (cost < least) { least = cost; best = { a: b.a, id, loud }; }
        }
        return best;
      }
      return {
        cmd(p, id, loud) { if (p.in || wait || moving(p) || id === "right" || id === "left") return; shoot(p, id, loud); p.shots++; p.plan = null; if (id === "jump") g.fx("jump", p, loud); else g.fx("pop", p, { x: p.x, y: p.y, color: "#fff" }); },
        step(dt) {
          for (const p of g.players) {
            if (p.in) { p.sink += dt; continue; }
            if (!moving(p)) { if (p.walk) p.a += p.walk * N.turn * g.soft(p) * Math.PI / 180 * dt; if (p.shots >= N.most) { g.oops(p, p.x, p.y - 20, "다음 홀로!"); p.in = true; p.sink = 1; } continue; }
            const out = roll(p, dt, g.t);
            if (out === "wall") g.fx("tick", p, { f: 240 }); else if (out === "water") { g.fx("splash", p, { x: p.x, y: p.y }); g.oops(p, p.x, p.y - 20); Object.assign(p, { x: p.from[0], y: p.from[1], vx: 0, vy: 0 }); aim(p); } else if (out === "cup") sink(p); else if (!moving(p)) aim(p);
          }
          if (g.players.every((p) => p.in)) { wait += dt; if (wait > 0.9) { n++; if (n >= HOLES.length) { n--; return g.finish(); } tee(); } }
        },
        pilot(p, lag) {
          if (p.in || wait || moving(p)) return {}; if (!p.plan) p.plan = think(p);
          const d = Math.atan2(Math.sin(p.plan.a - p.a - p.walk * N.turn * Math.PI / 180 * Math.min(lag, 0.12)), Math.cos(p.plan.a - p.a - p.walk * N.turn * Math.PI / 180 * Math.min(lag, 0.12)));
          return Math.abs(d) > 0.06 ? { steer: Math.sign(d) } : { [p.plan.id]: p.plan.loud };
        },
        under(A) { const { C, v } = A; A.fill("#4fae5e"); for (let i = 0; i < 40; i++) { const x = v.x + ((i * 97) % Math.ceil(v.w)), y = v.y + ((i * 151) % Math.ceil(v.h)); A.arc(x, y, 6, 3.4, 6, "#469d54", 4); } A.box(28, 48, 664, 444, 26, C.wood, 5); A.box(40, 60, 640, 420, 16, "#7fd67f", 4); for (let x = 40; x < 680; x += 80) if ((x / 40) % 4 === 1) { A.cx.fillStyle = "#74cc75"; A.cx.fillRect(x, 62, 80, 416); } for (const [x, y, r] of hole.sand) A.disc(x, y, r, "#f0d79c", 3); for (const [x, y, w, h] of hole.water) { A.box(x, y, w, h, 14, C.water, 4); for (let k = 0; k < 5; k++) A.arc(x + w / 2 + (k % 2 ? 18 : -18), y + 40 + k * (h - 60) / 5, 12, Math.PI, 0, C.white, 3); } },
        over(A, t) {
          const { C } = A, [cx0, cy0] = hole.cup; A.disc(cx0, cy0, N.cup, C.ink, 0); A.line([[cx0, cy0], [cx0, cy0 - 74]], C.ink, 5); A.poly([[cx0, cy0 - 74], [cx0 + 38, cy0 - 60 + Math.sin(t * 5) * 3], [cx0, cy0 - 46]], C.tomato, 3); A.text(`${n + 1}`, cx0 + 13, cy0 - 59, 17, C.paper);
          for (const [x, y, w, h] of hole.walls) { A.box(x, y + 6, w, h, 6, C.dirt2, 4); A.box(x, y - 6, w, h, 6, C.wood, 4); } if (hole.mill) { const x = hole.mill[0] + Math.sin(g.t * 1.6) * hole.mill[2]; A.box(x - 14, hole.mill[1] - 14, 28, 28, 6, C.tomato, 4); A.eyes(x, hole.mill[1] - 2, 0.55, 0, 1, 10); }
          for (const p of g.players) { if (p.in && p.sink > 0.5) continue; const s = (p.in ? 1 - p.sink * 2 : 1) * 0.62 * (1 + (p.z || 0) / 130); if (p.z) A.oval(p.x, p.y + 8, 14, 7, "rgba(30,27,46,.3)", 0);
            if (!moving(p) && !p.in) { const c = Math.cos(p.a), q = Math.sin(p.a); for (let k = 0; k < 5; k++) A.disc(p.x + c * (34 + k * 17), p.y + q * (34 + k * 17), 4.5 - k * 0.4, C.paper, 2); A.arrow(p.x + c * 132, p.y + q * 132, p.a, 0.9, C.team[p.i]); }
            A.blob(p, p.x, p.y - (p.z || 0) * 0.6, s, 0, t); }
          const me = g.players[0]; A.count(`${n + 1}번 홀 · ${me.shots}타`, C.paper);
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
