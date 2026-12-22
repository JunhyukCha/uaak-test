// A recognised held 우~ must keep walking for as long as it is held, even if the voice detector drops out after 0.3 s
const fs = require("fs"), ort = require("onnxruntime-web"), V = require("/home/claude/bbet/voice.js"), { readWav, up3 } = require("./wav.js");
ort.env.wasm.numThreads = 1;
(async () => {
  const vad0 = await V.loadVad(ort, fs.readFileSync("models/silero_vad_v5.onnx")), embed = await V.loadEmbed(ort, fs.readFileSync("models/fingerprint.onnx"));
  const mk = (drop) => { let n = 0, on = -1; return async (i, s) => { const r = await vad0(i, s); n++; if (r[0] > 0.3 && on < 0) on = n; if (drop && on > 0 && n > on + 10) r[0] *= 0.1; return r; }; };
  for (const spk of ["01", "05", "12", "20", "28"]) {
    const bank = V.createBank();
    for (const [lab, f] of [["우", `hum/${spk}_2.wav`], ["이", `hold/${spk}_1.wav`]]) for (const g of [1, 0.8, 0.6]) {
      const x = up3(readWav(f).data).map((v) => v * g), eng = V.createEngine({ sampleRate: 48000, vad: mk(false), embed, bank: V.createBank() });
      let got = null; eng.record((r) => (got = r));
      for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
      for (let k = 0; k < 50 && !got; k++) await new Promise((r) => setTimeout(r, 2));
      bank.add(lab, got.tmpl, got.peak, false, got.embs, got.dur);
    }
    bank.tune();
    for (const f of [`hum/${spk}_2.wav`, `hold/${spk}_1.wav`]) {
      const x = up3(readWav(f).data), ev = []; let walk = 0;
      const eng = V.createEngine({ sampleRate: 48000, vad: mk(true), embed, bank, onEvent: (e) => { if (e.type === "sound") ev.push(e.label); if (e.type === "hold") walk += 0.01; if (e.type === "end") ev.push("end@" + e.dur.toFixed(2)); } });
      for (let i = 0; i < x.length; i += 512) await eng.push(x.subarray(i, i + 512));
      await new Promise((r) => setTimeout(r, 30));
      process.stdout.write(`${f}: ${ev.join(" ")} walked ${walk.toFixed(2)} s | `);
    }
    console.log();
  }
})();
