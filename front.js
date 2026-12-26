// What stands behind and around the cards: the big picture of the first screen and of the last points, the player's own words flying out of it,
// and the four friends who look over the top of a card and answer what happens on it.
// Looks only: game.js says which picture and which mood. Every drawing is a picture of art/ (README.md); this file puts them in place and moves them.
(() => {
  "use strict";
  const { clamp, COLORS } = Art, SOFT = matchMedia("(prefers-reduced-motion:reduce)"), el = document.getElementById("scene");

  // ---------- little pictures ----------
  // art/icons.webp, eight in a row
  const ICONS = ["jump", "right", "left", "action", "home", "again", "gear", "dice", "mic", "keys", "yell", "say", "pad", "pencil", "yes", "no", "clock", "gold", "silver", "bronze", "cup", "crown", "eye", "sound", "star", "star0"];
  const icon = (n) => { const k = ICONS.indexOf(n); return `<i class="i" style="--c:${k % 8};--r:${k >> 3}" aria-hidden="true"></i>`; };
  // the name of the game in the colours of the four friends. Letters, not a picture: the name may still change
  const LOGO = `<svg viewBox="0 0 1000 250" aria-hidden="true">${[["우", 150, 200, -6], ["아", 385, 212, 4], ["악", 618, 204, -3], ["벧", 852, 212, 6]].map(([c, x, y, a], i) => `<text x="${x}" y="${y}" transform="rotate(${a} ${x} ${y - 80})" fill="${COLORS[i]}">${c}</text>`).join("")}</svg>`;

  // ---------- the big pictures ----------
  // where the word of each action flies, in the picture's own 1600 x 900: x, y, size, turn. Its colour says which friend shouts it
  const FLY = { title: [[742, 756, 92, 5], [596, 176, 84, -15], [868, 606, 92, -6], [856, 306, 104, -15]] };
  let on = "";
  function scene(name) {
    if (name === on) return; el.className = on = name; el.hidden = !on;
    el.innerHTML = on && `<div class="frame"><img src="art/front_${on}.webp" alt=""><svg viewBox="0 0 1600 900" aria-hidden="true">${(FLY[on] || []).map(([x, y, s, a], i) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s / 100})"><text class="w${i}" fill="${COLORS[i]}"></text></g>`).join("")}</svg></div>`;
  }
  function say(words) { el.querySelectorAll("text").forEach((t, i) => { const w = words[i] || "", n = [...w].length; if (t.textContent !== w) t.textContent = w; t.style.fontSize = `${Math.round(100 * Math.min(1, 3.4 / Math.max(1, n)))}px`; }); }
  const fetchLater = (name) => { new Image().src = `art/front_${name}.webp`; };

  // ---------- the four friends at a card ----------
  // They stand behind the card and look over its upper edge, so they never cover a word on it. mood: what they do all the time; hit(): a short answer to something that just happened.
  const SPOT = [-0.29, -0.065, 0.145, 0.345], TALL = 94;        // where each stands, in widths of the card from its middle; how tall one is with what grows on its head and a little hop
  const cast = SPOT.map((at, i) => ({ i, at, up: 0, t: i * 1.7 }));
  let mood = "watch", now = null, voice = 0;
  function set(m) { mood = m; now = null; }
  const enter = () => { for (const f of cast) f.up = 0; };
  const hit = (kind, sec = 0.8, who = -1) => { now = { kind, sec, t: 0, who }; };        // who: one friend, or -1 for all four
  const hear = (loud) => { voice = loud; };                    // how loud the player is right now, 0 when silent
  // -> which drawing, how high it hops, how much it is pressed flat
  function face(f, t) {
    const me = f.i === Front.me, what = now && (now.who < 0 || now.who === f.i) ? now.kind : mood, hop = (speed, high) => Math.abs(Math.sin(t * speed + f.i * 0.9)) * high;
    if (what === "shout") return ["shout", 5, -0.1 + Math.sin(t * 50) * 0.02];
    if (what === "yes") return [me ? "proud" : "cheer", hop(11, 14), 0];
    if (what === "cheer") return ["cheer", hop(8.5, 20), 0];
    if (what === "no") return [me ? "dizzy" : "odd", 0, 0.08];
    if (what === "sad") return [f.i % 2 ? "odd" : "dizzy", 0, 0.08 + Math.sin(t * 2.4 + f.i) * 0.02];
    if (what === "breath") return ["breath", 0, 0.06 + Math.sin(t * 9 + f.i) * 0.03];
    if (what === "hide" && me) return ["blink", 0, 0];
    if (what === "follow" && me && voice > 0) return ["shout", 3 + voice * 9, -0.04 - voice * 0.2 + Math.sin(t * 50) * 0.02];
    return [((t + f.i * 0.83) * 0.31) % 1 < 0.035 ? "blink" : "idle", 0, Math.sin(t * 3 + f.i * 1.3) * 0.018];
  }
  // rect: the card on the page, unit: page pixels in one unit of the drawings
  function draw(cx, rect, unit, dt) {
    const calm = SOFT.matches, k = Math.min(unit, (rect.top - 4) / TALL); if (!Art.loaded || k < 0.4) return;
    if (now && (now.t += dt) > now.sec) now = null;
    for (const f of [...cast.filter((q) => q.i !== Front.me), cast[Front.me]]) {      // the player's own in front: on a narrow card they stand close together
      f.t += dt; f.up = calm ? 1 : Math.min(1, f.up + dt * 3.4); const q = clamp(f.up * 1.6 - f.i * 0.2, 0, 1), rise = 1 - (1 - q) ** 3 * (1 - 1.9 * q), [pose, hop, flat] = face(f, calm ? f.i + 2 : f.t);       // one after the other they jump up a little too high and settle
      cx.save(); cx.translate(rect.left + rect.width * (0.5 + f.at), rect.top + (7 + (1 - rise) * TALL - (calm ? 0 : hop)) * k); cx.scale(k * (f.at < 0 ? 1 : -1) * (1 + flat * 0.7), k * (1 - flat)); Art.friend(cx, f.i, pose, 0, 0); cx.restore();
    }
  }

  window.Front = { me: 0, icon, LOGO, scene, say, fetchLater, get scene_on() { return on; }, set, enter, hit, hear, draw };
})();
