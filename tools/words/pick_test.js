const P = require("/home/claude/bbet/phon.js"), { HOLD, SHORT } = require("./pool.js");
console.log("count", HOLD.length, SHORT.length, HOLD.length + SHORT.length, "dupes", HOLD.length + SHORT.length - new Set([...HOLD, ...SHORT]).size);
const bad = [...HOLD, ...SHORT].filter((w) => !P.toIPA(w).ipa); console.log("no pronunciation:", bad);
console.log(HOLD.map((w) => `${w}[${P.toIPA(w).ipa}]`).join(" ")); console.log(SHORT.map((w) => `${w}[${P.toIPA(w).ipa}]`).join(" "));
// how alike two written sounds are: edit distance over phones, near phones cost half
const GROUP = ["pb", "tdʔ", "kgʔ", "aɐɑʌ", "eɛæə", "iɪj", "uʊɯw", "oɔ", "sɕʃ", "lɾɹr", "nŋm", "h"];
const grp = (c) => GROUP.findIndex((g) => g.includes(c));
const phones = (w) => [...P.toIPA(w).ipa].filter((c) => !"ʰː".includes(c));
function dist(a, b) {
  const x = phones(a), y = phones(b); let D = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) { const E = [i]; for (let j = 1; j <= y.length; j++) { const s = x[i - 1] === y[j - 1] ? 0 : grp(x[i - 1]) >= 0 && grp(x[i - 1]) === grp(y[j - 1]) ? 0.5 : 1; E.push(Math.min(D[j] + 1, E[j - 1] + 1, D[j - 1] + s)); } D = E; }
  return D[y.length] / Math.max(x.length, y.length, 1);
}
const vowel = (w) => phones(w).find((c) => "aɐɑʌeɛæəiɪuʊɯoɔ".includes(c));
function okSet(ws) {
  for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) if (dist(ws[i], ws[j]) < 0.6) return false;
  return grp(vowel(ws[1])) !== grp(vowel(ws[2]));     // the two held ones: different vowels
}
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function pick() { for (let t = 0; t < 500; t++) { const L = shuffle(HOLD).slice(0, 2), S = shuffle(SHORT).slice(0, 2), ws = [S[0], L[0], L[1], S[1]]; if (okSet(ws)) return [ws, t]; } return [null, 500]; }
let tries = 0; for (let k = 0; k < 12; k++) { const [ws, t] = pick(); tries += t; console.log("점프 / 오른쪽 / 왼쪽 / 박치기:", ws.join("  /  "), `(${t + 1}번째)`); }
console.log("거절 예시:", [["벧", "우~", "오~", "팍"], ["팍", "아~", "이~", "빡"], ["퐁", "냐~", "뇨~", "핑"]].map((w) => `${w.join(",")}:${okSet(w) ? "통과" : "다시 뽑기"}`).join(" | "));
