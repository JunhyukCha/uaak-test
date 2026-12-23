// 비치 발리볼: blobs on the left of the net, a crab on the right, first to five. The ball bounces off a head by itself; 액션 smashes it: a loud one lands far back, a quiet one just behind the net. Where the crab is not, that is the point.
(function (root) {
  "use strict";
  const { add, W, GY } = root.Mini || require("../mini.js");
  const N = { net: 360, top: 310, ball: 22, g: 400, run: [170, 330], jump: 640, reach: 118, points: 5, crab: 62, tired: 0.6, arms: 50, home: [430, 650], deep: [85, 325], bump: 420 };       // crab: how fast it runs, less after every ball it gets back (tired), and its arms (how near the ball has to come) get shorter too; home: where it waits, another place every time
  add({
    id: "volley", name: "비치 발리볼", tip: "공 밑으로 가면 튕겨요. 스파이크는 크게 외칠수록 멀리!", does: { jump: "점프", right: "오른쪽", left: "왼쪽", action: "스파이크" }, fast: 45, limit: 100, clear: true, oops: "실점",
    make(g) {
      let ours = 0, theirs = 0, pause = 0.6; const ball = { x: 180, y: 120, vx: 0, vy: 0, a: 0, by: g.players[0], hits: 0 }, crab = { x: 540, hop: 0, aim: 0, sad: 0, legs: 1, home: 545 };
      g.players.forEach((p) => Object.assign(p, { x: 180 - p.i * 70 + (g.count > 1 ? 60 : 0) }));
      const serve = (side) => { Object.assign(ball, { x: side < 0 ? 190 : 530, y: 90, vx: 0, vy: 0, hits: 0 }); crab.legs = 1; crab.home = g.any(...N.home); pause = 0.9; };
      const lands = (y = GY - 60) => { const t = (-ball.vy + Math.sqrt(Math.max(0, ball.vy ** 2 + 2 * -N.g * (ball.y - y)))) / N.g; let x = ball.x + ball.vx * t; if (x > W - N.ball) x = 2 * (W - N.ball) - x; if (x < N.ball) x = 2 * N.ball - x; return { x, t }; };
      const over = (vy) => { const h = ball.y - (N.top - N.ball - 12), need = (vy + Math.sqrt(Math.max(0, vy * vy - 2 * N.g * Math.max(0, h)))) / N.g; return Math.max(0.3, need); };      // seconds the ball stays above the net when it leaves with vy upwards
      return {
        cmd(p, id, loud) {
          if (id === "jump") g.leap(p, N.jump);
          if (id === "action") { p.swing = 0.25;
            if (pause > 0 || Math.hypot(ball.x - p.x, ball.y - p.y) > N.reach || ball.x > N.net) return;
            const high = ball.y < N.top - 30, vy = high ? -40 : -g.mix(360, 430, loud); ball.vy = vy; ball.vx = high ? g.mix(380, 560, loud) : Math.max(130, (N.net + g.mix(...N.deep, loud) - ball.x) / (2 * -vy / N.g + 0.25)); ball.by = p; ball.hits = 0; ball.hot = 0.5; g.fx("shot", p, { x: ball.x, y: ball.y, reach: 60 }); }
        },
        step(dt) {
          for (const p of g.players) { p.swing = Math.max(0, (p.swing || 0) - dt); g.hop(p, dt); p.vx += ((p.walk ? p.walk * g.mix(...N.run, p.loud) : 0) - p.vx) * Math.min(1, dt * 12); p.x = g.clamp(p.x + p.vx * dt, 30, N.net - 40); }
          crab.sad = Math.max(0, crab.sad - dt); crab.hop = Math.max(0, crab.hop - dt * 3);
          if (pause > 0) { pause -= dt; ball.y = 90 + Math.sin(pause * 9) * 5; return; }
          ball.vy += N.g * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.a += ball.vx * dt * 0.02; ball.hot = Math.max(0, (ball.hot || 0) - dt);
          if (ball.x < N.ball) { ball.x = N.ball; ball.vx = Math.abs(ball.vx); } if (ball.x > W - N.ball) { ball.x = W - N.ball; ball.vx = -Math.abs(ball.vx); }
          if (ball.y > N.top - 8 && Math.abs(ball.x - N.net) < N.ball + 6) { const s = Math.sign(ball.x - N.net) || -1; ball.x = N.net + s * (N.ball + 6); ball.vx = s * Math.abs(ball.vx) * 0.6; }
          else if (Math.hypot(ball.x - N.net, ball.y - N.top) < N.ball + 6 && ball.vy > 0) { ball.vy = -170; ball.vx += ball.vx > 0 ? 60 : -60; }
          for (const p of g.players) { const dx = ball.x - p.x, dy = ball.y - p.y; if (ball.vy > 0 && Math.hypot(dx, dy) < N.ball + 34 && dy < 10) {
            ball.hits++; const vy = N.bump, aim = ball.hits > 1 || p.x > 200 ? N.net + 60 + (dx + 30) * 2.4 : p.x + 90; ball.vy = -vy; ball.vx = g.clamp((aim - ball.x) / (2 * vy / N.g - 0.15), 30, 240); ball.by = p; p.squash = 0.8; g.fx("pop", p, { x: ball.x, y: ball.y + 18, color: "#fff" }); } }
          const goal = lands(); if (ball.vx > 0 && ball.x > N.net - 60 || ball.x > N.net) crab.x += g.clamp(goal.x + crab.aim - crab.x, -N.crab * crab.legs * dt, N.crab * crab.legs * dt); else crab.x += g.clamp(crab.home - crab.x, -70 * dt, 70 * dt); crab.x = g.clamp(crab.x, N.net + 50, W - 40);
          if (ball.x > N.net && ball.vy > 0 && ball.y > GY - 80 && ball.y < GY - 40 && Math.abs(ball.x - crab.x) < N.arms * Math.max(0.3, crab.legs)) { const to = g.any(70, 290), vy = 430; ball.vy = -vy; ball.vx = (to - ball.x) / (2 * vy / N.g); crab.hop = 1; crab.legs *= N.tired; crab.home = g.any(...N.home); crab.aim = g.any(-34, 34); ball.hits = 0; g.fx("pop", null, { x: ball.x, y: ball.y + 10, color: "#fff" }); }
          if (ball.y > GY - N.ball) {
            g.fx("boom", null, { x: ball.x, y: GY - 8, color: "#e6c98a" });
            if (ball.x > N.net) { ours++; crab.sad = 1.6; g.star(ball.by, ball.x, GY - 60, 2); serve(1); if (ours >= N.points) return g.finish(); } else { theirs++; const near = g.players.reduce((a, b) => (Math.abs(b.x - ball.x) < Math.abs(a.x - ball.x) ? b : a)); g.oops(near, ball.x, GY - 40); serve(-1); }
          }
        },
        pilot(p, lag) {
          if (pause > 0.5) return {}; const goal = lands(GY - 50), mine = ball.x < N.net && goal.x < N.net + 20 || ball.vx < 0 && goal.x < N.net;
          if (!mine) return Math.abs(p.x - 190) > 50 ? { steer: Math.sign(190 - p.x), loud: 0.3 } : {};
          const y = ball.y + ball.vy * lag + 200 * lag * lag, x = ball.x + ball.vx * lag; if (ball.x < N.net - 10 && Math.hypot(x - p.x, y - p.y) < N.reach - 12 && ball.vy > 0) return { action: crab.x < 545 ? 0.95 : 0.08 };
          const d = goal.x - 14 - p.x - p.vx * 0.12; return { steer: Math.abs(d) > 26 ? Math.sign(d) : 0, loud: Math.abs(d) > 90 ? 0.9 : 0.35 };
        },
        under(A, t) { const { C } = A; A.sky("#ffe2b8", t); A.disc(600, 120, 46, C.sun, 4); A.band(330, 400, C.water, 4); for (let i = 0; i < 8; i++) A.arc(i * 120 + ((t * 20) % 120) - 80, 366, 16, Math.PI, 0, C.white, 3); A.band(400, A.v.y + A.v.h + 9, "#f0d79c", 4); A.line([[14, GY], [W - 14, GY]], C.white, 5); A.poly([[60, 300], [80, 408], [92, 408], [76, 300]], C.dirt2, 4); for (const a of [-2.6, -2, -1.2, -0.5, 0.1]) A.at(68, 300, a, 1, () => A.oval(34, 0, 36, 11, C.leaf, 3)); },
        over(A, t) {
          const { C } = A;
          A.box(N.net - 5, N.top, 10, GY - N.top + 6, 3, C.wood, 4); for (let y = N.top + 12; y < GY - 50; y += 16) A.line([[N.net - 14, y], [N.net + 14, y]], C.white, 3); A.disc(N.net, N.top, 8, C.tomato, 3);
          const sad = crab.sad > 0, cy = GY - 24 - crab.hop * 16; A.at(crab.x, cy, 0, 1, () => { for (const s of [-1, 1]) { for (const k of [0, 1]) A.line([[s * 26, 6], [s * (44 + k * 8), 18 + k * 4]], C.ink, 4); A.line([[s * 30, -8], [s * 52, -26 - crab.hop * 14]], C.ink, 5); A.oval(s * 56, -36 - crab.hop * 14, 15, 13, "#ff7a5c", 4); A.line([[s * 56, -36 - crab.hop * 14], [s * 58, -50 - crab.hop * 14]], C.ink, 4); A.line([[s * 11, -18], [s * 11, -30]], C.ink, 4); } A.oval(0, 0, 36, 24, "#ff7a5c", 4); A.eyes(0, -36, 0.9, ball.x < crab.x ? -1 : 1, sad ? 0.3 : 1, 12); A.arc(0, sad ? 14 : 2, 8, sad ? Math.PI : 0, sad ? 0 : Math.PI, C.ink, 3); });
          for (const p of g.players) { A.blob(p, p.x, p.y, 1.1, p.swing ? 0.5 * (1 - p.swing * 4) : 0, t); }
          const L = lands(GY); if (pause <= 0) A.oval(L.x, GY + 6, 24, 7, "rgba(30,27,46,.28)", 0);
          A.at(ball.x, ball.y, ball.a, 1, () => { A.disc(0, 0, N.ball, ball.hot ? C.tomato : C.white, 4); A.arc(-14, 0, 22, -0.9, 0.9, C.ink, 3); A.arc(20, 6, 22, 2, 4, C.ink, 3); });
          A.count(`${ours} : ${theirs}`, C.paper);
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
