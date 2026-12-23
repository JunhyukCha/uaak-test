// 깜깜한 동굴: 달리기 in the dark. Only a voice makes light, the louder the farther, and then it fades. But a loud one wakes the bats; 액션, a flash, sends them away.
(function (root) {
  "use strict";
  const { add, GY, R } = root.Mini || require("../mini.js"), S = root.Stage || require("../stage.js");
  const N = { glow: 64, light: [150, 400], fade: 1.5, flash: 620, wake: 0.75, hear: 280, bat: 150, scare: 520 };        // how far one sees without a sound and with a small and a big one; how loud is too loud, and how near a bat has to be to hear it
  const LEVEL = { ground: [[-600, 520], [605, 1130], [1215, 1560], [1645, 2150], [2235, 2900], [2985, 3420], [3510, 4050], [4135, 4460], [4545, 5700]], blocks: [[800, 960, 80], [1840, 1990, 90], [2520, 2680, 80], [3760, 3880, 70], [3880, 4000, 130], [4900, 5040, 100]], crates: [], signs: [], goal: 5200, checkpoints: [60, 660, 1270, 1710, 2300, 3060, 3600, 4200, 4630],
    stars: [[460, 110], [562, 130], [880, 120], [1420, 30], [1915, 130], [2600, 120], [2942, 130], [3465, 130], [3940, 170], [4970, 140]] };
  add({
    id: "cave", name: "깜깜한 동굴", tip: "소리를 내야 앞이 보여요. 너무 크면 박쥐가 깨요!", does: { jump: "점프", right: "오른쪽", left: "왼쪽", action: "번쩍! 박쥐 쫓기" }, fast: 36, limit: 110, clear: true, scene: 5,
    make(g) {
      const run = S.createStage(LEVEL, g.count, (n, p, d) => { if (n === "goal") { if (run.done) g.finish(); } else if (n === "star") { p.stars--; g.star(p, d.x, d.y); d.by = p.i; } else g.fx(n, p, d); });       // the ground, the jumps and the falls are those of 달리기
      g.players.forEach((p, i) => { run.players[i] = Object.assign(p, run.players[i], { light: 0, stun: 0 }); });
      const bats = [[700, 230], [1080, 250], [1480, 240], [1780, 220], [2420, 230], [2780, 240], [3260, 230], [3680, 220], [4320, 240], [4760, 230]].map(([x, y]) => ({ x, y, home: y, state: "sleep", t: 0 }));
      const shine = (p, far) => { p.light = Math.max(p.light, far); };
      return {
        faces: true,                           // run.step moves them
        cmd(p, id, loud) {
          if (id !== "action") { p.heard--; run.command(p.i, id, loud); shine(p, g.mix(...N.light, loud)); if (loud > N.wake) for (const b of bats) if (b.state === "sleep" && Math.hypot(b.x - p.x, b.y - p.y) < N.hear) { b.state = "awake"; b.after = p; b.t = 0; g.fx("alarm"); g.say(null, b.x, b.y - 30, "!"); } }
          else { shine(p, N.flash); p.flash = 0.35; g.fx("shot", p); for (const b of bats) if (b.state === "awake" && Math.hypot(b.x - p.x, b.y - p.y) < N.scare) { b.state = "gone"; b.t = 0; g.fx("quack"); } }
        },
        end: (p) => run.release(p.i),
        step(dt) {
          run.step(dt);
          for (const p of g.players) { p.flash = Math.max(0, (p.flash || 0) - dt); const least = p.walk ? g.mix(...N.light, p.loud) * 0.85 : N.glow; p.light = Math.max(least, N.glow, p.light * Math.exp(-dt / N.fade)); }
          for (const b of bats) { b.t += dt;
            if (b.state === "awake") { const p = b.after; if (b.t > 0.6) { const dx = p.x - b.x, dy = p.y - 10 - b.y, l = Math.hypot(dx, dy) || 1; b.x += dx / l * N.bat * dt; b.y += dy / l * N.bat * dt + Math.sin(b.t * 12) * 1.2; if (l < 38 && !p.dead) { p.vx = -p.face * 420; p.vy = -320; g.oops(p, p.x, p.y - 20, "앙!"); b.state = "gone"; b.t = 0; } if (l > 700) b.state = "gone"; } }
            else if (b.state === "gone" && b.t < 3) { b.x += 180 * dt; b.y -= 260 * dt; } }
        },
        focus: () => ({ x: g.players[0].x + 120 }),
        pilot(p, lag) {
          if (p.dead > 0) return {}; if (p.goalT) return {}; if (bats.some((b) => b.state === "awake" && Math.hypot(b.x - p.x, b.y - p.y) < 360)) return { action: 0.6, steer: p.walk };
          if (!p.ground) return p.vx < 200 || p.walk ? { steer: 1, loud: 0.4 } : {};
          // One mouth: the walking sound has to stop before 점프 can be said, and the blob slides on meanwhile. So let go early, and say it when the edge is near.
          const ahead = (list, near) => Math.min(...list.filter((v) => v > p.x + near).map((v) => v - p.x)), edge = ahead(LEVEL.ground.map(([, b]) => b), 0), wall = ahead(LEVEL.blocks.map(([a]) => a), 0) - R, d = Math.min(edge, wall), v = Math.max(0, p.vx);
          if (edge < wall && (p.walk < 0 ? edge < 150 : edge < 60 && v < 110)) return { steer: -1, loud: 0.3 };       // too slow for the gap: back up and run again
          if (d - v * lag < (p.walk ? 34 + v * 0.22 : 40)) return { jump: 0.65, steer: 1, loud: 0.4 };
          return p.walk || v < 170 ? { steer: 1, loud: 0.4 } : {};
        },
        under(A) { const { v } = A; A.fill("#4b4470"); for (let i = -1; i < 9; i++) { const X = Math.floor(v.x * 0.5 / 190) * 190 + i * 190 + v.x * 0.5; A.poly([[X, v.y - 10], [X + 60, 90 + (i & 1) * 50], [X + 110, v.y - 10]], "#5d5588", 0); A.oval(X + 40, GY + 10, 120, 90, "#5d5588", 0); } },
        over(A, t) {
          const { C, v, cx } = A;
          for (const [a, b] of LEVEL.ground) { A.box(a, GY, b - a, 400, 10, "#7a6a8f", 4); A.box(a - 3, GY - 4, b - a + 6, 18, 9, "#9b8bb5", 4); } for (const [a, b, h] of LEVEL.blocks) { A.box(a, GY - h, b - a, h + 6, 10, "#7a6a8f", 4); A.box(a - 3, GY - h - 4, b - a + 6, 18, 9, "#9b8bb5", 4); }
          for (const [x, h, c] of [[340, 34, "#6fcdf0"], [1010, 28, "#ff9fb2"], [1330, 40, "#6fcdf0"], [2060, 30, "#ff9fb2"], [2420, 36, "#6fcdf0"], [2800, 30, "#ff9fb2"], [3180, 38, "#6fcdf0"], [3640, 30, "#ff9fb2"], [4260, 36, "#6fcdf0"], [4700, 40, "#ff9fb2"], [5110, 30, "#6fcdf0"]]) A.poly([[x - 16, GY], [x - 8, GY - h], [x + 2, GY - h * 0.5], [x + 10, GY - h * 1.2], [x + 20, GY]], c, 3);
          A.box(LEVEL.goal, GY - 160, 110, 160, 50, "#fff6cf", 5); A.text("출구", LEVEL.goal + 55, GY - 186, 30, C.sun, C.ink);
          run.stars.forEach((s, i) => { if (s.by < 0) A.star(s.x, s.y + Math.sin(t * 3 + i) * 4); });
          for (const p of g.players) if (!(p.dead > 0)) A.blob(p, p.x, p.y, 1, 0, t);
          const bat = (b) => A.at(b.x, b.y, b.state === "sleep" ? Math.PI : 0, 1, () => { const f = b.state === "sleep" ? 0.15 : Math.sin(t * 26); for (const s of [-1, 1]) A.poly([[s * 8, 0], [s * 30, -12 * f - 8], [s * 44, 4 - 14 * f], [s * 30, 8], [s * 18, 5], [s * 8, 12]], b.state === "sleep" ? "#6a5f97" : C.tomato, 3); A.disc(0, 2, 13, b.state === "sleep" ? "#6a5f97" : C.tomato, 3); A.eyes(0, 0, 0.5, 0, b.state === "sleep" ? 0.15 : 1, 10); });
          for (const b of bats) if (b.state === "sleep") { bat(b); A.text("z", b.x + 24 + Math.sin(t * 2) * 3, b.y - 16 - (t * 12) % 14, 20, C.paper); }
          // the dark, with a hole for everybody who can be heard
          cx.save(); cx.beginPath(); cx.rect(v.x - 5, v.y - 5, v.w + 10, v.h + 10); for (const p of g.players) { cx.moveTo(p.x + p.light, p.y); cx.arc(p.x, p.y, p.light, 0, Math.PI * 2, true); } cx.fillStyle = "rgba(18,14,34,.55)"; cx.fill();
          cx.beginPath(); cx.rect(v.x - 5, v.y - 5, v.w + 10, v.h + 10); for (const p of g.players) { cx.moveTo(p.x + p.light + 34, p.y); cx.arc(p.x, p.y, p.light + 34, 0, Math.PI * 2, true); } cx.fillStyle = "rgba(18,14,34,.94)"; cx.fill(); cx.restore();
          for (const b of bats) if (b.state === "awake" || b.state === "gone" && b.t < 2) bat(b);
          for (const p of g.players) if (p.flash) A.faint(p.flash * 1.6, () => A.fill(C.white));
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
