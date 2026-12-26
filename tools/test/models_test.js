// Is the table in models.js about the files that are in lib/?  Run it after changing a model: with an old line players would fetch that model again on every visit.   node tools/test/models_test.js
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { FILES } = require("../../models.js"), LIB = path.join(__dirname, "../../lib");
let bad = 0;
for (const f of [...new Set([...Object.keys(FILES), ...fs.readdirSync(LIB).filter((f) => /\.onnx$/.test(f))])]) {
  if (!fs.existsSync(path.join(LIB, f))) { bad++; console.log(`BAD ${f} is in models.js but not in lib/`); continue; }
  const d = fs.readFileSync(path.join(LIB, f)), line = `"${f}": [${d.length}, "${crypto.createHash("sha256").update(d).digest("hex")}"],`, was = FILES[f] && `"${f}": [${FILES[f][0]}, "${FILES[f][1]}"],`;
  if (was === line) console.log("ok  " + f); else { bad++; console.log(`BAD ${f}: the line in models.js has to be\n    ${line}`); }
}
process.exit(bad ? 1 : 0);
