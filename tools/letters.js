// The letter check for the tests without a browser, as the game uses it (game.js): what createEngine wants as `letters`, and what the bank wants as `bank.letters`.
//   const { model, run, phon } = await require("./letters")(ort, V)      LETTERS=<file>: another judge than lib/letters.json. LETTERS=0: { model: null, run: null }, as on a phone that is too slow for it
const fs = require("fs"), path = require("path");
module.exports = async (ort, V, repo = path.join(__dirname, "..")) => {
  if (process.env.LETTERS === "0") return { model: null, run: null };
  if (!V.serial) return { model: null, run: null };      // an engine from before the letters, to compare with
  const phon = await require(path.join(repo, "phon.js")).loadPhon(ort, fs.readFileSync(path.join(repo, "lib/zipa.int8.onnx"))), file = process.env.LETTERS || path.join(repo, "lib/letters.json");
  const model = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : null; V.P.zWait = V.P.zSlow = 1e6;      // sound comes in faster than real time here: always wait for the answer
  return { model, phon: (x) => V.serial(() => phon(x)), run: model && ((x) => V.serial(() => phon(x)).then((L) => V.lettersOf(L, model))) };
};
