// The numbers behind what people liked (design/keep.md) must still be the ones in config.js.   node tools/test/keep_test.js
// A line under 좋았던 것 may end with its numbers: - 크게 외치면 확 뛰는 게 좋다 (2026-12-22) · 숫자: jump_big 249, gravity 2300
const fs = require("fs"), path = require("path");
const { CONFIG } = require("../../config.js");
const file = process.argv[2] || path.join(__dirname, "../../design/keep.md");
const liked = (fs.readFileSync(file, "utf8").split(/^## 좋았던 것\s*$/m)[1] || "").split(/^## /m)[0];
let pins = 0; const moved = [];
for (const line of liked.split("\n")) {
  const at = line.indexOf("· 숫자:"); if (!line.startsWith("- ") || at < 0) continue;
  for (const pin of line.slice(at + 5).split(",")) {
    const [, name, want] = pin.trim().match(/^(\w+)\s+(-?[\d.]+)$/) || []; pins++;
    if (!name) moved.push(`못 읽음: "${pin.trim()}" (이름 숫자, 이렇게 적기)`);
    else if (!CONFIG[name]) moved.push(`config.js에 없는 이름: ${name}`);
    else if (CONFIG[name].value !== +want) moved.push(`${name}: 좋다고 했을 때 ${want}, 지금 ${CONFIG[name].value}\n    ${line.slice(2, at).trim()}`);
  }
}
if (moved.length) { console.error("좋았던 숫자가 바뀜. 사용자에게 먼저 물어보기:\n  " + moved.join("\n  ")); process.exit(1); }
console.log(pins ? `좋았던 숫자 ${pins}개 그대로` : "적힌 숫자가 아직 없음");
