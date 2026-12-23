// 외친 말: the word a player shouts, next to the blob that shouted it. The louder, the bigger. One word per blob at a time.
// createShouts() keeps the words and finds each a free spot; it takes no decision about the game and knows no canvas, so it also runs in node (tools/test/).
// How big, how long and how much of the screen: the shout_ numbers in config.js. LOOK and draw() at the bottom are only the looks: change those for another art style.
(function (root) {
  "use strict";
  const { tune } = root.Config || require("./config.js"), { R } = root.Stage || require("./stage.js");
  const GAP = 12;                             // between the head and the word
  const WIDE = 1.9;                           // a word wider than this many letter heights is written smaller
  const WAVE = { speed: 120, most: 120 };     // the wave after a held sound grows this many units a second, up to the most
  const SIDE = [0, 0.3, -0.3, 0.6, -0.6, 1, -1, 1.5, -1.5, 2.1, -2.1, 2.8, -2.8];      // spots tried left and right of the head; at 1 the word is just beside the blob
  const FADE = 0.18, SUB = 17;                // seconds a word takes to go; height of the small line under a word
  const LOOK = { font: "Jua, sans-serif", ink: "#1e1b2e", paper: "#fffaf0", line: 0.14, least: 4.5, head: R };        // line: thickness of the ink around a letter, in letter heights, and never less than least; head: from the middle of a blob to the top of its head. A stage may bring its own (words in run_draw.js)
  const clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
  const shared = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));   // area two boxes have in common

  function createShouts(widthOf) {            // widthOf(text): how wide the text is at letter height 1
    let list = [], count = 0;
    // o: loud 0..1, held: goes on until end(), hollow: not one of the game's words, sub: a small line under it, at: stays at this spot instead of following the blob
    function say(i, text, o = {}) {
      const old = list.find((w) => w.i === i), under = old && !o.held ? (old.held && !old.over ? old : old.under) : null;   // a held sound still going on comes back after a short one
      list = list.filter((w) => w.i !== i);
      list.push({ i, text, loud: 0.5, held: false, hollow: false, sub: "", at: null, ...o, n: count++, t: 0, sung: 0, over: 0, left: 1, under: under || null, dx: 0, dy: 0, tx: 0, ty: 0, aside: 0, placed: false });
    }
    const each = (i, f) => { for (const w of list) if (w.i === i) { if (w.held) f(w); if (w.under) f(w.under); } };
    const hold = (i, loud) => each(i, (w) => { w.loud = w.loud * 0.85 + loud * 0.15; });      // a held word swells and shrinks with the voice
    const end = (i) => each(i, (w) => { if (!w.over) w.over = w.t || 1e-6; });
    const hush = () => { for (const w of list) end(w.i); };

    function sizeUp(players, area) {
      let sum = 0;
      for (const w of list) {
        const p = w.at || players[w.i], away = p.x < area.x0 || p.x > area.x1;      // off the side of the screen: a small word at the edge is enough
        const mark = w.held || w.hollow || w.loud < 0.35 ? "" : w.loud < 0.85 ? "!" : "!!", unit = widthOf(w.text + mark);
        w.show = w.text + mark; w.size = (tune.shout_small + (away ? 0 : (tune.shout_big - tune.shout_small) * w.loud)) * Math.min(1, Math.max(0.55, WIDE / widthOf(w.text)));      // from the word without its !!, or a louder one could come out smaller
        w.textW = unit * w.size; w.wave = w.held && !away ? Math.min(WAVE.most, 14 + w.sung * WAVE.speed) : 0;
        w.w = Math.max(w.textW + w.wave, widthOf(w.sub) * SUB); w.h = w.size + (w.sub ? SUB : 0); sum += w.w * w.h;
      }
      const room = (area.x1 - area.x0) * (area.y1 - area.y0) * tune.shout_room / 100;          // everybody at once: all the words together stay under this
      if (sum > room) { const k = Math.sqrt(room / sum); for (const w of list) for (const v of ["size", "textW", "wave", "w", "h"]) w[v] *= k; }
    }
    // the free spot nearest to the head: not on the ground, a crate, a sign, a blob or an older word
    function place(w, players, area, walls, taken, dt, head) {
      const p = w.at || players[w.i], face = p.face || 1, W = w.w, Hh = w.h, side = W / 2 + R + 8;
      const box = (x, y) => ({ x: clamp(x, area.x0, area.x1 - W), y: clamp(y, area.y0, area.y1 - Hh), w: W, h: Hh });
      const over = () => p.low ? box(p.x - W / 2, p.y + p.low) : box(p.x - W / 2 - (w.held ? face * (W / 2 - R * 0.7) : 0), p.y - head - GAP - Hh);     // over the head (seen from above, ride.js: behind the tub, on road that is already past); a held word trails behind the walking blob, never ahead of it
      const beside = () => box(p.x - W / 2 - w.aside * side, p.y - Hh * 0.6);
      // a jump that ends too close to the top for a word over the head: it goes beside the blob from the start, on the side it is moving away from
      const top = p.y - (p.vy < 0 && !w.at ? p.vy * p.vy / (2 * tune.gravity) : 0) - head - GAP - Hh, was = w.aside ? beside() : over();
      if (w.at || p.low || top >= area.y0 && p.ground) w.aside = 0; else if (top < area.y0 && !w.aside) w.aside = p.x - face * side - W / 2 < area.x0 || p.x - face * side + W / 2 > area.x1 ? -face : face;
      const home = w.aside ? beside() : over(); w.dx += was.x - home.x; w.dy += was.y - home.y; w.tx += was.x - home.x; w.ty += was.y - home.y;
      const body = (q) => ({ x: q.x - R, y: q.y - head, w: 2 * R, h: head + R }), own = body(p), solid = walls.concat(taken);      // everybody else is drawn in front of the words: a word half behind another blob is hard to read and looks like that one said it
      const cost = (b) => { let on = w.at ? 0 : shared(b, own) * 3; for (const s of solid) on += shared(b, s); for (const q of players) if (q !== p) on += shared(b, body(q)) / 2; return Math.abs(b.x - home.x) * ((b.x - home.x) * face > 0 ? 1.4 : 1) + Math.abs(b.y - home.y) + (on / Hh) * 12; };
      let best = home, least = cost(home);
      const look = (b, bonus = 0) => { const c = cost(b) - bonus; if (c < least) { least = c; best = b; } };
      if (w.placed) look(box(home.x + w.tx, home.y + w.ty), 25);                                  // it stays where it is unless another spot is clearly better
      if (least > 0) for (let k = -14; k <= 14; k++) for (const q of SIDE) look(box(home.x + q * side, home.y + k * 18));
      w.tx = best.x - home.x; w.ty = best.y - home.y;
      const go = w.placed ? 1 - Math.exp(-dt * 30) : 1; w.placed = true;
      w.dx += (w.tx - w.dx) * go; w.dy += (w.ty - w.dy) * go;
      Object.assign(w, box(home.x + w.dx, home.y + w.dy)); w.px = p.x; w.py = p.y; taken.push(best);       // younger words keep off the spot it is going to
    }
    function step(dt, players, area, walls = [], head = LOOK.head) {      // area: the part of the stage on screen, walls: boxes no word should cover, head: from the middle of a blob to the top of its head
      const back = [];
      for (const w of list) {
        w.t += dt; if (w.held && !w.over) w.sung += dt; if (w.under && !w.under.over) w.under.sung += dt;
        w.left = w.held ? (w.over ? 1 - (w.t - w.over) / FADE : 1) : (tune.shout_time - w.t) / FADE;
        if (w.left <= 0 && w.under && !w.under.over) back.push(Object.assign(w.under, { t: 0, left: 1, placed: false, dx: 0, dy: 0, tx: 0, ty: 0, aside: 0 }));
      }
      list = list.filter((w) => w.left > 0).concat(back);
      sizeUp(players, area);
      const taken = []; for (const w of list) place(w, players, area, walls, taken, dt, head);
    }
    return { say, hold, end, hush, step, clear: () => { list = []; }, get list() { return list; } };
  }

  // ---------- the looks ----------
  // colorOf(i): the colour of player i. Its letters, wave and tail all take it; the tail also points at the blob, so the colour is never the only sign of who it was.
  function draw(cx, list, colorOf, t, calm, look = LOOK) {
    cx.save(); cx.lineJoin = cx.lineCap = "round"; cx.textAlign = "center"; cx.textBaseline = "middle";
    const root = (w) => (w.at ? w.x + w.w / 2 : clamp(w.px, w.x + 12, w.x + w.w - 12));           // where the tail leaves the word
    for (const w of list) if (!w.at) {        // first the tails, from each word to the head of whoever shouted it, so that no tail crosses a word
      const cy = w.y + w.size / 2, x0 = root(w), a = Math.atan2(w.py - cy, w.px - x0), x1 = w.px - Math.cos(a) * (R + 1), y1 = w.py - Math.sin(a) * (look.head + 1);
      const half = clamp(w.size * 0.17, 5, 10) * Math.min(1, w.left), nx = -Math.sin(a) * half, ny = Math.cos(a) * half;
      cx.beginPath(); cx.moveTo(x0 + nx, cy + ny); cx.lineTo(x1, y1); cx.lineTo(x0 - nx, cy - ny);
      cx.strokeStyle = look.ink; cx.lineWidth = 6 * Math.min(1, w.left); cx.stroke(); cx.fillStyle = colorOf(w.i); cx.fill();
    }
    for (const w of list) {
      const color = colorOf(w.i), S = w.size, line = Math.max(look.least, S * look.line), left = Math.min(1, w.left), cy = w.y + S / 2, mid = w.x + w.w / 2, x0 = mid - (w.textW + w.wave) / 2;
      const loud = Math.max(0, w.loud - 0.7) / 0.3, pop = calm ? 1 : 1 - Math.exp(-14 * w.t) * Math.cos(32 * w.t) * (0.6 + 0.4 * w.loud);
      const shake = calm || (!w.held && w.t > 0.4) ? 0 : loud * S * 0.05;
      cx.save(); cx.translate(root(w), cy); cx.scale(left, left); cx.translate(-root(w), -cy);     // it goes by shrinking back into its tail: a see-through word would show the ink between its strokes
      if (w.wave > 0) {                       // the wave: how long the sound has been held, and how loud it is
        const amp = S * (0.08 + 0.12 * w.loud);
        cx.beginPath(); for (let x = x0 + w.textW - S * 0.05; x <= x0 + w.textW + w.wave - 4; x += 4) cx.lineTo(x, cy + S * 0.05 + Math.sin(x * 0.16 + (calm ? 0 : t * 16)) * amp);
        cx.strokeStyle = look.ink; cx.lineWidth = S * 0.14 + line; cx.stroke(); cx.strokeStyle = color; cx.lineWidth = S * 0.14; cx.stroke();
      }
      cx.save();
      cx.translate(x0 + w.textW / 2 + Math.sin(t * 83 + w.n) * shake, cy + Math.cos(t * 71 + w.n) * shake);
      cx.rotate(w.held ? -0.04 : ((w.n * 0.618) % 1 - 0.5) * 0.3); cx.scale(pop, pop);
      cx.font = `${S}px ${look.font}`;
      cx.strokeStyle = look.ink; cx.lineWidth = line; cx.strokeText(w.show, 0, 0);
      cx.fillStyle = w.hollow ? look.paper : color; cx.fillText(w.show, 0, 0);
      cx.restore();
      if (w.sub) { const y = w.y + w.h - SUB / 2 + 3; cx.font = `${SUB}px ${look.font}`; cx.strokeStyle = look.paper; cx.lineWidth = 4; cx.strokeText(w.sub, mid, y); cx.fillStyle = look.ink; cx.fillText(w.sub, mid, y); }
      cx.restore();
    }
    cx.restore();
  }
  const api = { createShouts, draw, LOOK };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Shout = api;
})(typeof window !== "undefined" ? window : globalThis);
