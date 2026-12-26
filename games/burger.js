// 햄버거 받기: food rains down. Catch the next thing on the order with the head; a wrong one sticks there until 액션 shakes it off. Mice run by: jump.
(function (root) {
  "use strict";
  const { add, W, GY, R } = root.Mini || require("../mini.js");
  const N = { walk: [170, 360], fall: [120, 165], every: 1.05, right: 0.55, wide: 52, wrong: 32, mouse: 6.5, mice: 170, jump: 620 };        // right: how often the next one on the order comes; wide, wrong: how close a right and a wrong one have to be to land on the head
  const ORDER = ["bun", "meat", "cheese", "salad", "top"], EXTRA = ["fish", "sock"];
  add({
    id: "burger", name: "햄버거 받기", tip: "주문서 순서대로 머리로 받아요!", does: { jump: "점프", right: "오른쪽", left: "왼쪽", action: "털어 내기" }, fast: 42, limit: 100, oops: "퉤퉤",
    make(g) {
      let made = 0, next = 0.2, mouse = null, mice = 5, dry = 0; const list = [...ORDER, ...ORDER], food = [];
      g.players.forEach((p) => Object.assign(p, { x: 200 + p.i * 90, stuck: null, stun: 0 }));
      return {
        cmd(p, id) { if (id === "jump" && !p.stun) g.leap(p, N.jump); if (id === "action" && p.stuck) { g.fx("crack", p, { x: p.x, y: p.y - 40 }); p.stuck = null; } else if (id === "action") g.fx("shot", p); },
        step(dt) {
          next -= dt; if (next <= 0) { next = N.every * g.any(0.8, 1.2); dry++; const good = g.rnd() < N.right || dry > 2; if (good) dry = 0; const last = food.length ? food[food.length - 1].x : 300; let x = g.any(60, 510); if (Math.abs(x - last) < 90) x = x < 285 ? x + 170 : x - 170; food.push({ kind: good ? list[made] : g.pick([...ORDER, ...EXTRA].filter((k) => k !== list[made])), x, y: -50, v: g.any(...N.fall), a: g.any(-0.3, 0.3) }); }
          mice -= dt; if (mice <= 0) { mice = N.mouse * g.any(0.8, 1.2); const way = g.pick([-1, 1]); mouse = { x: way > 0 ? -60 : W + 60, way }; g.fx("alarm"); }
          for (const p of g.players) { p.stun = Math.max(0, p.stun - dt); g.hop(p, dt); p.vx += ((p.walk && !p.stun ? p.walk * g.mix(...N.walk, p.loud) : 0) - p.vx) * Math.min(1, dt * 9); p.x = g.clamp(p.x + p.vx * dt, 30, 540); }
          if (mouse) { mouse.x += mouse.way * N.mice * dt; for (const p of g.players) if (!mouse.hit && Math.abs(p.x - mouse.x) < 36 && p.y > GY - R - 24) { mouse.hit = true; p.stun = 0.7; g.leap(p, 300); g.oops(p, p.x, p.y - 30, "앗!"); } if (mouse.x < -90 || mouse.x > W + 90) mouse = null; }
          for (const f of food) { f.y += f.v * dt; if (f.y > GY - 8) { f.gone = true; g.fx("puff", null, { x: f.x, y: GY - 6, n: 3 }); continue; }
            for (const p of g.players) if (!f.gone && !p.stuck && Math.abs(f.x - p.x) < (f.kind === list[made] ? N.wide : N.wrong) && f.y > p.y - R - 18 && f.y < p.y) { f.gone = true;
              if (f.kind === list[made]) { made++; g.star(p, f.x, f.y); g.fx("pop", p, { x: f.x, y: f.y }); if (made === 5) g.say(p, 600, 130, "하나 완성!"); if (made >= list.length) return g.finish(); } else { p.stuck = f.kind; g.oops(p, p.x, p.y - 30); } } }
          for (let i = food.length - 1; i >= 0; i--) if (food[i].gone) food.splice(i, 1);
        },
        pilot(p, lag) {
          if (p.stuck) return { action: 0.6 }; if (mouse && !mouse.hit && p.ground) { const t = (p.x - mouse.x) * mouse.way / N.mice; if (t > 0 && t < lag + 0.35) return { jump: 0.6 }; }
          let best = null; for (const f of food) { if (f.kind !== list[made]) continue; const t = (p.y - R - f.y) / f.v; if (t > Math.max(0, Math.abs(f.x - p.x) - 30) / 260 + lag * 0.5 && (!best || f.y > best.y)) best = f; }
          if (!best) { const f = food.find((q) => q.y > 220 && q.y < p.y && Math.abs(q.x - p.x) < 60); return f ? { steer: f.x > p.x && p.x > 90 || p.x > 480 ? -1 : 1, loud: 0.6 } : {}; }
          const d = best.x - p.x - p.vx * 0.15; return { steer: Math.abs(d) > (p.walk ? 12 : 30) ? Math.sign(d) : 0, loud: Math.abs(d) > 120 ? 0.9 : 0.4 };
        },
        under(A, t) { const { C, v } = A; A.fill("#ffe3c2"); for (let x = Math.floor(v.x / 90) * 90; x < v.x + v.w; x += 90) A.cx.fillStyle = "#ffd7ab", A.cx.fillRect(x, v.y, 45, v.h); A.band(GY, v.y + v.h + 9, "#e9e4da", 4); for (let x = Math.floor(v.x / 70) * 70; x < v.x + v.w; x += 70) A.line([[x, GY + 4], [x - 40, v.y + v.h]], "#d3ccbe", 3); },
        over(A, t) {
          const { C } = A; A.box(566, 60, 150, 330, 12, C.paper, 4); A.text("주문서", 641, 84, 24);
          const now = made % 5, done = Math.floor(made / 5); ORDER.forEach((k, i) => { const y = 340 - i * 52, on = i === now && made < list.length; if (on) A.box(574, y - 25, 134, 50, 10, C.sun, 3); A.faint(i > now ? 0.45 : 1, () => bit(A, k, 641, y, 0.72)); if (i < now) A.text("✓", 700, y, 26, C.leaf, C.ink); }); A.text(`${done + (made < list.length ? 1 : 0)} / 2`, 641, 414, 24, C.paper, C.ink);
          for (const f of food) { if (f.kind === list[made]) A.disc(f.x, f.y, 44, null, 4, C.sun); bit(A, f.kind, f.x, f.y, 1, f.a); }
          if (mouse) A.at(mouse.x, GY - 13, 0, mouse.way, () => { A.line([[-20, 0], [-44, -10 + Math.sin(t * 20) * 5]], C.ink, 4); A.oval(0, 0, 24, 14, C.stone, 4); A.disc(12, -13, 8, C.pink, 3); A.disc(17, -2, 2.5, C.ink, 0); A.disc(25, 2, 3.5, C.pink, 2); }, 1);
          for (const p of g.players) { A.blob(p, p.x, p.y, 1.05, p.stun ? Math.sin(t * 30) * 0.2 : 0, t); const top = p.y - R - (p.mouth === "smile" && p.ground ? 12 : 28); if (p.stuck) bit(A, p.stuck, p.x, top - 4, 1, Math.sin(t * 9) * 0.1); else A.oval(p.x, top, 34, 6, C.white, 3); }        // top: a friend who shouts or jumps is taller, and what sits on the head must not hide the eyes
        },
      };
      function bit(A, k, x, y, s, a = 0) { const { C } = A; A.at(x, y, a, s, () => {
        if (k === "bun") A.box(-36, -10, 72, 20, 9, "#f0b05e", 4); else if (k === "top") { A.cx.beginPath(); A.cx.moveTo(-36, 12); A.cx.bezierCurveTo(-38, -30, 38, -30, 36, 12); A.cx.closePath(); A.cx.fillStyle = "#f0b05e"; A.cx.fill(); A.cx.lineWidth = 4; A.cx.strokeStyle = C.ink; A.cx.stroke(); for (const [q, w] of [[-14, -6], [0, -12], [14, -5]]) A.oval(q, w, 3.4, 2, C.paper, 0); }
        else if (k === "meat") A.box(-37, -10, 74, 20, 10, "#8a4b2f", 4); else if (k === "cheese") A.poly([[-38, -7], [38, -7], [26, 4], [10, 2], [2, 14], [-8, 2], [-26, 4]], C.sun, 4); else if (k === "salad") A.poly([[-40, -4], [-26, -11], [-12, -5], [2, -12], [16, -5], [30, -11], [40, -3], [30, 8], [16, 4], [2, 10], [-12, 4], [-28, 9]], C.leaf, 4);
        else if (k === "fish") { A.poly([[-18, 0], [-38, -12], [-38, 12]], C.water, 3); A.oval(4, 0, 26, 13, C.water, 4); A.text("×", 16, -2, 14); A.line([[0, -8], [0, 8]], C.ink, 2); } else { A.poly([[-10, -24], [10, -24], [10, 4], [28, 10], [26, 22], [-10, 20]], C.white, 4); A.line([[-10, -14], [10, -14]], C.tomato, 5); A.line([[-10, -5], [10, -5]], C.tomato, 5); } }); }
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
