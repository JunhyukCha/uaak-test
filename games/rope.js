// 단체 줄넘기: the rope comes round and gets faster. 점프 over it, 액션 to duck under a bird, a step to the side for a falling star.
(function (root) {
  "use strict";
  const { add, W, GY, R } = root.Mini || require("../mini.js");
  const N = { turns: 22, slow: 2.1, fast: 1.3, jump: 690, clear: 16, from: 190, to: 530, walk: 190, bird: 5.4, duck: 0.9, each: 3 };       // seconds for one turn at the start and at the end; a star for every `each` jumps
  add({
    id: "rope", name: "단체 줄넘기", tip: "줄이 발밑에 오기 조금 전에 외쳐요!", does: { jump: "점프", right: "오른쪽", left: "왼쪽", action: "숙이기" }, fast: 44, limit: 90, clear: true, oops: "걸림",
    make(g) {
      let a = Math.PI * 0.75, turn = 0, stop = 0, bird = null, next = 6, drops = 0; const stars = [];       // a: where the rope is; it is under the feet at every whole turn (2 pi)
      g.players.forEach((p, k) => Object.assign(p, { x: W / 2 + (k - (g.count - 1) / 2) * 76, duck: 0, ok: 0 }));
      const period = () => g.mix(N.slow, N.fast, Math.min(1, turn / N.turns)), toBottom = () => (2 * Math.PI - a) / (2 * Math.PI) * period();
      return {
        cmd(p, id) { if (id === "jump" && !p.duck) g.leap(p, N.jump); if (id === "action" && p.ground) { p.duck = N.duck; g.fx("shot", p); } },
        step(dt) {
          for (const p of g.players) { p.duck = Math.max(0, p.duck - dt); g.hop(p, dt); if (p.walk && !p.duck) p.x = g.clamp(p.x + p.walk * N.walk * dt, N.from, N.to); }
          for (const s of stars) { s.y += 95 * dt; if (!s.gone) for (const p of g.players) if (!s.gone && Math.hypot(p.x - s.x, p.y - s.y) < 48) { s.gone = true; g.star(p, s.x, s.y); } if (s.y > GY) s.gone = true; }
          if (bird) { const was = bird.x; bird.x += bird.way * 330 * dt; for (const p of g.players) if ((was - p.x) * (bird.x - p.x) <= 0 && !p.duck) g.oops(p, p.x, p.y - 30, "꽥!"); if (Math.abs(bird.x - W / 2) > 700) bird = null; }
          if (stop > 0) { stop = Math.max(0, stop - dt); if (!stop) a = Math.PI * 0.9; return; }
          a += dt * 2 * Math.PI / period(); next -= dt;
          if (a >= 2 * Math.PI) {
            a -= 2 * Math.PI; turn++; g.fx("tick", null, { f: 330 + (turn % 4) * 40 }); let caught = false;
            for (const p of g.players) { if (p.y > GY - R - N.clear) { caught = true; p.ok -= p.ok % N.each; g.oops(p, p.x, p.y - 20); } else { p.ok++; if (p.ok % N.each === 0) g.star(p, p.x, p.y - 30); } }
            if (caught) stop = 1; if (turn >= N.turns) return g.finish();
            if (turn % 6 === 3 && drops < 3) { drops++; stars.push({ x: g.pick([220, 290, 440, 510]), y: 60 }); }
            if (next <= 0 && !bird) { next = N.bird; const way = g.pick([-1, 1]); bird = { x: W / 2 - way * (110 + 330 * period() * 1.5), way }; g.fx("quack"); }       // it flies by when the rope is over the heads
          }
        },
        pilot(p, lag) {
          if (bird && !p.duck) { const t = (p.x - bird.x) * bird.way / 330; if (t > 0 && t < lag + 0.35 && p.ground) return { action: 0.6 }; }
          const T = toBottom(); if (!stop && p.ground && !p.duck && T < lag + 0.42 && T > lag) return { jump: 0.6 };
          const s = stars.find((q) => !q.gone && q.y > 150); if (s && Math.abs(s.x - p.x) > 16) return { steer: Math.sign(s.x - p.x) }; return {};
        },
        under(A, t) { const { C } = A; A.sky("#ffe9a8", t, 4); A.hills(GY, ["#a6dd8a", "#93cf78"]); A.ground(GY, "#e8c27a", "#c99a55"); if (a > Math.PI * 0.5 && a < Math.PI * 1.5) rope(A, C); },
        over(A, t) {
          const { C } = A;
          for (const [x, way] of [[96, 1], [W - 96, -1]]) A.at(x, GY, 0, way, () => { A.box(-26, -150, 52, 150, 24, "#7fd6a0", 4); A.eyes(6, -112, 1, 1); A.arc(8, -88, 10, 0, 3.1, C.ink, 4); for (const y of [-130, -60, -34]) A.line([[-20, y], [-12, y + 6]], C.ink, 3); A.line([[22, -78], [44, -80 - Math.cos(a) * 26]], C.ink, 13); A.line([[22, -78], [44, -80 - Math.cos(a) * 26]], "#7fd6a0", 6); }, 1);
          for (const p of g.players) { const k = p.duck ? 0.55 : 1; A.at(p.x, p.y + R, 0, p.duck ? 1.2 : 1, () => A.blob(p, 0, -R, 1, 0, t), k); if (!p.ground) A.oval(p.x, GY + 6, 22, 6, "rgba(30,27,46,.25)", 0); }
          for (const s of stars) if (!s.gone) A.star(s.x, s.y, 1.1);
          if (bird) A.at(bird.x, GY - 50, 0, bird.way, () => { A.oval(0, 0, 26, 18, C.white, 4); A.disc(20, -12, 13, C.white, 4); A.poly([[30, -16], [48, -10], [30, -5]], C.beak, 3); A.disc(23, -14, 3, C.ink, 0); A.at(-4, -4, Math.sin(t * 30) * 0.7, 1, () => A.poly([[8, -4], [-26, -20], [-18, 8]], "#e9e4da", 3)); }, 1);
          if (a <= Math.PI * 0.5 || a >= Math.PI * 1.5) rope(A, C);
          if (!stop && g.go && toBottom() < 0.75 && toBottom() > 0.25) A.text(A.word("jump") + "!", W / 2, 190, 48, C.sun, C.ink);
          A.count(`${turn} / ${N.turns}`, C.paper);
        },
      };
      function rope(A, C) { const low = Math.cos(a), pts = []; for (let i = 0; i <= 16; i++) { const u = i / 16, k = Math.sin(u * Math.PI), y0 = GY - 80 - Math.cos(a) * 26 * -1; pts.push([140 + u * (W - 280), y0 + k * (low * 150 - 62) - (stop ? k * 30 : 0)]); } A.rope(pts, C.tomato, 6); }
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
