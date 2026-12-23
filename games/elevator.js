// 엘리베이터: five floors, one lift, guests in a hurry. 점프 goes up (loud: two floors), 액션 goes down, 왼쪽/오른쪽 lets the guests of that side in. They get off by themselves.
(function (root) {
  "use strict";
  const { add, W } = root.Mini || require("../mini.js");
  const N = { floors: 5, base: 484, high: 82, speed: 2.1, room: 4, need: 10, wait: 30, every: 3, most: 5, loud: 0.8 };
  const COLORS = ["#ff9fb2", "#ffd23f", "#7fd6a0", "#6fcdf0", "#b48cff"];         // a guest wears the colour (and the number) of the floor it wants to go to
  add({
    id: "elevator", name: "엘리베이터", tip: "손님 머리 위 숫자 층에 내려 주세요!", does: { jump: "올라가기 (크게 = 2층)", right: "오른쪽 손님 태우기", left: "왼쪽 손님 태우기", action: "내려가기" }, fast: 50, limit: 110, oops: "화난 손님", share: true,
    make(g) {
      const lift = { at: 0, to: 0, in: [], open: 0 }, guests = [], leaving = []; let sent = 0, next = 0;
      const yOf = (f) => N.base - f * N.high, still = () => Math.abs(lift.at - lift.to) < 0.02;
      const seat = () => g.players.forEach((p, k) => { p.x = W / 2 + (k - (g.count - 1) / 2) * 24; p.y = yOf(lift.at) - 64; }); seat();
      const come = () => { const spots = []; for (let f = 0; f < N.floors; f++) for (const side of [-1, 1]) if (!guests.some((q) => q.f === f && q.side === side)) spots.push([f, side]); const [f, side] = g.pick(spots); let to = Math.floor(g.rnd() * (N.floors - 1)); if (to >= f) to++; guests.push({ f, side, to, left: N.wait, x: 420, look: Math.floor(g.rnd() * 3) }); };
      for (let i = 0; i < 3; i++) come();
      return {
        cmd(p, id, loud) {
          if (id === "jump") { const was = lift.to; lift.to = Math.min(N.floors - 1, lift.to + (loud > N.loud ? 2 : 1)); if (lift.to !== was) g.fx("tick", p, { f: 440 + lift.to * 80 }); }
          else if (id === "action") { const was = lift.to; lift.to = Math.max(0, lift.to - 1); if (lift.to !== was) g.fx("tick", p, { f: 440 + lift.to * 80 }); }
          else { const side = id === "right" ? 1 : -1; lift.call = { side, t: 0.8 }; }
        },
        step(dt) {
          const d = lift.to - lift.at; lift.at += Math.sign(d) * Math.min(Math.abs(d), N.speed * dt); lift.open = Math.max(0, lift.open - dt); seat();
          if (lift.call && still()) { const f = lift.to, { side } = lift.call, who = guests.filter((q) => q.f === f && q.side === side); lift.call = null; lift.open = 0.6;
            for (const q of who) if (lift.in.length < N.room) { guests.splice(guests.indexOf(q), 1); lift.in.push({ ...q, x: side * 90 }); g.fx("pop", null, { x: W / 2 + side * 70, y: yOf(f) - 20, color: "#fff" }); } else g.say(null, W / 2, yOf(f) - 90, "꽉 찼어요!"); }
          if (lift.call) { lift.call.t -= dt; if (lift.call.t <= 0) lift.call = null; }
          if (still()) for (const q of lift.in.filter((k) => k.to === lift.to)) { lift.in.splice(lift.in.indexOf(q), 1); leaving.push({ ...q, x: 0, side: g.pick([-1, 1]), t: 0 }); lift.open = 0.6; sent++; g.star(g.lead, W / 2, yOf(lift.to) - 30); if (sent >= N.need) return g.finish(); }
          for (const q of leaving) { q.t += dt; q.x += 210 * dt; } while (leaving.length && leaving[0].t > 2) leaving.shift();
          for (const q of guests) { q.x = Math.max(78, q.x - 260 * dt); q.left -= dt; } for (const q of guests.filter((k) => k.left <= 0)) { guests.splice(guests.indexOf(q), 1); g.oops(g.lead, W / 2 + q.side * 150, yOf(q.f) - 30, "흥!"); }
          lift.in.forEach((q, i) => { q.x += (-36 + i * 24 - q.x) * Math.min(1, dt * 8); });
          next -= dt; if (guests.length < 2 || next <= 0 && guests.length < N.most) { come(); next = N.every; }
        },
        pilot() {
          if (!still() || lift.call) return {}; const f = lift.to;
          if (lift.in.length < N.room) { const q = guests.find((k) => k.f === f && k.x < 200); if (q) return { steer: q.side }; }
          const goals = lift.in.length ? lift.in.map((q) => q.to) : guests.map((q) => q.f); if (!goals.length) return {};
          const to = goals.reduce((a, b) => (Math.abs(b - f) < Math.abs(a - f) ? b : a)); return to > f ? { jump: to - f > 1 ? 1 : 0.4 } : to < f ? { action: 0.5 } : {};
        },
        under(A, t) { const { C, v } = A; A.sky("#ffd9c7", t, 4); A.band(N.base + 4, v.y + v.h + 9, C.stone2, 4); A.box(40, yOf(N.floors - 1) - N.high - 10, W - 80, N.high * N.floors + 14, 10, "#f7eadb", 5); A.poly([[24, yOf(N.floors - 1) - N.high - 10], [W - 24, yOf(N.floors - 1) - N.high - 10], [W - 70, yOf(N.floors - 1) - N.high - 40], [70, yOf(N.floors - 1) - N.high - 40]], C.tomato, 5); },
        over(A, t) {
          const { C } = A;
          for (let f = 0; f < N.floors; f++) { const y = yOf(f); A.cx.fillStyle = COLORS[f]; A.faint(0.35, () => { A.cx.fillRect(43, y - N.high + 6, W - 86, N.high - 6); }); A.line([[42, y + 3], [W - 42, y + 3]], C.ink, 5); for (const s of [-1, 1]) A.sign(W / 2 + s * 286, y - 44, `${f + 1}`, 30, COLORS[f]); }
          A.box(W / 2 - 64, yOf(N.floors - 1) - N.high + 4, 128, N.high * N.floors - 2, 4, "#4a4560", 4);
          const Y = yOf(lift.at); A.line([[W / 2, yOf(N.floors - 1) - N.high], [W / 2, Y - 80]], C.ink, 4); A.box(W / 2 - 58, Y - 78, 116, 80, 8, C.sun, 4); A.box(W / 2 - 50, Y - 70, 100, 66, 6, C.paper, 3);
          for (const q of lift.in) guest(A, W / 2 + q.x, Y - 6, q, t, 1);
          for (const p of g.players) A.blob(p, p.x, Y - 86, 0.62, 0, t);
          for (const s of [-1, 1]) A.box(W / 2 + s * (lift.open ? 62 : 56) - 5, Y - 74, 10, 74, 3, C.stone, 3);
          for (const q of guests) guest(A, W / 2 + q.side * (q.x + 20), yOf(q.f), q, t, q.left / N.wait); for (const q of leaving) guest(A, W / 2 + q.side * q.x, yOf(q.to), { ...q, happy: 1 }, t, 1);
          A.count(`${sent} / ${N.need}`);
        },
      };
      function guest(A, x, y, q, t, k) { const { C } = A, angry = k < 0.35, hop = q.happy ? Math.abs(Math.sin(t * 12)) * 8 : 0, dx = angry ? Math.sin(t * 40) * 1.5 : 0;
        A.at(x + dx, y - hop, 0, 1, () => { if (q.look === 0) A.box(-13, -32, 26, 32, 10, COLORS[q.to], 3); else if (q.look === 1) A.poly([[0, -38], [17, 0], [-17, 0]], COLORS[q.to], 3); else A.box(-16, -25, 32, 25, 5, COLORS[q.to], 3); A.eyes(0, -16, 0.55, -q.side || 0, angry ? 0.5 : 1, 10); if (angry) A.line([[-11, -26], [-3, -22]], C.ink, 3), A.line([[11, -26], [3, -22]], C.ink, 3); A.disc(0, -50, 12, k < 1 && !q.happy ? C.paper : C.white, 3); if (k < 1 && !q.happy) A.arc(0, -50, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k, angry ? C.tomato : C.leaf, 4); A.text(`${q.to + 1}`, 0, -49, 17); }); }
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
