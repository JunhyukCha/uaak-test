// 카드 짝 맞추기: ten cards, five pairs. Each shout moves your frame one card, 점프 changes the row, 액션 turns the card. Everybody plays on the same table, so a friend can turn the second one.
(function (root) {
  "use strict";
  const { add, W } = root.Mini || require("../mini.js");
  const N = { cols: 5, each: 2, show: 1.1, peek: 1.6, x: 128, y: [186, 336], w: 104, h: 134 };        // each: stars for a pair; show: seconds a wrong pair stays open; peek: seconds all of them are open at the start
  add({
    id: "memory", name: "카드 짝 맞추기", tip: "처음에 잠깐 보여 줘요. 잘 외워 두세요!", does: { jump: "윗줄·아랫줄 바꾸기", right: "오른쪽 한 칸", left: "왼쪽 한 칸", action: "뒤집기" }, fast: 40, limit: 110, oops: "깜빡",
    make(g) {
      const cards = g.shuffle([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]).map((k, i) => ({ k, i, open: 0, done: 0, seen: 0, turn: 0 }));
      let up = [], wait = 0, peek = N.peek;
      const xOf = (c) => W / 2 + (c - 2) * N.x; g.players.forEach((p) => { p.x = W / 2 + (p.i - (g.count - 1) / 2) * 90; p.y = 494; p.c = (2 + p.i) % N.cols; p.r = p.i % 2 ? 0 : 1; });
      return {
        cmd(p, id) {
          if (peek > 0) return; if (id === "jump") { p.r = 1 - p.r; g.fx("tick", p, { f: 560 }); p.squash = -0.4; }
          if (id === "action") { const c = cards[p.r * N.cols + p.c]; if (wait > 0 || c.open || c.done) return; c.open = 1; up.push(c); g.fx("puff", p, { x: xOf(p.c), y: N.y[p.r], n: 4, color: "#fff" }); g.fx("tick", p, { f: 440 + c.k * 90 });
            if (up.length === 2) { const [a, b] = up; if (a.k === b.k) { a.done = b.done = 0.01; up = []; g.star(p, xOf(b.i % N.cols), N.y[Math.floor(b.i / N.cols)], N.each); g.say(p, xOf(b.i % N.cols), N.y[Math.floor(b.i / N.cols)] - 90, "짝!"); if (cards.every((q) => q.done)) g.finish(); } else { wait = N.show; if (cards.some((q) => q !== a && q.k === a.k && q.seen)) g.oops(p, xOf(b.i % N.cols), N.y[Math.floor(b.i / N.cols)] - 80, "깜빡!"); } }
            c.seen = 1; }
        },
        step(dt) {
          if (peek > 0) { peek = Math.max(0, peek - dt); for (const p of g.players) p.tap = 0; } else for (const p of g.players) { const s = g.tap(p, dt); if (s) { p.c = (p.c + s + N.cols) % N.cols; g.fx("tick", p, { f: 620 }); } }
          if (wait > 0) { wait -= dt; if (wait <= 0) { wait = 0; for (const c of up) c.open = 0; up = []; } } for (const c of cards) { const want = c.open || c.done || peek > 0 ? 1 : 0; c.turn += g.clamp(want - c.turn, -dt * 6, dt * 6); if (c.done) c.done += dt; }
        },
        pilot(p) {
          if (peek > 0 || wait > 0) return {}; const shut = cards.filter((c) => !c.open && !c.done), a = up[0]; let to = null;
          if (a) to = shut.find((c) => c.k === a.k && c.seen) || shut.find((c) => !c.seen) || shut[0]; else { to = shut.find((c) => c.seen && shut.some((q) => q !== c && q.k === c.k && q.seen)) || shut.find((c) => !c.seen) || shut[0]; } if (!to) return {};
          let d = to.i % N.cols - p.c; if (Math.abs(d) > 2) d -= Math.sign(d) * N.cols; if (d) return { steer: Math.sign(d) }; if (Math.floor(to.i / N.cols) !== p.r) return { jump: 0.6 }; return { action: 0.6 };
        },
        under(A) { const { v } = A; A.fill("#2fa79b"); for (let i = 0; i < 12; i++) A.disc(W / 2, 300, 60 + i * 60, null, 8, "#34b3a6"); A.box(v.x + 20, 100, v.w - 40, 322, 40, null, 6, "#5cc9bd"); },
        over(A, t) {
          const { C } = A, face = (k) => { if (k === 0) A.star(0, 0, 1.5); if (k === 1) { for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 - 1.57; A.disc(Math.cos(a) * 17, Math.sin(a) * 17, 13, C.pink, 3.5); } A.disc(0, 0, 11, C.sun, 3.5); } if (k === 2) { A.oval(4, 0, 27, 17, "#4f9dff", 4); A.poly([[-18, 0], [-36, -15], [-36, 15]], "#4f9dff", 4); A.disc(16, -4, 3.5, C.ink, 0); } if (k === 3) { A.at(0, 4, 0, 1, () => { A.oval(0, 6, 25, 22, C.tomato, 4); A.line([[0, -14], [4, -30]], C.ink, 5); A.oval(14, -24, 11, 6, C.leaf, 3); }); } if (k === 4) { A.poly([[-24, -6], [0, -34], [24, -6]], "#b48cff", 4); A.box(-19, -7, 38, 34, 5, C.paper, 4); A.box(-6, 6, 13, 21, 3, C.wood, 3); } };
          for (const c of cards) { const x = xOf(c.i % N.cols), y = N.y[Math.floor(c.i / N.cols)], w = Math.abs(Math.cos(c.turn * Math.PI)), open = c.turn > 0.5, hop = c.done ? Math.sin(Math.min(1, c.done * 3) * Math.PI) * 18 : 0; A.cx.save(); A.cx.translate(x, y - hop); A.cx.scale(Math.max(0.05, w), 1); A.box(-N.w / 2, -N.h / 2, N.w, N.h, 16, open ? (c.done ? "#fff0b3" : C.paper) : C.tomato, 5); if (open) face(c.k); else { A.box(-N.w / 2 + 11, -N.h / 2 + 11, N.w - 22, N.h - 22, 10, null, 4, C.pink); A.text("?", 0, 2, 52, C.paper); } A.cx.restore(); }
          if (peek <= 0) for (const p of g.players) { const x = xOf(p.c), y = N.y[p.r] + Math.sin(t * 6 + p.i) * 2, d = 9 + g.players.filter((q) => q.i < p.i && q.c === p.c && q.r === p.r).length * 7, hue = g.count > 1 ? C.team[p.i] : C.sun; A.box(x - N.w / 2 - d, y - N.h / 2 - d, N.w + d * 2, N.h + d * 2, 13 + d, null, 11); A.box(x - N.w / 2 - d, y - N.h / 2 - d, N.w + d * 2, N.h + d * 2, 13 + d, null, 6, hue); } else if (g.go) A.text("외우세요!", W / 2, 262, 40, C.sun, C.ink);
          for (const p of g.players) A.blob(p, p.x, p.y, 0.9, 0, t); A.count(`짝 ${cards.filter((c) => c.done).length / 2} / 5`);
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
