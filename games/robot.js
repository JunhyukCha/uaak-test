// 거대 로봇: everybody sits in the head of a giant robot. 오른쪽 moves its right leg, 왼쪽 its left one: the same leg twice makes it stumble. 액션 punches what stands in the way, 점프 clears a car.
(function (root) {
  "use strict";
  const { add, W, GY } = root.Mini || require("../mini.js");
  const N = { end: 3000, step: [70, 135], time: [0.3, 0.62], reach: 175, jump: 620, leap: 210, punch: 0.35, hurt: 0.42, calm: 0.3, hip: 150 };        // step: how far a short and a long sound carry a leg
  add({
    id: "robot", name: "거대 로봇", tip: "오른발, 왼발을 번갈아 외쳐서 걸어요!", does: { jump: "두 발 점프", right: "오른발", left: "왼발", action: "주먹" }, fast: 45, limit: 110, clear: true, oops: "꽈당", share: true,
    make(g) {
      const b = { x: 0, y: 0, vy: 0, feet: [-22, 22], leg: -1, from: 0, t: 0, last: -1, wob: 0, down: 0, punch: 0, lean: 0, side: 1 };       // feet: where the left and the right foot stand, leg: which one is in the air
      const things = [[420, "wall"], [800, "car"], [1150, "wall"], [1480, "car"], [1800, "wall"], [1950, "wall"], [2280, "car"], [2620, "wall"]].map(([x, kind]) => ({ x, kind, gone: 0 }));
      const stars = [200, 420, 640, 800, 1150, 1330, 1480, 1950, 2280, 2620].map((x) => ({ x, high: x === 800 || x === 1480 || x === 2280, by: 0 }));
      const place = () => g.players.forEach((p, k) => { p.x = b.x + (k - (g.count - 1) / 2) * 34 + b.lean * 40; p.y = GY - b.y - 296 + (b.down ? Math.min(1, b.down) * 200 : 0); }); place();
      const block = () => things.find((o) => !o.gone && o.x > b.x - 20 && o.x - b.x < 95);
      const shake = (v, text) => { b.wob += v; g.say(null, b.x + 90, GY - 330, text); g.fx("crack", null, { x: b.x, y: GY - 200, color: "#b9b3a8" }); if (b.wob >= 1) { b.wob = 0; b.down = 1.7; b.leg = -1; b.feet = [b.x - 22, b.x + 22]; g.oops(g.lead, b.x, GY - 150); g.fx("boom", null, { x: b.x, y: GY - 10, color: "#fff" }); } };
      const land = () => { if (b.leg < 0) return; b.leg = -1; b.x = (b.feet[0] + b.feet[1]) / 2; g.fx("tick", null, { f: b.last ? 150 : 120 }); g.fx("puff", null, { x: b.feet[b.last], y: GY - 4, n: 4 }); };
      return {
        cmd(p, id) {
          if (b.down) return;
          if (id === "right" || id === "left") { const leg = id === "right" ? 1 : 0; if (b.y) return; if (b.leg >= 0 && leg !== b.leg) land(); if (leg === b.last && p !== b.who && g.t - b.when < 0.6) return; if (leg === b.last) return shake(N.hurt, "그 발 말고!"); if (block()) return shake(0.3, "막혔다!"); b.leg = b.last = leg; b.from = b.feet[leg]; b.t = 0; b.who = p; b.when = g.t; }
          else if (id === "action") { b.punch = N.punch; const o = things.find((q) => !q.gone && q.kind === "wall" && q.x > b.x - 20 && q.x - b.x < N.reach); g.fx("shot", p); if (o) { o.gone = 0.01; g.fx("boom", p, { x: o.x, y: GY - 150, color: "#e8a75a" }); g.fx("crack", p, { x: o.x, y: GY - 90 }); } }
          else if (id === "jump" && !b.y) { land(); b.vy = N.jump; b.y = 0.1; b.last = -1; g.fx("jump", p, 0.8); }
        },
        end(p) { if (b.leg >= 0 && b.who === p && b.t > N.time[0]) land(); },
        step(dt) {
          b.wob = Math.max(0, b.wob - N.calm * dt); b.punch = Math.max(0, b.punch - dt); for (const o of things) if (o.gone) o.gone += dt;
          if (b.down) { b.down = Math.max(0, b.down - dt); place(); return; }
          if (b.leg >= 0) { b.t += dt; const k = Math.min(1, b.t / N.time[1]), other = b.feet[1 - b.leg], to = other + g.mix(N.step[0], N.step[1], k); b.feet[b.leg] = b.from + (to - b.from) * Math.min(1, b.t / N.time[0]); b.x = (b.feet[0] + b.feet[1]) / 2; if (k >= 1 || b.t > N.time[0] && !(b.who && b.who.walk)) land(); }
          if (b.y > 0) { b.vy -= 1250 * dt; b.y += b.vy * dt; const v = N.leap * dt * 1.02, o = block(); if (!o || o.kind === "car" && b.y > 40) { b.feet = b.feet.map((f) => f + v); b.x += v; }
            if (b.y <= 0) { b.y = 0; b.feet = [b.x - 22, b.x + 22]; g.fx("boom", null, { x: b.x, y: GY - 4, color: "#fff" }); const c = things.find((q) => !q.gone && q.kind === "car" && Math.abs(q.x - b.x) < 62); if (c) { c.gone = 0.01; g.fx("crack", null, { x: c.x, y: GY - 20, color: "#ff5d4f" }); shake(0.3, "빵빵!"); } } }
          b.lean += ((b.leg >= 0 ? 0.12 : 0) + Math.sin(g.t * 14) * b.wob * 0.25 - b.lean) * Math.min(1, dt * 9);
          for (const s of stars) if (!s.by && s.x < b.x + 40 && (!s.high || b.y > 30 || s.x < b.x - 90)) { s.by = 1; if (!s.high || b.y > 30) g.star(g.lead, s.x, GY - 300); }
          place(); if (b.x > N.end) g.finish();
        },
        focus: () => ({ x: b.x + 170 }),
        pilot(p, lag) {
          if (b.down || b.y) return {}; const o = things.find((q) => !q.gone && q.x > b.x - 20); if (o && b.leg < 0) { if (o.kind === "wall" && o.x - b.x < N.reach - 5) return b.punch ? {} : { action: 0.7 }; if (o.kind === "car" && o.x - b.x < 175) return { jump: 0.7 }; }
          if (b.leg >= 0) return b.t < N.time[1] - Math.min(lag, 0.12) ? { steer: b.leg ? 1 : -1 } : { steer: 0 }; return { steer: b.last === 1 ? -1 : 1 };
        },
        under(A, t) { const { C, v } = A; A.sky("#cbe9ff", t); for (let i = -1; i < 14; i++) { const X = Math.floor(v.x * 0.6 / 110) * 110 + i * 110 + v.x * 0.4, n = Math.floor(v.x * 0.6 / 110) + i, h = 90 + ((n * 47) % 5 + 5) % 5 * 34; A.box(X, GY - h, 86, h + 9, 3, ["#a9c6e8", "#b8b3e0", "#9fcfd6"][((n % 3) + 3) % 3], 3); for (let y = GY - h + 14; y < GY - 12; y += 24) for (const dx of [14, 38, 62]) { A.cx.fillStyle = "#e8f4ff"; A.cx.fillRect(X + dx, y, 11, 12); } } A.ground(GY, "#8d8798", "#6f697c"); for (let x = Math.floor(v.x / 120) * 120; x < v.x + v.w; x += 120) A.box(x, GY + 40, 60, 8, 3, C.sun, 0); },
        over(A, t) {
          const { C } = A;
          for (const o of things) { if (o.gone > 1.2) continue; const k = o.gone; if (o.kind === "wall") A.faint(1 - k, () => A.at(o.x + 40 + k * 150, GY - k * 60 + k * k * 300, k * 1.4, 1, () => { A.box(-38, -230, 76, 232, 5, "#e08a5a", 4); for (let y = -214; y < -20; y += 34) for (const dx of [-24, 6]) A.box(dx, y, 18, 20, 2, C.sky, 3); }));
            else A.faint(1 - k, () => A.at(o.x, GY, 0, 1, () => { A.box(-40, -34, 80, 24, 8, C.tomato, 4); A.box(-24, -52, 46, 22, 8, C.sky, 4); for (const dx of [-22, 22]) A.disc(dx, -9, 10, C.ink, 0); }, k ? 0.35 : 1)); }
          for (const s of stars) if (!s.by) A.star(s.x, GY - (s.high ? 372 : 300) + Math.sin(t * 3 + s.x) * 5, 1.1);
          A.box(N.end + 60, GY - 260, 12, 260, 3, C.paper, 4); A.poly([[N.end + 72, GY - 258], [N.end + 176, GY - 222 + Math.sin(t * 6) * 6], [N.end + 72, GY - 186]], C.sun, 4); A.text("골!", N.end + 108, GY - 221, 30);
          const flat = b.down ? Math.min(1, b.down) : 0, up = b.y, hip = [b.x, GY - N.hip - up + flat * 90];
          [0, 1].forEach((k) => { const lift = b.leg === k ? Math.sin(Math.min(1, b.t / N.time[0]) * Math.PI) * 40 + 8 : 0, fx = b.feet[k], fy = GY - up - lift - 12, hx = hip[0] + (k ? 24 : -24), knee = [(hx + fx) / 2 + 22, (hip[1] + fy) / 2]; A.line([[hx, hip[1]], knee, [fx, fy]], C.ink, 34); A.line([[hx, hip[1]], knee, [fx, fy]], k ? "#8fb7e8" : "#ffb52e", 25); A.box(fx - 30, fy - 12, 70, 26, 10, k ? C.team[1] : "#ff9a3c", 4); A.text(k ? "→" : "←", fx + 6, fy + 1, 20, C.paper); });
          A.at(hip[0], hip[1] + 14, b.lean + flat * 1.1, 1, () => {
            const swing = b.leg >= 0 ? (b.leg ? 1 : -1) * 0.5 : 0, fist = b.punch ? 90 : 0; for (const s of [-1, 1]) { const a = s < 0 ? [[-52, -96], [-88, -60 + swing * 30], [-84 + swing * 20, -20]] : fist ? [[52, -96], [90, -100], [70 + fist, -104]] : [[52, -96], [92, -60 - swing * 30], [96 - swing * 20, -20]]; A.line(a, C.ink, 26); A.line(a, C.stone, 18); A.disc(a[2][0], a[2][1], s > 0 && fist ? 27 : 18, C.tomato, 4); }
            A.box(-58, -126, 116, 124, 20, C.stone, 5); A.box(-34, -100, 68, 44, 8, C.night, 4); A.bar(-26, -86, 52, 16, 1 - b.wob, b.wob > 0.5 ? C.tomato : C.leaf); for (const s of [-1, 1]) A.disc(s * 40, -20, 5, C.stone2, 3);
            const half = 40 + g.count * 17; A.line([[0, -200], [0, -236]], C.ink, 5); A.disc(0, -240, 8, Math.sin(t * 8) > 0 ? C.tomato : C.sun, 4); A.box(-half, -206, half * 2, 78, 26, "#dfefff", 0);
            A.inside(() => g.players.forEach((p, k) => A.blob(p, (k - (g.count - 1) / 2) * 36, -166, 0.95, -b.lean, t))); A.box(-half, -206, half * 2, 78, 26, null, 5); A.box(-half, -148, half * 2, 24, 10, C.stone, 4); });
          if (!b.down && !b.y && b.leg < 0 && g.go) { const o = block(); A.text(o ? (o.kind === "wall" ? A.word("action") : A.word("jump")) + "!" : A.word(b.last === 1 ? "left" : "right") + "~", b.x + 190, GY - 250, 36, C.sun, C.ink); }
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
