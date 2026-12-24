// 양 몰기: the dog runs along the fence around the field, 오른쪽 one way and 왼쪽 the other. 액션 barks: the sheep in front of it run off towards the middle, the louder the farther. In the pen they stay; too loud and they run right through.
(function (root) {
  "use strict";
  const { add, W } = root.Mini || require("../mini.js");
  const N = { mid: [W / 2, 262], ring: 222, turn: [42, 80], pen: 54, flock: 10, near: 330, cone: 15, push: [50, 230], graze: 14, stay: 130, leap: 0.55, cool: 0.7, back: 2.5 };       // push: how far a small and a big bark send them; stay: slower than this they stay in the pen
  add({
    id: "sheep", name: "양 몰기", tip: "양 뒤로 가서 짖어요. 크게 짖으면 멀리 도망가요!", does: { jump: "반대편으로 점프", right: "울타리 따라 →", left: "울타리 따라 ←", action: "멍멍! (크게 = 멀리)" }, fast: 45, limit: 100, oops: "도망",
    make(g) {
      const [mx, my] = N.mid, flock = Array.from({ length: N.flock }, (_, k) => { const a = k / N.flock * 6.283 + g.any(-0.2, 0.2), r = g.any(125, 180); return { x: mx + Math.cos(a) * r, y: my + Math.sin(a) * r, vx: 0, vy: 0, way: g.any(0, 6.28), t: 0, home: false, out: 0, face: 1 }; });
      const at = (a) => [mx + Math.cos(a) * N.ring, my + Math.sin(a) * N.ring];
      g.players.forEach((p) => { Object.assign(p, { a: Math.PI / 2 + p.i * 6.283 / g.count, leap: 0, to: 0, cool: 0, bark: 0 }); [p.x, p.y] = at(p.a); });
      const rad = Math.PI / 180, turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
      return {
        cmd(p, id, loud) {
          if (id === "jump" && !p.leap) { p.leap = N.leap; p.from = p.a; p.squash = -0.5; g.fx("jump", p, 0.7); }
          if (id === "action" && p.cool <= 0 && !p.leap) { p.cool = N.cool; p.bark = 0.3; const far = g.mix(...N.push, loud); g.fx("wave", p, { x: p.x, y: p.y, reach: 70 + loud * 130 });
            for (const s of flock) { if (s.home || s.out) continue; const d = Math.hypot(s.x - p.x, s.y - p.y), off = Math.abs(turnTo(Math.atan2(my - p.y, mx - p.x), Math.atan2(s.y - p.y, s.x - p.x))); if (d > N.near || off > N.cone * rad) continue; const ux = (s.x - p.x) / d * 0.4 + (mx - s.x) / (Math.hypot(mx - s.x, my - s.y) || 1) * 0.6, uy = (s.y - p.y) / d * 0.4 + (my - s.y) / (Math.hypot(mx - s.x, my - s.y) || 1) * 0.6, l = Math.hypot(ux, uy) || 1; s.vx = ux / l * far * 2.4; s.vy = uy / l * far * 2.4; s.by = p; s.scared = 0.8; } }
        },
        step(dt) {
          for (const p of g.players) { p.cool -= dt; p.bark = Math.max(0, p.bark - dt); if (p.leap) { p.leap = Math.max(0, p.leap - dt); if (!p.leap) { p.a = p.from + Math.PI; p.squash = 0.6; } const k = 1 - p.leap / N.leap, [x0, y0] = at(p.from), [x1, y1] = at(p.from + Math.PI); if (p.leap) { p.x = g.mix(x0, x1, k); p.y = g.mix(y0, y1, k) - Math.sin(k * Math.PI) * 60; continue; } } p.a += p.walk * g.mix(...N.turn, p.loud) * rad * dt; [p.x, p.y] = at(p.a); }
          for (const s of flock) {
            if (s.out) { s.out = Math.max(0, s.out - dt); if (!s.out) { const a = g.any(0, 6.28); s.x = mx + Math.cos(a) * 170; s.y = my + Math.sin(a) * 170; s.vx = s.vy = 0; } continue; }
            s.scared = Math.max(0, (s.scared || 0) - dt); const k = Math.exp(-2.4 * dt); s.vx *= k; s.vy *= k; s.x += s.vx * dt; s.y += s.vy * dt; const v = Math.hypot(s.vx, s.vy), r = Math.hypot(s.x - mx, s.y - my); if (Math.abs(s.vx) > 10) s.face = Math.sign(s.vx);
            if (s.home) { if (r > N.pen - 18) { s.x = mx + (s.x - mx) * (N.pen - 18) / r; s.y = my + (s.y - my) * (N.pen - 18) / r; } continue; }
            if (r < N.pen - 8 && v < N.stay) { s.home = true; s.vx = s.vy = 0; const who = s.by || g.lead; g.star(who, s.x, s.y); if (flock.every((q) => q.home)) return g.finish(); continue; }
            if (r > N.ring + 26) { s.out = N.back; g.oops(s.by || g.lead, g.clamp(s.x, 30, W - 30), g.clamp(s.y, 40, 480)); continue; }
            s.t -= dt; if (s.t <= 0) { s.t = g.any(1, 2.5); s.way = g.any(0, 6.28); } if (v < 30) { const back = r > 178 ? 1 : r < N.pen + 26 ? -1 : 0, a = back ? Math.atan2((my - s.y) * back, (mx - s.x) * back) : s.way; s.x += Math.cos(a) * N.graze * dt; s.y += Math.sin(a) * N.graze * dt; }
          }
          for (let i = 0; i < flock.length; i++) for (let j = i + 1; j < flock.length; j++) { const a = flock[i], b = flock[j]; if (a.out || b.out) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, min = a.home && b.home ? 18 : 30; if (d < min) { const q = (min - d) / 2 / d; a.x -= dx * q; a.y -= dy * q; b.x += dx * q; b.y += dy * q; } }
        },
        pilot(p, lag) {
          if (p.leap || p.cool > 0) return {}; let best = null, least = 1e9; for (const s of flock) { if (s.home || s.out || s.scared) continue; const a = Math.atan2(s.y - my, s.x - mx), d = Math.abs(turnTo(p.a, a)); if (d < least) { least = d; best = { s, a }; } } if (!best) return {};
          const d = turnTo(p.a + p.walk * 80 * rad * Math.min(lag, 0.12), best.a); if (Math.abs(d) > 2.2) return { jump: 0.6 }; if (Math.abs(d) > 0.13) return { steer: Math.sign(d), loud: Math.abs(d) > 0.7 ? 0.9 : 0.2 };
          const r = Math.hypot(best.s.x - mx, best.s.y - my); return { action: g.clamp((r - 12 - N.push[0]) / (N.push[1] - N.push[0]), 0.01, 1) };
        },
        under(A) { const { C, v } = A; A.fill("#7fd67f"); for (let i = 0; i < 60; i++) { const x = v.x + (i * 137) % Math.ceil(v.w), y = v.y + (i * 89) % Math.ceil(v.h); A.arc(x, y, 7, 3.5, 5.9, "#6cc46c", 4); } A.disc(mx, my, N.ring - 30, "#93e08c", 0); A.disc(mx, my, N.ring, null, 26, "#d9b27a"); },
        over(A, t) {
          const { C } = A; A.disc(mx, my, N.pen, "#e9cf97", 0); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, b = (i + 1) / 16 * 6.283; A.line([[mx + Math.cos(a) * N.pen, my + Math.sin(a) * N.pen - 8], [mx + Math.cos(b) * N.pen, my + Math.sin(b) * N.pen - 8]], C.ink, 8); A.line([[mx + Math.cos(a) * N.pen, my + Math.sin(a) * N.pen - 8], [mx + Math.cos(b) * N.pen, my + Math.sin(b) * N.pen - 8]], C.paper, 3); A.box(mx + Math.cos(a) * N.pen - 4, my + Math.sin(a) * N.pen - 16, 8, 20, 3, C.paper, 3); }
          for (const s of flock.slice().sort((a, b) => a.y - b.y)) { if (s.out) continue; const hop = Math.hypot(s.vx, s.vy) > 40 ? Math.abs(Math.sin(t * 16 + s.x)) * 7 : 0; A.at(s.x, s.y - hop, 0, s.face, () => { for (const x of [-9, 8]) A.line([[x, 8], [x, 17 + hop * 0.5]], C.ink, 4); for (const ink of [1, 0]) for (const [x, y, r] of [[-10, 0, 11], [0, -6, 12], [9, 1, 11], [-2, 5, 12]]) A.disc(x, y, r, ink ? C.ink : C.white, ink ? 6 : 0); A.oval(16, -5, 8, 10, "#4a4560", 3); A.disc(18, -7, s.scared ? 3.6 : 2.2, C.white, 0); }, 1); }
          for (const p of g.players) { const look = p.leap ? 1 : Math.sign(mx - p.x) || 1; A.at(p.x, p.y, 0, look, () => { A.line([[-22, 4], [-38, -10 + Math.sin(t * 14) * 8]], C.ink, 9); A.line([[-22, 4], [-38, -10 + Math.sin(t * 14) * 8]], C.team[p.i], 4); }, 1); for (const s of [-1, 1]) A.at(p.x + s * 25, p.y - 18, s * -(0.6 + (p.bark ? 0.7 : 0)), 1, () => A.oval(0, 8, 8, 15, "#8a5a2b", 3)); A.blob({ ...p, face: look }, p.x, p.y, 0.95, 0, t); if (p.cool <= 0 && !p.leap && g.go) { const a = Math.atan2(my - p.y, mx - p.x); for (const k of [-1, 1]) A.faint(0.5, () => A.line([[p.x + Math.cos(a + k * N.cone * rad) * 40, p.y + Math.sin(a + k * N.cone * rad) * 40], [p.x + Math.cos(a + k * N.cone * rad) * 118, p.y + Math.sin(a + k * N.cone * rad) * 118]], C.white, 4)); } }
          A.text(`${flock.filter((s) => s.home).length} / ${N.flock}`, mx, my + 84, 26, C.paper, C.ink);
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
