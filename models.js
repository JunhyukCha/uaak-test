// The files of the sound models: asked for the moment the page opens, all at once, and kept in the browser, so that a player fetches each of them only once.
// The browser's ordinary cache is not enough: GitHub Pages gives every file a new date with every deploy, and all 55 MB (packed) would come again.
// A file is kept under its SHA-256. After changing one in lib/, change its line here too: node tools/test/models_test.js says what it has to be.
(function (root) {
  "use strict";
  const FILES = {                          // name: [bytes, SHA-256]
    "silero_vad_v5.onnx": [2327524, "2623a2953f6ff3d2c1e61740c6cdb7168133479b267dfef114a4a3cc5bdd788f"],
    "fingerprint.onnx": [1609030, "a7f1cf8362950b9c830431eb3144b362d33f8eef3fbf3dcbd2906ce4da2ab8ec"],
    "follow.json": [331990, "fcb28bdd771d86cafbddeffb85bca105de18612275943d6fab0676e21ca84e00"],
    "letters.json": [399471, "10d22cf388369c75e5e50cba700bd147066909b99c9fe54e62083199766aab7e"],
    "zipa.int8.onnx": [70677672, "d0e28b68164e8b1fbd6105100c01798828aa0855000ce9bbbd1a2cec233adf13"],
  };
  const STORE = "uaak-models", LAST = "zipa.int8.onnx";      // LAST: by far the biggest; it leaves the line to the pictures and the other models
  const urlOf = (name) => new URL(`lib/${name}?v=${FILES[name][1].slice(0, 12)}`, root.location.href).href;
  const coming = {};                       // name -> { bytes: a promise, part: how much of it is here (0..1), tell }

  async function kept(name) {              // null: not here yet, or a browser that keeps nothing (private window, no https)
    try { const r = await (await root.caches.open(STORE)).match(urlOf(name)); return r ? new Uint8Array(await r.arrayBuffer()) : null; } catch (e) { return null; }
  }
  async function keep(name, bytes) {       // only the very file of the table: one that is cut off or older would stay for good
    try {
      const sum = new Uint8Array(await root.crypto.subtle.digest("SHA-256", bytes)); if (Array.from(sum, (b) => b.toString(16).padStart(2, "0")).join("") !== FILES[name][1]) return;
      const c = await root.caches.open(STORE), now = Object.keys(FILES).map(urlOf); await c.put(urlOf(name), new Response(bytes));
      for (const k of await c.keys()) if (!now.includes(k.url)) await c.delete(k);      // models of older versions of the game
    } catch (e) { /* no room or not allowed: fetched again next time */ }
  }
  async function fetched(name, onPart) {
    const r = await fetch(urlOf(name), { priority: name === LAST ? "low" : "auto" }); if (!r.ok) throw new Error(`HTTP ${r.status} ${name}`);
    if (!r.body || !r.body.getReader) return new Uint8Array(await r.arrayBuffer());
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onPart(Math.min(1, got / FILES[name][0])); }
    const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  }
  function start(name) {
    const f = { part: 0, tell: null }, onPart = (v) => { f.part = v; if (f.tell) f.tell(v); };
    f.bytes = kept(name).then((b) => b || fetched(name, onPart).then((b) => { keep(name, b); return b; }));
    f.bytes.catch(() => {});               // whoever takes it hears of the error
    return (coming[name] = f);
  }
  // the bytes of a file, once: they are not held here afterwards. onPart hears how much has come (0..1). After an error the next take tries again
  function take(name, onPart) {
    const f = coming[name] || start(name); delete coming[name];
    if (onPart) { f.tell = onPart; if (f.part) onPart(f.part); }
    return f.bytes;
  }
  async function forget(name) { try { await (await root.caches.open(STORE)).delete(urlOf(name)); } catch (e) { /* nothing was kept */ } }      // a kept file that does not work

  const api = { FILES, take, forget };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.Models = api; Object.keys(FILES).forEach(start); }
})(typeof window !== "undefined" ? window : globalThis);
