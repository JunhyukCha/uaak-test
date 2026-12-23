// words: the 100 prepared sounds, how alike two written sounds are, and which word an action may get.
// No screen and no microphone in here, so it also runs in node (tools/test/).
(function (root) {
  "use strict";
  const Phon = root.Phon || require("./phon.js");
  // the four keys of every stage; "long" ones go on while the sound goes on. What 액션 does is up to the stage (does, in its level)
  const ACTIONS = [
    { id: "jump", act: "점프", hint: "짧고 세게! 크게 할수록 높이 뛰어요.", long: false, ex: "벧" },
    { id: "right", act: "오른쪽", hint: "길게 끌어요(0.5초쯤). 길게 할수록 계속 가요.", long: true, ex: "우~" },
    { id: "left", act: "왼쪽", hint: "길게 끌어요(0.5초쯤). 길게 할수록 계속 가요.", long: true, ex: "이~" },
    { id: "action", act: "액션", hint: "짧고 세게! 하는 일은 스테이지마다 달라요.", long: false, ex: "팍" },
  ];
  // 100 sounds: 40 that can be held (walking goes on while the sound goes on), 60 short ones (jump, action)
  const HOLD = ["우~", "이~", "아~", "오~", "에~", "으~", "야~", "요~", "유~", "와~", "워~", "냐~", "뇨~", "뮤~", "메~", "모~", "무~", "미~", "마~", "나~",
    "노~", "누~", "니~", "라~", "로~", "루~", "리~", "히~", "호~", "후~", "하~", "우와~", "오오~", "에이~", "아이~", "이야~", "음~", "흠~", "응~", "오우~"];
  const SHORT = ["벧", "팍", "퐁", "뿅", "빵", "퍽", "킥", "콕", "탁", "툭", "펑", "쾅", "짠", "딱", "똑", "쿵", "팡", "빡", "뽁", "붐",
    "짝", "톡", "픽", "칙", "착", "척", "뻥", "깡", "꽥", "헉", "앗", "엇", "옥", "욱", "익", "악", "벱", "밥", "빕", "봅",
    "텍", "펙", "캅", "갑", "덥", "큭", "핫", "훅", "슉", "쉭", "쓱", "휙", "콩", "뿡", "삥", "땡", "뎅", "팅", "탕", "핑"];

  const clean = (w) => String(w || "").replace(/[<>"'&`\\]/g, "").trim().slice(0, 20);
  const bare = (w) => w.replace(/[~!?.\s]+$/g, "");      // "우~" -> "우" for showing "우~"
  const ipaOf = (w) => Phon.toIPA(bare(w)).ipa;

  // how alike two written sounds are: edit distance over phones, near phones cost half
  const GROUP = ["pb", "tdʔ", "kgʔ", "aɐɑʌ", "eɛæə", "iɪj", "uʊɯw", "oɔ", "sɕʃ", "lɾɹr", "nŋm", "h"], VGROUP = ["iɪeɛæ", "aɐɑʌə", "uʊɯoɔ"], VOWELS = VGROUP.join("");
  const grp = (c, G) => G.findIndex((g) => g.includes(c));
  const phonesOf = (w) => [...ipaOf(w)].filter((c) => !"ʰː".includes(c));
  function phoneDist(x, y) {
    let D = Array.from({ length: y.length + 1 }, (_, j) => j);
    for (let i = 1; i <= x.length; i++) { const E = [i]; for (let j = 1; j <= y.length; j++) { const gx = grp(x[i - 1], GROUP), s = x[i - 1] === y[j - 1] ? 0 : gx >= 0 && gx === grp(y[j - 1], GROUP) ? 0.5 : 1; E.push(Math.min(D[j] + 1, E[j - 1] + 1, D[j - 1] + s)); } D = E; }
    return D[y.length] / Math.max(x.length, y.length, 1);
  }
  const vowelGroup = (w) => grp(phonesOf(w).find((c) => VOWELS.includes(c)) || "?", VGROUP);
  // The game decides within 0.28 s of the start, so two words may not begin with the same three phones either (바나나 / 바나).
  // The two held ones (right, left) must also start on different vowels.
  function tooClose(a, b, bothLong) {
    const x = phonesOf(a), y = phonesOf(b);
    return phoneDist(x, y) < 0.6 || phoneDist(x.slice(0, 3), y.slice(0, 3)) < 0.3 || !!(bothLong && vowelGroup(a) === vowelGroup(b));
  }
  // the first of the player's other words that word w (for action number slot) is too close to, or null
  function clash(w, slot, words) {
    for (let i = 0; i < words.length; i++) if (i !== slot && words[i] && tooClose(w, words[i], ACTIONS[slot].long && ACTIONS[i].long)) return words[i];
    return null;
  }
  const easyToTell = (ws) => ws.every((w, i) => clash(w, i, ws) === null);

  const shuffled = (a, rnd = Math.random) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function pickWords() {      // [jump, right, left, action]
    for (let k = 0; k < 500; k++) { const L = shuffled(HOLD).slice(0, 2), S = shuffled(SHORT).slice(0, 2), ws = [S[0], L[0], L[1], S[1]]; if (easyToTell(ws)) return ws; }
    return ["벧", "우~", "이~", "팍"];
  }
  // a new word from the 100 for one action: easy to tell from the other three, and not one that was already used
  function pickFor(slot, words, used = []) {
    const pool = shuffled(ACTIONS[slot].long ? HOLD : SHORT).filter((w) => w !== words[slot] && !words.includes(w)), ok = pool.filter((w) => clash(w, slot, words) === null);
    return ok.find((w) => !used.includes(w)) || ok[0] || pool[0];
  }
  // a word a friend typed: written the way the action needs it (held: ~ at the end), and what is wrong with it, if anything
  function fit(text, slot) { const w = bare(clean(text)); return w ? w + (ACTIONS[slot].long ? "~" : "") : ""; }
  function problem(text, slot, words) {
    const w = fit(text, slot);
    if (!w) return "말을 적어 주세요.";
    if (!phonesOf(w).length) return "발음을 알 수 없는 글자예요. 한글이나 영문자로 적어 주세요.";
    if (phonesOf(w).filter((c) => VOWELS.includes(c)).length > 4) return "너무 길어요. 더 짧게 적어 주세요(한글 4글자까지).";   // a short sound must fit in 1 second
    if (words[slot] && ipaOf(w) === ipaOf(words[slot])) return "지금 쓰는 말과 똑같아요. 새 말을 적어 주세요.";
    const c = clash(w, slot, words);
    return c ? `이미 있는 '${c}' 소리랑 비슷해서 게임이 헷갈려요. 다른 말을 적어 주세요.` : "";
  }

  const api = { ACTIONS, HOLD, SHORT, clean, bare, ipaOf, tooClose, clash, easyToTell, shuffled, pickWords, pickFor, fit, problem };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Words = api;
})(typeof window !== "undefined" ? window : globalThis);
