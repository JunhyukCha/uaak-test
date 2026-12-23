// 탑 쌓기: a crane, a swinging box, and a tower that sways more the higher it gets. 액션 lets go; 점프 slams the tower straight again.
(function (root) {
  "use strict";
  const { add, W } = root.Mini || require("../mini.js");
  const N = { base: 470, h: 28, w: 128, rail: 62, speed: [150, 260], swing: 34, beat: 1.7, sway: 34, fall: 1500, need: 10, hold: 0.62, calm: 3.5 };        // hold: how much of a box may hang over before it slides off
  const LOOKS = ["#ff9fb2", "#ffd23f", "#7fd6a0", "#6fcdf0", "#ff9a3c", "#b48cff"];
  add({
    id: "stack", name: "탑 쌓기", tip: "흔들리는 상자를 탑 바로 위에서 떨어뜨려요!", does: { jump: "쿵! 탑 바로 세우기", right: "오른쪽", left: "왼쪽", action: "떨어뜨리기" }, fast: 48, limit: 100, clear: true, oops: "와르르", share: true,
    make(g) {
      const crane = { x: 200, next: 0, load: 0 }, tower = [{ x: W / 2, look: 5, f: 1 }], junk = []; let drop = null, calm = 0, slam = 0, clock = 0;
      const sway = (i) => (calm > 0 ? 0.15 : 1) * Math.sin(clock * 1.15) * N.sway * (i / N.need) ** 1.6, top = () => tower[tower.length - 1], topY = () => N.base - tower.length * N.h, at = (i) => tower[i].x + sway(i);
      const hang = (t = clock) => crane.x + Math.sin(t * N.beat) * N.swing;
      const seat = () => g.players.forEach((p) => { p.x = g.count > 1 ? 60 + p.i * 46 + (p.i > 1 ? 450 : 0) : 90; p.y = N.base - 26; }); seat();
      return {
        cmd(p, id, loud) {
          if (id === "action" && !drop && crane.load <= 0) { drop = { x: hang(), y: N.rail + 74, vy: 0, look: crane.next, p }; crane.next = (crane.next + 1) % LOOKS.length; crane.load = 0.9; g.fx("shot", p); }
          if (id === "jump") { slam = 1; calm = N.calm; const mid = tower[0].x; for (const b of tower) b.x += (mid - b.x) * g.mix(0.35, 0.75, loud); g.fx("boom", p, { x: W / 2, y: N.base }); }
        },
        step(dt) {
          clock += dt; calm = Math.max(0, calm - dt); slam = Math.max(0, slam - dt * 4); if (!drop) crane.load = Math.max(0, crane.load - dt);
          for (const p of g.players) crane.x = g.clamp(crane.x + p.walk * g.mix(...N.speed, p.loud) * g.soft(p) * dt / Math.sqrt(g.count), 90, W - 90);
          for (const j of junk) { j.vy += 1300 * dt; j.x += j.vx * dt; j.y += j.vy * dt; j.a += j.va * dt; } while (junk.length && junk[0].y > 900) junk.shift();
          if (!drop) return;
          drop.vy += N.fall * dt; drop.y += drop.vy * dt; if (drop.y < topY()) return;
          const i = tower.length - 1, off = drop.x - at(i), d = drop; drop = null;
          if (Math.abs(off) > N.w * N.hold) { junk.push({ ...d, vx: Math.sign(off) * 170, vy: -220, a: 0, va: Math.sign(off) * 5 }); g.oops(d.p, d.x, topY(), "미끄덩!"); return; }
          tower.push({ x: tower[i].x + off, look: d.look, f: 1 }); g.star(d.p, d.x, topY()); g.fx("pop", d.p, { x: d.x, y: topY() + N.h, color: "#fff" }); if (Math.abs(off) < 14) { g.say(d.p, d.x + 110, topY(), "딱!"); tower[tower.length - 1].x = tower[i].x; }
          for (let k = 1; k < tower.length; k++) { let m = 0; for (let j = k; j < tower.length; j++) m += tower[j].x; m /= tower.length - k; if (Math.abs(m - tower[k - 1].x) > N.w * 0.5) { const gone = tower.splice(k); gone.forEach((b, j) => junk.push({ x: b.x, y: N.base - (k + j) * N.h, vx: Math.sign(m - tower[k - 1].x) * (90 + j * 30), vy: -120, a: 0, va: 3, look: b.look })); g.fx("crack", d.p, { x: m, y: topY() }); g.oops(d.p, m, topY()); break; } }       // too much of it hangs over one side
          if (tower.length > N.need) g.finish();
        },
        pilot(p, lag) {
          const i = tower.length - 1, y = topY(), T = clock + lag + Math.sqrt(2 * Math.max(0, y - N.rail - 74) / N.fall), aim = tower[i].x + (calm > 0 ? 0.15 : 1) * Math.sin(T * 1.15) * N.sway * (i / N.need) ** 1.6;
          if (Math.abs(top().x - tower[0].x) > 46) return { jump: 0.7 }; if (drop || crane.load > 0) return {};
          if (Math.abs(crane.x - tower[i].x) > 26) return { steer: Math.sign(tower[i].x - crane.x), loud: Math.abs(crane.x - tower[i].x) > 90 ? 0.8 : 0.3 };
          return Math.abs(hang(clock + lag) - aim) < 16 ? { action: 0.6 } : {};
        },
        under(A, t) { const { C } = A; A.sky(C.sky, t); A.hills(N.base, ["#8bdcab", "#7bd29c"]); A.ground(N.base); },
        over(A, t) {
          const { C } = A, box = (x, y, look, turn = 0, face = true) => A.at(x, y + N.h / 2, turn, 1, () => { A.box(-N.w / 2, -N.h / 2, N.w, N.h, 8, LOOKS[look], 4); if (face) { A.eyes(0, -3, 0.62, 0, 0.8, 12); A.arc(0, 5, 4, 0, 3.1, C.ink, 2.5); } });
          A.band(N.rail - 26, N.rail - 12, C.stone2); A.line([[A.v.x, N.rail - 26], [A.v.x + A.v.w, N.rail - 26]], C.ink, 4); A.line([[A.v.x, N.rail - 12], [A.v.x + A.v.w, N.rail - 12]], C.ink, 4);
          A.box(crane.x - 32, N.rail - 34, 64, 32, 8, C.sun, 4); const hx = hang(); A.line([[crane.x, N.rail - 2], [hx, N.rail + 58]], C.ink, 4); A.line([[hx - 30, N.rail + 72], [hx, N.rail + 56], [hx + 30, N.rail + 72]], C.ink, 4);
          if (!drop && crane.load <= 0) box(hx, N.rail + 74, crane.next, (hx - crane.x) * -0.004);
          tower.forEach((b, i) => box(at(i), N.base - (i + 1) * N.h + slam * 6 * Math.sin(t * 60), b.look, 0, i > 0)); if (drop) box(drop.x, drop.y, drop.look); for (const j of junk) box(j.x, j.y, j.look, j.a);
          const goal = N.base - (N.need + 1) * N.h; for (let x = 180; x < W - 170; x += 34) A.line([[x, goal], [x + 18, goal]], C.tomato, 4); A.text("여기까지!", W - 116, goal, 24, C.tomato, C.paper);
          A.text(`${tower.length - 1}층`, 78, 150, 40, C.sun, C.ink); for (const p of g.players) A.blob(p, p.x, p.y, 1, 0, t);
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
