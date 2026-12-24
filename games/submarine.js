// 잠수함: it drives on by itself and sinks by itself. Every 점프 lifts it, the louder the higher; 액션 shoots a torpedo at the rocks that close the cave.
(function (root) {
  "use strict";
  const { add, W } = root.Mini || require("../mini.js");
  const N = { end: 4300, speed: 104, back: 60, ahead: 165, sink: 190, lift: [105, 235], drag: 0.9, half: 27, long: 46, reach: 460, shot: 560 };
  const CAVE = [[-400, 270, 330], [500, 270, 300], [850, 200, 240], [1250, 340, 230], [1650, 210, 220], [2050, 330, 210], [2300, 330, 210], [2700, 190, 220], [3150, 330, 200], [3600, 230, 200], [3950, 280, 240], [5200, 280, 330]];       // x, the middle, how high it is
  add({
    id: "submarine", name: "잠수함", tip: "가만히 있으면 가라앉아요. 벽에 안 닿게!", does: { jump: "떠오르기 (크게 = 많이)", right: "빨리", left: "천천히", action: "어뢰" }, fast: 44, limit: 100, clear: true, oops: "쿵", share: true,
    make(g) {
      const at = (x, k) => { let i = 1; while (i < CAVE.length - 1 && CAVE[i][0] < x) i++; const a = CAVE[i - 1], b = CAVE[i], u = g.clamp((x - a[0]) / (b[0] - a[0]), 0, 1); return g.mix(a[k], b[k], u * u * (3 - 2 * u)); };
      const s = { x: 60, y: 260, vy: 0, v: N.speed, safe: 0, tilt: 0 }, shots = [], rocks = [700, 1450, 2180, 2900, 3780].map((x) => ({ x, gone: 0 }));
      const stars = [320, 560, 850, 1130, 1250, 1650, 2050, 2700, 3150, 3600].map((x, k) => ({ x, y: at(x, 1) + (k % 3 - 1) * 38, by: 0 }));
      const place = () => g.players.forEach((p, k) => { p.x = s.x + 10 + (k - (g.count - 1) / 2) * 30; p.y = s.y - 6; }); place();
      const bump = (dy) => { if (s.safe > 0) return; s.safe = 1; g.oops(g.lead, s.x, s.y - 20); g.fx("puff", null, { x: s.x + 30, y: s.y, n: 8, color: "#c9effb" }); s.vy = dy; s.v = 30; };
      return {
        cmd(p, id, loud) { if (id === "jump") { s.vy = Math.min(s.vy, 40) * 0.3 - g.mix(...N.lift, loud); g.fx("jump", p, loud * 0.5); g.fx("puff", p, { x: s.x - 20, y: s.y + 34, n: 5, color: "#c9effb" }); } if (id === "action") { shots.push({ x: s.x + 50, y: s.y + 10 }); g.fx("shot", p); } },
        step(dt) {
          let way = 0; for (const p of g.players) way += p.walk; const want = way > 0 ? N.ahead : way < 0 ? N.back : N.speed; s.v += (want - s.v) * Math.min(1, dt * 2.5); s.safe -= dt;
          s.vy += N.sink * dt; s.vy *= Math.exp(-N.drag * dt); s.x += s.v * dt; s.y += s.vy * dt; s.tilt += (g.clamp(s.vy / 400, -0.35, 0.35) - s.tilt) * Math.min(1, dt * 6);
          const top = Math.max(...[-30, 0, 30].map((d) => at(s.x + d, 1) - at(s.x + d, 2) / 2)) + N.half, low = Math.min(...[-30, 0, 30].map((d) => at(s.x + d, 1) + at(s.x + d, 2) / 2)) - N.half;
          if (s.y < top) { s.y = top; bump(70); s.vy = Math.max(s.vy, 20); } if (s.y > low) { s.y = low; bump(-150); s.vy = Math.min(s.vy, -60); }
          for (const r of rocks) { if (r.gone) { r.gone += dt; continue; } if (r.x - s.x < N.long + 34 && r.x > s.x) { s.x = r.x - N.long - 34; bump(s.vy); s.x -= 26; } }
          for (const q of shots) { q.x += N.shot * dt; const r = rocks.find((k) => !k.gone && Math.abs(k.x - q.x) < 30); if (r) { r.gone = 0.01; q.gone = true; g.fx("boom", null, { x: r.x, y: at(r.x, 1), color: "#b9b3a8" }); g.fx("crack", null, { x: r.x, y: at(r.x, 1) + 50, color: "#8d8798" }); } if (q.x > s.x + N.reach || q.y > at(q.x, 1) + at(q.x, 2) / 2 || q.y < at(q.x, 1) - at(q.x, 2) / 2) q.gone = true; }
          for (let i = shots.length - 1; i >= 0; i--) if (shots[i].gone) shots.splice(i, 1);
          for (const q of stars) if (!q.by && Math.abs(q.x - s.x) < 54 && Math.abs(q.y - s.y) < 58) { q.by = 1; g.star(g.lead, q.x, q.y); }
          place(); if (s.x > N.end) g.finish();
        },
        after(dt) { s.x += 160 * dt; place(); },
        focus: () => ({ x: s.x + 170 }),
        pilot(p, lag) {
          if (rocks.some((r) => !r.gone && r.x - s.x > 40 && r.x - s.x < 420) && !shots.length) return { action: 0.6 };
          const x = s.x + s.v * (lag + 0.35), y = s.y + s.vy * lag + N.sink * lag * lag / 2, aim = at(x, 1), room = at(x, 2) / 2 - N.half; return y > aim + room * 0.28 ? { jump: g.clamp((y - aim) / 130, 0.15, 1) } : {};
        },
        under(A) { const { v } = A; A.fill("#3b8fc4"); A.band(v.y, 170, "#4fa6d6"); },
        over(A, t) {
          const { C, v } = A, a = v.x - 20, b = v.x + v.w + 20, up = [], lo = [];
          for (let i = 0; i < 14; i++) A.disc(v.x + ((i * 173 + 400000 - v.x * 0.4) % (v.w + 60)), 480 - ((t * 26 + i * 71) % 460), 3 + i % 4, null, 2, "#a9dcf3");
          for (let x = Math.floor(a / 24) * 24; x <= b + 24; x += 24) { const j = Math.sin(x * 0.7) * 7 + Math.sin(x * 0.23) * 5; up.push([x, at(x, 1) - at(x, 2) / 2 - 7 + j]); lo.push([x, at(x, 1) + at(x, 2) / 2 + 7 + j]); }
          A.poly([[a, v.y - 20], ...up, [b + 24, v.y - 20]], "#5b5478", 5); A.poly([[a, v.y + v.h + 20], ...lo, [b + 24, v.y + v.h + 20]], "#5b5478", 5);
          for (let x = Math.floor(a / 170) * 170; x < b; x += 170) { const y = at(x, 1) + at(x, 2) / 2 + 10; for (const d of [-10, 0, 10]) A.line([[x + d, y + 6], [x + d * 1.4 + Math.sin(t * 2 + x) * 5, y - 26 - Math.abs(d) * -0.6]], "#4fc08d", 6); }
          for (const r of rocks) if (r.gone < 0.5) { const h = at(r.x, 2), m = at(r.x, 1); A.faint(1 - r.gone * 2, () => { for (let i = 0; i < 4; i++) A.oval(r.x + (i % 2 ? 9 : -9), m - h / 2 + h * (i + 0.5) / 4, 36 + r.gone * 60, h / 8 + 7, i % 2 ? C.stone2 : C.stone, 4); }); if (!r.gone && r.x - s.x < 480) A.text(A.word("action") + "!", r.x - 70, m - 40, 34, C.sun, C.ink); }
          for (const q of stars) if (!q.by) A.star(q.x, q.y + Math.sin(t * 3 + q.x) * 4, 1.05);
          for (const q of shots) { A.oval(q.x, q.y, 17, 7, C.tomato, 3); A.poly([[q.x - 14, q.y], [q.x - 26, q.y - 9], [q.x - 26, q.y + 9]], C.sun, 3); }
          A.line([[N.end, at(N.end, 1) - 110], [N.end, at(N.end, 1) + 110]], C.sun, 10); A.text("골!", N.end + 44, at(N.end, 1), 44, C.sun, C.ink);
          const wide = N.long + (g.count - 1) * 13; A.faint(s.safe > 0 && Math.sin(t * 40) > 0 ? 0.45 : 1, () => A.at(s.x, s.y, s.tilt, 1, () => { A.at(-wide - 8, 4, 0, 1, () => { const k = Math.sin(t * 24); A.oval(0, -10 * k, 6, 12, C.stone, 3); A.oval(0, 10 * k, 6, 12, C.stone, 3); }); A.line([[-6, -26], [-6, -48], [10, -48]], C.ink, 9); A.line([[-6, -26], [-6, -48], [10, -48]], C.sun, 4); A.oval(0, 4, wide + 8, 31, C.sun, 5); A.poly([[-wide + 6, -14], [-wide - 18, -30], [-wide - 12, 2]], C.beak, 4); g.players.forEach((p, k) => { const x = 10 + (k - (g.count - 1) / 2) * 30; A.disc(x, 0, 21, "#dff4ff", 4); A.cx.beginPath(); A.cx.arc(x, 0, 19, 0, 7); A.cx.rect(x - 60, -90, 120, 90); A.inside(() => A.blob(p, x, 2, 0.62, -s.tilt, t)); }); }));
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
