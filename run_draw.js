// How 달리기 looks: islands of logs and cherry petals over the sea, and four seeds with a face for everything that happens to them.
// It draws what stage.js knows and changes nothing there. Every picture comes out of art/ (made with ElevenLabs, see README.md); this file only puts them in their places and moves them.
// Sizes are stage units. art/frames.js says where each drawing lies in its picture. kit comes from game.js, as for the other looks.
(() => {
  "use strict";
  const { GY, R, STAR_R } = Stage, { px: PX, things: T, ground: G } = ArtFrames, TAU = Math.PI * 2;
  const SEA = GY + 86;                        // where the water stands
  const HORIZON = GY + 30, UNDER = 196;       // the far end of the sea; how much is seen below the ground
  const PAST = 24;                            // an island reaches this far past the edge the stage knows: a blob falls when its middle leaves the picture
  const CAST = ["red", "blue", "green", "yellow"], COLORS = ["#ff5a57", "#3fa9ff", "#8fdc2f", "#ffcf1f"];
  const who = (i) => CAST[i % CAST.length];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), any = (a, b) => a + Math.random() * (b - a);
  const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };      // the same row of numbers every time
  const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; return [c, x]; };

  // ---------- pictures ----------
  const img = {}, load = (n, tries = 5) => new Promise((ok, no) => {
    const i = new Image(); i.onload = () => { img[n] = i; ok(); }; i.src = `art/${n}.webp`;
    i.onerror = () => (tries ? setTimeout(() => load(n, tries - 1).then(ok, no), 800) : no(new Error("no picture " + n)));      // a bad connection: once more
  });
  let loaded = false;
  const ready = Promise.all([...CAST.map((n) => "char_" + n), "things", "ground", "sky"].map((n) => load(n))).then(() => { loaded = true; });
  let made = { s: 0 };                        // everything that depends on the size of the screen: made once, thrown away when the size changes
  function fit(name) {                        // a whole picture at the size it is shown, so that small drawings do not flicker
    if (!made[name]) { const i = img[name], k = Math.min(1, made.s / PX), [c, x] = sheet(i.width * k, i.height * k); x.drawImage(i, 0, 0, i.width * k, i.height * k); made[name] = { c, k }; }
    return made[name];
  }
  function put(cx, name, f, x, y, w = 1, h = w) {      // drawing f with its own point on (x, y), w and h times as big
    const { c, k } = fit(name); cx.drawImage(c, f[0] * k, f[1] * k, f[2] * k, f[3] * k, x - (f[4] / PX) * w, y - (f[5] / PX) * h, (f[2] / PX) * w, (f[3] / PX) * h);
  }
  const thing = (cx, n, x, y, w, h) => put(cx, "things", T[n], x, y, w, h);
  function turned(cx, n, x, y, a, w = 1, h = w) { cx.save(); cx.translate(x, y); cx.rotate(a); thing(cx, n, 0, 0, w, h); cx.restore(); }

  // ---------- the ground ----------
  // One long island is put together from the painted ones: they go over into each other where the picture hides it. Returns the joins that show the least and come closest to this length.
  function joinsFor(L) {
    const first = []; let at = null, done = 0;
    while (L - done > 2400) {                 // very long: big pieces first, from the left half of one island to the right half of the next
      const next = G.joins.filter((j) => j[1] > 500 && j[3] < 400 && (!at || j[0] === at[2])).reduce((a, b) => (b[5] < a[5] ? b : a)); done += next[1] - (at ? at[3] : 0); first.push(next); at = next;
    }
    let best = [], least = Infinity; const rest = L - done, from = at ? at[3] : 0, follows = (a, b) => !a || (b[0] === a[2] && b[1] > a[3] + 90);
    const rate = (len, list) => { const c = Math.abs(len / rest - 1) + list.reduce((sum, j) => sum + 0.004 + (j[5] - 11) * 0.002, 0); if (c < least) { least = c; best = list; } };
    if (at) rate(G.wide[at[2]] - from, []); else rate(G.wide[0], []);
    for (const a of G.joins) if (follows(at, a)) { const x = a[1] - from; rate(x + G.wide[a[2]] - a[3], [a]); for (const b of G.joins) if (follows(a, b)) rate(x + b[1] - a[3] + G.wide[b[2]] - b[3], [a, b]); }
    return first.concat(best);
  }
  function island(L) {
    const J = joinsFor(L), D = G.thick, k = 1 / G.px; let len = 0, x = 0; const parts = [[J.length ? J[0][0] : 0, 0, null]];
    for (const j of J) { x += j[1] - j[3]; parts.push([j[2], x, j]); }
    len = x + G.wide[parts[parts.length - 1][0]];
    const [c, p] = sheet(L * made.s, (D + 1) * made.s), edge = (j, x0, dir) => { const at = x0 + j[3], row = j[4].map((q, n) => [at + q, n * 4]); row.unshift([row[0][0], -4]); row.push([row[row.length - 1][0], D + 8]); return dir > 0 ? row : row.reverse(); };
    p.scale((made.s * L) / len, made.s);
    parts.forEach(([s, x0, j], n) => {        // each piece ends a little after the seam, so that nothing shows through
      const next = parts[n + 1]; p.save(); p.beginPath();
      for (const [a, b] of j ? edge(j, x0, 1) : [[-9, -9], [-9, D + 9]]) p.lineTo(a, b);
      for (const [a, b] of next ? edge(next[2], next[1], -1) : [[len + 9, D + 9], [len + 9, -9]]) p.lineTo(a + (next ? 3 : 0), b);
      p.clip(); p.drawImage(img.ground, 0, s * G.step, Math.min(img.ground.width, G.wide[s] * G.px), G.step - 2, x0, -0.5, G.wide[s], (G.step - 2) * k); p.restore();
    });
    return c;
  }
  const dip = (d) => (d >= 46 ? 0 : 46 - Math.sqrt(Math.max(0, 46 * 46 - (46 - Math.max(0, d)) ** 2)));      // the ends are round: how much lower the ground is at d units from the end
  const SMALL = { tree1: 0.52, tree2: 0.52, bush: 0.8, tuft: 0.7 };        // next to the players, so that nothing that only stands around looks bigger than they do
  function plants(level, boards) {            // trees and bushes where nothing else stands, always at the same places
    const v = rng(23), out = [], busy = [...boards.map((b) => [b.x + b.w / 2, b.w / 2 + 50]), ...level.crates.map((x) => [x + 32, 110]), [level.goal + 30, 130], ...level.blocks.map(([a, b]) => [(a + b) / 2, (b - a) / 2 + 50])]; let last = "";
    for (const [a, b] of level.ground) for (let x = a + 40 + v() * 50; x < b - 40; x += 95 + v() * 120) {
      if (busy.some(([q, r]) => Math.abs(q - x) < r)) continue;
      const free = ["tree1", "tree2", "bush", "tuft", "tuft"].filter((n) => n !== last), name = free[Math.floor(v() * free.length)]; last = name; out.push({ x, name, way: v() < 0.5 ? -1 : 1, k: (SMALL[name] || 0.9) * (0.88 + v() * 0.26), ph: v() * TAU });
    }
    return out;
  }

  // ---------- what the look remembers about a stage: nothing the rules need ----------
  let mem = { stage: null };
  function begin(stage) { mem = { stage, bits: [], flowers: [], life: new Map(), boards: null, plants: null, shake: 0 }; }
  // ph: which drawing of the run; tilt, pop: springs; blink, next: seconds the eyes stay shut and until they do again; dizzy, wet, yell: seconds left of each; loud: of the last shout;
  // leap: in the air because of a jump, not a fall; y, dead: as they were one step ago; step, way: ground covered since the last puff of dust and the last flower
  const life = (p) => { let z = mem.life.get(p.i); if (!z) mem.life.set(p.i, (z = { ph: 0, tilt: 0, pop: 0, pose: "", blink: 0, next: 2, dizzy: 0, wet: 0, yell: 0, loud: 0, leap: false, y: p.y, dead: 0, step: 0, way: 0 })); return z; };

  function camera(stage, view, cam, dt) {
    const x = stage.players[0].x - view.w * 0.36; cam.x = cam.x === null ? x : cam.x + (x - cam.x) * Math.min(1, dt * 5);
    mem.shake = Math.max(0, (mem.shake || 0) - dt * 4); cam.y = GY + UNDER + Math.max(0, view.h - FRAME.h) * 0.3 - view.h + Math.sin(mem.shake * 30) * mem.shake * 7;
  }

  // ---------- behind the shouted words: sky and sea ----------
  const SKY = { w: 1920, h: 960, line: 720 };           // the picture and its horizon
  function under(cx, stage, view, cam, kit, t) {
    if (!loaded) { cx.fillStyle = "#4fb9f2"; cx.fillRect(cam.x, cam.y, view.w, view.h); cx.fillStyle = "#fff"; cx.font = `26px ${WORDS.font}`; cx.textAlign = "center"; cx.fillText("그림 받는 중…", cam.x + view.w / 2, cam.y + view.h / 2); return; }
    if (made.s !== view.s) made = { s: view.s };
    if (mem.stage !== stage) begin(stage);
    const L = stage.level, span = Math.max(1, L.goal + 400), room = 130, k = Math.max((HORIZON - cam.y + 8) / SKY.line, (cam.y + view.h - HORIZON) / (SKY.h - SKY.line), (view.w + room) / SKY.w);
    const spare = SKY.w * k - view.w, x = cam.x - clamp((cam.x + 300) / span, 0, 1) * spare, y = HORIZON - SKY.line * k;     // it moves a little while the stage goes by: that is how far away it is
    if (!made.sky || made.skyK !== k) { const q = Math.min(1.5, k * view.s), [c, p] = sheet(SKY.w * q, SKY.h * q); p.drawImage(img.sky, 0, 0, c.width, c.height); made.sky = c; made.skyK = k; }
    made.skyAt = { x, y, k }; cx.drawImage(made.sky, x, y, SKY.w * k, SKY.h * k);
    if (!mem.boards) { mem.boards = stage.level.signs.map((s) => boardOf(cx, kit, s)); mem.plants = plants(stage.level, mem.boards); }
    if (!kit.calm) for (let i = 0; i < 9; i++) {       // loose petals on the wind, half as near as the islands
      const W = view.w + 80, x = (((i * 271 + t * (22 + (i * 37) % 30) - cam.x * 0.5) % W) + W) % W - 40, y = GY - 40 - ((i * 97) % 340) + Math.sin(t * 0.9 + i * 2) * 24; turned(cx, "petal" + (i % 3), cam.x + x, y, t * (0.5 + (i % 4) * 0.25) + i, 0.85);
    }
    garden(cx, view, cam, kit, t);
  }
  function garden(cx, view, cam, kit, t) { for (const q of mem.plants) if (q.x > cam.x - 90 && q.x < cam.x + view.w + 90) { cx.save(); cx.translate(q.x, GY + 3); cx.transform(q.way, 0, kit.calm ? 0 : Math.sin(t * 1.2 + q.ph) * 0.016, 1, 0, 0); thing(cx, q.name, 0, 0, q.k); cx.restore(); } }

  // ---------- in front of the shouted words ----------
  function boardOf(cx, kit, [x, raw]) { const text = kit.say(raw); cx.font = "22px Jua, sans-serif"; const w = cx.measureText(text).width + 26; return { text, x: x - w / 2, y: GY - 118, w, h: 48 }; }
  function sign(cx, b, quiet) {               // the ends of the painted board, and as much of its middle as the words need
    const f = T.board, { c, k } = fit("things"), mid = b.x + b.w / 2, w = b.w + 18, h = 55, end = 60, src = (f[3] * 0.705), y = b.y - 4, e = (end / src) * h, inner = w - 2 * e, take = Math.min(f[2] - 2 * end, (inner / h) * src);
    pole(cx, mid, y + h - 3, GY + 3);
    const cut = (sx, sw, dx, dw) => cx.drawImage(c, (f[0] + sx) * k, f[1] * k, sw * k, src * k, dx, y, dw, h);
    cut((f[2] - take) / 2, take, b.x - 9 + e - 0.5, inner + 1); cut(0, end, b.x - 9, e); cut(f[2] - end, end, b.x + b.w + 9 - e, e);
    if (quiet) return;
    cx.font = "22px Jua, sans-serif"; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.fillStyle = "#3a2417"; cx.fillText(b.text, mid, GY - 93);
  }
  function pole(cx, x, y0, y1) { const f = T.flag, { c, k } = fit("things"); cx.drawImage(c, (f[0] + 11) * k, (f[1] + 330) * k, 39 * k, 300 * k, x - 5.5, y0, 11, y1 - y0); }
  function goal(cx, x, t, kit) {              // the cloth waves column by column
    const f = T.flag, { c, k } = fit("things"), u = 1 / PX, x0 = x - f[4] * u, y0 = GY + 3 - f[5] * u, from = 50;
    for (let q = from; q < f[2]; q += 3) { const far = (q - from) / (f[2] - from), w = Math.min(3, f[2] - q); cx.drawImage(c, (f[0] + q) * k, f[1] * k, (w + 1) * k, 310 * k, x0 + q * u, y0 + (kit.calm ? 0 : Math.sin(t * 5 - far * 5) * 4.5 * far), (w + 1) * u, 310 * u); }
    cx.drawImage(c, f[0] * k, f[1] * k, (from + 1) * k, f[3] * k, x0, y0, (from + 1) * u, f[3] * u);
  }
  function star(cx, s, i, t, kit) {
    const y = s.y + (kit.calm ? 0 : Math.sin(t * 3 + i) * 4), g = cx.createRadialGradient(s.x, y, 8, s.x, y, 38); g.addColorStop(0, "rgba(255,250,190,.75)"); g.addColorStop(1, "rgba(255,250,190,0)");
    cx.fillStyle = g; cx.beginPath(); cx.arc(s.x, y, 38, 0, TAU); cx.fill(); turned(cx, "star", s.x, y, kit.calm ? 0 : Math.sin(t * 2 + i * 1.7) * 0.12);
  }
  function flower(cx, f, t) {                 // it opens where somebody shouted, in the colour of whoever it was
    const a = t - f.born, n = a < 0.09 ? "bud" : a < 0.2 ? "half" : f.kind, k = f.k * (a > 1 ? 1 : 1 - Math.exp(-11 * a) * Math.cos(19 * a) * 0.9);
    cx.save(); cx.translate(f.x, f.y + 3); cx.transform(f.way, 0, Math.sin(t * 1.6 + f.x) * 0.04, 1, 0, 0); thing(cx, `${n}_${who(f.i)}`, 0, 0, k); cx.restore();
  }

  // ---------- the players ----------
  function poseOf(p, z, t) {                  // which drawing fits what is happening to this one
    if (p.goalT) return "cheer";
    if (z.dizzy > 0) return "dizzy";
    if (p.dash > 0 || p.mouth === "teeth") return "butt";
    if (p.mouth === "wave") return "odd";
    if (!p.ground) return p.vy > (z.leap ? 330 : 40) ? "fall" : p.walk && p.mouth !== "o" ? "run3" : "jump";
    if (p.walk) return "run" + (Math.floor(z.ph) & 7);
    if (p.mouth === "o") return p.squash > 0.3 ? "breath" : "shout";
    if (z.wet > 0) return "wet";
    return z.blink > 0 ? "blink" : "idle";
  }
  function live(p, z, dt) {                   // springs, blinking and the run, once a step
    const go = Math.abs(p.vx); z.ph = (z.ph + (go * dt * 8) / 128) % 8;                                             // one round of the eight drawings is 128 units of way
    const lean = p.dash > 0 ? 0.1 : p.ground ? 0 : clamp(p.vy / 3000, -0.2, 0.22); z.tilt += (lean - z.tilt) * Math.min(1, dt * 12);
    z.pop *= Math.exp(-dt * 13); z.dizzy = Math.max(0, z.dizzy - dt); if (p.ground) { z.wet = Math.max(0, z.wet - dt); z.leap = false; } if (p.walk || p.mouth !== "smile") z.wet = 0;
    z.next -= dt; z.blink -= dt; if (z.next < 0) { z.blink = 0.12; z.next = any(1.4, 4.2); }
  }
  function player(cx, p, t, kit, stage) {
    if (p.dead > 0) return; const z = life(p), pose = poseOf(p, z, t), f = ArtFrames["char_" + who(p.i)][pose], still = p.ground && !p.walk;
    if (pose.slice(0, 3) !== z.pose.slice(0, 3)) z.pop = z.pose ? 0.1 : 0; z.pose = pose;                         // a new drawing arrives with a little bounce
    const breath = kit.calm || !still ? 0 : Math.sin(t * 3.2 + p.i * 1.3) * 0.016, loud = kit.calm || !p.walk ? 0 : Math.sin(t * 55) * 0.014 * p.loud, wob = kit.calm ? 0 : Math.sin(t * 40) * p.wob * 0.09;
    const sq = p.squash * 0.16 - z.pop, sx = 1 + sq * 0.8 - breath + loud + wob, sy = 1 - sq + breath - loud - wob;
    const end = p.ground && p.y + R > GY - 2 ? stage.level.ground.reduce((d, [a, b]) => (p.x > a - PAST - R && p.x < b + PAST + R ? Math.min(p.x - a + PAST, b + PAST - p.x) : d), 99) : 99, low = Math.min(15, dip(end));
    const hop = p.goalT && p.ground && !kit.calm ? Math.abs(Math.sin((t - p.goalT) * 7 + p.i)) * 24 : 0;
    cx.save(); cx.translate(p.x, p.y + R + low - hop + 1.5); if (still && end < 40 && !kit.calm) cx.rotate(Math.sin(t * 9) * 0.07);                            // right at the edge it can hardly keep its balance
    cx.scale(p.face, 1); if (z.tilt) { cx.translate(0, -R); cx.rotate(z.tilt); cx.translate(0, R); } cx.scale(sx, sy); put(cx, "char_" + who(p.i), f, 0, 0); cx.restore();
  }
  function yell(cx, p, t, kit) {              // three strokes out of the mouth, longer when it is louder
    const z = life(p), run = p.walk && p.mouth !== "wave" && p.ground, k = p.dead > 0 ? 0 : run ? 0.55 + p.loud * 0.75 : z.yell > 0 ? 0.6 + z.loud * 0.8 : 0; if (!k) return;
    const beat = kit.calm ? 1 : 0.88 + 0.16 * Math.sin(t * 34), up = p.ground ? -0.12 : -0.7;
    cx.save(); cx.translate(p.x, p.y - 8); cx.scale(p.face, 1); cx.rotate(up); cx.translate(35, 0); thing(cx, "yell", 0, 0, k * beat); cx.restore();
  }

  // ---------- flying bits ----------
  // n: one name or a row of names it goes through, g: how fast it falls, k: size at the start and at the end, under: behind the players
  const bit = (n, x, y, o = {}) => { mem.bits.push({ n: [].concat(n), x, y, vx: 0, vy: 0, g: 0, a: 0, va: 0, t: 0, life: 0.45, k: [1, 1], way: 1, under: false, ...o }); if (mem.bits.length > 140) mem.bits.shift(); };
  const DUST = ["puff0", "puff1", "puff3", "puff4"];
  const dust = (x, y, vx = 0, k = 1) => bit(DUST, x, y, { vx: vx + any(-20, 20), vy: any(-34, -8), k: [0.5 * k, k], life: any(0.34, 0.5), way: vx > 0 ? -1 : 1 });
  function stepBits(dt) { for (const b of mem.bits) { b.t += dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; } mem.bits = mem.bits.filter((b) => b.t < b.life && (b.y < SEA + 12 || b.vy <= 0)); }
  function drawBits(cx, under) {
    for (const b of mem.bits) { if (b.under !== under) continue; const q = b.t / b.life, k = (b.k[0] + (b.k[1] - b.k[0]) * (1 - (1 - q) ** 3)) * (q > 0.8 ? (1 - q) / 0.2 : 1); if (k > 0.02) { cx.save(); cx.translate(b.x, b.y); cx.scale(b.way, 1); cx.rotate(b.a); thing(cx, b.n[Math.min(b.n.length - 1, Math.floor(q * b.n.length))], 0, 0, k); cx.restore(); } }
  }
  function bloom(p, loud = 0.5) {             // only on open ground, and not one on top of another
    const y = Math.round(p.y + R), L = mem.stage.level; if (!L.ground.some(([a, b]) => p.x > a + 14 && p.x < b - 14) || p.x < -200) return; const top = L.blocks.find(([a, b, h]) => p.x > a + 14 && p.x < b - 14 && y <= GY - h + 6), at = top ? GY - top[2] : GY;
    if (y > GY + 6 || mem.flowers.some((f) => Math.abs(f.x - p.x) < 17 && Math.abs(f.y - at) < 9)) return;
    mem.flowers.push({ x: p.x, y: at, i: p.i, born: mem.t, kind: mem.flowers.length % 3 ? "open" : "side", way: Math.random() < 0.5 ? -1 : 1, k: 0.72 + loud * 0.45 }); if (mem.flowers.length > 160) mem.flowers.shift();
  }

  // what happened -> sounds and flying bits. false: the same as in any other stage
  function fx(name, p, d, kit, stage) {
    if (mem.stage !== stage) begin(stage);
    const z = life(p), f = p.face, foot = p.y + R;
    if (name === "jump") { kit.sfx.jump(d); z.leap = true; z.yell = 0.3; z.loud = d; bloom(p, d); for (const s of [-1, 1]) dust(p.x + s * 12, foot - 4, s * 90, 0.8 + d * 0.4); return true; }
    if (name === "land") { for (const s of [-1, 1]) dust(p.x + s * 16, foot - 4, s * 120, 1); return true; }
    if (name === "butt") { kit.sfx.bonk(); z.yell = 0.22; z.loud = 0.6; if (p.ground) bloom(p, 0.4); bit("puff2", p.x - f * 34, p.y + 8, { vx: -f * 60, k: [0.5, 1.1], life: 0.32, way: f }); return true; }
    if (name === "crack") {
      kit.sfx.crack(); z.dizzy = 0.55; mem.shake = kit.calm ? 0 : 1; const x = d.x + d.w / 2, y = d.y + d.h / 2; bit("hit1", x - f * 26, y, { k: [0.5, 1.12], life: 0.26, a: any(-0.3, 0.3) });
      for (let i = 0; i < 8; i++) bit("plank" + i, x + any(-20, 20), y + any(-20, 20), { vx: f * any(-60, 380), vy: any(-620, -200), g: 1900, va: any(-11, 11), life: 1.5, k: [1, 1], a: any(0, 6) }); for (let i = 0; i < 3; i++) dust(x + any(-24, 24), y + 20, any(-90, 90), 1.1); return true;
    }
    if (name === "star") { kit.sfx.star(); bit("ring", d.x, d.y, { k: [0.3, 1.25], life: 0.42, va: 1.4, under: true }); for (let i = 0; i < 4; i++) bit("spark", d.x, d.y, { vx: any(-150, 150), vy: any(-190, 40), g: 260, k: [1.1, 0.5], life: any(0.35, 0.6), under: true }); return true; }
    if (name === "goal") { kit.sfx.win(); for (let i = 0; i < 16; i++) bit("petal" + (i % 3), p.x + any(-30, 60), p.y - 20, { vx: any(-230, 230), vy: any(-560, -180), g: 640, va: any(-7, 7), life: any(1, 1.7), k: [1.2, 1.2] }); return true; }
    return false;
  }
  // once a step of the stage: what the players leave behind
  function trail(stage, dt, kit) {
    if (mem.stage !== stage) begin(stage); mem.t = performance.now() / 1000; stepBits(dt);
    for (const p of stage.players) {
      const z = life(p), go = Math.abs(p.vx); live(p, z, dt); z.yell = Math.max(0, z.yell - dt);
      if (p.ground && go > 90) { z.step += go * dt; if (z.step > 62) { z.step = 0; dust(p.x - p.face * 22, p.y + R - 5, -p.face * 46, 0.55 + go / 900); } }
      if (p.walk && p.ground) { z.way += go * dt; if (z.way > 105) { z.way = 0; bloom(p, p.loud); } }
      if (z.y < SEA && p.y >= SEA && !p.dead) {                       // into the water
        kit.sfx.splash(); bit(["splash0", "splash1", "splash1", "splash2", "splash2"], p.x, SEA + 7, { k: [0.75, 1.1], life: 0.62 }); bit("ripple", p.x, SEA + 8, { k: [0.3, 1.3], life: 1.1 });
        for (let i = 0; i < 5; i++) bit("drops", p.x + any(-14, 14), SEA - 8, { vx: any(-130, 130), vy: any(-420, -190), g: 1500, k: [0.7, 0.45], life: 0.7, a: any(-0.4, 0.4) });
      }
      if (z.dead > 0 && p.dead <= 0) { z.wet = 1.5; bit("drops", p.x, p.y, { k: [1, 1], g: 900, life: 0.4 }); } z.dead = p.dead; z.y = p.dead > 0 ? 0 : p.y;
    }
  }

  // ---------- all of it ----------
  function scene(cx, stage, view, cam, kit, t, quiet) {        // quiet: for the picture in the water, without words
    const L = stage.level, seen = (a, b) => b > cam.x - 130 && a < cam.x + view.w + 130;
    if (quiet) garden(cx, view, cam, kit, t);
    for (const [a, b, h] of L.blocks) if (seen(a, b)) { const f = T.isle1, w = (b - a + 8) / (f[2] / PX); put(cx, "things", f, (a + b) / 2, GY - h - 0.5, w, Math.max(w, (h + 34) / (f[3] / PX))); }
    L.ground.forEach(([a, b], i) => { if (seen(a, b)) { const c = made.islands[i], x0 = a - PAST, sx = clamp((cam.x - 6 - x0) * made.s, 0, c.width - 1), ex = clamp((cam.x + view.w + 6 - x0) * made.s, sx + 1, c.width); cx.drawImage(c, sx, 0, ex - sx, c.height, x0 + sx / made.s, GY, (ex - sx) / made.s, c.height / made.s); } });
    for (const b of mem.boards) if (seen(b.x, b.x + b.w)) sign(cx, b, quiet);
    if (seen(L.goal, L.goal + 90)) goal(cx, L.goal, t, kit);
    for (const f of mem.flowers) if (seen(f.x, f.x)) flower(cx, f, t);
    for (const c of stage.crates) if (!c.broken && seen(c.x, c.x + c.w)) thing(cx, "crate", c.x + c.w / 2, c.y + c.h / 2 + 1);
    stage.stars.forEach((s, i) => { if (s.by < 0 && seen(s.x, s.x)) star(cx, s, i, t, kit); });
    if (!quiet) drawBits(cx, true);
    for (let i = stage.players.length - 1; i >= 0; i--) if (seen(stage.players[i].x, stage.players[i].x)) player(cx, stage.players[i], t, kit, stage);       // the first player in front
  }
  const DEEP = 0.85;                          // how much shorter things are in the water than above it
  function water(cx, stage, view, cam, kit, t) {        // the sea in front, with everything above it upside down in it
    const { x, y, k } = made.skyAt, sky = made.sky, q = sky.width / (SKY.w * k), deep = cam.y + view.h - SEA, wave = kit.calm ? 0 : 1; if (deep <= 0) return;
    for (let d = 0; d < deep; d += 5) { const h = Math.min(5, deep - d) + 0.6, off = wave * Math.sin(t * 0.9 + d * 0.22) * (1 + d * 0.02); cx.drawImage(sky, 0, clamp((SEA + d - y) * q, 0, sky.height - h * q), sky.width, h * q, x + off - 4, SEA + d, SKY.w * k + 8, h); }
    // the picture in the water: small, upside down, bluer, then laid out row by row, each a little to the side; whole pixels only, or the rows would show
    const q2 = made.s / 2, PADX = 16, high = 230, W = Math.ceil((view.w + 2 * PADX) * q2), Hh = Math.ceil(Math.min(high * DEEP, deep + 2) * q2);
    if (!made.mirror || made.mirror[0].width !== W || made.wavy[0].height !== Hh) { made.mirror = sheet(W, high * q2); made.wavy = sheet(W, Hh); }
    const [m, p] = made.mirror, [w, o] = made.wavy, left = cam.x - PADX;
    p.setTransform(1, 0, 0, 1, 0, 0); p.globalCompositeOperation = "source-over"; p.clearRect(0, 0, W, m.height); p.setTransform(q2, 0, 0, -q2, -left * q2, SEA * q2); scene(p, stage, view, cam, kit, t, true);
    p.setTransform(1, 0, 0, 1, 0, 0); p.globalCompositeOperation = "source-atop"; p.fillStyle = "rgba(74,112,240,.40)"; p.fillRect(0, 0, W, m.height);
    o.globalCompositeOperation = "source-over"; o.clearRect(0, 0, W, Hh);
    for (let r = 0; r < Hh; r++) { const d = r / q2, off = wave * (Math.sin(t * 2 + d * 0.21) * (1.2 + d * 0.05) + Math.sin(t * 3.1 + d * 0.57) * (0.9 + d * 0.022)) * q2, sy = Math.min(m.height - 1, Math.floor(r / DEEP)); o.drawImage(m, 0, sy, W, 1, Math.round(off), r, W, 1); }
    const fade = o.createLinearGradient(0, 0, 0, high * DEEP * q2); fade.addColorStop(0, "rgba(0,0,0,.82)"); fade.addColorStop(0.45, "rgba(0,0,0,.6)"); fade.addColorStop(1, "rgba(0,0,0,.12)"); o.globalCompositeOperation = "destination-in"; o.fillStyle = fade; o.fillRect(0, 0, W, Hh);
    cx.drawImage(w, left, SEA, W / q2, Hh / q2);
  }
  function badges(cx, stage, view, cam) {     // more than one player: their heads and stars in the corner
    const n = stage.players.length; if (n < 2) return; const r = 29, gap = 74, y = cam.y + view.h - 46;
    stage.players.forEach((p, i) => { const x = cam.x + view.w - 48 - (n - 1 - i) * gap, z = life(p), f = ArtFrames["char_" + who(p.i)][p.goalT ? "cheer" : p.dead > 0 ? "wet" : p.walk || z.yell > 0 ? "shout" : z.blink > 0 ? "blink" : "idle"];
      cx.fillStyle = "rgba(16,34,72,.55)"; cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.fill(); cx.save(); cx.beginPath(); cx.rect(x - 60, y - 90, 120, 90); cx.arc(x, y, r, 0, Math.PI); cx.clip(); put(cx, "char_" + who(p.i), f, x - 2, y + 34, 1); cx.restore();
      cx.lineWidth = 4; cx.strokeStyle = COLORS[p.i % 4]; cx.beginPath(); cx.arc(x, y, r, 0.1, Math.PI - 0.1); cx.stroke();
      cx.font = `28px ${WORDS.font}`; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.lineJoin = "round"; cx.lineWidth = 7; cx.strokeStyle = "#141821"; cx.strokeText(p.stars, x, y + 25); cx.fillStyle = "#fff"; cx.fillText(p.stars, x, y + 25); });
  }
  function over(cx, stage, view, cam, kit, t) {
    if (!loaded || !made.skyAt) return;
    if (made.level !== stage.level) { made.islands = stage.level.ground.map(([a, b]) => island(b - a + 2 * PAST)); made.level = stage.level; }
    scene(cx, stage, view, cam, kit, t, false); for (const p of stage.players) yell(cx, p, t, kit);
    water(cx, stage, view, cam, kit, t); drawBits(cx, false); badges(cx, stage, view, cam);
  }
  // boxes a shouted word keeps off
  function walls(stage) {
    const L = stage.level; return [...L.ground.map(([a, b]) => ({ x: a - PAST, y: GY, w: b - a + 2 * PAST, h: 300 })), ...L.blocks.map(([a, b, h]) => ({ x: a, y: GY - h, w: b - a, h })), ...stage.crates.filter((c) => !c.broken), ...(mem.stage === stage && mem.boards || [])];
  }
  const FRAME = { h: 640, w: 480 };           // a phone held upright still sees 480 units of the stage
  const WORDS = { font: "Jua, sans-serif", ink: "#141821", paper: "#ffffff", line: 0.1, least: 3, head: 56 };
  window.RunDraw = { frame: FRAME, camera, under, over, walls, fx, trail, words: WORDS, colors: COLORS, sea: SEA, ready };
})();
