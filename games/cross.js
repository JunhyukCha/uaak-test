// 길 건너기: seen from above, one lane per 점프 (a loud one: two). 오른쪽/왼쪽 walk along the lane, 액션 is a whistle that stops the cars nearby for a moment.
(function (root) {
  "use strict";
  const { add, W } = root.Mini || require("../mini.js");
  const N = { lane: 62, walk: [120, 240], hop: 0.24, two: 0.8, stop: 1.9, wait: 4, reach: 3, back: 0.8, car: 96 };       // reach: how many lanes ahead hear the whistle; wait: seconds until it can be blown again
  // from the bottom up. ".": grass; a number: a road and how fast its cars are (minus: to the left)
  const LANES = [".", 65, -75, ".", 90, -65, 95, ".", -110, 80, ".", 120, -90, 80, ".", -125, 110, ".", 95, -120, 130, ".", "."];
  add({
    id: "cross", name: "길 건너기", tip: "차가 지나간 다음에 한 칸씩 뛰어요!", does: { jump: "앞으로 (크게 = 2칸)", right: "오른쪽", left: "왼쪽", action: "멈춰! 호루라기" }, fast: 38, limit: 100, clear: true, oops: "납작",
    make(g) {
      const top = LANES.length - 1, cars = [], stars = []; LANES.forEach((v, l) => { if (v === ".") return; const n = 3, gap = (W + 260) / n; for (let k = 0; k < n; k++) cars.push({ l, x: -130 + k * gap + g.any(0, gap - N.car - 130), v, look: Math.floor(g.rnd() * 4), stop: 0 }); });
      [1, 3, 5, 7, 9, 10, 12, 14, 16, 19].forEach((l) => stars.push({ l, x: g.any(230, 490), by: 0 }));
      g.players.forEach((p) => Object.assign(p, { x: W / 2 + (p.i - (g.count - 1) / 2) * 80, l: 0, from: 0, hop: 0, flat: 0, save: 0, cool: 0 }));
      const yOf = (l) => -l * N.lane, wait = (p) => p.flat > 0 || p.l >= top;
      return {
        cmd(p, id, loud) {
          if (wait(p)) return;
          if (id === "jump" && !p.hop) { p.from = p.l; p.far = loud > N.two ? 2 : 1; p.l = Math.min(top, p.l + p.far); p.hop = N.hop; p.squash = -0.5; g.fx("jump", p, 0.4); }
          if (id === "action" && p.cool <= 0) { p.cool = N.wait; g.fx("wave", p, { x: p.x, y: p.y, reach: N.lane * (N.reach + 0.5) }); for (const c of cars) if (c.l >= p.l - 1 && c.l <= p.l + N.reach) c.stop = N.stop; }
        },
        step(dt) {
          for (const c of cars) { if (c.stop > 0) { c.stop -= dt; continue; } c.x += c.v * dt; if (c.x > W + 130) c.x -= W + 260; if (c.x < -130) c.x += W + 260; }
          for (const p of g.players) {
            p.cool -= dt; if (p.goalT) continue; if (p.flat > 0) { p.flat = Math.max(0, p.flat - dt); if (!p.flat) { p.l = p.from = p.save; p.x = W / 2 + (p.i - (g.count - 1) / 2) * 80; } } else {
              if (p.walk) p.x = g.clamp(p.x + p.walk * g.mix(...N.walk, p.loud) * dt, 40, W - 40);
              p.hop = Math.max(0, p.hop - dt); if (!p.hop) { if (LANES[p.l] === ".") p.save = p.l; if (p.l >= top) { p.goalT = g.t; p.mouth = "smile"; g.fx("star", p, { x: p.x, y: yOf(p.l) }); if (g.players.every((q) => q.goalT)) return g.finish(); continue; }
                const c = cars.find((q) => q.l === p.l && Math.abs(q.x - p.x) < N.car / 2 + 10); if (c && c.stop <= 0) { p.flat = N.back; g.oops(p, p.x, yOf(p.l)); g.fx("boom", p, { x: p.x, y: yOf(p.l) }); } }
              for (const s of stars) if (!s.by && !p.flat && s.l <= p.l && s.l > (p.hop ? p.from : p.l - 1) && Math.abs(s.x - p.x) < 60) { s.by = 1; g.star(p, s.x, yOf(s.l)); } }
            const k = p.hop / N.hop; p.y = g.mix(yOf(p.l), yOf(p.from), k) - Math.sin(k * Math.PI) * 26; p.low = 34;
          }
        },
        focus: () => ({ x: W / 2, y: g.players[0].y - 90 }),
        pilot(p, lag) {
          if (wait(p) || p.goalT) return {}; const s = stars.find((q) => !q.by && q.l >= p.l && q.l <= p.l + 3), clear = (l, t0, t1) => LANES[l] === "." || cars.every((c) => { if (c.l !== l) return true; for (let t = t0; t <= t1; t += 0.08) { const x = c.x + c.v * Math.max(0, t - Math.max(0, c.stop)); if (c.stop > t) continue; if (Math.abs(x - p.x) < N.car / 2 + 34) return false; } return true; });
          if (s && !p.hop && (LANES[p.l] === "." || s.l === p.l)) { const d = s.x - p.x - p.walk * g.mix(...N.walk, p.loud) * 0.12; if (Math.abs(d) > (p.walk ? 20 : 44)) return { steer: Math.sign(d), loud: 0.4 }; }
          if (!p.hop && clear(Math.min(top, p.l + (p.far || 1)), lag + N.hop * 0.6, lag + N.hop + 0.95)) return { jump: 0.4 };       // (somebody who can only shout loud goes two lanes at a time)
          if (LANES[p.l] !== "." && p.cool <= 0 && !clear(p.l, 0, lag + 0.7)) return { action: 0.6 }; return {};
        },
        under(A) { const { C, v } = A; A.fill("#7fd67f"); LANES.forEach((k, l) => { const y = yOf(l) - N.lane / 2; if (k === ".") { A.cx.fillStyle = l % 2 ? "#86dc86" : "#74cc75"; A.cx.fillRect(v.x, y, v.w, N.lane + 1); return; } A.cx.fillStyle = "#6f697c"; A.cx.fillRect(v.x, y, v.w, N.lane + 1); if (LANES[l + 1] !== "." ) for (let x = Math.floor(v.x / 90) * 90; x < v.x + v.w; x += 90) A.box(x, y - 3, 44, 6, 2, "#d9d4e4", 0); else A.line([[v.x, y], [v.x + v.w, y]], C.ink, 4); if (LANES[l - 1] === ".") A.line([[v.x, y + N.lane], [v.x + v.w, y + N.lane]], C.ink, 4); }); },
        over(A, t) {
          const { C, v } = A, seen = (l) => yOf(l) > v.y - 80 && yOf(l) < v.y + v.h + 80;
          LANES.forEach((k, l) => { if (k === "." && seen(l)) for (const x of [-70, 14, W - 14, W + 80]) A.tree(x + (l * 37) % 24, yOf(l) + 22, 0.9, l % 2 ? C.leaf : "#4fae5e"); });
          for (const s of stars) if (!s.by && seen(s.l)) A.star(s.x, yOf(s.l) + Math.sin(t * 3 + s.l) * 3);
          const y = yOf(top); if (seen(top)) { for (let i = 0; i < 24; i++) for (const r of [0, 1]) { A.cx.fillStyle = (i + r) % 2 ? C.ink : C.paper; A.cx.fillRect(i * 30, y + 10 + r * 14, 30, 14); } A.text("골!", W / 2, y - 26, 44, C.sun, C.ink); }
          for (const c of cars) { if (!seen(c.l)) continue; const way = Math.sign(c.v), col = [C.tomato, C.sun, "#4f9dff", C.paper][c.look]; A.at(c.x, yOf(c.l), 0, way, () => { for (const [a, b] of [[-28, -24], [26, -24], [-28, 24], [26, 24]]) A.box(a - 9, b - 5, 18, 10, 3, C.ink, 0); A.box(-N.car / 2, -23, N.car, 46, 13, col, 4); A.box(-26, -17, 48, 34, 8, "#cfeeff", 3); A.box(-18, -17, 28, 34, 5, col, 3); A.disc(N.car / 2 - 7, -13, 4, C.paper, 2); A.disc(N.car / 2 - 7, 13, 4, C.paper, 2); }, 1); if (c.stop > 0) A.text("!", c.x, yOf(c.l) - 4, 32, C.tomato, C.paper); }
          for (const p of g.players) { if (p.flat > 0) A.at(p.x, yOf(p.l), 0, 1.5, () => A.blob(p, 0, 0, 1, 0, t), 0.28); else A.blob(p, p.x, p.y, 0.9, 0, t); if (p.cool > 0 && !p.goalT) A.arc(p.x, p.y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - p.cool / N.wait), C.paper, 4); }
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
