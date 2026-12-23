// 달리기, seen from the side: ground, crates, stars, and any number of blobs. The other kind of stage is ride.js; both take the same four commands. It only takes commands ("player 0 jumps, loudness 0.8") and moves time on.
// No screen, no sound and no microphone in here: what happened is told through fx(name, player, data). Also runs in node (tools/test/).
(function (root) {
  "use strict";
  const { tune } = root.Config || require("./config.js");     // how it feels: jump heights, speeds, gravity
  const H = 540, GY = 440, R = 26;               // view height, ground level, blob radius
  const LEVELS = [{
    kind: "run", name: "달리기", tip: "달리고, 뛰고, 상자를 부수며 골까지!",
    does: { jump: "점프", right: "오른쪽", left: "왼쪽", action: "박치기" },       // what the four keys do here, as the player reads it
    fast: 30,                                     // seconds that still get all the points for being fast
    ground: [[-600, 900], [1020, 1780], [1980, 3500]],
    blocks: [[2380, 2600, 120]],                  // x0, x1, height: a step to jump onto
    crates: [1500, 1500, 1500],                   // one column of three
    signs: [[150, "{right}~ = 오른쪽"], [700, "{right}~~ 하다가 {jump}!"], [1360, "{action}! {action}! {action}!"], [1700, "{right}~ 길게, {jump} 크게!!"], [2230, "높다! 크~게 {jump}!!"]],
    // x, height above the ground (30: just walk, 150: jump, 215: only a loud jump); going back for one needs the left word
    stars: [[330, 30], [480, 150], [960, 130], [1180, 30], [1260, 215], [1640, 30], [1880, 150], [2060, 215], [2490, 150], [2850, 215]],
    goal: 3150,
    checkpoints: [60, 1060, 2020],
  }];
  const STAR_R = 20;
  const SEE = 1.1;                               // fits(): seconds ahead in which a gap or a crate already asks for its word
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  function createStage(level, count = 1, fx = () => {}) {
    const players = Array.from({ length: count }, (_, i) => ({ i, x: level.checkpoints[0] - i * 60, y: GY - R, vx: 0, vy: 0, face: 1, ground: true, coyote: 0, walk: 0, loud: 0, dash: 0, squash: 0,
      mouth: "smile", mouthT: 0, wob: 0, dead: 0, buffered: 0, check: 0, falls: 0, stars: 0, heard: 0, unknown: 0, goalT: 0 }));
    const crates = level.crates.map((x, i) => ({ x, y: GY - 64 * (i + 1), vy: 0, w: 64, h: 64, broken: false }));
    const stars = level.stars.map(([x, h]) => ({ x, y: GY - h, by: -1 }));     // by: who took it
    let t = 0;

    function solids() {
      const out = [];
      for (const [a, b] of level.ground) out.push({ x: a, y: GY, w: b - a, h: 400 });
      for (const [a, b, h] of level.blocks) out.push({ x: a, y: GY - h, w: b - a, h });
      for (const c of crates) if (!c.broken) out.push(c);
      return out;
    }
    function jump(p, loud) {
      const v = (h) => Math.sqrt(2 * tune.gravity * h), low = v(tune.jump_small);      // the speed that gets that high
      p.vy = -(low + (v(tune.jump_big) - low) * loud); p.vx *= 1.1; p.ground = false; p.coyote = 0; p.squash = -0.6; fx("jump", p, loud);
    }
    // what each sound does
    function command(i, id, loud) {
      const p = players[i]; p.heard++;
      if (id === "?") { p.unknown++; p.wob = 1; p.mouth = "wave"; p.mouthT = 0.5; fx("huh", p); return; }
      if (id === "jump") {
        p.mouth = "o"; p.mouthT = 0.35;
        if (p.ground || p.coyote > 0) jump(p, loud); else p.buffered = { loud, t: 0.15 };
      } else if (id === "right" || id === "left") {
        p.walk = id === "right" ? 1 : -1; p.face = p.walk; p.loud = loud; p.mouth = id === "right" ? "pucker" : "grin"; p.mouthT = 9;
      } else if (id === "action") {
        p.dash = 0.22; p.mouth = "teeth"; p.mouthT = 0.4; fx("butt", p);
        if (p.ground) p.vy = -260;
      }
    }
    const onset = (i) => { const p = players[i]; p.squash = 0.7; if (p.mouthT < 0.1) { p.mouth = "o"; p.mouthT = 0.15; } };   // a voice started, not known yet what it is
    const hold = (i, loud) => { const p = players[i]; if (p.walk) p.loud = p.loud * 0.8 + loud * 0.2; };
    const release = (i) => { const p = players[i]; if (p.walk) { p.walk = 0; p.mouthT = 0.2; } };

    function movePlayer(p, dt) {
      if (p.dead > 0) {
        p.dead -= dt;
        if (p.dead <= 0) Object.assign(p, { x: level.checkpoints[p.check], y: GY - R - 40, vx: 0, vy: 0, walk: 0, dash: 0 });
        return;
      }
      // walking follows the held sound; once it stops the blob keeps sliding a little, so "우~~~ 벧!" carries over a gap
      if (p.walk) { const target = p.walk * (tune.walk_slow + (tune.walk_fast - tune.walk_slow) * p.loud); p.vx += (target - p.vx) * Math.min(1, dt * tune.walk_grip); }
      else if (p.ground && p.dash <= 0) p.vx *= Math.pow(tune.slide, dt);
      else p.vx *= Math.pow(0.7, dt);
      if (p.dash > 0) { p.dash -= dt; p.vx = p.face * tune.butt_speed; }
      p.vy += tune.gravity * dt;
      const box = () => ({ x: p.x - R, y: p.y - R, w: 2 * R, h: 2 * R });
      const S = solids();
      p.x += p.vx * dt;
      for (const s of S) { const b = box(); if (!overlap(b, s)) continue;
        if (s.vy !== undefined && p.dash > 0) { s.broken = true; fx("crack", p, s); p.dash = 0; p.vx = -p.face * 160; p.vy = -300; p.squash = -0.5; continue; }   // one crate per 팍, and a bounce back
        const lift = b.y + b.h - s.y;                     // nearly over the edge: step up onto it instead of stopping
        if (s.vy === undefined && lift > 0 && lift < 22) { p.y = s.y - R; p.vy = Math.min(p.vy, 0); continue; }
        if (b.x + b.w - s.x < s.x + s.w - b.x) p.x = s.x - R; else p.x = s.x + s.w + R; p.vx = 0; }   // out the nearer side
      const wasGround = p.ground; p.ground = false;
      p.y += p.vy * dt;
      for (const s of S) { if (s.broken) continue; const b = box(); if (!overlap(b, s)) continue;
        if (p.vy > 0) { p.y = s.y - R; if (!wasGround && p.vy > 500) { p.squash = 0.8; fx("land", p); } p.vy = 0; p.ground = true; }
        else if (p.vy < 0) { p.y = s.y + s.h + R; p.vy = 0; } }
      p.coyote = p.ground ? 0.12 : Math.max(0, p.coyote - dt);
      if (p.buffered) { p.buffered.t -= dt; if (p.ground) { jump(p, p.buffered.loud); p.buffered = 0; } else if (p.buffered.t <= 0) p.buffered = 0; }
    }
    function moveCrates(dt) {     // crates fall onto whatever is below them
      const S = solids();
      for (const c of crates) { if (c.broken) continue; c.vy += tune.gravity * dt; c.y += c.vy * dt;
        for (const s of S) { if (s === c || s.broken) continue; if (overlap(c, s) && c.vy > 0) { c.y = s.y - c.h; c.vy = 0; } } }
    }
    function step(dt) {
      t += dt;
      for (const p of players) movePlayer(p, dt);
      moveCrates(dt);
      for (const p of players) {
        p.squash += (0 - p.squash) * Math.min(1, dt * 10); p.wob = Math.max(0, p.wob - dt * 1.6);
        if (p.mouthT > 0) { p.mouthT -= dt; if (p.mouthT <= 0) p.mouth = "smile"; }
        if (p.dead > 0) continue;
        for (const s of stars) if (s.by < 0 && Math.hypot(s.x - p.x, s.y - p.y) < R + STAR_R) { s.by = p.i; p.stars++; fx("star", p, s); }
        for (let i = level.checkpoints.length - 1; i >= 0; i--) if (p.x > level.checkpoints[i] - 20) { p.check = Math.max(p.check, i); break; }
        if (p.y > H + 160) { p.dead = tune.respawn; p.falls++; fx("fall", p); }
        if (p.x > level.goal && !p.goalT) { p.goalT = t; fx("goal", p); }
      }
    }
    // What the place this blob is in asks for, from 0 (nothing here does) to 1 (now is the time). The voice engine takes an unclear sound for the word that fits; nothing in the stage changes by it.
    function fits(i) {
      const p = players[i], out = { jump: 0, right: 0, left: 0, action: 0 }; if (p.dead > 0 || p.goalT) return out;
      const dir = p.walk || p.face, ahead = (x, near) => (x - p.x) * dir > -R && (x - p.x) * dir < near + Math.abs(p.vx) * SEE;
      const edge = level.ground.some(([a, b]) => ahead(dir > 0 ? b : a, 70)), wall = level.blocks.some(([a, b, h]) => p.y + R > GY - h + 1 && ahead(dir > 0 ? a : b, 100));
      const crate = crates.some((c) => !c.broken && p.y + R > c.y && ahead(dir > 0 ? c.x : c.x + c.w, 160)), high = stars.some((s) => s.by < 0 && p.y - s.y > R + STAR_R && ahead(s.x, 70));
      out.jump = edge || wall ? 1 : crate || high ? 0.5 : 0;
      out.action = crate ? 1 : 0;
      out.right = edge ? 0.3 : 0.6;                                                      // the way to the goal; right at the edge, walking on is not what is needed
      out.left = p.walk < 0 ? 0.6 : edge || wall || stars.some((s) => s.by < 0 && p.x - s.x > R && p.x - s.x < 500) ? 0.3 : 0;      // back for a run-up or for a star left behind
      return out;
    }
    return { kind: "run", outro: 0.7, level, players, crates, stars, command, onset, hold, release, step, fits,
      get t() { return t; },
      get done() { return players.every((p) => p.goalT > 0); },
      results: () => players.map((p) => ({ stars: p.stars, sec: p.goalT, falls: p.falls, heard: p.heard, unknown: p.unknown, fast: level.fast })) };
  }
  const api = { LEVELS, H, GY, R, STAR_R, createStage };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Stage = api;
})(typeof window !== "undefined" ? window : globalThis);
