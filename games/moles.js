// 두더지 잡기: two rows of holes. Each shout of 오른쪽/왼쪽 moves the mallet one hole, 점프 changes the row, 액션 strikes. A mole with a helmet needs a loud one, or two; the skunk is better left alone.
(function (root) {
  "use strict";
  const { add, W } = root.Mini || require("../mini.js");
  const N = { cols: 5, need: 20, each: 2, up: [3, 2.1], every: [1.15, 0.8], most: 4, loud: 0.62, skunk: 0.2, helmet: 0.25, swing: 0.28, rows: [262, 408] };       // up: seconds a mole stays, at the start and at the end; each: a star for every two
  add({
    id: "moles", name: "두더지 잡기", tip: "헬멧 쓴 두더지는 크게 한 번! 스컹크는 때리면 안 돼요!", does: { jump: "앞줄·뒷줄 바꾸기", right: "오른쪽 한 칸", left: "왼쪽 한 칸", action: "내려치기" }, fast: 42, limit: 90, oops: "으악",
    make(g) {
      const xOf = (c) => W / 2 + (c - (N.cols - 1) / 2) * 128, holes = []; for (let r = 0; r < 2; r++) for (let c = 0; c < N.cols; c++) holes.push({ r, c, kind: "", t: 0, all: 0, hit: 0 });
      let next = 0.2, whacked = 0; g.players.forEach((p) => Object.assign(p, { c: Math.min(N.cols - 1, 2 + (p.i ? (p.i % 2 ? 1 : -1) * Math.ceil(p.i / 2) : 0)), r: p.i > 1 ? 0 : 1, swing: 0, stink: 0, n: 0, x: W / 2, y: N.rows[1] - 100 }));
      const pace = () => Math.min(1, whacked / N.need);
      return {
        cmd(p, id, loud) {
          if (p.stink) return; if (id === "jump") { p.r = 1 - p.r; p.squash = -0.4; g.fx("tick", p, { f: 520 }); }
          if (id === "action" && !p.swing) { p.swing = N.swing; const h = holes[p.r * N.cols + p.c], x = xOf(p.c), y = N.rows[p.r]; g.fx("shot", p); if (!h.kind || h.hit) return;
            if (h.kind === "skunk") { h.hit = 0.01; p.stink = 1.4; g.oops(p, x, y - 60, "냄새!"); for (let i = 0; i < 3; i++) g.fx("puff", p, { x: x + (i - 1) * 30, y: y - 50, n: 5, color: "#b6d86a" }); return; }
            if (h.kind === "helmet" && loud < N.loud) { h.kind = "mole"; h.t = Math.max(h.t, 1.8); g.fx("tick", p, { f: 900 }); g.fx("crack", p, { x, y: y - 70 }); g.say(p, x, y - 90, "한 번 더!"); return; }
            h.hit = 0.01; whacked++; p.n++; g.fx("boom", p, { x, y: y - 30, color: C0 }); if (p.n % N.each === 0) g.star(p, x, y - 50); else g.fx("pop", p, { x, y: y - 40, color: "#fff" }); if (whacked >= N.need) g.finish(); }
        },
        step(dt) {
          for (const p of g.players) { p.swing = Math.max(0, p.swing - dt); p.stink = Math.max(0, p.stink - dt); const s = g.tap(p, dt); if (s && !p.stink) { p.c = (p.c + s + N.cols) % N.cols; g.fx("tick", p, { f: 620 }); } const x = xOf(p.c) + 34, y = N.rows[p.r] - 104, k = Math.min(1, dt * 16); p.x += (x - p.x) * k; p.y += (y - p.y) * k; }
          for (const h of holes) if (h.kind) { if (h.hit) { h.hit += dt; if (h.hit > 0.5) h.kind = ""; } else { h.t -= dt; if (h.t <= 0) h.kind = ""; } }
          next -= dt; const up = holes.filter((h) => h.kind).length; if (next <= 0 && up < N.most) { next = g.mix(...N.every, pace()) / Math.sqrt(g.count); const h = g.pick(holes.filter((q) => !q.kind)), u = g.rnd(); Object.assign(h, { kind: u < N.skunk ? "skunk" : u < N.skunk + N.helmet ? "helmet" : "mole", hit: 0 }); h.t = h.all = g.mix(...N.up, pace()); }
        },
        pilot(p, lag) {
          if (p.stink) return {}; let best = null, least = 1e9; for (const h of holes) { if (!h.kind || h.kind === "skunk" || h.hit) continue; let d = h.c - p.c; if (Math.abs(d) > N.cols / 2) d -= Math.sign(d) * N.cols; const cost = Math.abs(d) + (h.r === p.r ? 0 : 1); if (h.t > lag + cost * 0.5 && cost < least) { least = cost; best = { h, d }; } } if (!best) return {};
          if (best.d) return { steer: Math.sign(best.d) }; if (best.h.r !== p.r) return { jump: 0.6 }; return p.swing ? {} : { action: best.h.kind === "helmet" ? 0.95 : 0.6 };
        },
        under(A, t) { const { C, v } = A; A.sky(C.sky, t, 4); A.hills(180); A.band(176, v.y + v.h + 9, "#7fd67f", 4); A.band(330, v.y + v.h + 9, "#74cc75"); for (let i = 0; i < 26; i++) A.arc((i * 83) % W, 200 + (i * 57) % 300, 6, 3.5, 5.9, "#5fb868", 4); },
        over(A, t) {
          const { C } = A;
          for (const h of holes) { const x = xOf(h.c), y = N.rows[h.r]; A.oval(x, y, 50, 18, "#6b4a2b", 4);
            if (h.kind) { const k = h.hit ? Math.max(0, 1 - h.hit * 2) : Math.min(1, (h.all - h.t) * 7, h.t * 7), cx = A.cx; cx.save(); cx.beginPath(); cx.rect(x - 70, y - 160, 140, 162); cx.ellipse(x, y, 48, 16, 0, 0, Math.PI); cx.clip();
              A.at(x + (h.hit ? Math.sin(t * 60) * 3 : 0), y + 8 + (1 - k) * 84, 0, 1, () => { const sk = h.kind === "skunk", col = sk ? "#3d3a5c" : "#a9774a"; if (sk) { A.at(26, -36, Math.sin(t * 5) * 0.15 + 0.3, 1, () => { A.oval(0, -22, 15, 32, col, 4); A.oval(0, -24, 5, 24, C.white, 0); }); } A.box(-32, -72, 64, 100, 32, col, 4); if (sk) A.box(-6, -70, 12, 26, 6, C.white, 0); A.eyes(0, -44, 0.95, 0, h.hit ? 0.15 : 1, 12); A.oval(0, -28, 9, 7, sk ? C.ink : C.pink, 3); if (!sk) A.box(-6, -20, 12, 9, 2, C.white, 2.5); for (const s of [-1, 1]) A.oval(s * 28, -6, 9, 7, col, 3); if (h.kind === "helmet") { A.arc(0, -56, 31, Math.PI, 0, C.ink, 4); cx.beginPath(); cx.arc(0, -56, 31, Math.PI, 0); cx.closePath(); cx.fillStyle = C.sun; cx.fill(); cx.lineWidth = 4; cx.strokeStyle = C.ink; cx.stroke(); A.box(-38, -60, 76, 9, 4, C.sun, 3); } if (h.hit) A.text("★", 0, -88, 24, C.sun, C.ink); }); cx.restore(); }
            A.cx.beginPath(); A.cx.ellipse(x, y, 50, 18, 0, 0.1, Math.PI - 0.1); A.cx.lineWidth = 9; A.cx.strokeStyle = "#8a6238"; A.cx.stroke(); }
          for (const p of g.players) { const x = xOf(p.c), y = N.rows[p.r]; A.oval(x, y, 60, 25, null, 5, 0, C.team[p.i]); const k = p.swing / N.swing, down = p.swing ? Math.sin((1 - k) * Math.PI) : 0; A.at(p.x + 8, p.y + 20 + down * 34, -0.5 - down * 1.25, 1, () => { A.box(-5, -10, 11, 62, 5, C.wood, 4); A.box(-34, -40, 68, 38, 10, C.team[p.i], 4); A.line([[-20, -40], [-20, -3]], C.ink, 3); A.line([[20, -40], [20, -3]], C.ink, 3); }); A.blob(p, p.x + 30, p.y + 38, 0.72, p.stink ? Math.sin(t * 20) * 0.2 : 0, t); }
          A.count(`${Math.min(whacked, N.need)} / ${N.need}`);
        },
      };
    },
  });
  const C0 = "#ffd23f";
})(typeof window !== "undefined" ? window : globalThis);
