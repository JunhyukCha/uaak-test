// 같은 게임을 두 컴퓨터에서 똑같이 돌리기. Both play the very same stage: same rules, same dice, same steps of time, and the same sounds in the same step.
// The one who opened the room (the host) leads: every sound of either player goes to the host, who says in which step it counts. The other one (the guest) hears that and does it again, a moment later.
// So nothing about a game itself has to be sent, and every game in games/ works online as it is, as long as it takes its dice from rnd (rules in .claude/rules/gameplay.md).
// No screen, no microphone and no network in here: messages go out through send() and come in through take(). Also runs in node (tools/test/sync_test.js).
(function (root) {
  "use strict";
  const STEP = 1 / 60;                       // one step of the game, for both
  const LEAD = [2, 12], CALM = 10;           // the guest keeps this many steps in hand against a line that stutters: how few, how many at most; seconds without a stutter until it dares one less
  const MOST = 240, QUIET = 20;              // steps in one picture after a long break; from here on they go by without sounds and flying bits
  const CHECK = 60;                          // every this many steps the host says where everybody is, to see that both games are still the same
  const IDS = ["jump", "right", "left", "action", "?"], KINDS = ["say", "on", "hold", "off"];
  // the same dice on both sides from one number
  const dice = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const seed = () => Math.floor(Math.random() * 4294967296);

  // a sound, as it is sent: ["say", what it means, loud, the word] a word was understood, ["on"] a voice started, ["hold", loud] a held one goes on, ["off"] it stopped
  // what comes from the other computer is looked at before it is used: null is not a sound
  const part = (v) => (Number.isFinite(v) ? Math.round(Math.max(0, Math.min(1, v)) * 100) / 100 : 0.5);
  function sound(e, clean = String) {
    if (!Array.isArray(e) || !KINDS.includes(e[0])) return null;
    if (e[0] === "say") return IDS.includes(e[1]) ? ["say", e[1], part(e[2]), clean(e[3] === undefined ? "" : e[3])] : null;
    return e[0] === "hold" ? ["hold", part(e[1])] : [e[0]];
  }
  function apply(stage, i, [kind, a, b]) {
    if (kind === "say") stage.command(i, a, b); else if (kind === "on") stage.onset(i); else if (kind === "hold") stage.hold(i, a); else stage.release(i);
  }
  const places = (stage) => stage.players.map((p) => [Math.round(p.x), Math.round(p.y), p.stars, p.falls]);

  // how many steps fit in the time that passed. A screen that shows exactly 60 (or 30) pictures a second gets one (or two) in every picture, not now none and now two
  function clock() {
    let rest = 0;
    return (dt) => { const n = dt / STEP, whole = Math.round(n); if (whole && Math.abs(n - whole) < 0.12) return whole; rest += n; const k = Math.floor(rest + 1e-9); rest -= k; return k; };
  }

  // onSound(i, sound) is called right when a sound counts, before the stage hears of it
  function createHost(stage, { send, onSound = () => {} }) {
    const count = clock(); let waiting = [], n = 0;
    return {
      get steps() { return n; },
      sound(i, e) { waiting.push([i, e]); },
      advance(dt) {
        const k = count(dt); if (!k) return 0;
        const now = waiting; waiting = []; for (const [i, e] of now) { onSound(i, e); apply(stage, i, e); }            // all that came since the last picture counts in the first step of this one
        const m = { k }; if (now.length) m.e = now; let c = null;
        for (let j = 0; j < k; j++) { stage.step(STEP); if (++n % CHECK === 0) c = [n, places(stage)]; }
        if (c) m.c = c; send(m); return k;
      },
    };
  }
  function createGuest(stage, { onSound = () => {}, onApart = () => {} } = {}) {
    const count = clock(); let queue = [], n = 0, lead = LEAD[0], begun = false, dry = false, calm = 0, apart = false, checks = new Map();
    return {
      get steps() { return n; }, get left() { return queue.length; }, get lead() { return lead; }, get apart() { return apart; },
      take(m) { const k = Math.max(0, Math.min(6000, Math.floor(m.k) || 0)); for (let j = 0; j < k; j++) queue.push(j || !Array.isArray(m.e) ? null : m.e); if (Array.isArray(m.c)) checks.set(m.c[0], m.c[1]); },
      // quiet(steps): asked before a long run of them, to keep the sounds down
      advance(dt, quiet = () => {}) {
        let k = count(dt); if (!k) return 0;
        if (!begun) { if (queue.length < lead) return 0; begun = true; }
        const over = queue.length - k - lead;
        if (over > 0) k += over > 60 ? over : Math.ceil(over / 12);                       // too much in hand: a little faster, and after a long break all at once
        if (k > queue.length) { if (!dry) { dry = true; lead = Math.min(LEAD[1], lead + 2); } calm = 0; k = queue.length; if (!k) begun = false; } else { dry = false; calm += dt; if (calm > CALM) { calm = 0; lead = Math.max(LEAD[0], lead - 1); } }
        k = Math.min(k, MOST); if (k > QUIET) quiet(true);
        for (let j = 0; j < k; j++) {
          const now = queue.shift(); if (now) for (const [i, e] of now) { onSound(i, e); apply(stage, i, e); }
          stage.step(STEP); n++;
          const c = checks.get(n); if (c) { checks.delete(n); if (!apart && JSON.stringify(c) !== JSON.stringify(places(stage)) && far(c, places(stage))) { apart = true; onApart(n, c, places(stage)); } }
        }
        if (k > QUIET) quiet(false); return k;
      },
    };
  }
  const far = (a, b) => a.length !== b.length || a.some((p, i) => p.some((v, j) => Math.abs(v - b[i][j]) > (j < 2 ? 2 : 0)));

  const api = { STEP, IDS, dice, seed, sound, apply, clock, createHost, createGuest };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Sync = api;
})(typeof window !== "undefined" ? window : globalThis);
