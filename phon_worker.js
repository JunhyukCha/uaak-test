// The letter check (phon.js) in a thread of its own: it takes about 0.05 s for every sound, and the picture must not stand still meanwhile.
// In: { id, model: bytes } once, then { id, x: sound at 16 kHz }. Out: { id }, then { id, L: log odds, all steps one after another }, or { id, error }.
importScripts("lib/ort.wasm.min.js", "phon.js");
ort.env.wasm.wasmPaths = new URL("lib/", location.href).href; ort.env.wasm.numThreads = 1;
let run = null;
onmessage = async ({ data }) => {
  try {
    if (data.model) { run = await Phon.loadPhon(ort, data.model); await run(new Float32Array(9360)); return postMessage({ id: data.id }); }      // the first run is slow: get it over with
    const rows = await run(data.x), V = Phon.TOK.length, L = new Float32Array(rows.length * V); rows.forEach((r, t) => L.set(r, t * V));
    postMessage({ id: data.id, L }, [L.buffer]);
  } catch (e) { postMessage({ id: data.id, error: String(e && e.message || e) }); }
};
