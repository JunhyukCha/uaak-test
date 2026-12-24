// The pen every small game (games/) draws with, and how they all look: the lines and colours of design/art.md, the camera, the sounds. Decides nothing about a game.
(() => {
  "use strict";
  const { W, H, GY } = Mini;
  const FRAME = { h: 600, w: W };             // 80 above the game stay free for the words at the top of the screen
  const C = { ink: "#1e1b2e", paper: "#fffaf0", tomato: "#ff5d4f", sun: "#ffd23f", sky: "#9fe0ff", haze: "#c6edff", leaf: "#5cc46a", leaf2: "#7fd6a0", dirt: "#c98a4b", dirt2: "#b07438", wood: "#e8a75a", water: "#6fcdf0", deep: "#3f9fd0", stone: "#b9b3a8", stone2: "#8d8798",
    pink: "#ff9fb2", beak: "#ff9a3c", night: "#2b2745", white: "#ffffff", team: Art.COLORS };
  const says = [];                             // the short words in the picture: { x, y, text, t, color }

  function createPen(cx, kit) {
    const paint = (fill, lw, ink) => { if (fill) { cx.fillStyle = fill; cx.fill(); } if (lw) { cx.lineWidth = lw; cx.strokeStyle = ink || C.ink; cx.lineJoin = cx.lineCap = "round"; cx.stroke(); } };
    const A = {
      cx, C, W, H, GY, v: { x: 0, y: 0, w: W, h: H }, calm: kit.calm, word: (id) => kit.say(`{${id}}`),
      box(x, y, w, h, r, fill, lw = 4, ink) { kit.rr(x, y, w, h, Math.min(r, w / 2, h / 2)); paint(fill, lw, ink); },
      disc(x, y, r, fill, lw = 4, ink) { cx.beginPath(); cx.arc(x, y, Math.max(0, r), 0, 7); paint(fill, lw, ink); },
      oval(x, y, rx, ry, fill, lw = 4, turn = 0, ink) { cx.beginPath(); cx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, 7); paint(fill, lw, ink); },
      poly(pts, fill, lw = 4, ink) { cx.beginPath(); pts.forEach(([x, y]) => cx.lineTo(x, y)); cx.closePath(); paint(fill, lw, ink); },
      line(pts, ink = C.ink, lw = 4) { cx.beginPath(); pts.forEach(([x, y]) => cx.lineTo(x, y)); cx.lineWidth = lw; cx.strokeStyle = ink; cx.lineJoin = cx.lineCap = "round"; cx.stroke(); },
      arc(x, y, r, a, b, ink = C.ink, lw = 4) { cx.beginPath(); cx.arc(x, y, r, a, b); cx.lineWidth = lw; cx.strokeStyle = ink; cx.lineCap = "round"; cx.stroke(); },
      rope(pts, color, lw = 4) { A.line(pts, C.ink, lw + 5); A.line(pts, color, lw); },                    // a line with ink around it
      text(s, x, y, size, fill = C.ink, edge = null, align = "center") { cx.font = `${size}px Jua, sans-serif`; cx.textAlign = align; cx.textBaseline = "middle"; cx.lineJoin = "round"; if (edge) { cx.lineWidth = Math.max(5, size * 0.2); cx.strokeStyle = edge; cx.strokeText(s, x, y); } cx.fillStyle = fill; cx.fillText(s, x, y); },
      fit(s, x, y, size, room, fill, edge) { cx.font = `${size}px Jua, sans-serif`; A.text(s, x, y, Math.min(size, size * room / cx.measureText(s).width), fill, edge); },
      at(x, y, turn, sx, f, sy = sx) { cx.save(); cx.translate(x, y); if (turn) cx.rotate(turn); if (sx !== 1 || sy !== 1) cx.scale(sx, sy); f(); cx.restore(); },
      faint(a, f) { const was = cx.globalAlpha; cx.globalAlpha = was * Math.max(0, Math.min(1, a)); f(); cx.globalAlpha = was; },
      blob(p, x = p.x, y = p.y, size = 1, turn = 0, t = 0) { A.at(x, y, turn, size, () => kit.blob({ ...p, x: 0, y: 0, dead: 0 }, t)); },
      inside(f) { cx.save(); cx.clip(); f(); cx.restore(); },                                      // f shows only within the shape that was drawn just before
      count(text, fill = C.sun) { A.text(text, W / 2 + (A.shift || 0), 64, 38, fill, C.ink); },                  // how far it is, under the words at the top of the screen
      star(x, y, size = 1) { A.at(x, y, 0, size, () => kit.star(0, 0)); },
      eyes(x, y, size, look = 0, open = 1, gap = 9) { for (const s of [-1, 1]) { A.oval(x + s * gap * size, y, 7 * size, Math.max(1.2, 8 * size * open), C.white, 3 * Math.min(1, size + 0.2)); if (open > 0.3) A.disc(x + s * gap * size + look * 3 * size, y + size, 3.2 * size, C.ink, 0); } },
      fill(color) { cx.fillStyle = color; cx.fillRect(A.v.x - 2, A.v.y - 2, A.v.w + 4, A.v.h + 4); },
      band(y0, y1, color, lw = 0) { cx.fillStyle = color; cx.fillRect(A.v.x - 2, y0, A.v.w + 4, y1 - y0); if (lw) A.line([[A.v.x - 9, y0], [A.v.x + A.v.w + 9, y0]], C.ink, lw); },         // from side to side
      cloud(x, y, size = 1, fill = C.white) { for (const pass of [1, 0]) for (const [dx, dy, rx, ry] of [[0, 0, 54, 22], [38, -14, 34, 24], [-32, -8, 26, 17]]) A.oval(x + dx * size, y + dy * size, rx * size, ry * size, pass ? null : fill, pass ? 6 : 0); },
      sky(top = C.sky, t = 0, clouds = 5) { A.fill(top); for (let i = 0; i < clouds; i++) { const span = A.v.w + 300, x = ((i * 313 + t * (6 + i * 2)) % span + span) % span - 150 + A.v.x; A.cloud(x, 40 + (i * 67) % 130, 0.7 + (i % 3) * 0.2); } },
      hills(y = GY, colors = ["#7fd6a0", "#6cc98e"], shift = 0) { for (let i = -3; i < 9; i++) { const x = i * 210 + 60 - shift % 420; if (x > A.v.x - 220 && x < A.v.x + A.v.w + 220) A.oval(x, y + 14, 170, 90 + (i & 1) * 34, colors[i & 1], 3); } },
      ground(y = GY, top = C.leaf, body = C.dirt) { A.band(y, A.v.y + A.v.h + 9, body); A.band(y, y + 18, top); A.line([[A.v.x - 9, y + 18], [A.v.x + A.v.w + 9, y + 18]], C.ink, 3); A.line([[A.v.x - 9, y], [A.v.x + A.v.w + 9, y]], C.ink, 4); },
      bar(x, y, w, h, k, color = C.leaf) { A.box(x, y, w, h, h / 2, C.paper, 0); if (k > 0) A.box(x, y, Math.max(h, w * Math.min(1, k)), h, h / 2, color, 0); A.box(x, y, w, h, h / 2, null, 3); },
      sign(x, y, text, size = 22, fill = C.paper) { cx.font = `${size}px Jua, sans-serif`; const w = cx.measureText(text).width + size; A.box(x - w / 2, y - size * 0.85, w, size * 1.7, 9, fill, 3); A.text(text, x, y + 1, size); },
      bubble(x, y, text, size = 20, fill = C.white) { cx.font = `${size}px Jua, sans-serif`; const w = Math.max(size * 1.6, cx.measureText(text).width + size * 0.9), h = size * 1.6; A.poly([[x - 7, y - 12], [x + 7, y - 12], [x, y]], fill, 3); A.box(x - w / 2, y - 12 - h, w, h, h / 2, fill, 3); cx.fillStyle = fill; cx.fillRect(x - 5, y - 16, 10, 5); A.text(text, x, y - 12 - h / 2 + 1, size); },
      arrow(x, y, turn, size = 1, fill = C.sun) { A.at(x, y, turn, size, () => A.poly([[-18, -8], [2, -8], [2, -19], [24, 0], [2, 19], [2, 8], [-18, 8]], fill, 3)); },
      check(x, y, q, a, b) { for (let j = 0; j * q < A.v.h + 2 * q; j++) for (let i = 0; i * q < A.v.w + 2 * q; i++) { const X = Math.floor(A.v.x / q) + i, Y = Math.floor(A.v.y / q) + j; cx.fillStyle = (X + Y) & 1 ? a : b; cx.fillRect(X * q, Y * q, q + 0.5, q + 0.5); } },         // a floor of squares
      tree(x, y, size = 1, fill = C.leaf) { A.at(x, y, 0, size, () => { A.box(-6, -18, 12, 20, 3, C.dirt2, 3); A.disc(0, -40, 26, fill, 3); }); },
    };
    return A;
  }

  let pen = null;
  function camera(stage, view, cam, dt) {
    const f = stage.game.focus && stage.game.focus(), k = cam.x === null ? 1 : Math.min(1, dt * 6);
    const x = (f ? f.x : W / 2) - view.w / 2, y = f && f.y !== undefined ? f.y - view.h * 0.56 : Math.min(-(FRAME.h - H), -(view.h - H) / 2);
    cam.x = cam.x === null ? x : cam.x + (x - cam.x) * k; cam.y = cam.y === null ? y : cam.y + (y - cam.y) * k;
  }
  function ready(cx, view, cam, kit) { if (!pen || pen.cx !== cx) pen = createPen(cx, kit); Object.assign(pen.v, { x: cam.x, y: cam.y, w: view.w, h: view.h }); return pen; }
  function under(cx, stage, view, cam, kit, t) { const A = ready(cx, view, cam, kit); if (stage.game.under) stage.game.under(A, t); }
  function over(cx, stage, view, cam, kit, t) {
    const A = ready(cx, view, cam, kit); stage.game.over(A, t);
    for (const s of says) { const k = Math.min(1, s.t / 0.12), up = A.calm ? 0 : s.t * 30; A.faint((s.life - s.t) * 4, () => A.at(s.x, s.y - up, 0, 0.6 + 0.4 * k, () => A.text(s.text, 0, 0, s.size, s.color, C.ink))); }
    if (!stage.go) { const y = A.v.y + Math.max(150, A.v.h * 0.27), s = A.calm ? 1 : 1 + Math.sin(t * 5) * 0.03; A.at(A.v.x + A.v.w / 2, y, 0, s, () => A.text("외치면 시작!", 0, 0, 46, C.sun, C.ink)); }
  }
  const tell = (x, y, text, color, size = 30, life = 0.9) => { says.push({ x, y, text, color, size, life, t: 0 }); if (says.length > 12) says.shift(); };
  // what happened -> sounds, flying bits and short words. false: the same as in the other kinds of stage
  function fx(name, p, d, kit, stage) {
    const { sfx, puff } = kit;
    if (name === "oops") { sfx.bonk(); puff(d.x, d.y, 6); tell(d.x, d.y - 40, d.text || stage.level.oops + "!", C.paper, 28); }
    else if (name === "say") tell(d.x, d.y, d.text, C.sun);
    else if (name === "time") tell(W / 2 + (stage.game.focus ? stage.game.focus().x - W / 2 : 0), 200, "시간 끝!", C.paper, 52, 1.4);
    else if (name === "puff") puff(d.x, d.y, d.n || 6, d.color);
    else if (name === "pop") { sfx.tone(700, 1100, 0.07, "sine", 0.05); puff(d.x, d.y, 5, d.color); }
    else if (name === "tick") sfx.tone(d && d.f || 440, d && d.f || 440, 0.05, "triangle", 0.03);
    else if (name === "note") sfx.tone(d.f, d.f, d.long || 0.22, "triangle", 0.05);
    else if (name === "boom") { sfx.noise(0.3, 0.12, 800); sfx.tone(140, 50, 0.25, "square", 0.04); puff(d.x, d.y, 10, d.color || C.beak); }
    else if (name === "shot") { sfx.tone(520, 160, 0.14, "square", 0.03); if (d && d.reach) kit.wave(d.x, d.y, d.reach, p.i); }
    else if (name === "wave") { sfx.honk(); kit.wave(d.x, d.y, d.reach, p.i); }
    else if (name === "crack") { sfx.crack(); puff(d.x, d.y, 9, d.color || C.wood); }
    else if (name === "splash") { sfx.splash(); puff(d.x, d.y, 9, "#fff"); }
    else if (name === "quack") sfx.quack();
    else if (name === "jump") { sfx.jump(d === undefined ? 0.5 : d); if (p.y) puff(p.x, p.y + 20, 4); }
    else if (name === "alarm") { sfx.tone(880, 620, 0.18, "square", 0.03); }
    else return false;
    return true;
  }
  function trail(stage, dt) { for (const s of says) s.t += dt; while (says.length && says[0].t > says[0].life) says.shift(); }
  const clear = () => { says.length = 0; };
  window.MiniDraw = { frame: FRAME, camera, under, over, fx, trail, walls: (stage) => (stage.game.keep ? stage.game.keep() : []), clear };
})();
