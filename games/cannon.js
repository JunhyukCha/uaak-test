// 대포: slimes walk towards the castle. 액션 fires, and how loud it is decides how far the ball flies. 점프 hops the cannon over rolling barrels.
(function (root) {
  "use strict";
  const { add, W, GY } = root.Mini || require("../mini.js");
  const N = { near: 130, far: 520, fly: 0.85, blast: 62, cart: [110, 300], speed: 140, slime: [24, 40], every: 2.7, barrel: 7, roll: 180, need: 10, castle: 84, hop: 620 };
  add({
    id: "cannon", name: "대포 쏘기", tip: "크게 외칠수록 멀리 날아가요. 성을 지켜요!", does: { jump: "통 뛰어넘기", right: "앞으로", left: "뒤로", action: "발사 (크게 = 멀리)" }, fast: 36, limit: 90, oops: "쾅",
    make(g) {
      let hit = 0, next = 0.3, roll = 5; const foes = [], balls = [], barrels = [];
      for (const p of g.players) Object.assign(p, { x: 130 + p.i * 58, y: GY - 60, cool: 0, stun: 0, kick: 0 });
      const range = (loud) => g.mix(N.near, N.far, loud);
      return {
        cmd(p, id, loud) {
          if (id === "jump") g.leap(p, N.hop);
          if (id === "action" && p.cool <= 0 && !p.stun) { p.cool = 0.4; p.kick = 1; balls.push({ p, x0: p.x + 24, y0: p.y, x: p.x, y: p.y, to: p.x + range(loud), t: 0 }); g.fx("shot", p); g.fx("puff", p, { x: p.x + 40, y: p.y - 20, n: 5, color: "#fff" }); }
        },
        step(dt) {
          next -= dt; if (next <= 0 && foes.length < 6) { next = N.every * g.any(0.8, 1.2) / Math.sqrt(g.count); foes.push({ x: W + 40, v: g.any(...N.slime), size: g.any(0.85, 1.2), color: g.pick(["#7bd29c", "#b48cff", "#ff9fb2"]), phase: g.rnd() * 6 }); }
          roll -= dt; if (roll <= 0) { roll = N.barrel * g.any(0.8, 1.2); barrels.push({ x: W + 40, a: 0 }); g.fx("alarm"); }
          for (const p of g.players) {
            p.cool -= dt; p.stun = Math.max(0, p.stun - dt); p.kick = Math.max(0, p.kick - dt * 5); g.hop(p, dt, { floor: GY - 60 });
            if (p.walk && !p.stun) p.x = g.clamp(p.x + p.walk * N.speed * (0.6 + p.loud * 0.6) * dt, ...N.cart);
          }
          for (const b of barrels) { b.x -= N.roll * dt; b.a -= dt * 7; for (const p of g.players) if (!b.gone && Math.abs(b.x - p.x) < 38 && p.y > GY - 92) { b.gone = true; p.stun = 0.9; g.fx("boom", p, { x: b.x, y: GY - 24 }); g.oops(p, p.x, p.y - 30); } if (b.x < N.castle) b.gone = true; }
          for (const b of balls) { b.t += dt / N.fly; b.x = g.mix(b.x0, b.to, b.t); b.y = g.mix(b.y0, GY - 10, b.t) - Math.sin(Math.PI * Math.min(1, b.t)) * 190;
            if (b.t >= 1) { b.gone = true; g.fx("boom", b.p, { x: b.to, y: GY - 14 }); for (const f of foes) if (!f.gone && Math.abs(f.x - b.to) < N.blast) { f.gone = true; hit++; g.star(b.p, f.x, GY - 30); } if (hit >= N.need * Math.max(1, g.count * 0.7)) g.finish(); } }
          for (const f of foes) { f.x -= f.v * dt; const p = g.players.find((q) => Math.abs(q.x - f.x) < 34 && q.y > GY - 90); if (!f.gone && (p || f.x < N.castle)) { f.gone = true; g.oops(p || g.lead, f.x, GY - 40, "꽝!"); } }
          for (const L of [foes, balls, barrels]) for (let i = L.length - 1; i >= 0; i--) if (L[i].gone) L.splice(i, 1);
        },
        pilot(p, lag) {
          if (barrels.some((b) => b.x > p.x && b.x - p.x < N.roll * (lag + 0.3) + 20)) return { jump: 0.6 };
          const busy = (f) => balls.some((b) => Math.abs(b.to - (f.x - f.v * (1 - b.t) * N.fly)) < 45), f = foes.filter((q) => !busy(q) && q.x < W + 10).sort((a, b) => a.x - b.x)[0]; if (!f) return {};
          const loud = (f.x - f.v * (lag + N.fly) - p.x - N.near) / (N.far - N.near); return loud < -0.05 ? { steer: -1 } : loud > 1 ? { steer: 1 } : { action: Math.max(0.01, loud) };
        },
        under(A, t) { const { C } = A; A.sky(C.sky, t); A.hills(GY); A.ground(); },
        over(A, t) {
          const { C } = A, me = g.players[0];
          for (let i = -1; i < 3; i++) A.box(-30 + i * 44, 150 - (i === 1 ? 24 : 0), 30, 40, 3, C.stone, 4); A.box(-60, 180, 140, GY - 178, 4, C.stone, 4); for (let i = 0; i < 7; i++) A.box(-50 + (i % 2) * 34 + (i % 3) * 16, 200 + i * 32, 30, 14, 4, C.stone2, 0); A.box(6, GY - 92, 50, 92, 24, C.dirt2, 4);
          A.line([[30, 150], [30, 90]], C.ink, 5); A.poly([[30, 90], [72 + Math.sin(t * 5) * 4, 104], [30, 120]], C.tomato, 3);
          for (const [k, s] of [[0.15, "작게"], [0.5, "보통"], [0.9, "크게!"]]) { const x = me.x + range(k); A.oval(x, GY + 34, 34, 13, "#7fd6a0", 3); A.text(s, x, GY + 60, 18, C.paper, C.ink); }       // where a ball lands
          for (const f of foes) { const hop = Math.abs(Math.sin(t * 5 + f.phase)); A.at(f.x, GY, 0, f.size, () => { A.at(0, 0, 0, 1 + 0.12 * (1 - hop), () => { A.cx.beginPath(); A.cx.moveTo(-26, 0); A.cx.bezierCurveTo(-30, -48, 30, -48, 26, 0); A.cx.closePath(); A.cx.fillStyle = f.color; A.cx.fill(); A.cx.lineWidth = 4; A.cx.strokeStyle = C.ink; A.cx.stroke(); A.eyes(-4, -20, 0.8, -1); A.line([[-10, -8], [2, -8]], C.ink, 3); }, 1 - 0.16 * (1 - hop)); }); }
          for (const b of barrels) A.at(b.x, GY - 22, b.a, 1, () => { A.disc(0, 0, 22, C.wood, 4); A.line([[-15, -8], [15, -8]], C.dirt2, 3); A.line([[-15, 8], [15, 8]], C.dirt2, 3); A.disc(0, 0, 6, C.tomato, 3); });
          for (const p of g.players) { const y = p.y + 60; A.at(p.x + 10 - p.kick * 12, y - 34, -0.55 - p.kick * 0.15, 1, () => { A.box(-18, -17, 66, 34, 12, C.stone2, 4); A.box(38, -20, 14, 40, 4, C.stone, 4); }); A.blob(p, p.x - 12, y - 56, 0.8, p.stun ? Math.sin(t * 30) * 0.2 : 0, t); A.box(p.x - 34, y - 32, 56, 18, 6, C.team[p.i], 4); for (const x of [-20, 10]) { A.disc(p.x + x, y - 12, 12, C.wood, 4); A.disc(p.x + x, y - 12, 3, C.ink, 0); } }
          for (const b of balls) A.disc(b.x, b.y, 11, C.ink, 0);
          A.count(`${Math.min(N.need, hit)} / ${N.need}`);
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
