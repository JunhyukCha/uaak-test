// one game = a few rounds: which action gets a new word each round, which stages are played with those words, and the points.
// No screen and no microphone in here, so it also runs in node (tools/test/).
(function (root) {
  "use strict";
  const ROUNDS = 4;             // each of the four actions changes its word once (not decided yet: how many rounds a game has)
  // points of one player in one round (not decided yet: what earns points)
  const POINTS = { star: 10, fast: 50, fastSec: 30, fall: -5, fallMost: -30 };
  function score({ stars, sec, falls, fast: inTime = POINTS.fastSec }) {        // inTime: seconds that still get all the points for being fast (fast, in the stage's level)
    const star = stars * POINTS.star;
    const fast = Math.round(Math.max(0, Math.min(POINTS.fast, POINTS.fast - (sec - inTime))));   // one point less per second after that
    const fall = falls ? Math.max(POINTS.fallMost, falls * POINTS.fall) : 0;   // a hard round still leaves the stars worth something
    return { star, fast, fall, total: Math.max(0, star + fast + fall) };
  }
  // which action changes in each round: all of them once before any changes again, never the same one twice in a row
  function plan(actions, rounds = ROUNDS, rnd = Math.random) {
    const out = [];
    while (out.length < rounds) {
      const bag = Array.from({ length: actions }, (_, i) => i);
      while (bag.length) { let k = Math.floor(rnd() * bag.length); if (bag[k] === out[out.length - 1]) k = (k + 1) % bag.length; out.push(bag.splice(k, 1)[0]); }
    }
    return out.slice(0, rounds);
  }
  // order: the action numbers in the order they change (from plan); stages: how many stages are played in a round, one after another with the same words
  function createMatch(order, players = 1, stages = 1) {
    const rounds = [];          // one per finished round: { slot, word, from, stages: [one per stage: [one result per player]] }
    const used = [];            // words already handed out in this game
    let card = null, played = [];      // played: this round's stages so far
    const sum = (list, p) => list.reduce((s, results) => s + results[p].points.total, 0);
    return {
      players, stages, rounds, used, count: order.length,
      get round() { return rounds.length; },              // the round being played, from 0
      get stage() { return played.length; },             // the stage of this round being played, from 0
      get slot() { return order[Math.min(rounds.length, order.length - 1)]; },
      get card() { return card; },
      get over() { return rounds.length >= order.length; },
      give(word, from) { card = { slot: this.slot, word, from }; used.push(word); },   // from: "list" or "friend"
      finish(results) {                                  // a stage is over; after the last one of the round, the round is too
        const mine = results.map((r) => ({ ...r, points: score(r) })); played.push(mine);
        if (played.length >= stages) { rounds.push({ ...card, stages: played }); card = null; played = []; }
        return mine;
      },
      points: (round, p = 0) => sum(round.stages, p),
      total: (p = 0) => rounds.reduce((s, r) => s + sum(r.stages, p), 0) + sum(played, p),
    };
  }
  const api = { ROUNDS, POINTS, score, plan, createMatch };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Match = api;
})(typeof window !== "undefined" ? window : globalThis);
