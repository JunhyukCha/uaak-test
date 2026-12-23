// 스키 점프: 오른쪽 for as long as the breath lasts to get fast, a loud 점프 at the very edge, balance in the air, and 액션 to land on the feet. Three jumps each.
(function (root) {
  "use strict";
  const { add, W } = root.Mini || require("../mini.js");
  const N = { edge: 900, warn: 230, push: [170, 330], most: 640, slow: 150, up: [120, 430], g: 420, drift: 0.75, turn: 2.2, near: 1.15, jumps: 3, stars: [55, 85, 112, 135] };        // stars: metres for one, two, three, four
  // the run-in goes down to the edge; the hill behind it starts lower and gets steeper, then flat
  const inrun = (x) => 60 + 300 * (1 - (1 - Math.min(1, Math.max(0, x) / N.edge)) ** 2) - (x < 0 ? x * 0.7 : 0), hill = (x) => { const u = Math.max(0, x - N.edge) / 1700; return inrun(N.edge) + 90 + 760 * (u < 1 ? u * u * (3 - 2 * u) : 1); };
  add({
    id: "ski", name: "스키 점프", tip: "길~게 끌어 속도를 내고, 끝에서 크게 뛰어요!", does: { jump: "날기 (크게 = 멀리)", right: "속도 내기", left: "뒤로 기울기", action: "착지 자세" }, fast: 40, limit: 90, oops: "데굴데굴",
    make(g) {
      const flags = [];
      const ready = (p) => Object.assign(p, { state: "run", x: -40 - p.i * 34, v: 60, vx: 0, vy: 0, a: 0, w: 0, land: 0, wait: 0, spin: 0, power: 0 }); for (const p of g.players) { ready(p); p.n = 0; p.best = 0; }
      const high = (p) => hill(p.x) - p.y, down = (p) => { const v = p.vy, h = Math.max(0, high(p)); return (Math.sqrt(Math.max(0, v * v + 2 * 300 * h)) - v) / 300; };       // about how many seconds until the snow
      return {
        cmd(p, id, loud) {
          if (id === "jump" && p.state === "run" && p.x > N.edge - N.warn) { p.power = Math.max(p.power, loud + 0.01); g.fx("jump", p, loud); if (p.x > N.edge - 40) p.x = N.edge; }
          if (id === "action" && p.state === "fly") { p.land = N.near; g.fx("shot", p); }
        },
        step(dt) {
          for (const p of g.players) {
            if (p.state === "run") {
              p.v = g.clamp(p.v + (p.walk > 0 ? g.mix(...N.push, p.loud) : p.v > N.slow ? -40 : 60) * dt, 40, N.most); p.x += p.v * dt * 0.82; p.y = inrun(p.x) - 24;
              if (p.x >= N.edge) { p.state = "fly"; p.vx = p.v * 0.95 + 40; p.vy = -(p.power ? g.mix(...N.up, p.power) : 20); p.a = 0; p.w = g.any(-0.4, 0.4); if (!p.power) g.say(p, p.x, p.y - 60, "어어?"); }
            } else if (p.state === "fly") {
              p.land = Math.max(0, p.land - dt); p.w += (g.any(-1, 1) * 2 + p.a * N.drift + p.walk * N.turn) * dt; p.w *= Math.exp(-1.2 * dt); p.a = g.clamp(p.a + p.w * dt, -1.2, 1.2);
              const lift = p.vy > 0 ? 0.55 * Math.max(0, 1 - Math.abs(p.a) * 1.6) : 0; p.vy += N.g * (1 - lift) * dt; p.vx *= Math.exp(-0.04 * dt); p.x += p.vx * dt; p.y += p.vy * dt;
              if (high(p) < 24) { const m = Math.max(0, Math.round((p.x - N.edge) / 9)), ok = p.land > 0 && Math.abs(p.a) < 0.7, n = N.stars.filter((d) => m * (ok ? 1 : 0.7) >= d).length; p.n++; p.best = Math.max(p.best, m); flags.push({ x: p.x, i: p.i }); p.y = hill(p.x) - 24;
                p.state = ok ? "slide" : "tumble"; p.wait = 1.5; g.fx("puff", p, { x: p.x, y: p.y + 20, n: 12, color: "#fff" }); if (!ok) g.oops(p, p.x, p.y - 30); g.say(p, p.x, p.y - 90, m + "m"); if (n) g.star(p, p.x, p.y - 40, n); }
            } else { p.vx *= Math.exp(-1.4 * dt); p.x += p.vx * dt; p.y = hill(p.x) - 24; p.a = p.state === "slide" ? 0 : p.a + 11 * dt; p.wait -= dt; if (p.wait <= 0) { if (p.n >= N.jumps) p.state = "done"; else ready(p); } }
          }
          if (g.players.every((p) => p.state === "done")) g.finish();
        },
        focus() { const p = g.players[0], low = p.state === "fly" ? g.mix(p.y, hill(p.x), 0.55) : p.y; return { x: p.x + 150, y: g.clamp(low, p.y - 60, p.y + 230) }; },
        pilot(p, lag) {
          if (p.state === "run") return p.x + p.v * 0.82 * (lag + 0.12) > N.edge - 30 && !p.power ? { jump: 0.9, steer: 1 } : { steer: 1, loud: 0.7 };
          if (p.state !== "fly") return {}; if (!p.land && down(p) < lag + 0.75) return { action: 0.6 };
          const soon = p.a + p.w * (lag + 0.3); return { steer: Math.abs(soon) > 0.16 ? -Math.sign(soon) : 0 };
        },
        under(A) { const { C, v } = A; A.fill("#bfe6ff"); for (let i = -1; i < 5; i++) { const s = 420, X = Math.floor(v.x * 0.7 / s) * s + i * s + v.x * 0.3, Y = v.y + v.h * 0.62; A.poly([[X - 40, Y + 260], [X + 190, Y - 60 - (i & 1) * 50], [X + 440, Y + 260]], "#dff1fb", 3); } A.cx.fillStyle = "#eaf6fd"; A.cx.fillRect(v.x, v.y + v.h * 0.86, v.w, v.h * 0.2); void C; },
        over(A, t) {
          const { C, v } = A, a = v.x - 30, b = v.x + v.w + 30, bottom = v.y + v.h + 40, line = (f, from, to) => { const q = []; for (let x = Math.max(a, from); x <= Math.min(b, to); x += 20) q.push([x, f(x)]); if (Math.min(b, to) > Math.max(a, from)) q.push([Math.min(b, to), f(Math.min(b, to))]); return q; };
          const H1 = line(hill, N.edge, 1e9); if (H1.length > 1) { A.poly([[H1[0][0], bottom], ...H1, [b, bottom]], C.white, 4); N.stars.forEach((m, k) => { const x = N.edge + m * 9; if (x > a && x < b) { A.line([[x, hill(x)], [x, hill(x) + 40]], ["#7fd6a0", "#4f9dff", "#ff9a3c", "#ff5d4f"][k], 7); A.text(m + "m", x, hill(x) + 62, 22); A.star(x, hill(x) + 92, 0.7); A.text("×" + (k + 1), x + 26, hill(x) + 94, 18); } }); }
          const H0 = line(inrun, -600, N.edge); if (H0.length > 1) { const x1 = H0[H0.length - 1][0]; A.poly([[H0[0][0], bottom], ...H0, [x1, bottom]], C.white, 4); if (x1 > N.edge - N.warn) A.line(line(inrun, N.edge - N.warn, N.edge), C.tomato, 10); if (N.edge < b) { A.text(A.word("jump") + "!!", N.edge - N.warn / 2, inrun(N.edge - 110) + 46, 34, C.tomato, C.paper); } }
          for (const f of flags) if (f.x > a && f.x < b) { A.line([[f.x, hill(f.x)], [f.x, hill(f.x) - 46]], C.ink, 4); A.poly([[f.x, hill(f.x) - 46], [f.x + 26, hill(f.x) - 36], [f.x, hill(f.x) - 26]], C.team[f.i], 3); }
          for (const p of g.players) { const slope = Math.atan((p.state === "run" ? inrun(p.x + 5) - inrun(p.x - 5) : hill(p.x + 5) - hill(p.x - 5)) / 10), turn = p.state === "fly" ? p.a + Math.atan2(p.vy, p.vx + 200) * 0.5 : p.state === "tumble" ? p.a : slope;
            if (p.state === "fly") A.faint(0.25, () => A.oval(p.x, hill(p.x), 30, 8, C.ink, 0));
            A.at(p.x, p.y + 24, turn, 1, () => { A.rope([[-42, 0], [34, 0], [48, -9]], C.team[(p.i + 1) % 4], 4); A.blob(p, 0, p.land > 0 && p.state === "fly" ? -16 : -25, 1, 0, t); A.arc(0, -46, 17, Math.PI, 0, C.sun, 8); });
            if (p.state === "run" && p.v > 260) for (let i = 0; i < 3; i++) A.faint(0.7, () => A.line([[p.x - 50 - i * 22, p.y + i * 12 - 6], [p.x - 92 - i * 22, p.y + i * 12 - 22]], C.white, 5)); }
          const me = g.players[0], Y = v.y + Math.max(142, v.h * 0.16); A.text(`${Math.min(N.jumps, me.n + 1)}번째 점프 / ${N.jumps}`, v.x + v.w / 2, Y, 26, C.paper, C.ink); if (me.state === "run") A.bar(v.x + v.w / 2 - 110, Y + 22, 220, 18, me.v / N.most, me.v > 420 ? C.tomato : C.sun);
          if (me.state === "fly" && down(me) < 1) A.text(A.word("action") + "!", me.x + 90, me.y - 40, 40, C.sun, C.ink);
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
