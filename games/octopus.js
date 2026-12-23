// 문어 대왕: a fight. It shows where its arms will come down (walk away) and when it sweeps the ground (jump). While its eye is wide open, 액션 throws the shout at it.
(function (root) {
  "use strict";
  const { add, GY, R } = root.Mini || require("../mini.js");
  const N = { life: 20, each: 2, walk: [170, 320], from: 40, to: 440, eye: [580, 250], warn: 1.35, open: 2.3, wave: 700, jump: 620, sweep: 430, zone: 74, loud: 0.75, cool: 0.4 };       // each: a star for every two it loses; a loud shout takes two at once
  add({
    id: "octopus", name: "문어 대왕", tip: "빨간 자리는 피하고, 눈을 크게 뜨면 공격!", does: { jump: "점프", right: "오른쪽", left: "왼쪽", action: "소리 공격" }, fast: 40, limit: 100, oops: "퍽",
    make(g) {
      const boss = { life: N.life * (1 + (g.count - 1) * 0.5), full: N.life * (1 + (g.count - 1) * 0.5), state: "rest", t: 1.1, n: 0, marks: [], sweep: null, hurt: 0 }, waves = [];
      g.players.forEach((p) => Object.assign(p, { x: 130 + p.i * 80, stun: 0, cool: 0, safe: 0 }));
      const hit = (p, dx) => { if (p.safe > 0) return; p.safe = 1.6; p.stun = 0.5; p.vx = dx; g.leap(p, 360); g.oops(p, p.x, p.y - 20); };
      const attack = () => { boss.n++; const kind = ["slam", "sweep", "slam", "slam", "sweep"][(boss.n - 1) % 5]; boss.state = kind; boss.t = N.warn;
        if (kind === "slam") { const near = g.pick(g.players).x, other = near > 240 ? near - g.any(190, 260) : near + g.any(190, 260); boss.marks = boss.n > 2 ? [near, other] : [near]; } else boss.sweep = { x: N.eye[0] - 20, on: false }; g.fx("alarm"); };
      return {
        cmd(p, id, loud) {
          if (p.stun) return; if (id === "jump") g.leap(p, N.jump);
          if (id === "action" && p.cool <= 0) { p.cool = N.cool; waves.push({ x: p.x + 30, y: p.y - 10, p, big: loud > N.loud ? 2 : 1 }); g.fx("shot", p); }
        },
        step(dt) {
          for (const p of g.players) { p.stun = Math.max(0, p.stun - dt); p.safe -= dt; p.cool -= dt; g.hop(p, dt); if (!p.stun) p.vx += ((p.walk ? p.walk * g.mix(...N.walk, p.loud) : 0) - p.vx) * Math.min(1, dt * 12); p.x = g.clamp(p.x + p.vx * dt, N.from, N.to); }
          boss.hurt = Math.max(0, boss.hurt - dt); boss.t -= dt;
          for (const w of waves) { const dx = N.eye[0] - w.x, dy = N.eye[1] - w.y, l = Math.hypot(dx, dy); w.x += dx / l * N.wave * dt; w.y += dy / l * N.wave * dt; if (l < 34) { w.gone = true;
            if (boss.state === "open") { const n = Math.min(boss.life, w.big); const was = Math.ceil(boss.life / N.each); boss.life -= n; boss.hurt = 0.3; if (Math.ceil(boss.life / N.each) < was) g.star(w.p, N.eye[0], N.eye[1]); g.fx("boom", w.p, { x: N.eye[0], y: N.eye[1], color: "#ff9fb2" }); if (boss.life <= 0) return g.finish(); } else { g.fx("pop", w.p, { x: w.x, y: w.y, color: "#b48cff" }); g.say(w.p, N.eye[0] - 60, N.eye[1] - 70, "안 통해!"); } } }
          for (let i = waves.length - 1; i >= 0; i--) if (waves[i].gone) waves.splice(i, 1);
          if (boss.state === "rest" && boss.t <= 0) attack();
          else if (boss.state === "slam" && boss.t <= 0) { for (const m of boss.marks) { g.fx("boom", null, { x: m, y: GY - 6, color: "#b48cff" }); for (const p of g.players) if (Math.abs(p.x - m) < N.zone * 0.5 + R * 0.6) hit(p, p.x < m ? -380 : 380); } boss.state = "slammed"; boss.t = 0.5; }
          else if (boss.state === "slammed" && boss.t <= 0) { boss.marks = []; boss.state = "open"; boss.t = N.open; }
          else if (boss.state === "sweep" && boss.t <= 0) { boss.sweep.on = true; boss.sweep.x -= N.sweep * dt; for (const p of g.players) if (Math.abs(p.x - boss.sweep.x) < 22 && p.y > GY - R - 34) hit(p, -300); if (boss.sweep.x < -40) { boss.sweep = null; boss.state = "open"; boss.t = N.open; } }
          else if (boss.state === "open" && boss.t <= 0) { boss.state = "rest"; boss.t = 0.5; }
        },
        after(dt) { boss.dead = (boss.dead || 0) + dt; },
        pilot(p, lag) {
          if (boss.state === "slam") { const m = boss.marks.find((q) => Math.abs(q - p.x) < N.zone * 0.5 + R + 12); if (m !== undefined) { const other = boss.marks.find((q) => q !== m), way = p.x >= m ? 1 : -1, bad = other !== undefined && Math.sign(other - m) === way && Math.abs(other - m) < 170; const go = p.x < 95 ? 1 : p.x > 395 ? -1 : bad ? -way : way; return { steer: go, loud: 0.9 }; } }
          if (boss.sweep) { const x = boss.sweep.x, t = Math.max(0, boss.sweep.on ? 0 : boss.t) + (x - p.x) / N.sweep; if (t > 0 && t < lag + 0.32) return { jump: 0.6 }; }
          if (boss.state === "open" && boss.t > lag * 0.5 || (boss.state === "slammed" && boss.t < lag)) return { action: 0.7 }; return {};
        },
        under(A, t) { const { C, v } = A; A.fill("#8fd3e8"); A.band(300, v.y + v.h + 9, "#6fbfdc"); for (let i = 0; i < 7; i++) A.oval(i * 130 - 20, 320, 90, 70 + (i % 3) * 30, "#7fc9df", 0); A.ground(GY, "#f0d79c", "#dcbf80"); for (let i = 0; i < 12; i++) A.disc((i * 131) % 720, 420 - ((t * 30 + i * 53) % 380), 4 + i % 4, null, 2, "#d9f4ff"); },
        over(A, t) {
          const { C } = A, [ex, ey] = N.eye, open = boss.state === "open", dead = boss.dead || 0, rage = 1 - boss.life / boss.full, body = boss.hurt ? "#ffc1cf" : rage > 0.6 ? "#e0587a" : "#b06fd8", bob = Math.sin(t * 2.2) * 6, dx = boss.hurt ? Math.sin(t * 90) * 6 : 0;
          for (const m of boss.marks) if (boss.state === "slam") { A.faint(0.35 + 0.35 * Math.abs(Math.sin(t * 9)), () => A.oval(m, GY + 6, N.zone * 0.62, 15, C.tomato, 0)); A.oval(m, GY + 6, N.zone * 0.62, 15, null, 3, 0, C.tomato); A.text("!", m, GY - 60, 54, C.tomato, C.paper); }
          if (boss.sweep && !boss.sweep.on) { A.faint(0.4 + 0.3 * Math.sin(t * 12), () => A.box(20, GY - 14, 470, 22, 10, C.tomato, 0)); A.arrow(300, GY - 40, Math.PI, 1.4, C.tomato); }
          const arm = (pts, w = 34) => { A.line(pts, C.ink, w + 8); A.line(pts, body, w); };
          for (let i = 0; i < 4; i++) { const x = ex - 70 + i * 46; arm([[ex - 30 + i * 22, ey + 110], [x + Math.sin(t * 2 + i) * 8, ey + 160], [x - 16 + Math.cos(t * 1.7 + i) * 10, GY + 6]], 26); }
          for (const m of boss.marks) { const k = boss.state === "slam" ? Math.max(0, 1 - boss.t / 0.16) * (boss.t < 0.16 ? 1 : 0) : 1, y = g.mix(-30, GY - 14, k), pts = []; for (let i = 0; i <= 8; i++) { const u = i / 8; pts.push([g.mix(ex - 40, m, u), g.mix(ey + 30, y, u) - Math.sin(u * Math.PI) * 150]); } arm(pts, 32); }
          if (boss.sweep) { const x = boss.sweep.on ? boss.sweep.x : ex - 30; arm([[ex - 20, ey + 120], [Math.min(ex - 30, x + 120), GY - 14], [x, GY - 14]], 26); }
          A.at(ex + dx, ey + bob + dead * dead * 160, dead * 0.6, 1, () => { A.cx.beginPath(); A.cx.moveTo(-96, 120); A.cx.bezierCurveTo(-150, -30, -110, -170, 6, -170); A.cx.bezierCurveTo(120, -170, 150, -30, 98, 120); A.cx.closePath(); A.cx.fillStyle = body; A.cx.fill(); A.cx.lineWidth = 5; A.cx.strokeStyle = C.ink; A.cx.stroke();
            for (const [x, y, r] of [[60, -100, 12], [84, -60, 8], [-70, -110, 9]]) A.disc(x, y, r, "rgba(255,255,255,.35)", 0); A.poly([[-60, -160], [-44, -206], [-22, -178], [4, -218], [28, -178], [50, -206], [64, -158]], C.sun, 4);
            const r = open ? 50 : 40; A.oval(-8, 0, r, open ? r : dead ? 4 : 9, C.white, 5); if (open) { A.disc(-20, 4, 22, C.tomato, 4); A.disc(-24, 4, 10, C.ink, 0); } A.line([[-70, open ? -66 : -30], [40, open ? -62 : -18]], C.ink, 9);
            A.arc(-14, open ? 88 : 76, 22, open ? Math.PI : 0.2, open ? 0 : Math.PI - 0.2, C.ink, 5); });
          for (const w of waves) for (let i = 0; i < 3; i++) A.arc(w.x - 34 + i * 14, w.y, 10 + i * 8 * w.big * 0.8, -0.9, 0.9, i === 2 ? C.ink : C.team[w.p.i], i === 2 ? 5 : 7);
          for (const p of g.players) A.faint(p.safe > 0 && Math.sin(t * 40) > 0 ? 0.4 : 1, () => A.blob(p, p.x, p.y, 1, p.stun ? Math.sin(t * 30) * 0.3 : 0, t));
          A.bar(190, 54, 300, 22, boss.life / boss.full, C.tomato); if (open && !boss.dead) A.text(A.word("action") + "!", ex - 150, ey - 60, 46, C.sun, C.ink);
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
