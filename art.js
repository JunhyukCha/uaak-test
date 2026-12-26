// The pictures that every game shares: the four friends with all their faces and colours, stars, dust, splashes. Made with ElevenLabs and finished by us (README.md); the standard is design/art.md.
// This file loads the pictures, keeps them at the size they are shown, puts a drawing on its place and moves it. It knows no game: run_draw.js, ride_draw.js and mini_draw.js say what is where.
// Sizes are stage units, cx is a pen that already works in them. art/frames.js says where each drawing lies in its picture.
(() => {
  "use strict";
  const F = ArtFrames, PX = F.px, TAU = Math.PI * 2, { R } = Stage;
  const CAST = ["red", "blue", "green", "yellow"], COLORS = ["#ff5a57", "#3fa9ff", "#8fdc2f", "#ffcf1f"];
  const who = (i) => CAST[i % CAST.length], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), any = (a, b) => a + Math.random() * (b - a);
  const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };      // the same row of numbers every time
  const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; return [c, x]; };

  // ---------- pictures ----------
  // each is unpacked beside the game (createImageBitmap): the first time it is drawn nothing has to wait for it
  const plain = (n) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("no picture " + n)); i.src = `art/${n}.webp`; });
  const unpacked = async (n) => { const r = await fetch(`art/${n}.webp`); if (!r.ok) throw new Error("no picture " + n); return createImageBitmap(await r.blob()); };
  const img = {}, fetch1 = (n, tries = 5) => (window.createImageBitmap ? unpacked(n).catch(() => plain(n)) : plain(n)).then((i) => { img[n] = i; },
    (e) => { if (!tries) throw e; return new Promise((ok) => setTimeout(ok, 800)).then(() => fetch1(n, tries - 1)); });      // a bad connection: once more
  const load = (names) => Promise.all(names.map((n) => fetch1(n))), has = (n) => !!img[n];
  let loaded = false; const ready = load([...CAST.map((n) => "char_" + n), "things"]).then(() => { loaded = true; });
  // the friends are inked three times and the three take turns: the line lives a little, as in a cartoon drawn by hand. The other two inks come later than everything else.
  // Phones do without them (their memory is small), and who asked for less movement sees one ink
  const SOFT = matchMedia("(prefers-reduced-motion:reduce)"), TURN = 130; let inks = 1;        // TURN: milliseconds one ink is shown
  if (!SOFT.matches && !matchMedia("(pointer:coarse)").matches) ready.then(() => load(CAST.flatMap((n) => [1, 2].map((v) => `char_${n}_${v}`)))).then(() => { inks = 3; }, () => {});
  const inked = (i) => (SOFT.matches ? 0 : (Math.floor(performance.now() / TURN) + i) % inks);
  let scale = 0, made = {}, other = { scale: 0, made: {} };                   // the pictures at the size they are shown: made once, thrown away when the size of the screen changes. The size before this one is kept too: small pictures of games are made while the big one goes on
  function size(s) { if (s === scale) return false; const was = { scale, made }; made = other.scale === s ? other.made : {}; scale = s; other = was; return true; }
  const fine = (name) => F.fine[name] || PX;           // picture pixels in one stage unit
  function fit(name) {                        // a whole picture at the size it is shown, so that small drawings do not flicker
    if (!made[name]) { const i = img[name], k = Math.min(1, scale / fine(name)), [c, x] = sheet(i.width * k, i.height * k); x.drawImage(i, 0, 0, i.width * k, i.height * k); made[name] = { c, k }; }
    return made[name];
  }
  function put(cx, name, f, x, y, w = 1, h = w) {      // drawing f with its own point on (x, y), w and h times as big
    const { c, k } = fit(name), u = 1 / fine(name); cx.drawImage(c, f[0] * k, f[1] * k, f[2] * k, f[3] * k, x - f[4] * u * w, y - f[5] * u * h, f[2] * u * w, f[3] * u * h);
  }
  const thing = (cx, n, x, y, w, h) => put(cx, "things", F.things[n], x, y, w, h);
  function turned(cx, n, x, y, a, w = 1, h = w) { cx.save(); cx.translate(x, y); cx.rotate(a); thing(cx, n, 0, 0, w, h); cx.restore(); }
  function tinted(cx, n, color, x, y, k = 1) {         // a small drawing in another colour: its white takes the colour, the ink stays ink
    const f = F.things[n], key = n + color;
    if (!made[key]) { const { c, k: q } = fit("things"), [o, p] = sheet(f[2] * q, f[3] * q), part = () => p.drawImage(c, f[0] * q, f[1] * q, f[2] * q, f[3] * q, 0, 0, o.width, o.height); part(); p.globalCompositeOperation = "multiply"; p.fillStyle = color; p.fillRect(0, 0, o.width, o.height); p.globalCompositeOperation = "destination-in"; part(); made[key] = o; }
    cx.drawImage(made[key], x - (f[4] / PX) * k, y - (f[5] / PX) * k, (f[2] / PX) * k, (f[3] / PX) * k);
  }
  const star = (cx, x, y, a = 0, k = 1) => turned(cx, "star", x, y, a, k);

  // ---------- the four friends ----------
  function friend(cx, i, pose, x, y, w, h) { const n = "char_" + who(i), v = inked(i); put(cx, v ? `${n}_${v}` : n, F[n][pose], x, y, w, h); }        // (x, y): between the feet
  // which drawing fits what the rules say about a player (mouth, squash, ...). 달리기 has more to tell and chooses for itself.
  function poseOf(p, t) {
    if (p.mouth === "wave") return "odd";
    if (p.goalT) return "cheer";
    if (p.mouth === "o" && p.squash > 0.3) return "breath";
    if (!p.ground) return p.vy > 330 ? "fall" : "jump";
    if (p.mouth !== "smile") return "shout";
    return ((t + p.i * 0.83) * 0.31) % 1 < 0.035 ? "blink" : "idle";
  }
  // a player whose middle is at p.x, p.y, as in the rules; its feet are R lower
  function blob(cx, p, t, calm, pose = poseOf(p, t)) {
    if (!loaded) return; const still = pose === "idle" || pose === "blink", held = p.walk && pose === "shout";
    const breath = calm || !still ? 0 : Math.sin(t * 3.2 + p.i * 1.3) * 0.016, loud = calm || !held ? 0 : Math.sin(t * 55) * 0.014 * p.loud, wob = calm ? 0 : Math.sin(t * 40) * p.wob * 0.09, sq = p.squash * 0.16;
    cx.save(); cx.translate(p.x, p.y + R + 1.5); cx.scale(p.face || 1, 1);
    cx.save(); cx.scale(1 + sq * 0.8 - breath + loud + wob, 1 - sq + breath - loud - wob); friend(cx, p.i, pose, 0, 0); cx.restore();
    if (held || p.mouth === "teeth") { cx.translate(0, -R - 9.5); cx.rotate(-0.12); thing(cx, "yell", 35, 0, (held ? 0.55 + p.loud * 0.6 : 0.9) * (calm ? 1 : 0.88 + 0.16 * Math.sin(t * 34))); }       // three strokes out of the mouth, longer when it is louder
    cx.restore();
  }

  // ---------- flying bits ----------
  // n: one name or a row of names it goes through, g: how fast it falls, k: size at the start and at the end, under: behind the players, c: another colour
  const DUST = ["puff0", "puff1", "puff3", "puff4"], WHITE = ["#fff", "#ffffff", "#fffaf0"], WET = ["#6fcdf0", "#c9effb"];
  const WAVE = 0.42;                          // seconds a shout takes to get as far as it can be heard
  function createBits(gone = () => false, show = thing) {        // gone(b): this one has left the picture; show(cx, name, x, y, size) draws one
    let list = [], waves = [];
    const add = (n, x, y, o = {}) => { list.push({ n: [].concat(n), x, y, vx: 0, vy: 0, g: 0, a: 0, va: 0, t: 0, life: 0.45, k: [1, 1], way: 1, under: false, ...o }); if (list.length > 140) list.shift(); };
    return {
      add, clear() { list = waves = []; },
      dust: (x, y, vx = 0, k = 1) => add(DUST, x, y, { vx: vx + any(-20, 20), vy: any(-34, -8), k: [0.5 * k, k], life: any(0.34, 0.5), way: vx > 0 ? -1 : 1 }),
      puff(x, y, n, color) { const wet = WET.includes(color), c = wet || !color || WHITE.includes(color) ? null : color; for (let i = 0; i < (wet ? n / 2 : n); i++) add(wet ? "drops" : DUST, x, y, { vx: any(-130, 130), vy: any(-180, 0), g: 300, a: wet ? any(-0.5, 0.5) : 0, k: wet ? [0.7, 0.4] : [0.45, any(0.6, 1)], life: any(0.4, 0.55), way: Math.random() < 0.5 ? -1 : 1, c }); },
      wave(x, y, reach, i) { waves.push({ x, y, reach, c: COLORS[i % 4], t: 0 }); },        // how far a shout is heard
      step(dt) { for (const w of waves) w.t += dt; waves = waves.filter((w) => w.t < WAVE); for (const b of list) { b.t += dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; } list = list.filter((b) => b.t < b.life && !gone(b)); },
      draw(cx, under = false) {
        if (!under) for (const w of waves) { const q = 1 - (1 - w.t / WAVE) ** 3, r = w.reach * q, k = (0.7 + w.reach / 300) * (w.t > WAVE * 0.75 ? (1 - w.t / WAVE) * 4 : 1), n = Math.round(clamp(w.reach / 26, 7, 14)); for (let j = 0; j < n; j++) { cx.save(); cx.translate(w.x, w.y); cx.rotate((j / n) * TAU); tinted(cx, "yell", w.c, r - 14 * k, 0, k); cx.restore(); } }
        for (const b of list) { if (b.under !== under) continue; const q = b.t / b.life, k = (b.k[0] + (b.k[1] - b.k[0]) * (1 - (1 - q) ** 3)) * (q > 0.8 ? (1 - q) / 0.2 : 1); if (k > 0.02) { cx.save(); cx.translate(b.x, b.y); cx.scale(b.way, 1); cx.rotate(b.a); const n = b.n[Math.min(b.n.length - 1, Math.floor(q * b.n.length))]; if (b.c) tinted(cx, n, b.c, 0, 0, k); else show(cx, n, 0, 0, k); cx.restore(); } }
      },
    };
  }

  // a star is taken: a ring and four sparks
  const sparkle = (bits, x, y) => { bits.add("ring", x, y, { k: [0.3, 1.25], life: 0.42, va: 1.4, under: true }); for (let i = 0; i < 4; i++) bits.add("spark", x, y, { vx: any(-150, 150), vy: any(-190, 40), g: 260, k: [1.1, 0.5], life: any(0.35, 0.6), under: true }); };

  window.Art = { px: PX, R, TAU, CAST, COLORS, who, clamp, any, rng, sheet, img, load, has, ready, get loaded() { return loaded; }, size, get scale() { return scale; }, fit, put, thing, turned, tinted, friend, blob, star, sparkle, createBits };
})();
