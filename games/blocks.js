// 블록 채우기: the falling blocks everybody knows. Each shout moves one column or turns the block a quarter, 액션 drops it. The rows at the bottom already have a hole each. Players take turns, a block each.
(function (root) {
  "use strict";
  const { add, W } = root.Mini || require("../mini.js");
  const N = { cols: 8, rows: 12, cell: 36, top: 62, fall: 0.85, soon: 0.5, need: 10, full: 6, gap: 3 };       // fall: seconds per row; soon: seconds a new block waits before it starts to fall; need: rows to clear, a star each; full: rows that are there at the start, with a hole of `gap` in each
  const SHAPES = [[[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]], [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 0], [1, 0], [2, 0], [0, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]]];
  const HUES = ["#6fcdf0", "#ffd23f", "#b48cff", "#ff8a3c", "#4f9dff", "#6fd08c", "#ff5a5f"], GRAY = "#b9b3c9";
  const turn = (cells) => { const h = Math.max(...cells.map((c) => c[1])); return cells.map(([x, y]) => [h - y, x]); };
  add({
    id: "blocks", name: "블록 채우기", tip: "빈칸에 맞게 돌려서 떨어뜨려요. 열 줄을 지우면 끝!", does: { jump: "돌리기", right: "오른쪽 한 칸", left: "왼쪽 한 칸", action: "쿵! 떨어뜨리기" }, fast: 70, limit: 130, oops: "넘침",
    make(g) {
      const grid = Array.from({ length: N.rows }, () => Array(N.cols).fill("")), x0 = W / 2 - N.cols * N.cell / 2, bag = []; let lines = 0, now = null, turnOf = 0, flash = [];
      const draw = () => { if (!bag.length) bag.push(...g.shuffle([0, 1, 2, 3, 4, 5, 6])); return bag.pop(); };
      { let hole = Math.floor(g.rnd() * (N.cols - N.gap + 1)); for (let r = N.rows - N.full; r < N.rows; r++) { if (g.rnd() < 0.45) hole = g.clamp(hole + g.pick([-2, 2]), 0, N.cols - N.gap); for (let c = 0; c < N.cols; c++) if (c < hole || c >= hole + N.gap) grid[r][c] = GRAY; } }
      const fit = (cells, x, y) => cells.every(([a, b]) => x + a >= 0 && x + a < N.cols && y + b < N.rows && (y + b < 0 || !grid[y + b][x + a]));
      let after = draw(); const fresh = () => { const k = after; after = draw(); const cells = SHAPES[k], w = Math.max(...cells.map((c) => c[0])) + 1; now = { cells, k, x: Math.floor((N.cols - w) / 2), y: 0, t: -N.soon, by: g.players[turnOf++ % g.count] }; plan = null; if (!fit(cells, now.x, 0)) { g.oops(now.by, W / 2, 120, "넘쳤다!"); g.fx("boom", now.by, { x: W / 2, y: 140 }); for (let r = 0; r < 5; r++) grid[r].fill(""); } };
      let plan = null; const deep = (cells, x, y) => { while (fit(cells, x, y + 1)) y++; return y; };
      // the best place for the block that is falling: for the pilot and for nothing else
      const think = () => { let best = null; let cells = now.cells; for (let r = 0; r < 4; r++, cells = turn(cells)) for (let x = -1; x < N.cols; x++) { if (!fit(cells, x, now.y)) continue; const y = deep(cells, x, now.y), on = new Set(cells.map(([a, b]) => (y + b) * 100 + x + a)), full = (i, c) => grid[i][c] || on.has(i * 100 + c); let score = 0, tops = []; for (let i = 0; i < N.rows; i++) { let n = 0; for (let c = 0; c < N.cols; c++) if (full(i, c)) n++; if (n === N.cols) score += 14; } for (let c = 0; c < N.cols; c++) { let i = 0; while (i < N.rows && !full(i, c)) i++; tops.push(i); for (let j = i; j < N.rows; j++) if (!full(j, c)) score -= 5; } for (let c = 1; c < N.cols; c++) score -= Math.abs(tops[c] - tops[c - 1]) * 0.6; score += y * 0.8 - r * 0.1; if (!best || score > best.score) best = { score, r, x }; } return best; };
      const land = () => {
        for (const [a, b] of now.cells) if (now.y + b >= 0) grid[now.y + b][now.x + a] = HUES[now.k]; g.fx("tick", now.by, { f: 180 }); const p = now.by, full = []; for (let r = 0; r < N.rows; r++) if (grid[r].every(Boolean)) full.push(r);
        if (full.length) { for (const r of full) { grid.splice(r, 1); grid.unshift(Array(N.cols).fill("")); lines++; const y = N.top + r * N.cell + N.cell / 2; if (lines <= N.need) g.star(p, W / 2, y); flash.push({ y: N.top + r * N.cell, t: 0.35 }); } if (full.length > 1) g.say(p, W / 2, N.top + full[0] * N.cell - 24, `${full.length}줄!`); if (lines >= N.need) { now = null; return g.finish(); } }
        fresh();
      };
      fresh(); g.players.forEach((p) => { p.x = p.i % 2 ? x0 + N.cols * N.cell + 66 : x0 - 66; p.y = 400 - Math.floor(p.i / 2) * 90; });
      return {
        cmd(p, id) {
          if (!now || now.by !== p) return;
          if (id === "jump") { const cells = turn(now.cells); for (const d of [0, -1, 1, -2, 2]) if (fit(cells, now.x + d, now.y)) { now.cells = cells; now.x += d; g.fx("tick", p, { f: 660 }); p.squash = -0.4; break; } }
          if (id === "action") { now.y = deep(now.cells, now.x, now.y); g.fx("boom", p, { x: x0 + (now.x + 1) * N.cell, y: N.top + (now.y + 1) * N.cell, color: HUES[now.k] }); land(); }
        },
        step(dt) {
          for (const f of flash) f.t -= dt; flash = flash.filter((f) => f.t > 0); if (!now) return; const p = now.by, s = g.tap(p, dt); if (s) { if (fit(now.cells, now.x + s, now.y)) { now.x += s; g.fx("tick", p, { f: 520 }); } }
          for (const q of g.players) if (q !== p) q.tap = 0; now.t += dt; if (now.t >= N.fall) { now.t = 0; if (fit(now.cells, now.x, now.y + 1)) now.y++; else land(); }
        },
        pilot(p) { if (!now || now.by !== p) return {}; if (!plan || plan.k !== now || plan.cells !== now.cells) { const b = think(); if (!b) return { action: 0.6 }; plan = { ...b, k: now, cells: now.cells }; } if (plan.r) return { jump: 0.6 }; if (plan.x !== now.x && fit(now.cells, now.x + Math.sign(plan.x - now.x), now.y)) return { steer: Math.sign(plan.x - now.x) }; return { action: 0.6 }; },
        under(A, t) { const { C, v } = A; A.fill("#ffc4d6"); for (let i = 0; i < 14; i++) A.at(v.x + (i * 211 + t * 12) % (v.w + 80) - 40, v.y + (i * 97) % v.h, t * 0.2 + i, 1, () => A.box(-20, -20, 40, 40, 8, "#ffb3ca", 0)); A.box(x0 - 12, N.top - 12, N.cols * N.cell + 24, N.rows * N.cell + 24, 14, "#3d3a5c", 5); for (let c = 0; c < N.cols; c++) if (c % 2) { A.cx.fillStyle = "#464269"; A.cx.fillRect(x0 + c * N.cell, N.top, N.cell, N.rows * N.cell); } },
        over(A, t) {
          const { C } = A, cell = (x, y, color) => { A.box(x + 1, y + 1, N.cell - 2, N.cell - 2, 7, color, 3); A.box(x + 7, y + 6, N.cell - 20, 5, 2.5, "rgba(255,255,255,.55)", 0); };
          grid.forEach((row, r) => row.forEach((k, c) => { if (k) cell(x0 + c * N.cell, N.top + r * N.cell, k); }));
          if (now) { const y = deep(now.cells, now.x, now.y); for (const [a, b] of now.cells) A.box(x0 + (now.x + a) * N.cell + 3, N.top + (y + b) * N.cell + 3, N.cell - 6, N.cell - 6, 6, null, 3, HUES[now.k]); for (const [a, b] of now.cells) cell(x0 + (now.x + a) * N.cell, N.top + (now.y + b) * N.cell, HUES[now.k]); }
          for (const f of flash) A.faint(f.t * 2.6, () => A.box(x0, f.y, N.cols * N.cell, N.cell, 6, C.white, 0));
          for (const p of g.players) A.blob({ ...p, face: p.x < W / 2 ? 1 : -1 }, p.x, p.y + (now && now.by === p ? Math.abs(Math.sin(t * 6)) * -8 : 0), now && now.by === p ? 1.15 : 0.85, 0, t);
          const nx = x0 + N.cols * N.cell + 66; A.box(nx - 46, N.top + 6, 92, 92, 16, C.paper, 4); A.text("다음", nx, N.top + 26, 18, C.ink); const s = SHAPES[after], w = Math.max(...s.map((c) => c[0])) + 1, h = Math.max(...s.map((c) => c[1])) + 1; for (const [a, b] of s) A.box(nx + (a - w / 2) * 19, N.top + 64 + (b - h / 2) * 19, 18, 18, 4, HUES[after], 2.5);
          A.box(x0 - 112, N.top + 6, 92, 92, 16, C.paper, 4); A.text("지운 줄", x0 - 66, N.top + 26, 18, C.ink); A.text(`${Math.min(lines, N.need)}/${N.need}`, x0 - 66, N.top + 66, 34, C.tomato);
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
