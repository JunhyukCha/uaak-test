// 우주 청소: a ship that drifts. 오른쪽/왼쪽 turn it, 점프 fires the engine, 액션 shoots. Big rocks break into two small ones; what leaves on one side comes back on the other.
(function (root) {
  "use strict";
  const { add, W, H } = root.Mini || require("../mini.js");
  const N = { turn: 150, push: [120, 260], drag: 0.55, most: 260, reach: 460, cone: 17, wide: 13, cool: 0.35, big: 46, small: 26, speed: [26, 60], bigs: 10, atOnce: 3, back: 1 };       // cone: the shot bends this many degrees towards a rock; wide: more for a loud one
  add({
    id: "space", name: "우주 청소", tip: "떠다니는 돌을 모두 쏴서 치워요!", does: { jump: "엔진", right: "오른쪽 돌기", left: "왼쪽 돌기", action: "발사" }, fast: 42, limit: 100, oops: "쾅",
    make(g) {
      const rocks = [], beams = []; let bigs = 0, popped = 0;
      const add1 = (x, y, r) => { const a = g.any(0, 6.28), v = g.any(...N.speed) * (r === N.small ? 1.4 : 1); rocks.push({ x, y, r, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: 0, spin: g.any(-1, 1), bumps: Array.from({ length: 9 }, () => g.any(0.78, 1.08)) }); };
      const enter = () => { bigs++; const side = Math.floor(g.rnd() * 4); add1(side === 0 ? -30 : side === 1 ? W + 30 : g.any(80, W - 80), side === 2 ? -30 : side === 3 ? H + 30 : g.any(80, H - 80), N.big); }; for (let i = 0; i < N.atOnce; i++) enter();
      g.players.forEach((p) => Object.assign(p, { x: W / 2 + (p.i - (g.count - 1) / 2) * 90, y: H / 2, a: -Math.PI / 2, safe: 2, cool: 0, burn: 0, out: 0 }));
      const wrap = (o, m) => { if (o.x < -m) o.x += W + 2 * m; if (o.x > W + m) o.x -= W + 2 * m; if (o.y < -m) o.y += H + 2 * m; if (o.y > H + m) o.y -= H + 2 * m; };
      const off = (p, r) => { const a = Math.atan2(r.y - p.y, r.x - p.x) - p.a; return Math.atan2(Math.sin(a), Math.cos(a)); };
      return {
        cmd(p, id, loud) {
          if (p.out) return; if (id === "jump") { const v = g.mix(...N.push, loud); p.vx += Math.cos(p.a) * v; p.vy += Math.sin(p.a) * v; p.burn = 0.5; g.fx("shot", p); }
          if (id === "action" && p.cool <= 0) { p.cool = N.cool; const cone = (N.cone + N.wide * loud) * Math.PI / 180; let hit = null, least = N.reach; for (const r of rocks) { const d = Math.hypot(r.x - p.x, r.y - p.y) - r.r; if (Math.abs(off(p, r)) < cone + Math.atan2(r.r * 0.6, d + r.r) && d < least) { least = d; hit = r; } }
            const to = hit ? [hit.x, hit.y] : [p.x + Math.cos(p.a) * N.reach, p.y + Math.sin(p.a) * N.reach]; if (hit) p.a = Math.atan2(hit.y - p.y, hit.x - p.x); beams.push({ from: [p.x + Math.cos(p.a) * 30, p.y + Math.sin(p.a) * 30], to, t: 0.22, i: p.i, w: 6 + loud * 10 }); g.fx("shot", p);
            if (hit) { rocks.splice(rocks.indexOf(hit), 1); g.fx("boom", p, { x: hit.x, y: hit.y, color: "#b9b3a8" }); if (hit.r === N.big) { add1(hit.x - 14, hit.y, N.small); add1(hit.x + 14, hit.y, N.small); } else { popped++; if (popped % 2 === 0) g.star(p, hit.x, hit.y); if (popped >= N.bigs * 2) return g.finish(); } } }
        },
        step(dt) {
          for (const p of g.players) { p.cool -= dt; p.safe -= dt; p.burn = Math.max(0, p.burn - dt); if (p.out) { p.out = Math.max(0, p.out - dt); if (!p.out) Object.assign(p, { x: W / 2, y: H / 2, vx: 0, vy: 0, safe: 2 }); continue; }
            p.a += p.walk * N.turn * g.soft(p) * Math.PI / 180 * dt; const d = Math.exp(-N.drag * dt), v = Math.hypot(p.vx, p.vy), k = v > N.most ? N.most / v : 1; p.vx *= d * k; p.vy *= d * k; p.x += p.vx * dt; p.y += p.vy * dt; wrap(p, 24); }
          for (const r of rocks) { r.x += r.vx * dt; r.y += r.vy * dt; r.a += r.spin * dt; wrap(r, r.r); if (r.x < 0 || r.x > W) r.vx += (r.x < 0 ? 40 : -40) * dt; if (r.y < 0 || r.y > H) r.vy += (r.y < 0 ? 40 : -40) * dt;       // never along the edge, where nobody sees it
            for (const p of g.players) if (!p.out && p.safe <= 0 && Math.hypot(r.x - p.x, r.y - p.y) < r.r + 17) { p.out = N.back; g.fx("boom", p, { x: p.x, y: p.y, color: "#ff9a3c" }); g.oops(p, p.x, p.y - 20); } }
          for (const b of beams) b.t -= dt; while (beams.length && beams[0].t <= 0) beams.shift();
          if (bigs < N.bigs && rocks.filter((r) => r.r === N.big).length < 2 && rocks.length < 5) enter();
        },
        pilot(p, lag) {
          if (p.out) return {}; let best = null, least = 1e9; for (const r of rocks) { const d = Math.hypot(r.x - p.x, r.y - p.y) - r.r, c = d + Math.abs(off(p, r)) * 120; if (r.x > 0 && r.x < W && r.y > 0 && r.y < H && c < least) { least = c; best = r; } }
          if (!best) return {}; const d = Math.hypot(best.x - p.x, best.y - p.y) - best.r, a = off(p, { x: best.x + best.vx * lag, y: best.y + best.vy * lag }) - p.walk * N.turn * g.soft(p) * Math.PI / 180 * 0.2;
          if (Math.abs(a) < 0.3) return d < N.reach - 20 ? { action: 0.6 } : { jump: 0.4 }; return { steer: Math.sign(a) };
        },
        under(A) { const { C, v } = A; A.fill("#2b2745"); for (let i = 0; i < 90; i++) A.disc(v.x + ((i * 137.5) % 1) * v.w + (i * 211) % Math.ceil(v.w), v.y + (i * 167) % Math.ceil(v.h), 1.5 + (i % 3), i % 5 ? "#6f68a8" : C.sun, 0); A.disc(600, 110, 54, "#ff9fb2", 4); A.oval(600, 110, 92, 18, null, 9, -0.3); A.oval(600, 110, 92, 18, null, 4, -0.3, C.sun); if (A.v.w > W + 20 || A.v.h > H + 100) A.box(-6, -6, W + 12, H + 12, 18, null, 4, "#575085"); },
        over(A, t) {
          const { C, cx } = A;
          cx.save(); cx.beginPath(); cx.rect(Math.max(A.v.x, -4), Math.max(A.v.y, -4), W + 8, H + 8); cx.clip();
          for (const b of beams) A.faint(b.t / 0.22, () => A.rope([b.from, b.to], C.team[b.i], b.w));
          for (const r of rocks) A.at(r.x, r.y, r.a, 1, () => { A.poly(r.bumps.map((k, i) => [Math.cos(i / 9 * 6.283) * r.r * k, Math.sin(i / 9 * 6.283) * r.r * k]), r.r === N.big ? C.stone : "#d9cfae", 4); A.disc(-r.r * 0.3, -r.r * 0.2, r.r * 0.2, C.stone2, 0); A.disc(r.r * 0.32, r.r * 0.25, r.r * 0.14, C.stone2, 0); });
          for (const p of g.players) { if (p.out) continue; A.faint(p.safe > 0 && Math.sin(t * 24) > 0 ? 0.5 : 1, () => { A.at(p.x, p.y, p.a, 1, () => { if (p.burn) A.poly([[-20, -9], [-34 - p.burn * 50 - Math.sin(t * 60) * 5, 0], [-20, 9]], C.beak, 3); A.poly([[-24, -20], [10, -17], [34, 0], [10, 17], [-24, 20], [-15, 0]], C.paper, 4); A.poly([[-24, -20], [-34, -26], [-24, -6]], C.team[p.i], 3); A.poly([[-24, 20], [-34, 26], [-24, 6]], C.team[p.i], 3); }); A.blob(p, p.x, p.y, 0.55, 0, t); }); }
          cx.restore(); A.count(`${popped} / ${N.bigs * 2}`);
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
