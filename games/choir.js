// 합창 대회: each of the four words has its own lane. Shout it when the note reaches the line; the ones with a tail are held. A tune plays along, as long as the notes are hit.
(function (root) {
  "use strict";
  const { add, W } = root.Mini || require("../mini.js");
  const N = { beat: 0.72, ahead: 2.4, late: 0.2, good: 0.2, ok: 0.42, each: 3, miss: 3, line: 408, top: 96, lane: 120 };       // beat: seconds; ahead: seconds a note is seen before; late: how late a word is understood, on the whole: that much later still counts as exactly right; each: hits for a star
  const LANES = ["left", "jump", "action", "right"], HUES = { left: "#6fcdf0", jump: "#6fd08c", action: "#ff5a5f", right: "#ffd23f" };
  // the song: beats. A letter is a word, a number after it how many beats it is held, - a rest
  const SONG = "J - J - A - A - R2 - - L2 - - J - A - J - A - R3 - - - J - J - A - L2 - - J - A - R2 - - L2 - - A - J - J - A - R2 - - J - A - L3 - - - J - A - J - R4 - - - -".split(" ");
  const TUNE = [523, 523, 784, 784, 880, 784, 698, 698, 659, 659, 587, 659, 587, 523, 784, 698, 659, 587, 784, 698, 659, 587, 523, 523, 784, 784, 880, 784, 698, 659, 587, 523, 523];
  add({
    id: "choir", name: "합창 대회", tip: "내려온 말이 줄에 닿을 때 외쳐요. 꼬리가 있으면 길게!", does: { jump: "초록 줄", right: "노란 줄 (길게)", left: "파란 줄 (길게)", action: "빨간 줄" }, fast: 70, limit: 90, share: true, clear: true, oops: "삑사리",
    make(g) {
      const notes = []; { let b = 4; SONG.forEach((s) => { if (s !== "-") { const id = { J: "jump", A: "action", R: "right", L: "left" }[s[0]], len = +s.slice(1) || 0; notes.push({ id, at: b * N.beat / 2 * 1.35 + 1, len: len * N.beat / 2 * 1.35, state: "", k: notes.length, got: 0 }); } b++; }); }
      const end = notes[notes.length - 1].at + 2.4, glow = {}; let hits = 0, misses = 0, combo = 0; g.players.forEach((p) => { p.x = W / 2 + (p.i - (g.count - 1) / 2) * 92; p.y = 486; });
      const bad = (n) => { n.state = "miss"; combo = 0; misses++; if (misses % N.miss === 0) g.oops(g.lead, W / 2, 300); };
      return {
        cmd(p, id) {
          glow[id] = 0.25; const now = g.t - N.late, n = notes.filter((q) => !q.state && q.id === id && Math.abs(q.at - now) < N.ok).sort((a, b) => Math.abs(a.at - now) - Math.abs(b.at - now))[0]; if (!n) return;
          const x = xOf(id); n.state = "hit"; hits++; combo++; n.by = p; g.fx("note", p, { f: TUNE[n.k % TUNE.length] }); g.say(p, x, N.line - 50, Math.abs(n.at - now) < N.good ? "딱!" : "좋아!"); g.fx("pop", p, { x, y: N.line, color: HUES[id] }); if (hits % N.each === 0) g.star(p, x, N.line - 20);
        },
        step(dt) {
          for (const id of LANES) glow[id] = Math.max(0, (glow[id] || 0) - dt); for (const n of notes) { if (!n.state && g.t - N.late - n.at > N.ok) bad(n); if (n.state === "hit" && n.len && g.t < n.at + n.len + N.late && n.by.walk === (n.id === "right" ? 1 : -1)) { glow[n.id] = 0.1; n.got = Math.min(1, (g.t - n.at) / n.len); } }
          if (g.t > end) g.finish();
        },
        pilot(p, lag) {
          const t = g.t + lag, out = {}; for (const n of notes) { if (n.state === "hit" && n.len && g.t < n.at + n.len) out.steer = n.id === "right" ? 1 : -1; if (n.state || Math.abs(n.at + N.late * 0.5 - t) > 0.14) continue; if (n.id === "right") out.steer = 1; else if (n.id === "left") out.steer = -1; else out[n.id] = 0.6; } return out;
        },
        under(A) { const { C, v } = A; A.fill("#5a3d6b"); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = W / 2 + s * (300 + i * 46); A.poly([[x - 24, v.y - 10], [x + 24, v.y - 10], [x + 24 + s * 12, 460], [x - 24 + s * 12, 460]], i % 2 ? "#d9485f" : C.tomato, 4); } A.band(456, v.y + v.h + 9, "#c98a4b", 5); for (let i = 0; i < 9; i++) A.disc(W / 2 + (i - 4) * 84, 470 + (i % 2) * 5, 6, C.sun, 3);
          const left = W / 2 - N.lane * 2;
          A.box(left - 8, N.top - 14, N.lane * 4 + 16, N.line - N.top + 58, 20, "rgba(38,30,60,.82)", 5);
          LANES.forEach((id, i) => { const x = left + i * N.lane; if (glow[id]) A.faint(0.35, () => A.box(x + 4, N.top - 6, N.lane - 8, N.line - N.top + 44, 14, HUES[id], 0)); if (i) A.line([[x, N.top], [x, N.line + 34]], "#5d5588", 3); });
          A.line([[left, N.line], [left + N.lane * 4, N.line]], C.paper, 5); for (const id of LANES) A.disc(xOf(id), N.line, 30 + (glow[id] ? 6 : 0), null, 6, HUES[id]);
        },
        over(A, t) {
          const { C } = A, yAt = (at) => g.mix(N.line, N.top - 40, (at - g.t) / N.ahead), left = W / 2 - N.lane * 2;
          A.cx.save(); A.cx.beginPath(); A.cx.rect(left - 8, N.top - 10, N.lane * 4 + 16, 420); A.cx.clip();
          for (const n of notes) { const y = yAt(n.at), x = xOf(n.id), top = yAt(n.at + n.len); if (top > 520 || y < N.top - 50 || n.state === "hit" && !n.len || n.state === "hit" && g.t > n.at + n.len) continue; A.faint(n.state === "miss" ? 0.3 : 1, () => { const from = n.state === "hit" ? N.line : y; if (n.len) { A.line([[x, from], [x, Math.min(from, top)]], C.ink, 30); A.line([[x, from], [x, Math.min(from, top)]], HUES[n.id], 21); } A.box(x - 50, from - 21, 100, 42, 21, HUES[n.id], 4); A.fit(A.word(n.id) + (n.len ? "~" : ""), x, from + 1, 25, 86, C.ink); }); }
          A.cx.restore();
          for (const p of g.players) A.blob(p, p.x, p.y, 1, Math.sin(g.t * Math.PI / N.beat) * 0.1, t); if (combo > 3) A.text(`${combo}번 이어서!`, W / 2, 66, 28, C.sun, C.ink); else if (g.go && g.t < 2) A.text("줄에 닿을 때!", W / 2, 66, 28, C.paper, C.ink);
        },
      };
    },
  });
  function xOf(id) { return W / 2 + (LANES.indexOf(id) - 1.5) * N.lane; }
})(typeof window !== "undefined" ? window : globalThis);
