// 줄타기: everybody stands on each other's shoulders on one unicycle on a rope. It rolls on by itself and tips over by itself; 오른쪽/왼쪽 lean against it, crows sit down on the pole until 액션 scares them.
(function (root) {
  "use strict";
  const { add, W } = root.Mini || require("../mini.js");
  const N = { rope: 380, end: 2300, speed: 66, tip: 1.5, damp: 1.6, lean: [1, 2], fall: 0.8, wind: 0.34, crow: 0.55, jump: 520, kick: 0.9, step: 380 };       // tip: how fast it falls over by itself; lean: how hard a small and a big voice push
  add({
    id: "tightrope", name: "줄타기", tip: "기우는 쪽의 반대말을 외쳐서 버텨요!", does: { jump: "폴짝", right: "오른쪽으로 기울기", left: "왼쪽으로 기울기", action: "까마귀 쫓기" }, fast: 42, limit: 100, clear: true, oops: "추락", share: true,
    make(g) {
      const s = { x: 0, a: 0, w: 0, y: 0, vy: 0, dead: 0, save: 0, gust: 0, wind: 0 };       // a: how far it leans, w: how fast it is tipping, y: how high over the rope
      const hogs = [520, 940, 1330, 1760, 2080].map((x) => ({ x, off: 0 })), crows = [330, 760, 1130, 1560, 1930].map((x, k) => ({ x, side: k % 2 ? 1 : -1, on: 0, gone: 0 }));
      const stars = [160, 420, 520, 700, 940, 1240, 1330, 1660, 1880, 2200].map((x) => ({ x, high: hogs.some((h) => h.x === x), by: 0 }));
      const place = () => g.players.forEach((p, k) => { p.x = s.x + Math.sin(s.a) * (62 + k * 46); p.y = N.rope - s.y - Math.cos(s.a) * (62 + k * 46); p.vy = 0; }); place();
      return {
        cmd(p, id) {
          if (s.dead) return;
          if (id === "jump" && s.y === 0) { s.vy = N.jump; s.y = 0.01; g.fx("jump", p, 0.5); }
          if (id === "action") { g.fx("wave", p, { x: p.x, y: p.y, reach: 190 }); for (const c of crows) if (!c.gone && (c.on || Math.abs(c.x - s.x) < 200)) { c.gone = 0.01; c.on = 0; g.fx("quack", p); } }
        },
        step(dt) {
          if (s.dead) { s.dead -= dt; s.y -= dt * 420; if (s.dead <= 0) Object.assign(s, { dead: 0, x: s.save, a: 0, w: 0, y: 0, vy: 0 }); place(); return; }
          s.gust -= dt; if (s.gust <= 0) { s.gust = g.any(1.6, 3); s.wind = g.pick([-1, 1]) * N.wind * g.any(0.5, 1); }
          let push = s.wind; for (const p of g.players) push += p.walk * g.mix(...N.lean, p.loud) / Math.sqrt(g.count); for (const c of crows) if (c.on) push += c.side * N.crow;
          s.w += (N.tip * s.a - N.damp * s.w + push) * dt; s.a += s.w * dt; s.x += N.speed * (1 - Math.min(0.7, Math.abs(s.a))) * (s.y ? 1.5 : 1) * dt;
          if (s.y > 0) { s.vy -= 1500 * dt; s.y = Math.max(0, s.y + s.vy * dt); if (!s.y) s.w *= 0.7; }
          for (const h of hogs) { if (!h.off && Math.abs(h.x - s.x) < 24 && s.y < 26) { h.off = 0.01; s.w += (s.a < 0 ? -1 : 1) * N.kick; g.fx("boom", null, { x: h.x, y: N.rope - 10 }); g.say(null, h.x, N.rope - 110, "따가워!"); } if (h.off) h.off += dt; }
          for (const c of crows) { if (!c.on && !c.gone && s.x > c.x) { c.on = 0.01; g.fx("alarm"); } if (c.on) c.on += dt; if (c.gone) c.gone += dt; }
          for (const q of stars) if (!q.by && Math.abs(q.x - s.x) < 34 && (!q.high || s.y > 20)) { q.by = 1; g.star(g.lead, q.x, N.rope - 90); }
          while (s.save + N.step < s.x) s.save += N.step;
          if (Math.abs(s.a) > N.fall) { s.dead = 1; for (const p of g.players) p.falls += p === g.lead ? 0 : 1; g.oops(g.lead, s.x, N.rope - 60); g.fx("fall"); for (const c of crows) if (c.on) { c.on = 0; c.gone = 1; } }
          place(); if (s.x > N.end) g.finish();
        },
        after(dt) { s.x += dt * 90; s.a *= 0.9; place(); },
        focus: () => ({ x: s.x + 110 }),
        pilot(p, lag) {
          if (s.dead) return {}; if (crows.some((c) => c.on > 0.1)) return { action: 0.6, steer: p.walk };
          if (!s.y && hogs.some((h) => !h.off && h.x > s.x && h.x - s.x < 24 + N.speed * (lag + 0.12))) return { jump: 0.6, steer: p.walk };
          const soon = s.a + s.w * (lag + 0.35); return { steer: Math.abs(soon) > (p.walk && p.walk === -Math.sign(soon) ? 0.03 : 0.13) ? -Math.sign(soon) : 0, loud: 0.5 };
        },
        under(A, t) { const { C } = A; A.sky("#ffd9c7", t, 7); for (let i = -2; i < 7; i++) { const x = i * 330 + A.v.x * 0.55 - (A.v.x * 0.55) % 330 + ((A.v.x * 0.45) % 1); const X = Math.floor((A.v.x * 0.5) / 330) * 330 + i * 330 + A.v.x * 0.5, h = 130 + (Math.abs(Math.floor(X / 330 - A.v.x * 0.5 / 330)) * 53) % 90; A.box(X, 520 - h, 150, 400, 6, "#f3b49b", 3); A.box(X + 170, 520 - h * 0.7, 110, 400, 6, "#eaa389", 3); void x; } },
        over(A, t) {
          const { C } = A, sag = (x) => 10 * Math.exp(-((x - s.x) ** 2) / 26000);
          for (let x = Math.floor(A.v.x / 400) * 400; x < A.v.x + A.v.w + 400; x += 400) if (x >= -400 && x <= N.end + 400) { A.box(x - 9, N.rope - 6, 18, 400, 4, C.wood, 4); }
          const pts = []; for (let x = A.v.x - 20; x < A.v.x + A.v.w + 30; x += 24) pts.push([x, N.rope + 4 + sag(x)]); A.rope(pts, "#f4e3b2", 6);
          A.box(N.end - 6, N.rope - 170, 12, 170, 3, C.paper, 4); A.poly([[N.end + 6, N.rope - 168], [N.end + 90, N.rope - 140 + Math.sin(t * 6) * 5], [N.end + 6, N.rope - 108]], C.sun, 4); A.text("골!", N.end + 34, N.rope - 139, 24);
          for (const h of hogs) { if (h.off > 1) continue; A.at(h.x, N.rope - 8 - (h.off ? h.off * 200 - h.off * h.off * 500 : 0), h.off * 8, 1, () => { const q = []; for (let i = 0; i <= 12; i++) { const a = Math.PI + i * Math.PI / 12, r = i % 2 ? 26 : 17; q.push([Math.cos(a) * r, Math.sin(a) * r + 6]); } A.poly(q, "#8a6a4b", 3); A.disc(-14, 0, 9, "#f2c999", 3); A.disc(-17, -2, 2, C.ink, 0); }); }
          for (const q of stars) if (!q.by) A.star(q.x, N.rope - (q.high ? 96 : 64) + Math.sin(t * 3 + q.x) * 4, q.high ? 1.1 : 0.9);
          if (Math.abs(s.wind) > 0.1) for (let i = 0; i < 4; i++) { const k = ((t * 0.9 + i * 0.27) % 1), X = s.x + Math.sign(s.wind) * (k * 420 - 210), Y = N.rope - 210 + i * 42; A.faint(Math.sin(k * Math.PI) * 0.8, () => A.line([[X, Y], [X + 46 * Math.sign(s.wind), Y]], C.white, 5)); }
          A.at(s.x, N.rope - s.y + sag(s.x), s.a, 1, () => {
            A.disc(0, -20, 19, null, 5); for (let k = 0; k < 3; k++) A.line([[Math.cos(s.x / 19 + k * 1.05) * 17, -20 + Math.sin(s.x / 19 + k * 1.05) * 17], [-Math.cos(s.x / 19 + k * 1.05) * 17, -20 - Math.sin(s.x / 19 + k * 1.05) * 17]], C.ink, 2.5); A.line([[0, -20], [0, -42]], C.ink, 6);
            const y = -72, half = 104; A.rope([[-half, y + 12], [0, y], [half, y + 12]], C.tomato, 6); g.players.forEach((p, k) => A.blob({ ...p, squash: p.squash * 0.6 }, 0, -62 - k * 46, 0.95, -s.a * 0.3, t));
            for (const c of crows) if (c.on) crow(A, c.side * (half - 6), y - 8, t, -c.side); });
          for (const c of crows) { if (!c.on && !c.gone) crow(A, c.x + 150, N.rope - 190, t, -1); else if (c.gone && c.gone < 1.5) crow(A, s.x + c.side * (90 + c.gone * 200), N.rope - 100 - c.gone * 260, t, c.side, true); }
          if (Math.abs(s.a) > 0.38 && !s.dead) A.arrow(s.x - Math.sign(s.a) * 150, N.rope - 130, s.a > 0 ? Math.PI : 0, 1.3 + Math.sin(t * 12) * 0.12);
        },
      };
      function crow(A, x, y, t, way, fly) { const { C } = A; A.at(x, y, 0, way, () => { A.oval(0, 0, 20, 14, "#3d3a5c", 3); A.disc(14, -11, 10, "#3d3a5c", 3); A.poly([[22, -14], [36, -9], [22, -6]], C.beak, 3); A.disc(17, -13, 3, C.white, 0); A.at(-2, -2, fly ? Math.sin(t * 40) * 0.9 : Math.sin(t * 3) * 0.1, 1, () => A.poly([[0, -4], [-26, -14], [-22, 8]], "#524e78", 3)); }, 1); }
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
