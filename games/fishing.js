// 낚시: a boat over deep water. 액션 lets the hook down, the louder the deeper; when something bites, 점프 pulls it up before it gets away. Boots bite too: those are better left alone.
(function (root) {
  "use strict";
  const { add, W } = root.Mini || require("../mini.js");
  const N = { sea: 170, shallow: 235, deep: 485, more: [60, 200], boat: [130, 260], sink: 330, pull: 400, wait: 2.6, bite: 2, need: 10, near: 30 };       // where the water starts; how deep a small and a big voice go, and how much deeper with another shout; speeds; seconds the hook waits and a fish holds on; fish until it is over
  const KIND = { small: { y: [240, 330], v: 70, stars: 1, size: 0.8, color: "#ff9a3c" }, blue: { y: [330, 420], v: 55, stars: 1, size: 1, color: "#5fd0b5" }, gold: { y: [455, 480], v: 85, stars: 2, size: 1.15, color: "#ffd23f" }, boot: { y: [290, 430], v: 26, stars: 0, size: 1, color: "#8a5a2b" } };
  add({
    id: "fishing", name: "낚시", tip: "크게 외치면 깊이 내려가요. 물면 얼른 당기세요!", does: { jump: "당기기", right: "오른쪽", left: "왼쪽", action: "낚싯줄 내리기" }, fast: 50, limit: 100, oops: "장화",
    make(g) {
      let caught = 0;
      const fish = ["small", "small", "small", "blue", "blue", "blue", "gold", "boot", "boot"].map((kind, k) => born({ kind }, 60 + k * 75));
      function born(f, x) { const K = KIND[f.kind], way = g.rnd() < 0.5 ? -1 : 1; return Object.assign(f, { x: x === undefined ? (way > 0 ? -40 : W + 40) : x, y: g.any(...K.y), way, v: K.v * g.any(0.8, 1.2), on: null, gone: 0, flee: 0 }); }
      for (const p of g.players) Object.assign(p, { y: N.sea - 34, x: g.count > 1 ? 130 + p.i * 150 : W / 2, line: { state: "in", y: N.sea, to: 0, t: 0, fish: null } });
      const free = (p, f, out) => { p.line.fish = null; f.on = null; f.flee = 1.2; f.way = f.x < W / 2 ? 1 : -1; p.line.state = "up"; if (out) g.say(p, f.x, f.y, "놓쳤다!"); };
      return {
        cmd(p, id, loud) {
          const L = p.line;
          if (id === "action" && L.state === "in") { Object.assign(L, { state: "down", y: N.sea, to: g.mix(N.shallow, N.deep, loud), t: 0 }); g.fx("splash", p, { x: p.x + 30, y: N.sea }); }
          else if (id === "action" && (L.state === "down" || L.state === "wait")) { L.state = "down"; L.to = Math.min(N.deep, Math.max(L.to, L.y) + g.mix(...N.more, loud)); g.fx("tick", p, { f: 300 }); }       // once more: deeper still, so that a quiet voice gets down there too
          else if (id === "jump" && L.state !== "in" && L.state !== "up") { L.state = "up"; if (L.fish) g.fx("jump", p, 0.7); }
        },
        step(dt) {
          for (const f of fish) {
            if (f.gone > 0) { f.gone -= dt; if (f.gone <= 0) born(f); continue; }
            if (f.on) continue;
            f.flee = Math.max(0, f.flee - dt); f.x += f.way * f.v * (f.flee ? 3 : 1) * dt; if (f.x < -50 || f.x > W + 50) f.way = f.x < 0 ? 1 : -1;
          }
          for (const p of g.players) {
            const L = p.line, hx = p.x + 30;
            if (p.walk && (L.state === "in" || L.state === "up")) p.x = g.clamp(p.x + p.walk * g.mix(...N.boat, p.loud) * Math.max(0.4, g.soft(p)) * dt, 40, W - 70);
            if (L.state === "down") { L.y = Math.min(L.to, L.y + N.sink * dt); if (L.y >= L.to) { L.state = "wait"; L.t = N.wait; } }
            else if (L.state === "wait") { L.t -= dt; if (L.t <= 0) L.state = "up"; }
            else if (L.state === "bite") { L.t -= dt; if (L.t <= 0) free(p, L.fish, L.fish.kind !== "boot"); }
            else if (L.state === "up") {
              L.y -= N.pull * dt;
              if (L.y <= N.sea) { const f = L.fish; L.y = N.sea; L.state = "in"; L.fish = null;
                if (f) { f.on = null; f.gone = 1.4; g.fx("splash", p, { x: hx, y: N.sea });
                  if (f.kind === "boot") { p.hat = 2.5; g.oops(p, p.x, p.y - 30); } else { const n = KIND[f.kind].stars; caught += n; g.star(p, hx, N.sea - 20, n); if (caught >= N.need) g.finish(); } } }
            }
            if (L.state === "down" || L.state === "wait") for (const f of fish) if (!f.on && !f.gone && !f.flee && Math.hypot(f.x - hx, f.y - L.y) < N.near) { f.on = p; L.fish = f; L.state = "bite"; L.t = N.bite; g.fx("alarm", p); break; }
            if (L.fish) { L.fish.x = hx; L.fish.y = L.y + 14; }
            if (p.hat) p.hat = Math.max(0, p.hat - dt);
          }
        },
        pilot(p, lag) {
          const L = p.line, hx = p.x + 30; if (L.state === "bite") return { jump: L.fish.kind !== "boot" && 0.6 }; if (L.state === "wait" && fish.some((f) => f.kind !== "boot" && !f.on && !f.gone && f.y > L.y + 34 && Math.abs(f.x + f.way * f.v * (lag + 0.4) - hx) < 40)) return { action: 0.3 }; if (L.state !== "in") return {};
          let best = null, least = 1e9;
          for (const f of fish) { if (f.kind === "boot" || f.on || f.gone > 0 || f.flee) continue; const t = lag + (f.y - N.sea) / N.sink + 0.25, x = f.x + f.way * f.v * t; if (x < 60 || x > W - 50) continue; const far = Math.abs(x - hx); if (far < least) { least = far; best = { x, f }; } }
          if (!best) return { steer: hx > W / 2 ? -1 : 1, loud: 0.2 };
          return least < 40 ? { action: g.clamp((best.f.y - N.shallow) / (N.deep - N.shallow), 0.02, 1) } : { steer: Math.sign(best.x - hx), loud: 0.4 };
        },
        under(A, t) {
          const { C, v } = A; A.sky(C.sky, t); A.hills(N.sea, ["#8bdcab", "#7bd29c"]);
          A.band(N.sea, v.y + v.h + 9, C.water); A.band(260, v.y + v.h + 9, "#58b9e3"); A.band(360, v.y + v.h + 9, C.deep); A.band(445, v.y + v.h + 9, "#2f83b8");
          for (let i = 0; i < 9; i++) A.disc(((i * 97) % W), 510 - ((t * 24 + i * 61) % 330), 4 + (i % 3) * 2, null, 2, "#c9effb");
          A.band(500, v.y + v.h + 9, "#e6c98a", 4);
          for (const [y, s] of [[N.shallow, "작게"], [(N.shallow + N.deep) / 2, "보통"], [N.deep - 6, "크게!"]]) A.text(s, 34, y, 20, "#eafaff");
        },
        over(A, t) {
          const { C } = A;
          for (const f of fish) { if (f.gone > 0) continue; const K = KIND[f.kind], s = K.size, wag = Math.sin(t * (f.on ? 30 : 8) + f.v) * (f.on ? 0.25 : 0.08);
            if (f.kind === "boot") { A.at(f.x, f.y, f.on ? 0.2 : Math.sin(t + f.v) * 0.2, 1, () => { A.poly([[-14, -20], [6, -20], [6, 2], [22, 8], [22, 18], [-14, 18]], K.color, 4); A.line([[-14, -12], [6, -12]], C.ink, 3); A.line([[-14, 12], [22, 12]], C.ink, 3); }); continue; }
            A.at(f.x, f.y, f.on ? -1.4 + wag : wag, 1, () => { A.poly([[-20 * s, 0], [-36 * s, -13 * s], [-36 * s, 13 * s]], K.color, 3); A.oval(0, 0, 24 * s, 15 * s, K.color, 4); A.poly([[-4, -14 * s], [8 * s, -14 * s], [-6, -24 * s]], K.color, 3); A.disc(11 * s, -3 * s, 5 * s, C.white, 2.5); A.disc(12 * s, -3 * s, 2.4 * s, C.ink, 0); }, f.on ? 1 : 1);
            if (f.on) A.text("!", f.x + 32, f.y - 24, 44, C.tomato, C.paper); }
          for (const p of g.players) { const L = p.line, bob = Math.sin(t * 2 + p.i) * 3, y = N.sea + bob, hx = p.x + 30;
            A.line([[p.x + 8, y - 40], [hx, y - 84]], C.ink, 7); A.line([[p.x + 8, y - 40], [hx, y - 84]], C.wood, 3); A.line([[hx, y - 84], [hx, L.state === "in" ? y - 30 : L.y]], C.ink, 2);
            A.arc(hx - 5, (L.state === "in" ? y - 30 : L.y) + 2, 6, 0, 3, C.ink, 4);
            A.blob(p, p.x - 6, y - 26, 0.95, 0, t); if (p.hat) A.at(p.x - 6, y - 72, 0.1, 1, () => A.poly([[-14, -16], [6, -16], [6, 2], [22, 8], [22, 16], [-14, 16]], "#8a5a2b", 4));
            A.poly([[p.x - 54, y - 14], [p.x + 44, y - 14], [p.x + 28, y + 16], [p.x - 38, y + 16]], C.team[p.i], 4); A.line([[p.x - 46, y - 2], [p.x + 37, y - 2]], C.ink, 3); }
        },
      };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
