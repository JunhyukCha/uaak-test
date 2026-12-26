// Every number that decides how the game feels, in one place: { value, min, max, step, label }. min/max/step are for the sliders of tune.js.
// The stage reads them live through tune.<name>, so a number changed in the middle of a stage works at once.
// Not in here: anything about hearing the voice. That is P in voice.js.
// The format is from Claude Code Game Studios (MIT, licenses/claude-code-game-studios-MIT.txt). Also runs in node (tools/test/).
(function (root) {
  "use strict";
  const CONFIG = {
    // heights in stage units: a blob is 52 tall, a crate 64. LEVELS (stage.js) places its stars by these.
    jump_small: { value: 92, min: 30, max: 250, step: 1, label: "점프 높이 (작게 외칠 때)" },
    jump_big: { value: 249, min: 60, max: 450, step: 1, label: "점프 높이 (크게 외칠 때)" },
    gravity: { value: 2300, min: 800, max: 5000, step: 50, label: "중력 (클수록 빨리 떨어짐)" },              // the jump heights stay the same; only the time in the air changes
    walk_slow: { value: 180, min: 60, max: 500, step: 10, label: "걷는 속도 (작게 외칠 때)" },                  // units a second
    walk_fast: { value: 420, min: 100, max: 900, step: 10, label: "걷는 속도 (크게 외칠 때)" },
    walk_grip: { value: 7, min: 1, max: 20, step: 0.5, label: "속도 붙는 빠르기" },
    slide: { value: 0.4, min: 0, max: 0.95, step: 0.05, label: "멈춘 뒤 미끄러짐" },                             // the part of the speed left one second after the sound stops
    butt_speed: { value: 640, min: 200, max: 1200, step: 20, label: "박치기 속도" },
    respawn: { value: 0.8, min: 0.1, max: 3, step: 0.1, label: "떨어진 뒤 다시 나오는 시간 (초)" },
    // 욕조 타기 (ride.js); how high and far it hops comes from the jump heights and the gravity above
    ride_slow: { value: 210, min: 60, max: 600, step: 10, label: "욕조 속도 (출발할 때)" },                     // units a second; the road is 240 to 300 wide
    ride_fast: { value: 300, min: 60, max: 800, step: 10, label: "욕조 속도 (골 앞에서)" },
    ride_turn_small: { value: 30, min: 5, max: 70, step: 1, label: "욕조가 꺾이는 각도 (작게 외칠 때)" },
    ride_turn_big: { value: 55, min: 10, max: 80, step: 1, label: "욕조가 꺾이는 각도 (크게 외칠 때)" },
    ride_grip: { value: 7, min: 1, max: 20, step: 0.5, label: "욕조가 꺾이는 빠르기" },
    ride_back: { value: 6, min: 1, max: 20, step: 0.5, label: "욕조가 다시 똑바로 서는 빠르기" },
    ride_help: { value: 1, min: 0, max: 1, step: 0.1, label: "굽은 길 도움 (0이면 없음)" },
    ride_shoo_small: { value: 200, min: 60, max: 800, step: 10, label: "오리가 놀라는 거리 (작게 외칠 때)" },
    ride_shoo_big: { value: 440, min: 60, max: 1000, step: 10, label: "오리가 놀라는 거리 (크게 외칠 때)" },
    // the shouted words (shout.js): letter height in stage units, and how much of the screen they may take
    shout_small: { value: 30, min: 14, max: 80, step: 1, label: "외친 말 크기 (작게 외칠 때)" },
    shout_big: { value: 84, min: 20, max: 200, step: 1, label: "외친 말 크기 (크게 외칠 때)" },
    shout_time: { value: 0.8, min: 0.3, max: 3, step: 0.1, label: "외친 말이 떠 있는 시간 (초)" },
    shout_room: { value: 6, min: 1, max: 30, step: 1, label: "외친 말이 화면을 차지하는 한도 (%)" },             // all the words of all the players together
  };
  // written: the numbers as they stand in this file, before tune.js puts a player's own in their place. Two who play together both need these: api.plain = true (duo.js)
  const written = Object.fromEntries(Object.keys(CONFIG).map((k) => [k, CONFIG[k].value]));
  const tune = new Proxy({}, { get: (_, k) => (api.plain ? written[k] : CONFIG[k].value) });     // tune.gravity is CONFIG.gravity.value, always the newest
  const api = { CONFIG, tune, written, plain: false };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Config = api;
})(typeof window !== "undefined" ? window : globalThis);
