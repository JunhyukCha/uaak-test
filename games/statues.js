// 무궁화 꽃이 피었습니다 (red light, green light): walk while the giant doll looks away. While it looks, any sound at all is heard, so everybody has to be quiet.
(function (root) {
  "use strict";
  const { add, GY, R } = root.Mini || require("../mini.js");
  const N = { end: 2500, walk: [130, 250], song: [2.3, 4.3], look: [1.6, 2.5], grace: 0.4, back: 260, jump: 640, dash: 520, still: 34 };       // song: seconds the doll looks away; grace: seconds after it has turned until it sees anything
  const SONG = "무궁화 꽃이 피었습니다";
  add({
    id: "statues", name: "무궁화 꽃", tip: "인형이 돌아보면 쉿! 숨소리도 안 돼요!", does: { jump: "점프", right: "앞으로", left: "뒤로", action: "돌진! 상자 부수기" }, fast: 45, limit: 110, clear: true, oops: "들킴",
    make(g) {
      const doll = { state: "song", t: 0, all: 3, seen: 0 }, boxes = [620, 1270, 1980].map((x) => ({ x, gone: 0 })), mud = [360, 960, 1640, 2200].map((x) => ({ x }));
      const stars = [220, 360, 620, 830, 960, 1150, 1450, 1640, 1980, 2320].map((x) => ({ x, high: mud.some((m) => m.x === x), by: 0 }));
      g.players.forEach((p) => Object.assign(p, { x: 60 - p.i * 56, dash: 0, slip: 0, caught: 0 }));
      const next = () => { doll.state = "song"; doll.t = 0; doll.all = g.any(...N.song); };
      const catch1 = (p) => { if (doll.state !== "look" || doll.t < N.grace || p.caught || p.goalT) return; p.caught = 1.1; p.walk = 0; doll.seen = 0.8; g.oops(p, p.x, p.y - 30); g.fx("alarm", p); };
      return {
        voice: catch1,
        cmd(p, id) { catch1(p); if (p.caught || p.slip) return; if (id === "jump") g.leap(p, N.jump); if (id === "action") { p.dash = 0.28; g.fx("shot", p); } },
        step(dt) {
          doll.t += dt; doll.seen = Math.max(0, doll.seen - dt);
          if (doll.state === "song" && doll.t >= doll.all) { doll.state = "look"; doll.t = 0; doll.all = g.any(...N.look); g.fx("tick", null, { f: 200 }); } else if (doll.state === "look" && doll.t >= doll.all && !doll.seen) next();
          if (doll.state === "song") { const k = Math.floor(doll.t / doll.all * SONG.length); if (k !== doll.k) { doll.k = k; g.fx("tick", null, { f: 392 + (k % 3) * 60 }); } }
          for (const p of g.players) {
            if (p.goalT) continue;
            if (p.caught) { p.caught -= dt; if (p.caught <= 0) { p.caught = 0; p.back = Math.max(60 - p.i * 56, p.x - N.back); } p.vx = 0; continue; }
            if (p.back !== undefined && p.back !== null) { p.x -= 520 * dt; if (p.x <= p.back) { p.x = p.back; p.back = null; } continue; }
            p.slip = Math.max(0, p.slip - dt); p.dash = Math.max(0, p.dash - dt); const want = p.slip ? 0 : p.dash ? N.dash * p.face : p.walk ? p.walk * g.mix(...N.walk, p.loud) : 0; p.vx += (want - p.vx) * Math.min(1, dt * 14); p.x = Math.max(20, p.x + p.vx * dt); g.hop(p, dt);
            for (const b of boxes) if (!b.gone && Math.abs(b.x - p.x) < 34 + R) { if (p.dash) { b.gone = 0.01; g.fx("crack", p, { x: b.x, y: GY - 40 }); } else { p.x = p.x < b.x ? b.x - 34 - R : b.x + 34 + R; p.vx = 0; } }
            for (const m of mud) if (p.ground && Math.abs(m.x - p.x) < 30 && !p.slip && m.last !== p.i) { m.last = p.i; p.slip = 0.8; p.wob = 1; g.fx("splash", p, { x: m.x, y: GY }); g.say(p, m.x, GY - 90, "철퍽!"); }
            for (const s of stars) if (!s.by && Math.abs(s.x - p.x) < 40 && (!s.high || p.y < GY - R - 30)) { s.by = 1; g.star(p, s.x, GY - 40); }
            if (Math.abs(p.vx) > N.still) catch1(p); if (p.x > N.end) { p.goalT = g.t; p.vx = 0; if (g.players.every((q) => q.goalT)) return g.finish(); }
          }
          for (const b of boxes) if (b.gone) b.gone += dt;
        },
        focus: () => ({ x: g.players[0].x + 130 }),
        pilot(p, lag) {
          if (p.goalT || p.caught || doll.state === "look" || doll.seen || doll.t < 0.05) return {}; const left = doll.all - doll.t; if (left < 0.4 + lag * 0.4) return {};       // the sound itself is heard, not only the word: not before the doll has turned away
          const box = boxes.some((b) => !b.gone && b.x > p.x && b.x - p.x < 34 + R + 70), m = mud.some((q) => q.x > p.x && q.x - p.x < 34 + Math.max(60, p.vx) * (lag + 0.16)); if (left > lag + 0.55) { if (box) return { action: 0.6, steer: 1 }; if (m && p.ground) return { jump: 0.6, steer: 1 }; } else if (box || m) return {};
          return left > lag + 0.5 || p.walk ? { steer: 1, loud: 0.6 } : {};
        },
        under(A, t) { const { C, v } = A; A.sky("#ffe2b8", t, 4); A.hills(GY, ["#e9b872", "#dfa85f"], v.x * 0.5); A.ground(GY, "#e8c27a", "#c99a55"); },
        over(A, t) {
          const { C, v } = A, mid = v.x + v.w / 2, look = doll.state === "look", red = look && doll.t >= N.grace * 0.5, k = look ? Math.min(1, doll.t / 0.2) : Math.max(0, 1 - doll.t / 0.25), top = 205;
          // the doll stands far away and is as big as a house: it goes along with the camera
          A.at(mid, 0, 0, 1, () => { A.poly([[-70, GY], [-48, top + 60], [48, top + 60], [70, GY]], "#ff8a3c", 4); A.box(-24, top + 40, 48, 30, 8, "#ffe0c2", 4); A.disc(0, top, 66, "#ffe0c2", 4); A.cx.save(); A.cx.beginPath(); A.cx.arc(0, top, 66, 0, 7); A.cx.clip(); if (k < 0.5) { A.disc(0, top, 66, "#4a3428", 0); A.line([[0, top - 66], [0, top + 66]], "#6b4d3b", 4); } else { A.oval(0, top - 58, 72, 40, "#4a3428", 4); for (const s of [-1, 1]) { A.disc(s * 25, top + 2, 15, C.white, 4); A.disc(s * 25, top + 2, red ? 8 : 5, red ? C.tomato : C.ink, 0); } A.oval(0, top + 34, 9, red ? 9 : 4, C.tomato, 3); } A.cx.restore(); for (const s of [-1, 1]) A.disc(s * 74, top - 12, 19, "#4a3428", 4); A.disc(0, top, 66, null, 4); });
          if (doll.seen) for (const p of g.players) if (p.caught) for (const s of [-1, 1]) A.rope([[mid + s * 25, top + 2], [p.x + s * 6, p.y]], C.tomato, 5);
          const text = look ? "쉿!!" : SONG.slice(0, Math.max(1, Math.ceil(doll.t / doll.all * SONG.length))); if (g.go) A.fit(text, mid, 108, look ? 56 : 38, Math.min(v.w - 30, 640), look ? C.tomato : C.paper, look ? C.paper : C.ink);
          for (const m of mud) { A.oval(m.x, GY + 6, 34, 11, "#8a6238", 4); A.oval(m.x - 8, GY + 4, 12, 3, "#b98b58", 0); }
          for (const b of boxes) if (!b.gone) { A.box(b.x - 34, GY - 68, 68, 68, 6, C.wood, 4); A.line([[b.x - 24, GY - 58], [b.x + 24, GY - 10]], C.ink, 3); A.line([[b.x + 24, GY - 58], [b.x - 24, GY - 10]], C.ink, 3); }
          for (const s of stars) if (!s.by) A.star(s.x, GY - (s.high ? 110 : boxes.some((b) => b.x === s.x && !b.gone) ? 98 : 40) + Math.sin(t * 3 + s.x) * 4);
          A.line([[N.end, GY - 4], [N.end, GY - 150]], C.ink, 9); A.line([[N.end, GY - 4], [N.end, GY - 150]], C.paper, 4); A.poly([[N.end, GY - 150], [N.end + 84, GY - 124 + Math.sin(t * 6) * 5], [N.end, GY - 96]], C.sun, 4); A.text("골!", N.end + 30, GY - 123, 24);
          for (const p of g.players) { A.blob(p, p.x, p.y, 1, p.caught ? Math.sin(t * 40) * 0.15 : p.slip ? 1.2 * Math.min(1, p.slip * 3) : 0, t); if (look && !p.caught && !p.goalT && p.ground) A.text("…", p.x + 34, p.y - 34, 26, C.paper, C.ink); }
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
