// 가짜 친구: ?friends in the address puts three made-up friends on the stage, to see how several people shouting at once looks. ?friends=1 for one.
// They walk along with the player and shout words of their own. The points and the end of a round stay the real player's.
// Taking this file out takes them away (game.js then needs Friends.count and Friends.step removed); online friends come in the same way, through shout(), hold() and hush().
(() => {
  "use strict";
  const ask = new URLSearchParams(location.search).get("friends"), count = ask === null ? 0 : Math.max(1, Math.min(3, Math.round(+ask) || 3));
  const SPOT = [-110, 130, -210];                    // how far from the player each one likes to be
  const crowd = Array.from({ length: count }, (_, k) => ({ k, words: Words.pickWords(), wait: 0, on: null }));
  const any = (a, b) => a + Math.random() * (b - a);
  function step(stage, me, dt, { shout, hold, hush }) {
    const lead = stage.players[me], L = stage.level;
    for (const f of crowd) {
      const i = stage.players.length - count + f.k, p = stage.players[i];
      const say = (id, loud) => shout(i, id, loud, f.words[Words.ACTIONS.findIndex((a) => a.id === id)]);
      if (f.on !== stage) { f.on = stage; f.wait = 0.3 + f.k * 0.4; }
      f.wait -= dt;
      if (p.dead > 0) { if (p.walk) hush(i); continue; }
      const far = lead.x + SPOT[f.k] - p.x, dir = p.walk, near = (x, a) => (x - p.x) * dir > 0 && Math.abs(x - p.x) < a;
      if (dir) {
        hold(i, Math.min(1, 0.55 + Math.max(0, far * dir) / 400 + Math.sin(stage.t * 5 + f.k) * 0.15));      // louder, so faster, the further behind
        if (p.ground && f.wait < 0.6 && stage.crates.some((c) => !c.broken && near(c.x + 32, 110))) { say("butt", any(0.5, 1)); f.wait = 0.8; }
        else if (p.ground && f.wait < 0.6 && (L.ground.some(([a, b]) => near(dir > 0 ? b : a, 45)) || L.blocks.some(([a, b]) => near(dir > 0 ? a : b, 80)))) { say("jump", 1); f.wait = 0.8; }
        else if (far * dir < (lead.walk === dir ? -60 : 0) && p.ground && !L.ground.some(([a, b]) => near(dir > 0 ? b : a, 120))) { hush(i); f.wait = any(0.3, 0.9); }
      } else if (p.ground && f.wait <= 0) {
        if (Math.abs(far) > 80 || lead.walk) { say(far > 0 ? "right" : "left", any(0.5, 0.95)); f.wait = 0.5; }
        else { say("jump", any(0, 1)); f.wait = any(0.9, 2.2); }
      }
    }
  }
  window.Friends = { count, step };
})();
