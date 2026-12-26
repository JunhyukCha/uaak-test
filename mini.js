// 작은 게임들의 공통 틀. Every game in games/ is one file: Mini.add({ id, name, tip, does, ..., make(g) }). This file does what is the same in all of them:
// taking the four commands, the faces, the stars, the clock (it starts with the first shout and stops at `limit`), and the results. The stage it gives answers just like stage.js and ride.js.
// make(g) gives back the rules and the picture of one game:
//   cmd(p, id, loud)  a word was understood. While 오른쪽/왼쪽 goes on, p.walk is 1/-1 and p.loud how loud it is.
//   step(dt)          time goes on
//   pilot(p, lag)     what a careful player would shout now, if it takes lag seconds to be understood: { steer: -1|0|1, jump: 0 or loudness, action: 0 or loudness }. For the tests, the made-up friends and fits(). It only looks: it changes nothing.
//   under(A, t) / over(A, t)   the picture, behind and in front of the shouted words. A is the pen of mini_draw.js. Rules never read anything from here. The player at this screen is g.me: only here and in focus()
//   and if needed: voice(p) somebody starts making a sound, end(p) a held sound stops, focus() where the camera looks ({ x } or { x, y }), after(dt) moves on after the end
// No screen, no sound and no microphone in the rules. Also runs in node (tools/test/mini_test.js).
(function (root) {
  "use strict";
  const { R } = root.Stage || require("./stage.js");
  const W = 720, H = 520, GY = 440;            // the part of a stage that is always on the screen, and the usual height of the ground
  const STARS = 10;                            // stars one player can get in one game: the same in all of them, so that the points can be compared
  const HOLD = { first: 0.5, next: 0.26 };     // in games that go one step per shout: a sound held this long goes on stepping, this often
  const SOFT = { wait: 0.25, full: 1, least: 0.2 };      // turning: the shortest sound still turns for 0.3 seconds (that is how long it takes to hear that it stopped), so it starts slowly: a short shout is a nudge
  const LEVELS = [];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
  // id: name of the file; tip: one line before it starts; does: what the four keys do, in a word or two; fast: seconds that still get all the points for being fast;
  // limit: seconds until it is over anyway; oops: what is counted instead of falls; share: everybody steers the same thing;
  // clear: there is hardly ever more than one right word at a time, so fits() may tell the judge of the sounds. Leave it out where a player chooses among several good moves: a wrong hint is worse than none (rules in CLAUDE.md, `fits`)
  function add(def) { LEVELS.push({ kind: "mini", fast: 45, limit: 90, oops: "추락", share: false, clear: false, ...def, stars: Array.from({ length: STARS }, () => 0) }); }

  function createStage(level, count = 1, fx = () => {}, rnd = Math.random) {
    const players = Array.from({ length: count }, (_, i) => ({ i, x: W / 2 + (i - (count - 1) / 2) * 70, y: GY - R, vx: 0, vy: 0, face: 1, ground: true, walk: 0, loud: 0, squash: 0, mouth: "smile", mouthT: 0, wob: 0, dead: 0,
      falls: 0, stars: 0, heard: 0, unknown: 0, goalT: 0, tap: 0, held: 0, since: 0 }));
    let t = 0, go = false, over = false, last = 0, me = 0;      // me: the player at this screen. Only for the picture (g.me): on two computers the rules must go the same way
    const g = {
      level, players, count, W, H, GY, R, clamp, mix, rnd, fx: (name, p, d) => fx(name, p || players[last], d),
      any: (a, b) => a + rnd() * (b - a), pick: (list) => list[Math.floor(rnd() * list.length)],
      shuffle: (list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
      get t() { return t; }, get go() { return go; }, get over() { return over; }, get lead() { return players[last]; }, get me() { return players[me]; },       // lead: who shouted last. In a game with one shared thing the stars go to them.
      star(p, x, y, n = 1) { p.stars = Math.min(STARS, p.stars + n); p.mouth = "smile"; fx("star", p, { x, y }); },
      oops(p, x, y, text = "") { p.falls++; p.wob = 1; p.mouth = "wave"; p.mouthT = 0.7; fx("oops", p, { x, y, text }); },
      say(p, x, y, text) { fx("say", p, { x, y, text }); },       // a short word in the picture: 딱!, 좋아!
      finish() { if (over) return; over = true; for (const p of players) { if (!p.goalT) p.goalT = Math.max(t, 0.01); p.walk = 0; p.mouth = "o"; p.mouthT = 1; } fx("goal", players[last]); },
      tap(p, dt) {                             // one step per shout; a long one goes on
        if (p.tap) { const d = p.tap; p.tap = 0; p.held = 0; return d; }
        if (!p.walk) return 0;
        p.held += dt; if (p.held < HOLD.first) return 0; p.held -= HOLD.next; return p.walk;
      },
      soft(p) { return mix(SOFT.least, 1, clamp((p.since - SOFT.wait) / (SOFT.full - SOFT.wait), 0, 1)); },       // how fast to turn, as a part of the full speed: the longer 오른쪽/왼쪽 goes on, the faster
      hop(p, dt, { gravity = 1800, floor = GY - R } = {}) {       // up and down again; true while on the ground
        if (p.ground) return true;
        p.vy += gravity * dt; p.y += p.vy * dt; if (p.y >= floor) { p.y = floor; p.vy = 0; p.ground = true; p.squash = 0.6; } return p.ground;
      },
      leap(p, v) { if (!p.ground) return false; p.vy = -v; p.ground = false; p.squash = -0.5; fx("jump", p, 0.5); return true; },
    };
    const game = level.make(g);

    function command(i, id, loud) {
      const p = players[i]; p.heard++;
      if (id === "?") { p.unknown++; p.wob = 1; p.mouth = "wave"; p.mouthT = 0.5; fx("huh", p); if (go && !over && game.voice) game.voice(p); return; }
      if (over) return;
      go = true; last = i;
      if (id === "right" || id === "left") { p.walk = p.tap = id === "right" ? 1 : -1; p.held = p.since = 0; p.face = p.walk; p.loud = loud; p.mouth = id === "right" ? "pucker" : "grin"; p.mouthT = 9; }
      else { p.mouth = id === "jump" ? "o" : "teeth"; p.mouthT = 0.4; if (id === "action") p.squash = -0.4; }
      if (game.cmd) game.cmd(p, id, loud);
    }
    const onset = (i) => { const p = players[i]; p.squash = 0.7; if (p.mouthT < 0.1) { p.mouth = "o"; p.mouthT = 0.15; } if (go && !over && game.voice) game.voice(p); };
    const hold = (i, loud) => { const p = players[i]; if (p.walk) p.loud = p.loud * 0.8 + loud * 0.2; };
    const release = (i) => { const p = players[i]; if (p.walk) { p.walk = 0; p.mouthT = 0.2; if (game.end && !over) game.end(p); } };
    function step(dt) {
      if (go && !over) { t += dt; for (const p of players) if (p.walk) p.since += dt; game.step(dt); if (t >= level.limit && !over) { fx("time", players[last]); g.finish(); } }
      else if (over && game.after) game.after(dt);
      if (!game.faces) for (const p of players) { p.squash += (0 - p.squash) * Math.min(1, dt * 10); p.wob = Math.max(0, p.wob - dt * 1.6); if (p.mouthT > 0) { p.mouthT -= dt; if (p.mouthT <= 0) p.mouth = "smile"; } }       // faces: the game moves the faces itself
    }
    const nothing = { steer: 0, jump: 0, action: 0 }, pilot = (i, lag = 0) => (over ? nothing : { ...nothing, ...game.pilot(players[i], lag) });
    // which words fit what is going on, 0..1, for the judge of the sounds: what a careful player would shout within the next second, the way that is being held, and everything else a little. All 0: nothing to say about it, the sounds are judged as they are.
    function fits(i) {
      if (!level.clear || !go || over) return { jump: 0, right: 0, left: 0, action: 0 };
      const p = players[i], out = { jump: 0.4, right: 0.4, left: 0.4, action: 0.4 };
      for (let lag = 0; lag < 1.1; lag += 0.15) { const w = pilot(i, lag); if (w.jump) out.jump = 1; if (w.action) out.action = 1; if (w.steer) out[w.steer > 0 ? "right" : "left"] = 1; }
      if (p.walk) { const way = p.walk > 0 ? "right" : "left"; out[way] = Math.max(out[way], 0.6); }
      return out;
    }
    return { kind: "mini", outro: 1.4, level, game, players, command, onset, hold, release, step, pilot, fits,
      get t() { return t; }, get go() { return go; }, get me() { return me; }, set me(i) { me = i; },
      get done() { return players.every((p) => p.goalT > 0); },
      results: () => players.map((p) => ({ stars: p.stars, sec: p.goalT, falls: p.falls, heard: p.heard, unknown: p.unknown, fast: level.fast })) };
  }

  // Somebody who plays by the pilot, but like a person with one mouth: one word at a time, understood late, and not quite as loud as it was meant. The times are those measured in the real page with recordings (tools/browser/match_test.js).
  // lag: seconds until a word is understood, a quarter more or less; only: the words this one looks after (all of them without it); loud: always this loud.
  // out: { shout(i, id, loud), hold(i, loud), hush(i) }, and sound(i) if it wants to know when a sound starts. Give it the time that has passed, after every step.
  const MOUTH = { off: 0.25, short: 0.35, breath: 0.1 };       // seconds: until it is noticed that a held word stopped; how long 점프 and 액션 take to say; before the next word
  function createRider(stage, i, out, { lag = 0.22, sloppy = 0.15, only = null, loud = null, rnd = Math.random } = {}) {
    let t = 0, way = 0, on = false, free = 0, queue = [];
    const may = (id) => !only || only.includes(id), loudly = (v) => (loud === null ? clamp((v === true ? 0.6 : v) + (rnd() * 2 - 1) * sloppy, 0, 1) : loud), later = (sec, f) => queue.push({ at: t + sec, f }), late = () => lag * (0.75 + rnd() * 0.5);
    const start = () => { if (out.sound) out.sound(i); };
    return (dt) => {
      t += dt; const due = queue.filter((q) => q.at <= t); queue = queue.filter((q) => q.at > t); due.forEach((q) => q.f()); if (on) out.hold(i, loud === null ? 0.6 : loud);
      const now = stage.pilot(i, lag), id = ["jump", "action"].find((k) => now[k] && may(k)), want = now.steer && may(now.steer > 0 ? "right" : "left") ? now.steer : 0;
      if (way) { if (want === way && !id) return; way = 0; free = t + MOUTH.off + MOUTH.breath; later(MOUTH.off, () => { if (on) out.hush(i); on = false; }); return; }       // the held word has to end before another one can start
      if (t < free) return;
      if (id) { const v = loudly(now[id]); start(); later(late(), () => out.shout(i, id, v)); free = t + MOUTH.short + MOUTH.breath; }
      else if (want) { const v = loudly(now.loud || 0.6); way = want; start(); later(late(), () => { on = true; out.shout(i, want > 0 ? "right" : "left", v); }); }
    };
  }
  const api = { LEVELS, W, H, GY, R, STARS, add, createStage, createRider };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Mini = api;
})(typeof window !== "undefined" ? window : globalThis);
