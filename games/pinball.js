// 핀볼: 왼쪽 and 오른쪽 hold up a flipper, 점프 is the spring between them that saves the ball, 액션 nudges the table. Every light on the table is a star.
(function (root) {
  "use strict";
  const { add } = root.Mini || require("../mini.js");
  const N = { left: 190, right: 530, top: 74, bottom: 540, ball: 13, gravity: 420, fast: 620, flip: 640, spring: [430, 640], save: 1.2, nudge: 170, rest: 1.4, len: 84, near: [34, 54], pull: [170, 700], lazy: 1 };       // slow on purpose: a word is understood 0.2 seconds late. near: how close the ball has to come to a light, and to one of the last two; pull: those two draw the ball in from this far, this hard; lazy: seconds the ball may lie still
  add({
    id: "pinball", name: "핀볼", tip: "공이 내려오기 조금 전에 외쳐요. 불을 다 켜면 끝!", does: { jump: "가운데 용수철", right: "오른쪽 막대", left: "왼쪽 막대", action: "기계 흔들기" }, fast: 50, limit: 100, share: true, oops: "빠짐",
    make(g) {
      const mid = (N.left + N.right) / 2, ball = { x: mid + 60, y: 130, vx: -60, vy: 0, wait: 0 }, flips = [{ s: -1, x: N.left + 62, y: 452, a: 0, up: 0 }, { s: 1, x: N.right - 62, y: 452, a: 0, up: 0 }], spring = { t: 0, cool: 0, k: 0 }; let shake = 0, rest = 0, still = { x: 0, y: 0, t: 0 };
      const bumps = [{ x: mid - 66, y: 190, r: 27 }, { x: mid + 66, y: 190, r: 27 }, { x: mid, y: 268, r: 25 }].map((b) => ({ ...b, t: 0, n: 0 }));
      const lights = [[-132, 124], [-72, 106], [0, 98], [72, 106], [132, 124], [-138, 230], [138, 230], [-128, 320], [128, 320], [0, 196]].map(([x, y]) => ({ x: mid + x, y, on: 0 }));
      const down = 0.42, up = -0.5; const tip = (f) => { const a = g.mix(down, up, f.a); return [f.x - f.s * Math.cos(a) * N.len, f.y + Math.sin(a) * N.len]; };
      g.players.forEach((p) => { p.x = p.i % 2 ? N.right + 74 : N.left - 74; p.y = 430 - Math.floor(p.i / 2) * 84; });
      const wall = (ax, ay, bx, by, bounce = 0.55, pad = 6) => { const dx = bx - ax, dy = by - ay, k = g.clamp(((ball.x - ax) * dx + (ball.y - ay) * dy) / (dx * dx + dy * dy), 0, 1), nx = ball.x - ax - dx * k, ny = ball.y - ay - dy * k, d = Math.hypot(nx, ny) || 1; if (d >= N.ball + pad) return false; const ux = nx / d, uy = ny / d, v = ball.vx * ux + ball.vy * uy; ball.x += ux * (N.ball + pad - d); ball.y += uy * (N.ball + pad - d); if (v < 0) { ball.vx -= (1 + bounce) * v * ux; ball.vy -= (1 + bounce) * v * uy; } return k; };
      const serve = () => { Object.assign(ball, { x: mid + g.any(-70, 70), y: 120, vx: g.any(-90, 90), vy: 0, wait: 0.7 }); };
      return {
        cmd(p, id, loud) {
          if (id === "jump" && spring.cool <= 0) { spring.t = 0.4; spring.cool = N.save; spring.k = loud; g.fx("jump", p, 0.8); }
          if (id === "action" && rest <= 0) { rest = N.rest; shake = 0.3; g.fx("shot", p); if (!ball.wait) { ball.vy -= N.nudge * g.mix(0.7, 1.3, loud); ball.vx += (mid - ball.x > 0 ? 1 : -1) * g.any(60, 130); } }
        },
        step(dt) {
          rest -= dt; shake = Math.max(0, shake - dt); spring.t = Math.max(0, spring.t - dt); spring.cool -= dt; for (const b of bumps) b.t = Math.max(0, b.t - dt);
          for (const f of flips) { const want = g.players.some((p) => p.walk === f.s) ? 1 : 0; if (want && !f.up) g.fx("tick", null, { f: 300 }); f.up = want; f.a = g.clamp(f.a + (want ? 9 : -7) * dt, 0, 1); }
          if (ball.wait) { ball.wait = Math.max(0, ball.wait - dt); return; }
          for (let n = 0; n < 4; n++) { const h = dt / 4; ball.vy += N.gravity * h; const v = Math.hypot(ball.vx, ball.vy); if (v > N.fast) { ball.vx *= N.fast / v; ball.vy *= N.fast / v; } ball.x += ball.vx * h; ball.y += ball.vy * h;
            if (ball.x < N.left + N.ball) { ball.x = N.left + N.ball; ball.vx = Math.abs(ball.vx) * 0.75; } if (ball.x > N.right - N.ball) { ball.x = N.right - N.ball; ball.vx = -Math.abs(ball.vx) * 0.75; } if (ball.y < N.top + N.ball) { ball.y = N.top + N.ball; ball.vy = Math.abs(ball.vy) * 0.6; }
            for (const f of flips) { wall(f.s < 0 ? N.left : N.right, 408, f.x, f.y, 0.2); const [tx, ty] = tip(f), k = wall(f.x, f.y, tx, ty, 0.15, 9); if (k !== false && f.up && f.a < 0.98) { ball.vy = -N.flip * g.mix(0.72, 1, k); ball.vx = f.s * g.mix(-60, 190, k) * (g.rnd() < 0.5 ? 1 : 0.4); f.a = 1; g.fx("tick", null, { f: 500 }); } }
            if (spring.t > 0 && Math.abs(ball.x - mid) < 62 && ball.y > 462 && ball.vy > -100) { ball.vy = -g.mix(...N.spring, spring.k); ball.vx = g.any(-120, 120); g.fx("puff", null, { x: ball.x, y: ball.y, n: 6, color: "#fff" }); g.say(g.lead, ball.x, 430, "살렸다!"); spring.t = 0.05; }
            for (const b of bumps) { const dx = ball.x - b.x, dy = ball.y - b.y, d = Math.hypot(dx, dy) || 1; if (d < b.r + N.ball) { ball.x = b.x + dx / d * (b.r + N.ball); ball.y = b.y + dy / d * (b.r + N.ball); const a = Math.atan2(dy, dx) + g.any(-0.25, 0.25); ball.vx = Math.cos(a) * 330; ball.vy = Math.sin(a) * 330; b.t = 0.2; g.fx("tick", null, { f: 760 }); } } }
          if (Math.hypot(ball.x - still.x, ball.y - still.y) > 16) still = { x: ball.x, y: ball.y, t: 0 }; else if ((still.t += dt) > N.lazy) { still.t = 0; ball.vy = -N.flip * 0.75; ball.vx = (mid - ball.x) * 1.4; g.fx("tick", null, { f: 500 }); }       // lying on a flipper that is held up
          const few = lights.filter((l) => !l.on).length <= 2, near = N.near[few ? 1 : 0]; if (few) for (const l of lights) { const d = Math.hypot(l.x - ball.x, l.y - ball.y); if (!l.on && d < N.pull[0]) { ball.vx += (l.x - ball.x) / d * N.pull[1] * dt; ball.vy += (l.y - ball.y) / d * N.pull[1] * dt; } }
          for (const l of lights) if (!l.on && Math.hypot(l.x - ball.x, l.y - ball.y) < near) { l.on = 1; g.star(g.lead, l.x, l.y); if (lights.every((q) => q.on)) return g.finish(); }
          if (ball.y > N.bottom + 20) { g.oops(g.lead, mid, 470, "퐁당"); serve(); }
        },
        pilot(p, lag) {
          if (ball.wait || ball.vy < 0 && ball.y < 440) return {}; const t = lag, y = ball.y + ball.vy * t + N.gravity * t * t / 2, x = ball.x + ball.vx * t; if (y < 385) return {}; if (Math.abs(x - mid) < 34) return y > 440 && spring.cool <= 0 ? { jump: 0.7 } : {}; const f = x < mid ? -1 : 1; if (y > 405 && y < 560) return { steer: f, loud: 0.6 }; return {};
        },
        under(A, t) { const { C, v } = A; A.fill("#3d3a5c"); for (let i = 0; i < 40; i++) A.disc(v.x + (i * 173) % v.w, v.y + (i * 91) % v.h, 2 + i % 3, "#5a5585", 0); const j = shake ? Math.sin(t * 90) * 6 : 0; A.box(N.left - 20 + j, N.top - 20, N.right - N.left + 40, 640, 44, C.tomato, 5); A.box(N.left + j, N.top, N.right - N.left, 640, 30, "#2fa79b", 4); for (let i = 0; i < 5; i++) A.disc(mid + j, 268, 40 + i * 34, null, 5, "#35b5a8"); },
        over(A, t) {
          const { C } = A, j = shake ? Math.sin(t * 90) * 6 : 0;
          A.at(j, 0, 0, 1, () => {
            for (const l of lights) { A.disc(l.x, l.y, 17, l.on ? C.sun : "#25857c", 4); if (l.on) A.star(l.x, l.y, 0.62); else A.star(l.x, l.y, 0.4 + Math.sin(t * 4 + l.x) * 0.05); }
            for (const b of bumps) { const r = b.r * (1 + b.t * 0.9); A.disc(b.x, b.y, r, b.t ? C.paper : C.pink, 5); A.disc(b.x, b.y, r * 0.6, C.tomato, 3); A.eyes(b.x, b.y, 0.5, 0, b.t ? 0.2 : 1, 9); }
            for (const f of flips) { const w = f.s < 0 ? N.left : N.right; A.poly([[w, 400], [f.x, f.y - 8], [f.x, f.y + 10], [w, 470]], "#25857c", 4); const [tx, ty] = tip(f); A.line([[f.x, f.y], [tx, ty]], C.ink, 26); A.line([[f.x, f.y], [tx, ty]], f.a > 0.3 ? C.paper : C.sun, 17); A.disc(f.x, f.y, 6, C.ink, 0); A.fit(A.word(f.s < 0 ? "left" : "right"), f.x + f.s * -6, f.y + 48, 22, 90, C.paper, C.ink); }
            const up = spring.t > 0 ? 46 : 0, ready = spring.cool <= 0; for (let i = 0; i < 4; i++) A.line([[mid - 26, 532 - i * (4 + up / 4)], [mid + 26, 526 - i * (4 + up / 4)]], C.ink, 5); A.box(mid - 40, 508 - up, 80, 13, 6, ready ? C.pink : "#8a86a5", 4); if (ready && ball.y > 250 && Math.abs(ball.x - mid) < 60) A.fit(A.word("jump"), mid, 480, 26, 110, C.paper, C.ink);
            if (!ball.wait || Math.sin(t * 20) > 0) { A.disc(ball.x, ball.y, N.ball, C.white, 4); A.disc(ball.x - 4, ball.y - 5, 3.5, "#cfeeff", 0); }
          });
          for (const p of g.players) A.blob({ ...p, face: p.x < mid ? 1 : -1 }, p.x, p.y, 0.95, 0, t); A.count(`${lights.filter((l) => l.on).length} / ${lights.length}`);
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
