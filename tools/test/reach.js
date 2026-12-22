// How far and how high the blob gets with the numbers in config.js now: for placing gaps, steps and stars.   node tools/test/reach.js
const S = require("../../stage.js"), { CONFIG } = require("../../config.js");
const flat = { ...S.LEVELS[0], ground: [[-600, 1e6]], blocks: [], crates: [], stars: [], goal: 1e6 };
const row = (name, walk, jump) => {
  const s = S.createStage(flat, 1), p = s.players[0], go = (n) => { for (let i = 0; i < n; i++) s.step(1 / 60); };
  go(30); s.command(0, "right", walk); go(120); s.release(0);
  const x = p.x, y = p.y; let t = 0, top = 0; s.command(0, "jump", jump);
  do { s.step(1 / 60); t += 1 / 60; top = Math.max(top, y - p.y); } while (!p.ground);
  console.log(`${name}: 멀리 ${Math.round(p.x - x)}, 높이 ${Math.round(top)}, 공중 ${t.toFixed(2)}초`);
};
row("작게 걷다 작게 점프 ", 0, 0); row("보통 걷다 보통 점프 ", 0.45, 0.45); row("크게 걷다 크게 점프 ", 1, 1);
console.log(`1초에 걷는 거리: ${CONFIG.walk_slow.value}(작게) ~ ${CONFIG.walk_fast.value}(크게)`);
