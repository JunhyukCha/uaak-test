const fs = require("fs");
// float32 or int16 mono wav -> { sr, data: Float32Array }
exports.readWav = function (path) {
  const b = fs.readFileSync(path); let o = 12, sr = 16000, fmt = 3, bits = 32, data = null;
  while (o < b.length) {
    const id = b.toString("ascii", o, o + 4), sz = b.readUInt32LE(o + 4);
    if (id === "fmt ") { fmt = b.readUInt16LE(o + 8); sr = b.readUInt32LE(o + 12); bits = b.readUInt16LE(o + 22); }
    if (id === "data") {
      const raw = b.subarray(o + 8, o + 8 + sz);
      if (fmt === 3 || bits === 32) data = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
      else { data = new Float32Array(raw.length / 2); for (let i = 0; i < data.length; i++) data[i] = raw.readInt16LE(i * 2) / 32768; }
    }
    o += 8 + sz + (sz & 1);
  }
  return { sr, data };
};
exports.up3 = function (x) { // 16 kHz -> 48 kHz, as a phone microphone would deliver it
  const y = new Float32Array(x.length * 3);
  for (let i = 0; i < x.length; i++) { const a = x[i], b = i + 1 < x.length ? x[i + 1] : a; y[3 * i] = a; y[3 * i + 1] = a + (b - a) / 3; y[3 * i + 2] = a + 2 * (b - a) / 3; }
  return y;
};
