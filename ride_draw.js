// How 욕조 타기 (ride.js) looks and sounds: a stone road hung with lanterns, high over a valley asleep, and a hot spring at its end.
// It draws what ride.js knows and changes nothing there. Every picture comes out of art/ (made with ElevenLabs, see README.md); this file lays the road along its bends, puts everything else on its place, moves it and adds the light.
// Sizes are stage units. art/frames.js says where each drawing lies in its picture. kit comes from game.js, as for the other looks.
(() => {
  "use strict";
  const { ride_road: Q, ride_things: T, ride_far: F } = ArtFrames, { TAU, clamp, any, rng, sheet, img, put } = Art, FONT = Shout.LOOK.font;
  const FRAME = { h: 760, w: 560 };           // how much of the road a wide screen and a phone held upright see
  const TUB_AT = 0.74;                         // the tub sits this far down the screen: the rest is road to come
  const DARK = "#1b2560";                      // the night where no picture is
  const SCENE = 3590;                          // the place on the road that the small picture of 골라 하기 shows
  const mix = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k), wrap = (v, n) => ((v % n) + n) % n;
  let loaded = false; const ready = Promise.all([Art.ready, Art.load(["ride_road", "ride_things", "ride_far", "ride_valley"])]).then(() => { loaded = true; });
  const thing = (cx, n, x, y, w, h) => put(cx, "ride_things", T[n], x, y, w, h), far = (cx, n, x, y, w, h) => put(cx, "ride_far", F[n], x, y, w, h);

  function camera(stage, view, cam, dt) {
    const c = stage.car, x = mix(c.x, stage.road.mid(c.d + 260), 0.55) - view.w / 2, y = -c.d - Math.cos(c.a) * c.v * 0.2 - view.h * TUB_AT, k = cam.x === null ? 1 : Math.min(1, dt * 5);
    if (c.dead > 0 && cam.x !== null) return;                                                    // look at the fall until it is over
    cam.x = cam.x === null ? x : cam.x + (x - cam.x) * k; cam.y = cam.y === null ? y : cam.y + (y - cam.y) * k;
  }

  // ---------- which piece of the painted strips lies where ----------
  // Both strips run to the right and are Q.high units from leaf to leaf. Laid along the road they are drawn so big that the edge of their grass lies on the edge the stage knows.
  const HALF = 141;                            // from the middle of a strip to the edge of its grass
  const SLIM = 195;                            // a road narrower than this gets the narrow strip
  const CAP = 22;                              // the loose stones and leaves at the end of a strip reach this far past the edge the stage knows
  const STEP = 4;
  const sizeAt = (road, d) => (road.width(d) * Math.cos(road.bend(d)) / 2 + 6) / HALF;
  const seams = (from, to) => Q.joins.filter((j) => j[0] === from && j[2] === to), INTO = seams(0, 0), THIN = seams(0, 1), WIDE = seams(1, 0);
  // the seams of the wide strip into itself that make the way from x0 to x1 this long and show the least; show: how much they do
  function fill(L, x0, x1) {
    const first = [], ROOM = 110, W = Q.long[0]; let best = [], least = Infinity;
    while (L > 3 * W) { const j = INTO.filter((q) => q[1] - q[3] > 1000)[first.length % 4]; L -= j[1] - x0; x0 = j[3]; first.push(j); }                                // very long: big loops first
    const most = L > 1.6 * W ? 3 : 2, rate = (len, list) => { const c = Math.abs(Math.log(len / L)) * 90 + list.reduce((sum, j) => sum + j[5] - 21, 0); if (c < least) { least = c; best = list; } };
    const add = (len, x, list) => { if (x1 > x + (list.length ? ROOM : 20)) rate(len + x1 - x, list); if (list.length < most) for (const j of INTO) if (j[1] > x + ROOM && len + j[1] - x < 1.1 * L) add(len + j[1] - x, j[3], [...list, j]); };
    add(0, x0, []); return { list: first.concat(best), show: least };
  }
  function layPart(road, a, b, turned) {
    const N = Math.ceil((b - a) / STEP), step = (b - a) / N, u = new Float32Array(N + 1), runs = [];                                                                // u: how much of a strip is used up at a + i * step
    for (let i = 0; i < N; i++) {
      const d = a + (i + 0.5) * step, s = road.width(d) < SLIM ? 1 : 0, r = runs[runs.length - 1]; u[i + 1] = u[i] + step / Math.cos(road.bend(d)) / sizeAt(road, d);
      if (r && r.s === s) r.L = u[i + 1] - r.at; else runs.push({ s, at: u[i], L: u[i + 1] - u[i] });
    }
    // where each run leaves its strip (out) and enters the next one: the narrow strip is chosen first, so that the wide ones beside it come out right too
    runs.forEach((r, n) => {
      if (!r.s) return; const before = runs[n - 1], after = runs[n + 1]; let least = Infinity;
      const ins = before ? THIN.map((j) => [j, j[5] - 21 + fill(before.L, n > 1 ? runs[n - 2].out[3] : 0, j[1]).show]) : [[null, 0]], outs = after ? WIDE.map((j) => [j, j[5] - 21 + (n + 2 < runs.length ? 0 : fill(after.L, j[3], Q.long[0]).show)]) : [[null, 0]];
      for (const [i, ci] of ins) for (const [o, co] of outs) { const len = (o ? o[1] : Q.long[1]) - (i ? i[3] : 0), c = len > 0 ? Math.abs(Math.log(len / r.L)) * 90 + ci + co : Infinity; if (c < least) { least = c; r.into = i; r.out = o; } }
      if (before) before.out = r.into; if (after) after.into = r.out;
    });
    const pieces = [];                         // one after another: strip s from its x on, beginning at u, stretched by k; seam: how the line between it and the one before runs across the road
    for (const r of runs) {
      const x0 = r.into ? r.into[3] : 0, x1 = r.out ? r.out[1] : Q.long[r.s], inner = r.s ? [] : fill(r.L, x0, x1).list, k = r.L / inner.reduce((len, j) => len + j[1] - j[3], x1 - x0); let x = x0, at = r.at, seam = r.into;
      for (const j of [...inner, null]) { pieces.push({ s: r.s, x, u: at, k, seam: seam && seam[4] }); if (j) { at += (j[1] - x) * k; x = j[3]; seam = j; } }
    }
    return { a, b, step, u, turned, pieces };
  }
  const used = (part, d) => { const v = clamp((d - part.a) / part.step, 0, part.u.length - 1.001), i = Math.floor(v); return mix(part.u[i], part.u[i + 1], v - i); };
  const edgeOf = (road, d, side, out = 0) => { const a = road.bend(d), r = (road.width(d) * Math.cos(a)) / 2 + out; return [road.mid(d) + side * Math.cos(a) * r, -d + side * Math.sin(a) * r]; };      // a place at the left (-1) or right (1) edge, out units outside it

  // ---------- what stands along the road and floats beside it: always at the same places ----------
  function dress(road, level) {
    const v = rng(11), lamps = [], stones = [], plants = [], rocks = [], clouds = []; let side = 1;
    const ends = (d, room) => road.parts.every(([a, b]) => d < a + room || d > b - room), ducks = (d) => level.ducks.some(([q, rows]) => d > q - 60 && d < q + rows * 72);
    const read = (d) => level.stars.some(([q]) => Math.abs(q - d - 45) < 62) || level.signs.some(([q, , way]) => d + 45 > q - 62 && d + 45 < q + (way ? 128 : 62));      // a lantern would hang before a star or a word
    for (let d = 60; d < level.goal - 150; d += 108 + v() * 26) {
      side = -side; if (ends(d, 44)) continue; const slim = road.width(d) < SLIM;
      if (slim || ducks(d) || read(d)) stones.push({ d, side, n: "shrine", way: side, k: slim ? 0.85 : 1, out: slim ? 4 : -4 });      // a small one of stone, at the very edge
      else lamps.push({ d, side, post: v() < 0.6 ? 0 : 1, lamp: v() < 0.6 ? 0 : 1, k: 0.94 + v() * 0.12, ph: v() * TAU, a: 0, v: 0 });
    }
    for (let d = 0; d < level.goal; d += 5) if (road.width(d) < SLIM !== road.width(d + 5) < SLIM && !ends(d, 30)) { const way = road.width(d) < SLIM ? -1 : 1; for (const q of [-1, 1]) for (const [at, n] of [[38, 0], [4, 2]]) plants.push({ d: d - way * at, side: q, n: "bush" + n, way: -q, k: 1.2, out: -10 }); }      // where one strip goes over into the other
    const taken = (d, q, room) => [...lamps, ...stones].some((l) => l.side === q && Math.abs(l.d - d) < room);
    for (const q of [-1, 1]) for (let d = -200 + q * 20; d < level.goal - 70; d += 62 + v() * 80) if (!ends(d, 30) && !taken(d, q, 40)) { const bush = v() < 0.74; plants.push({ d, side: q, n: (bush ? "bush" : "tuft") + Math.floor(v() * 3), way: v() < 0.5 ? -1 : 1, k: 0.95 + v() * 0.4, out: bush ? 2 : -14 }); }
    plants.push(...stones); plants.sort((a, b) => b.d - a.d);
    const lights = [...lamps, ...stones].map((l) => edgeOf(road, l.d, l.side, l.n ? -26 : -40)); for (const q of [-1, 1]) lights.push([road.mid(level.goal) + q * 128, -level.goal + 30]);        // the places they shine on, and the two of the gate
    // far below, so slower than the road (near: 1 = as fast). They keep off the line of the road: a gap has to look like a gap
    for (let d = 420; d < level.goal - 300; d += 560 + v() * 260) { side = -side; rocks.push({ d, x: road.mid(d) + side * (road.width(d) / 2 + 200 + v() * 190), n: "rock" + (rocks.length % 5), k: 0.8 + v() * 0.3, near: 0.72 }); }
    for (let d = -500; d < level.goal + 1300; d += 170 + v() * 190) { const n = Math.floor(v() * 7), k = 1.7 + v() * 0.8, q = v() < 0.5 ? -1 : 1; clouds.push({ d, x: road.mid(d) + q * (road.width(d) / 2 + (F["cloud" + n][2] / 3.4) * k + 14 + v() * 260), n: "cloud" + n, k, near: 0.5 + (k - 1.7) * 0.2, ph: v() * TAU }); }
    return { lamps, lights, plants, rocks, clouds };
  }
  const plans = new WeakMap(), planOf = ({ road, level }) => { if (!plans.has(level)) plans.set(level, { parts: road.parts.map(([a, b], n) => layPart(road, a - CAP, b + CAP, n % 2 === 1)), ...dress(road, level) }); return plans.get(level); };

  // ---------- the road as pictures: made piece by piece, a little every frame, each before it is seen ----------
  const LONG = 380, FADE = 16;                 // so much of the road in one picture, and how far it goes over softly into the next one
  const SIDE = 18, FRONT = 62;                 // how much of the wall is seen at an edge that runs up the screen, and below one that faces the viewer
  const NIGHT = "#8480b4", LIT = 165;          // the light away from the lanterns, and how far one shines
  let own = { s: 0, level: null }, spare = own;            // the pictures of two sizes: the small ones of 골라 하기 are made while the big one goes on
  function storeOf(s, level) {                 // m: the finished pieces, tools: canvases used again and again, free: those of pieces gone by, job: the piece in the making
    const fits = (o) => o.s === s && o.level === level;
    if (!fits(own)) { [own, spare] = [spare, own]; if (!fits(own)) own = { s, level, m: new Map(), tools: {}, free: [], job: null, walls: ["wall0", "wall1"].map((n) => { const [x, y, w, h] = Q.at[n], k = s / Q.px[0], [c, p] = sheet(w * k, h * k); p.drawImage(img.ride_road, x, y, w, h, 0, 0, w * k, h * k); return c; }) }; }
    return own;
  }
  function clean(c, w, h) { c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); const p = c.getContext("2d"); p.imageSmoothingQuality = "high"; return [c, p]; }      // the same canvas, empty and of this size
  const tool = (store, n, w, h) => clean(store.tools[n] || (store.tools[n] = document.createElement("canvas")), w, h);
  function flat(store, part, u0, u1, q) {      // this piece of the road still straight: q picture pixels a unit of the strip
    const H = Q.high, [c, p] = tool(store, "flat", (u1 - u0) * q, H * q); p.scale(q, q); if (part.turned) { p.translate(0, H); p.scale(1, -1); } p.translate(-u0, 0);
    part.pieces.forEach((e, n) => {            // each ends a little after its seam, so that nothing shows through
      const next = part.pieces[n + 1]; if (e.u > u1 + 90 || (next && next.u < u0 - 90)) return;
      const line = (z, more) => { const l = z.seam.map((v, i) => [z.u + v * z.k + more, i * 12]); return [[l[0][0], -9], ...l, [l[l.length - 1][0], H + 9]]; }, straight = (u) => [[u, -9], [u, H + 9]];
      p.save(); p.beginPath(); for (const [x, y] of [...(e.seam ? line(e, 0) : straight(u0 - 99)), ...(next ? line(next, 2) : straight(u1 + 99)).reverse()]) p.lineTo(x, y); p.clip();
      const [sx, sy, , sh] = Q.at[e.s ? "narrow" : "wide"], f = Q.px[e.s], from = clamp(e.x + (u0 - 90 - e.u) / e.k, 0, Q.long[e.s]), to = clamp(e.x + (u1 + 90 - e.u) / e.k, 0, Q.long[e.s]);
      if (to > from) p.drawImage(img.ride_road, sx + from * f, sy, (to - from) * f, sh, e.u + (from - e.x) * e.k, 0, (to - from) * e.k, H); p.restore();
    });
    return c;
  }
  function* paint(stage, n, store) {           // piece n of the road. It rests at every yield, so that the game never waits for it
    const { road, level } = stage, P = planOf(stage), { s } = store, a = n * LONG, b = a + LONG, hair = 2 / s; let x0 = Infinity, x1 = -Infinity, k = 0;
    for (let d = a - 60; d <= b + 60; d += 20) { const m = road.mid(d), w = road.width(d) / 2 + 60; x0 = Math.min(x0, m - w); x1 = Math.max(x1, m + w); }
    const y0 = -b - 120, y1 = -a + 150, [c, p] = tool(store, "road", (x1 - x0) * s, (y1 - y0) * s), W = c.width, H = c.height, inStage = (q, z = s) => q.setTransform(z, 0, 0, z, -x0 * z, -y0 * z);
    for (const [i, part] of P.parts.entries()) {
      const from = Math.max(a - 2, part.a), to = Math.min(b + FADE, part.b); if (from >= to) continue;
      // the walls first: thin upright strokes of the painted wall, one beside the other along both edges
      const wall = store.walls[i % 2], long = wall.width / s, high = wall.height;
      for (const side of [-1, 1]) for (let d = Math.max(from, part.a + CAP); d < Math.min(to, part.b - CAP); d += hair) {
        const t = road.bend(d), oy = side * Math.sin(t), ox = side * Math.cos(t), [ex, ey] = edgeOf(road, d, side, -3), end = ease(clamp(Math.min(part.b - CAP - d, d - part.a - CAP + 4) / 34, 0, 1)), low = Math.max(0, oy);
        const vx = ox * SIDE * end, vy = (oy * SIDE + FRONT * ease(Math.min(1, low * 1.5))) * end, q = used(part, d) % (2 * long), col = (q < long ? q : 2 * long - q) * s;
        p.setTransform(Math.sin(t), -Math.cos(t), (vx * s) / high, (vy * s) / high, (ex - x0) * s, (ey - y0) * s); p.drawImage(wall, clamp(col, 0, wall.width - 6), 0, 5, high, 0, 0, hair * s / Math.cos(t) + 2.5, high); if (++k % 24 === 0) yield;
      }
      if (part.a > a - 90 && part.a < b + 90 && i) { const d = part.a + CAP, w = road.width(d) + 22, f = Q.at["front" + (i % 2)], h = Q.wall * 0.74; inStage(p); p.drawImage(img.ride_road, ...f, road.mid(d) - w / 2, -d - 16, w, h); }
      const u0 = used(part, from) - 3, u1 = used(part, to) + 12, q = s * 1.02, strip = flat(store, part, u0, u1, q); yield;
      for (let d = from; d < to; d += hair) {
        const t = road.bend(d), z = sizeAt(road, d) / q, sin = Math.sin(t) * z * s, cos = Math.cos(t) * z * s, r = (Q.high / 2) * q, sx = (used(part, d) - u0) * q, sw = Math.min(strip.width - sx, (hair / Math.cos(t) / z) * 1.45 + 1.6); if (sw <= 0) break;
        p.setTransform(sin, -cos, cos, sin, (road.mid(d) - x0) * s - cos * r, (-d - y0) * s - sin * r); p.drawImage(strip, sx, 0, sw, strip.height, 0, 0, sw, strip.height); if (++k % 24 === 0) yield;
      }
    }
    inStage(p); for (const q of P.plants) if (q.d > a - 60 && q.d < b + 60) { const [x, y] = edgeOf(road, q.d, q.side, q.out); p.save(); p.translate(x, y + 12); p.scale(q.way, 1); thing(p, q.n, 0, 0, q.k); p.restore(); }
    yield;
    // night and lantern light: a small soft picture of the light is laid over it
    const [l, lp] = tool(store, "light", W / 5, H / 5); lp.fillStyle = NIGHT; lp.fillRect(0, 0, l.width, l.height); inStage(lp, s / 5); lp.globalCompositeOperation = "lighter";
    for (const [x, y] of P.lights) if (-y > a - 330 && -y < b + 330) { const g = lp.createRadialGradient(x, y, 0, x, y, LIT); g.addColorStop(0, "rgba(150,112,40,1)"); g.addColorStop(0.35, "rgba(120,84,26,.8)"); g.addColorStop(1, "rgba(80,50,20,0)"); lp.fillStyle = g; lp.fillRect(x - LIT, y - LIT, 2 * LIT, 2 * LIT); }
    const [out, o] = clean(store.free.pop() || document.createElement("canvas"), W, H); o.fillStyle = "#12102a"; o.fillRect(0, 0, W, H); o.drawImage(c, 0, 0); yield;
    o.globalCompositeOperation = "multiply"; o.drawImage(l, 0, 0, W, H); yield; o.globalCompositeOperation = "destination-in"; o.drawImage(c, 0, 0); yield;
    const g = o.createLinearGradient(0, 0, 0, -FADE); g.addColorStop(0.1, "rgba(0,0,0,0)"); g.addColorStop(0.8, "#000"); inStage(o); o.translate(road.mid(b), -b); o.rotate(road.bend(b)); o.globalCompositeOperation = "destination-out"; o.fillStyle = g; o.fillRect(-400, -300, 800, 300);
    return { c: out, x: x0, y: y0 };
  }
  function drawRoad(cx, stage, from, to, s) {
    const store = storeOf(s, stage.level), a = Math.floor(from / LONG), b = Math.floor(to / LONG), last = Math.floor(stage.road.end / LONG), { m } = store;
    const begun = (n) => (store.job && store.job.n === n ? store.job : (store.job = { n, run: paint(stage, n, store) })), work = (job, steps) => { let r; do r = job.run.next(); while (!r.done && --steps); if (r.done) { m.set(job.n, r.value); store.job = null; } };
    for (const [n, q] of m) if (n < a - 1 || n > b + 1) { m.delete(n); store.free.push(q.c); }
    for (let n = Math.min(b, last); n >= a; n--) { if (!m.has(n)) work(begun(n), Infinity); const q = m.get(n); cx.drawImage(q.c, q.x, q.y, q.c.width / s, q.c.height / s); }
    if (b < last && !m.has(b + 1)) { work(begun(b + 1), 3); if (store.job && store.tools.road) { const [, p] = tool(store, "drop", 1, 1); p.drawImage(store.tools.road, 0, 0, 1, 1, 0, 0, 1, 1); } }      // looking at one point of it makes a browser without a graphics card draw it now, not all at once later
  }
  // words painted on the road, the way real roads do it: they are read on the way and never stand in front of anything
  function signs(cx, stage, kit, from, to) {
    const { road, level } = stage; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.lineJoin = "round";
    for (const [d, raw, way] of level.signs) {
      if (d < from - 200 || d > to + 40) continue; const text = kit.say(raw), room = road.width(d) * Math.cos(road.bend(d)) - 86;
      cx.save(); cx.translate(road.mid(d), -d); cx.rotate(road.bend(d)); cx.font = "54px Jua, sans-serif"; const size = Math.min(54, (54 * room) / cx.measureText(text).width); cx.font = `${size}px Jua, sans-serif`;
      cx.lineWidth = size * 0.19; cx.strokeStyle = "rgba(38,24,58,.72)"; cx.strokeText(text, 0, 1.5); cx.fillStyle = "#fff4dc"; cx.fillText(text, 0, 0); cx.restore();
      if (way) { const e = d + 64; cx.save(); cx.translate(road.mid(e), -e); cx.rotate(road.bend(e)); cx.scale(way, 1); thing(cx, "arrow", 0, 0, 1.15); cx.restore(); }
    }
  }

  // ---------- light: soft round pictures of it. A lantern's is added to what is there, a firefly keeps its own colour ----------
  const round = (stops) => { const [c, p] = sheet(128, 128), g = p.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(([at, color]) => g.addColorStop(at, color)); p.fillStyle = g; p.fillRect(0, 0, 128, 128); return c; };
  const LAMP = round([[0, "rgba(255,190,90,.5)"], [0.32, "rgba(255,160,50,.36)"], [1, "rgba(255,120,20,0)"]]), FLY = round([[0, "#fffde0"], [0.2, "#ffec70"], [0.32, "rgba(255,216,56,.6)"], [0.6, "rgba(255,204,40,.14)"], [1, "rgba(255,200,40,0)"]]);
  function glow(cx, x, y, r, a, what = LAMP) {
    cx.globalAlpha = a; cx.drawImage(what, x - r, y - r, 2 * r, 2 * r);
  }
  const lit = (cx, draw) => { cx.save(); cx.globalCompositeOperation = "lighter"; draw(); cx.restore(); };

  // ---------- behind the shouted words: the valley, what floats over it, the road ----------
  const VALLEY = { w: 1280, h: 3840 };         // its picture: the start of the ride at the bottom, the end at the top
  let back = { c: document.createElement("canvas") };      // a part of it at the size it is shown, a bit larger than the screen: it goes by so slowly that this lasts for seconds
  function backdrop(cx, view, k, x, y) {       // x, y: the corner of the screen in the picture, k times as big
    const { s } = view, W = Math.ceil(view.w * s), H = Math.ceil(view.h * s), dx = Math.ceil(W * 0.05), dy = Math.ceil(H * 0.25), px = Math.round(x * s), py = Math.round(y * s);
    if (back.s !== s || back.W !== W || back.H !== H || back.k !== k || px < back.x || px > back.x + 2 * dx || py < back.y || py > back.y + dy) {
      const [c, p] = clean(back.c, W + 2 * dx, H + dy); back = { c, s, W, H, k, x: clamp(px - dx, 0, Math.max(0, VALLEY.w * k * s - c.width)), y: clamp(py - dy + 4, 0, Math.max(0, VALLEY.h * k * s - c.height)) }; back.x = Math.floor(back.x); back.y = Math.floor(back.y);
      p.drawImage(img.ride_valley, back.x / k / s, back.y / k / s, c.width / k / s, c.height / k / s, 0, 0, c.width, c.height);
    }
    cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(back.c, back.x - px, back.y - py); cx.restore();
  }
  function valley(cx, stage, view, cam, kit, t) {
    const mx = cam.x + view.w / 2, my = cam.y + view.h / 2, k = Math.max(1.22, (view.w + 130) / VALLEY.w), way = clamp(-(cam.y + view.h * TUB_AT) / (stage.level.goal + Ride.POND), 0, 1), spare = VALLEY.w * k - view.w;
    backdrop(cx, view, k, spare * clamp(0.5 + (mx + 220) / 1500, 0, 1), (VALLEY.h * k - view.h) * (1 - way));
    const P = planOf(stage), float = (q, draw) => { const x = mx + (q.x - mx) * q.near, y = my + (-q.d - my) * q.near; if (y > cam.y - 330 && y < cam.y + view.h + 330 && x > cam.x - 480 && x < cam.x + view.w + 480) draw(x, y); };
    cx.globalAlpha = 0.8; for (const q of P.clouds) float(q, (x, y) => far(cx, q.n, x + (kit.calm ? 0 : Math.sin(t * 0.09 + q.ph) * 34), y, q.k)); cx.globalAlpha = 1;
    for (const q of P.rocks) float(q, (x, y) => far(cx, q.n, x, y, q.k));
    cx.save(); for (let i = 0; i < 18; i++) {                     // fireflies
      const x = cam.x - 30 + wrap(i * 271 - cam.x * 0.85 + (kit.calm ? 0 : Math.sin(t * 0.7 + i * 2.1) * 26), view.w + 60), y = cam.y - 30 + wrap(i * 389 - cam.y * 0.85 + (kit.calm ? 0 : Math.cos(t * 0.5 + i * 1.3) * 22 - t * 6), view.h + 60); glow(cx, x, y, 8 + (i % 3) * 2, kit.calm ? 0.8 : 0.5 + 0.5 * Math.sin(t * 1.6 + i * 2.4), FLY); }
    cx.restore();
  }
  function under(cx, stage, view, cam, kit, t) {
    if (!loaded) { cx.fillStyle = DARK; cx.fillRect(cam.x, cam.y, view.w, view.h); cx.fillStyle = "#fff"; cx.font = `26px ${FONT}`; cx.textAlign = "center"; cx.fillText("그림 받는 중…", cam.x + view.w / 2, cam.y + view.h / 2); return; }
    if (mem.stage !== stage) begin(stage);
    const from = -(cam.y + view.h) - 60, to = -cam.y + 60, { road, level } = stage, g = level.goal; valley(cx, stage, view, cam, kit, t);
    if (to > g - 200) far(cx, "spring", road.mid(g), -g - Ride.POND, 1);
    if (sunk(stage.car)) tub(cx, stage, kit, t);
    drawRoad(cx, stage, from, to, view.s);
    if (to > g) { const w = road.width(g) - 74; thing(cx, "band", road.mid(g), -g, w / (T.band[2] / 3), 1); }
    signs(cx, stage, kit, from, to); if (to > g) pool(cx, stage, kit, t); bits.draw(cx, true); lamps(cx, stage, kit, t, from, to);
  }

  // ---------- the hot spring and the gate before it ----------
  const GATE = 40;                             // it stands this far before the goal: the last hop goes over its roof
  const FLOAT = [[-122, -30], [126, 4], [-92, 48]];      // toy ducks in the water, from the middle of the pool
  function pool(cx, stage, kit, t) {           // what floats and stands there, under the tub
    const x = stage.road.mid(stage.level.goal), y = -stage.level.goal - Ride.POND, c = stage.car, still = kit.calm ? 0 : 1, rock = c.wet ? 3 : 1;
    if (c.wet) thing(cx, "swirl", c.x, -c.d + 26, (stage.tub.w / 100) * (1.25 + 0.05 * still * Math.sin(t * 2.4)));
    FLOAT.forEach(([a, b], i) => { cx.save(); cx.translate(x + a, y + b + still * Math.sin(t * 2 + i * 2) * 2 * rock); cx.rotate(still * Math.sin(t * 1.7 + i) * 0.07 * rock); cx.scale(i % 2 ? -1 : 1, 1); thing(cx, "rubber", 0, 0, 1); cx.restore(); });
    thing(cx, "bucket", x - 98, y + 176, 1); thing(cx, "stool", x + 96, y + 182, 1); thing(cx, "towels", x + 96, y + 165, 0.8);
  }
  function steam(cx, stage, kit, t) {
    const x = stage.road.mid(stage.level.goal), y = -stage.level.goal - Ride.POND; cx.save();
    for (let i = 0; i < 6; i++) { const q = kit.calm ? 0.2 + i * 0.1 : (t * 0.16 + i / 6) % 1, at = [-128, 96, -60, 138, 40, -100][i]; cx.globalAlpha = 0.55 * Math.sin(q * Math.PI); thing(cx, "steam" + (i % 3), x + at + (kit.calm ? 0 : Math.sin(t * 0.8 + i * 2) * 8), y + 10 - (i % 3) * 22 - q * 120, 0.9 + q * 0.8); }
    cx.restore();
  }
  function gate(cx, stage, kit, t) {           // the cloth hangs from its pole in the wind: column by column, longer and shorter
    const f = T.gate, { c, k } = Art.fit("ride_things"), u = 1 / 3, x0 = stage.road.mid(stage.level.goal - GATE) - f[4] * u, y0 = -stage.level.goal + GATE - f[5] * u, [l, r, top, low] = [228, 968, 214, 358];
    const part = (x, y, w, h, tall = 1) => cx.drawImage(c, (f[0] + x) * k, (f[1] + y) * k, w * k, h * k, x0 + x * u, y0 + y * u, w * u, h * u * tall);
    part(0, 0, f[2], top); part(0, top, l, f[3] - top); part(r, top, f[2] - r, f[3] - top);
    for (let x = l; x < r; x += 6) part(x, top - 1, Math.min(7, r - x), low - top, kit.calm ? 1 : 1 + 0.05 * Math.sin(t * 2.6 + x * 0.021) + 0.03 * Math.sin(t * 4.1 + x * 0.05) - mem.flap * 0.4 * Math.exp(-(((x0 + x * u - stage.car.x) / 70) ** 2)));
    lit(cx, () => { for (const q of [-1, 1]) glow(cx, x0 + (f[4] + q * 510) * u, y0 + 305 * u, 82, 0.8); });
  }

  // ---------- in front of the shouted words ----------
  const HOOK = [[44, -73], [51, -71]];         // where a lantern hangs, from the foot of each post
  function lamps(cx, stage, kit, t, from, to) {
    const lights = [];
    for (const l of planOf(stage).lamps) {     // the posts lean out a little, all beams point over the road
      if (l.d < from - 40 || l.d > to + 20) continue; const [x, y] = edgeOf(stage.road, l.d, l.side, 0), [hx, hy] = HOOK[l.post], sway = l.a + (kit.calm ? 0 : Math.sin(t * 1.5 + l.ph) * 0.05);
      cx.save(); cx.translate(x, y + 6); cx.scale(-l.side * l.k, l.k); thing(cx, "post" + l.post, 0, 0); cx.translate(hx, hy); cx.rotate(-l.side * sway); thing(cx, "lamp" + l.lamp, 0, 0); cx.restore();
      lights.push([x - l.side * hx * l.k - Math.sin(sway) * 28, y + 6 + (hy + 30) * l.k, kit.calm ? 0.7 : 0.7 + 0.07 * Math.sin(t * 9 + l.ph * 5) + 0.05 * Math.sin(t * 23 + l.ph * 9)]);
    }
    lit(cx, () => { for (const [x, y, a] of lights) glow(cx, x, y, 84, a); });
  }
  const WAIT = ["duck_stare", "duck_side", "duck_bored", "duck_towel", "duck_side", "duck_sleep", "duck_stare", "duck_toy", "duck_side", "duck_bored"];
  const waits = (i) => WAIT[(i * 7) % WAIT.length], shade = (cx, x, y, rx, ry, a = 0) => { cx.fillStyle = "rgba(18,12,46,.36)"; cx.beginPath(); cx.ellipse(x, y, rx, ry, a, 0, TAU); cx.fill(); };
  function duck(cx, k, i, t, kit, c) {
    if (k.up) {                                // a fright, then off and up: it comes nearer to whoever looks down on it
      const n = k.up < 0.13 ? "duck_fright" : "fly" + (kit.calm ? 1 : Math.floor(t * 17 + i) % 4), big = 1 + k.up * 0.9; cx.save(); cx.translate(k.x, -k.d + 8 - k.up * 80); cx.scale(k.vx < 0 ? -big : big, big); thing(cx, n, 0, n[0] === "f" ? -24 : 0); cx.restore(); return;
    }
    const near = c.go && !c.dead && k.d - c.d < 270 && k.d > c.d; let n = waits(i); if (near && (n === "duck_sleep" || n === "duck_bored" || n === "duck_side")) n = "duck_stare";                       // here comes a tub
    const breath = kit.calm ? 0 : Math.sin(t * (n === "duck_sleep" ? 1.7 : 3.3) + i * 1.9) * 0.022, hop = kit.calm || n === "duck_sleep" ? 0 : Math.max(0, Math.sin(t * (near ? 9 : 2.2) + i * 2.7) - 0.8) * (near ? 26 : 34);
    shade(cx, k.x, -k.d + 9, 21, 6.5); cx.save(); cx.translate(k.x, -k.d + 11 - hop); cx.scale(k.face * (1 - breath), 1 + breath); thing(cx, n, 0, 0); cx.restore();
  }
  const gone = (c) => (c.dead > 0 ? 1 - c.dead / Config.tune.respawn : 0), sunk = (c) => gone(c) > 0.1;        // how far through a fall; from here on it is lower than the road
  const aside = (stage, q) => q * 60 * clamp((stage.car.x - stage.road.mid(stage.car.d)) / 60, -1, 1);                                 // it falls clear of the road
  function tub(cx, stage, kit, t) {
    const c = stage.car, { w, l, seats } = stage.tub, n = stage.players.length, q = gone(c); if (q > 0.85) return;
    if (!c.wet && !q) shade(cx, c.x - 4, -c.d + 12, w * (0.6 - c.z * 0.0008), l * (0.55 - c.z * 0.0008), c.a);                                                                      // how high it is
    const s = (1 + c.z / 420) * (1 - q), dive = c.wet && !kit.calm ? Math.sin(t * 3) * 0.03 : 0, rolls = !c.z && c.v && !c.wet && !q, shake = kit.calm || !rolls ? 0 : Math.sin(t * 55) * 0.9;
    cx.save(); cx.translate(c.x + shake + aside(stage, q), -c.d - c.z * 0.5 + (c.wet && !kit.calm ? Math.sin(t * 2.2) * 2 : 0)); cx.rotate(c.a + dive + (kit.calm ? 0 : q * 4)); cx.scale(s, s);
    const turn = clamp(stage.players.reduce((v, p) => v + p.walk, 0), -1, 1);
    if (!c.wet) for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { cx.save(); cx.translate(x * (w / 2 + 5), y * (l / 2 - 26)); if (y < 0) cx.rotate(turn * 0.4); thing(cx, "wheel", 0, 0, x, rolls && !kit.calm ? 1 + 0.05 * Math.sin(t * 50 + x + y) : 1); cx.restore(); }
    thing(cx, n > 2 ? "tub4" : "tub" + n, 0, 0);
    // everybody sits upright, whichever way the tub points, up to the belly in foam; those in front are drawn later, and in one row the left one: a cap hangs to the left
    const slosh = kit.calm ? 0 : Math.sin(t * 6) * 1.5 - Math.sin(c.a) * 7;
    const big = n > 2 ? 0.96 : 1.14;
    for (const [i, [x, y]] of [...seats.entries()].sort(([, a], [, b]) => a[1] - b[1] || b[0] - a[0])) {
      const p = stage.players[i]; if (!p) continue; cx.save(); cx.translate(x * 1.03, n > 2 && y < 0 ? y - 9 : y); cx.rotate(-c.a * 0.6); cx.scale(big, big);
      Art.blob(cx, { ...p, x: 0, y: -4, dead: 0 }, t, kit.calm, q ? "fall" : undefined); thing(cx, "foam" + (i % 5), slosh, 27, n > 2 ? 0.94 : 0.84, 0.76); cx.restore();
    }
    cx.restore();
  }
  function over(cx, stage, view, cam, kit, t) {
    if (!loaded || mem.stage !== stage) return;
    const from = -(cam.y + view.h) - 60, to = -cam.y + 60, seen = (d) => d > from && d < to, c = stage.car, end = to > stage.level.goal - 60;
    if (end && !c.wet) gate(cx, stage, kit, t);
    for (let i = stage.ducks.length - 1; i >= 0; i--) { const k = stage.ducks[i]; if (!k.up && seen(k.d)) duck(cx, k, i, t, kit, c); }                                                 // the far ones first
    stage.stars.forEach((s, i) => { if (s.by < 0 && seen(s.d)) Art.star(cx, s.x, s.y + (kit.calm ? 0 : Math.sin(t * 3 + i) * 4), kit.calm ? 0 : Math.sin(t * 2 + i * 1.7) * 0.12); });
    if (!sunk(c)) tub(cx, stage, kit, t); if (end && c.wet) gate(cx, stage, kit, t); if (end) steam(cx, stage, kit, t);
    stage.ducks.forEach((k, i) => { if (k.up && k.up < 2 && seen(k.d)) duck(cx, k, i, t, kit, c); }); bits.draw(cx);
  }

  // ---------- what the look remembers about a ride: nothing the rules need ----------
  const bits = Art.createBits(() => false, (cx, n, x, y, k) => (T[n] ? thing : Art.thing)(cx, n, x, y, k)), bit = bits.add, flake = () => "flake" + Math.floor(any(0, 9));
  let mem = { stage: null };                   // foam: seconds to the next flake on the road; gone: how far through a fall; flap: the cloth of the gate is pushed up
  function begin(stage) { bits.clear(); mem = { stage, foam: 0, gone: 0, flap: 0 }; for (const l of planOf(stage).lamps) l.a = l.v = 0; }
  const fling = (x, y, n, wide, up = 0) => { for (let i = 0; i < n; i++) bit(flake(), x + any(-wide, wide) * 0.4, y + any(-12, 12), { vx: any(-wide, wide) * 2.4, vy: any(-90, 60) - up, g: up ? 420 : 0, a: any(0, 6), va: any(-3, 3), k: [any(0.7, 1), 0.3], life: any(0.45, 0.8) }); };
  // what happened -> sounds and flying bits. false: the same as in any other stage
  function fx(name, p, d, kit, stage) {
    if (mem.stage !== stage) begin(stage); const c = stage.car, { w, l } = stage.tub, bx = c.x - (Math.sin(c.a) * l) / 2, by = -c.d + (Math.cos(c.a) * l) / 2;
    if (name === "jump") { kit.sfx.jump(d); fling(bx, by, 5 + Math.round(d * 5), w / 2, 90); for (const q of [-1, 1]) bits.dust(bx + q * w * 0.4, by, q * 90, 0.9 + d * 0.4); }
    else if (name === "land") { fling(c.x, by - 20, 6, w * 0.7, 60); for (const q of [-1, 1]) bits.dust(c.x + q * w * 0.55, by - 16, q * 130, 1.1); }
    else if (name === "honk") { kit.sfx.honk(); kit.wave(d.x, d.y, d.reach, p.i); }
    else if (name === "quack") {
      kit.sfx.quack(); const n = waits(stage.ducks.findIndex((k) => k.x === d.x && -k.d === d.y)), away = Math.sign(d.x - c.x) || 1;
      for (let i = 0; i < 3; i++) bit("feather" + Math.floor(any(0, 4)), d.x, d.y - 20, { vx: any(-90, 90), vy: any(-150, -40), g: 130, a: any(0, 6), va: any(-4, 4), k: [0.3, 1], life: any(0.7, 1.2) });
      if (n === "duck_towel") bit("towel", d.x, d.y - 46, { vx: away * 60, vy: -260, g: 620, va: away * 7, k: [1, 0.9], life: 1 }); if (n === "duck_toy") bit("rubber", d.x, d.y - 50, { vx: -away * 90, vy: -240, g: 700, va: -away * 9, k: [0.62, 0.62], life: 1 });
    }
    else if (name === "bump") { kit.sfx.bonk(); bit("hit1", d.x, d.y - 10, { k: [0.5, 1.2], life: 0.26, a: any(-0.3, 0.3) }); fling(c.x, -c.d - l / 2, 9, w / 2, 120); }
    else if (name === "star") { kit.sfx.star(); Art.sparkle(bits, d.x, d.y); }
    else if (name === "goal") { kit.sfx.win(); mem.flap = 1; for (let i = 0; i < 18; i++) bit("petal" + (i % 3), c.x + any(-80, 80), -c.d - 40, { vx: any(-230, 230), vy: any(-620, -200), g: 520, va: any(-7, 7), life: any(1, 1.8), k: [1.2, 1.2] }); }
    else if (name === "splash") { kit.sfx.splash(); bit("swirl", d.x, d.y + 26, { k: [0.5, 2.3], life: 0.9, under: true }); bit("splash", d.x, d.y - l * 0.3, { k: [0.8, 1.9], life: 0.75, under: true });
      for (const [x, y, k] of [[-w / 2 - 44, 30, 0.95], [w / 2 + 44, 30, 0.95], [0, l / 2 + 34, 1.05]]) bit(["splash0", "splash1", "splash1", "splash2", "splash2"], d.x + x, d.y + y, { k: [0.7 * k, k], life: 0.7, way: x < 0 ? -1 : 1 });
      fling(d.x, d.y + l / 2, 12, w * 0.9, 150); }
    else return false;
    return true;
  }
  // once a step of the stage: the foam left behind, the lanterns that swing when the tub rushes by, the cloud it falls into
  function trail(stage, dt, kit) {
    if (mem.stage !== stage) begin(stage); bits.step(dt); const c = stage.car, { w, l } = stage.tub, now = gone(c);
    for (const q of planOf(stage).lamps) { const push = !kit.calm && !c.dead && Math.abs(q.d - c.d) < 70 ? q.side * c.v * 0.055 : 0; if (push || q.a || q.v) { q.v += (push - q.a * 70 - q.v * 2) * dt; q.a += q.v * dt; if (Math.abs(q.a) + Math.abs(q.v) < 0.002) q.a = q.v = 0; } }
    if (now > 0.8 && mem.gone <= 0.8) for (let i = 0; i < 5; i++) bit(["puff0", "puff1", "puff3", "puff4"], c.x + aside(stage, now) + any(-26, 26), -c.d + any(-20, 20), { c: "#a9b8f2", vx: any(-60, 60), vy: any(-50, 10), k: [0.6, 1.5], life: any(0.45, 0.7), way: i % 2 ? 1 : -1 });
    mem.gone = now; mem.flap = Math.max(0, mem.flap - dt * 1.4); mem.foam -= dt; if (mem.foam > 0 || c.z || c.dead > 0 || c.v < 60 || c.wet) return;
    mem.foam = 0.085; bit(flake(), c.x - (Math.sin(c.a) * l) / 2 + any(-w, w) * 0.42, -c.d + (Math.cos(c.a) * l) / 2 + 10, { vx: any(-14, 14), a: any(0, 6), k: [any(0.55, 1.05), 0.25], life: any(0.9, 1.7), under: true });
  }
  // boxes that a shouted word should keep off: the road still to come. Behind the tub is road nobody needs any more.
  function walls(stage) { const out = [], c = stage.car; for (let d = c.d + stage.tub.l / 2; d < c.d + 700; d += 100) out.push({ x: stage.road.mid(d + 50) - stage.road.width(d + 50) / 2, y: -d - 100, w: stage.road.width(d + 50), h: 100 }); out.push({ x: c.x - stage.tub.w / 2, y: -c.d - stage.tub.l / 2, w: stage.tub.w, h: stage.tub.l }); return out; }
  window.RideDraw = { frame: FRAME, scene: SCENE, camera, under, over, fx, trail, walls, ready };
})();
