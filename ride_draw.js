// How 욕조 타기 (ride.js) looks and sounds. Only draws what the stage says; it decides nothing. Colours and lines follow design/art.md.
// kit comes from game.js: the pen (cx, rr, blob, star), the player's words for the letters on the road (say), the sounds (sfx) and the flying bits (puff, wave).
(() => {
  "use strict";
  const FRAME = { h: 760, w: 560 };           // how much of the road a wide screen and a phone held upright see, in stage units
  const TUB_AT = 0.74;                         // the tub sits this far down the screen: the rest is road to come
  const C = { ink: "#1e1b2e", paper: "#fffaf0", dirt: "#c98a4b", side: "#b07438", grass: "#5cc46a", sun: "#ffd23f", water: "#6fcdf0", stone: "#b9b3a8", beak: "#ff9a3c" };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;

  function camera(stage, view, cam, dt) {
    const c = stage.car, x = mix(c.x, stage.road.mid(c.d + 260), 0.55) - view.w / 2, y = -c.d - Math.cos(c.a) * c.v * 0.2 - view.h * TUB_AT, k = cam.x === null ? 1 : Math.min(1, dt * 5);
    if (c.dead > 0 && cam.x !== null) return;                                                    // look at the fall until it is over
    cam.x = cam.x === null ? x : cam.x + (x - cam.x) * k; cam.y = cam.y === null ? y : cam.y + (y - cam.y) * k;
  }

  // ---------- under the shouted words: the valley and the road ----------
  function valley(cx, view, cam) {            // far below: everything moves slower than the road
    cx.fillStyle = "#9fe0ff"; cx.fillRect(cam.x, cam.y, view.w, view.h);
    const spread = (step, slow, f) => { const ox = cam.x * (1 - slow), oy = cam.y * (1 - slow), a = Math.floor((cam.x - ox) / step) - 1, b = Math.floor((cam.y - oy) / step) - 1;
      for (let j = b; j <= b + view.h / step + 3; j++) for (let i = a; i <= a + view.w / step + 3; i++) { const h = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5) % 1; f(ox + (i + 0.2 + h * 0.6) * step, oy + (j + 0.2 + ((h * 7) % 1) * 0.6) * step, h); } };
    spread(330, 0.3, (x, y, h) => { for (const [k, c] of [[1, "#8bdcab"], [0.66, "#7bd29c"], [0.33, "#6cc98e"]]) { cx.fillStyle = c; cx.beginPath(); cx.ellipse(x, y, (100 + h * 70) * k, (80 + h * 50) * k, h * 3, 0, 7); cx.fill(); } });
    cx.fillStyle = "#dff4ff"; spread(430, 0.55, (x, y, h) => { for (const [ax, ay, rx, ry] of [[0, 0, 62, 24], [38, -15, 38, 26], [-34, -9, 28, 18]]) { cx.beginPath(); cx.ellipse(x + ax, y + ay, rx, ry, 0, 0, 7); cx.fill(); } });
  }
  function drawRoad(cx, stage, from, to) {
    const { road } = stage;
    for (const [a0, b0] of road.parts) {
      const a = Math.max(a0, from), b = Math.min(b0, to); if (a >= b) continue;
      const shape = (inset, dy) => { cx.beginPath(); const n = Math.max(1, Math.ceil((b - a) / 20)), lo = a === a0 ? a + inset * 0.3 : a, hi = b === b0 ? b - inset * 0.3 : b;
        for (let i = 0; i <= n; i++) { const d = mix(lo, hi, i / n); cx.lineTo(road.mid(d) - road.width(d) / 2 + inset, -d + dy); }
        for (let i = n; i >= 0; i--) { const d = mix(lo, hi, i / n); cx.lineTo(road.mid(d) + road.width(d) / 2 - inset, -d + dy); } cx.closePath(); };
      cx.strokeStyle = C.ink; cx.lineJoin = "round"; cx.lineWidth = 8; for (const dy of [34, 17]) { shape(0, dy); cx.stroke(); }          // the road is a slab: its front edge shows how deep the fall is
      cx.fillStyle = C.side; for (let dy = 34; dy > 0; dy -= 8) { shape(0, dy); cx.fill(); }
      shape(0, 0); cx.lineWidth = 8; cx.stroke(); cx.fillStyle = C.grass; cx.fill(); shape(18, 0); cx.fillStyle = C.dirt; cx.fill();
      cx.fillStyle = C.side; for (let d = Math.ceil(a / 90) * 90; d < b - 20; d += 90) { const h = Math.abs(d * 0.37) % 1; cx.beginPath(); cx.ellipse(road.mid(d) + (h - 0.5) * (road.width(d) - 80), -d, 9, 6, 0, 0, 7); cx.ellipse(road.mid(d) + (0.5 - h) * (road.width(d) - 110) + 20, -d - 40, 5, 4, 0, 0, 7); cx.fill(); }
    }
  }
  // words painted on the road, the way real roads do it: they are read on the way and never stand in front of anything
  function drawSigns(cx, stage, kit, from, to) {
    cx.fillStyle = cx.strokeStyle = C.paper; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.lineCap = cx.lineJoin = "round";
    for (const [d, raw, way] of stage.level.signs) {
      if (d < from - 200 || d > to) continue;
      const text = kit.say(raw), room = stage.road.width(d) - 64; cx.font = "52px Jua, sans-serif"; const size = Math.min(52, 52 * room / cx.measureText(text).width);
      cx.font = `${size}px Jua, sans-serif`; cx.fillText(text, stage.road.mid(d), -d);
      if (way) for (let k = 0; k < 3; k++) { const x = stage.road.mid(d + 62) + (k - 1) * 34 * way, y = -d - 58; cx.lineWidth = 11; cx.beginPath(); cx.moveTo(x - 8 * way, y - 17); cx.lineTo(x + 9 * way, y); cx.lineTo(x - 8 * way, y + 17); cx.stroke(); }
    }
  }
  function drawGoal(cx, stage, kit, t) {
    const g = stage.level.goal, m = stage.road.mid(g), w = stage.road.width(g) - 36, n = 10, q = w / n, y = -g - Ride.POND;
    for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { cx.fillStyle = (i + r) % 2 ? C.ink : C.paper; cx.fillRect(m - w / 2 + i * q, -g + r * 20 - 20, q, 20); }
    cx.strokeStyle = C.ink; cx.lineWidth = 4; cx.fillStyle = C.stone;                                 // the hot spring
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; cx.beginPath(); cx.ellipse(m + Math.cos(a) * (Ride.POOL + 6), y + Math.sin(a) * (Ride.POOL + 6), 28, 23, a, 0, 7); cx.fill(); cx.stroke(); }
    cx.fillStyle = C.water; cx.beginPath(); cx.arc(m, y, Ride.POOL, 0, 7); cx.fill(); cx.stroke();
    cx.strokeStyle = "#c9effb"; cx.lineWidth = 5; cx.lineCap = "round"; for (const [r, a] of [[96, 0.4], [96, 3.4], [62, 1.9], [62, 5]]) { cx.beginPath(); cx.arc(m, y, r + Math.sin(t * 2 + a) * 4, a, a + 0.7); cx.stroke(); }
    for (const s of [-1, 1]) { const x = m + s * (w / 2 + 4); cx.strokeStyle = C.ink; cx.lineWidth = 4; cx.fillStyle = C.paper; cx.fillRect(x - 5, -g - 112, 10, 112); cx.strokeRect(x - 5, -g - 112, 10, 112); }
    const x0 = m - w / 2 - 4, x1 = m + w / 2 + 4, wave = (x) => Math.sin(t * 5 + x * 0.05) * 4; cx.fillStyle = C.sun; cx.beginPath();
    for (let i = 0; i <= 10; i++) cx.lineTo(mix(x0, x1, i / 10), -g - 122 + wave(i * 30)); for (let i = 10; i >= 0; i--) cx.lineTo(mix(x0, x1, i / 10), -g - 74 + wave(i * 30)); cx.closePath(); cx.fill(); cx.stroke();
    cx.fillStyle = C.ink; cx.font = "36px Jua, sans-serif"; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.fillText("골!", m, -g - 96 + wave(150));
  }
  function under(cx, stage, view, cam, kit, t) {
    const from = -(cam.y + view.h) - 60, to = -cam.y + 60;
    valley(cx, view, cam); drawRoad(cx, stage, from, to); drawSigns(cx, stage, kit, from, to);
    if (to > stage.level.goal - 60) drawGoal(cx, stage, kit, t);
  }

  // ---------- over the shouted words ----------
  function drawDuck(cx, k, i, t) {
    const up = k.up, big = 1 + up * 0.9, hop = up ? 0 : Math.abs(Math.sin(t * 3.2 + i * 1.7)) * 4, f = k.face;
    cx.save(); cx.translate(k.x, -k.d - hop - up * 60); cx.scale(big * f, big); cx.strokeStyle = C.ink; cx.lineWidth = 3; cx.lineJoin = "round";
    cx.strokeStyle = C.beak; cx.lineWidth = 4; for (const x of [-5, 6]) { cx.beginPath(); cx.moveTo(x, 10); cx.lineTo(x + (up ? -4 : 0), 20 + hop); cx.stroke(); } cx.strokeStyle = C.ink; cx.lineWidth = 3;
    cx.fillStyle = "#fff"; cx.beginPath(); cx.moveTo(-27, -8); cx.quadraticCurveTo(-18, 17, 3, 15); cx.quadraticCurveTo(22, 13, 19, -6); cx.quadraticCurveTo(4, -9, -8, -4); cx.closePath(); cx.fill(); cx.stroke();       // body and tail
    cx.beginPath(); cx.arc(14, -15, 12, 0, 7); cx.fill(); cx.stroke();
    cx.fillStyle = C.beak; cx.beginPath(); if (up) { cx.moveTo(24, -21); cx.lineTo(39, -24); cx.lineTo(27, -15); cx.lineTo(38, -8); cx.lineTo(23, -10); } else { cx.moveTo(25, -18); cx.lineTo(37, -13); cx.lineTo(24, -9); } cx.closePath(); cx.fill(); cx.stroke();
    cx.fillStyle = C.ink; cx.beginPath(); cx.arc(17, -17, up ? 3.4 : 2.4, 0, 7); cx.fill();
    cx.fillStyle = "#fff"; const flap = up ? Math.sin(t * 42 + i) : 0.12; cx.beginPath(); cx.moveTo(4, -3); cx.quadraticCurveTo(-8, -3 - 34 * (up ? flap : 0) - 4, -20, 3 - 30 * (up ? flap : 0)); cx.quadraticCurveTo(-8, 13, 4, 5); cx.closePath(); cx.fill(); cx.stroke();
    cx.restore();
  }
  function drawTub(cx, stage, kit, t) {
    const c = stage.car, { w, l, seats } = stage.tub, gone = c.dead > 0 ? 1 - c.dead / Config.tune.respawn : 0; if (gone > 0.85) return;
    if (c.z > 0) { cx.globalAlpha = 0.22; cx.fillStyle = C.ink; cx.beginPath(); cx.ellipse(c.x, -c.d + 8, w * 0.55, l * 0.5, c.a, 0, 7); cx.fill(); cx.globalAlpha = 1; }        // how high it is
    const s = (1 + c.z / 420) * (1 - gone), dive = c.wet ? Math.sin(t * 3) * 0.03 : 0, shake = kit.calm || c.z || !c.v || c.wet ? 0 : Math.sin(t * 55) * 0.9;
    cx.save(); cx.translate(c.x + shake, -c.d - c.z * 0.5); cx.rotate(c.a + dive + (kit.calm ? 0 : gone * 4)); cx.scale(s, s); cx.lineJoin = "round"; cx.strokeStyle = C.ink;
    const turn = stage.players.reduce((v, p) => v + p.walk, 0);
    if (!c.wet) for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { cx.save(); cx.translate(x * (w / 2 + 3), y * (l / 2 - 24)); if (y < 0) cx.rotate(clamp(turn, -1, 1) * 0.4); cx.fillStyle = C.ink; kit.rr(-8, -15, 16, 30, 6); cx.fill(); cx.restore(); }
    cx.lineWidth = 4; cx.fillStyle = C.paper; kit.rr(-w / 2, -l / 2, w, l, 38); cx.fill(); cx.stroke();
    cx.lineWidth = 3; cx.fillStyle = C.water; kit.rr(-w / 2 + 9, -l / 2 + 9, w - 18, l - 18, 29); cx.fill(); cx.stroke();
    cx.fillStyle = C.stone; kit.rr(-7, -l / 2 - 9, 14, 24, 5); cx.fill(); cx.stroke();                                                                                   // the tap: this end is the front
    seats.forEach(([x, y], i) => { const p = stage.players[i]; if (!p) return; cx.save(); cx.translate(x, y); cx.rotate(-c.a * 0.6); cx.scale(1.12, 1.12); kit.blob({ ...p, x: 0, y: 0, dead: 0 }, t); cx.restore(); });
    cx.fillStyle = "#fff"; cx.lineWidth = 2.5; const foam = Math.round(l / 17);                                                                                          // foam along both sides, sloshing
    for (const side of [-1, 1]) for (let i = 0; i < foam; i++) { const y = -l / 2 + 28 + i * ((l - 48) / (foam - 1)), r = 6 + ((i * 5 + (side > 0 ? 2 : 0)) % 4); cx.beginPath(); cx.arc(side * (w / 2 - 12) + Math.sin(t * 6 + i * 2 + side) * 1.5 - Math.sin(c.a) * 7, y, r, 0, 7); cx.fill(); cx.stroke(); }
    cx.restore();
  }
  function over(cx, stage, view, cam, kit, t) {
    const from = -(cam.y + view.h) - 60, to = -cam.y + 60, seen = (d) => d > from && d < to;
    stage.ducks.forEach((k, i) => { if (!k.up && seen(k.d)) drawDuck(cx, k, i, t); });
    stage.stars.forEach((s, i) => { if (s.by < 0 && seen(s.d)) kit.star(s.x, s.y + Math.sin(t * 3 + i) * 4); });
    drawTub(cx, stage, kit, t);
    stage.ducks.forEach((k, i) => { if (k.up && k.up < 2 && seen(k.d)) drawDuck(cx, k, i, t); });
  }

  // ---------- what happened -> sounds and flying bits. false: the same as in any other stage ----------
  function fx(name, p, d, kit, stage) {
    const c = stage.car, back = () => [c.x - Math.sin(c.a) * stage.tub.l / 2, -c.d + stage.tub.l / 2];
    if (name === "jump") { kit.sfx.jump(d); kit.puff(...back(), 7, C.water); }
    else if (name === "land") kit.puff(...back(), 6, C.water);
    else if (name === "honk") { kit.sfx.honk(); kit.wave(d.x, d.y, d.reach, p.i); }
    else if (name === "quack") kit.sfx.quack();
    else if (name === "bump") { kit.sfx.bonk(); kit.puff(d.x, d.y, 8, "#fff"); }
    else if (name === "splash") { kit.sfx.splash(); for (let i = 0; i < 4; i++) kit.puff(d.x + (i - 1.5) * 40, d.y, 8, "#fff"); }
    else return false;
    return true;
  }
  // foam left behind while it rolls
  let foamT = 0;
  function trail(stage, dt, kit) { const c = stage.car; foamT -= dt; if (foamT > 0 || c.z || c.dead > 0 || c.v < 60 || c.wet) return; foamT = 0.09; kit.puff(c.x - Math.sin(c.a) * stage.tub.l / 2 + (Math.random() - 0.5) * 40, -c.d + stage.tub.l / 2, 1, "#fff"); }
  // boxes that a shouted word should keep off: the road still to come. Behind the tub is road nobody needs any more.
  function walls(stage) { const out = [], c = stage.car; for (let d = c.d + stage.tub.l / 2; d < c.d + 700; d += 100) out.push({ x: stage.road.mid(d + 50) - stage.road.width(d + 50) / 2, y: -d - 100, w: stage.road.width(d + 50), h: 100 }); out.push({ x: c.x - stage.tub.w / 2, y: -c.d - stage.tub.l / 2, w: stage.tub.w, h: stage.tub.l }); return out; }
  window.RideDraw = { frame: FRAME, camera, under, over, fx, trail, walls };
})();
