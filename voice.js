// Voice command engine v2 (language-free, few-shot):
//  - Silero VAD (ONNX, trained on 6000+ languages) decides THAT a voice started and ended
//  - band energy pins WHEN it started (10 ms steps)
//  - the first 130/200/280 ms are compared with the player's own calibration takes (MFCC with the room
//    sound taken away, start-tolerant DTW); a clear match is decided early, an unclear one waits a little
//  - one command per voice: the voice must end before the next one counts
// Runs in the browser (window.Voice) and in Node (module.exports) for the tests.
(function (root) {
  "use strict";
  const SR = 16000, HOP = 160, WIN = 400, NFFT = 512, NMEL = 26, NCEP = 12, CHUNK = 512, CTX = 64;
  const P = {
    gate: 0.3, off: 0.25, hang: 3, rise: 6, pre: 10,
    stages: [130, 200, 280], a: 0.7, ratio: 0.9, aSure: 0.55, rSure: 0.75, k: 1.5, kadd: 0.8,
    tmplFrames: 45, keepFrames: 600, adapt: false, adaptMax: 3,
  };

  // ---------- fixed tables ----------
  const HANN = new Float64Array(WIN); for (let i = 0; i < WIN; i++) HANN[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WIN - 1));
  const FB = (() => {
    const mel = (f) => 2595 * Math.log10(1 + f / 700), imel = (m) => 700 * (10 ** (m / 2595) - 1);
    const lo = mel(80), hi = mel(7600), bins = [];
    for (let i = 0; i < NMEL + 2; i++) bins.push(Math.floor(((NFFT + 1) * imel(lo + ((hi - lo) * i) / (NMEL + 1))) / SR));
    const fb = [];
    for (let m = 1; m <= NMEL; m++) {
      const a = bins[m - 1], b = bins[m], c = bins[m + 1], row = new Float64Array(NFFT / 2 + 1);
      for (let k = a; k < b; k++) row[k] = (k - a) / Math.max(1, b - a);
      for (let k = b; k < c; k++) row[k] = (c - k) / Math.max(1, c - b);
      fb.push(row);
    }
    return fb;
  })();
  const DCT = (() => {   // orthonormal DCT-II rows 1..12
    const out = [];
    for (let c = 1; c <= NCEP; c++) { const r = new Float64Array(NMEL); for (let m = 0; m < NMEL; m++) r[m] = Math.cos((Math.PI * c * (m + 0.5)) / NMEL) * Math.sqrt(2 / NMEL); out.push(r); }
    return out;
  })();
  const REV = (() => { const r = new Uint16Array(NFFT); for (let i = 0, j = 0; i < NFFT; i++) { r[i] = j; let b = NFFT >> 1; while (j & b) { j ^= b; b >>= 1; } j |= b; } return r; })();
  const TW_RE = new Float64Array(NFFT / 2), TW_IM = new Float64Array(NFFT / 2);
  for (let j = 0; j < NFFT / 2; j++) { TW_RE[j] = Math.cos((-2 * Math.PI * j) / NFFT); TW_IM[j] = Math.sin((-2 * Math.PI * j) / NFFT); }
  const RE = new Float64Array(NFFT), IM = new Float64Array(NFFT);
  function fftPow(frame, out) {     // power spectrum of a 512-point real frame
    const re = RE, im = IM; im.fill(0);
    for (let i = 0; i < NFFT; i++) re[REV[i]] = frame[i];
    for (let size = 2; size <= NFFT; size <<= 1) {
      const h = size >> 1, stride = NFFT / size;
      for (let i = 0; i < NFFT; i += size) for (let j = 0; j < h; j++) {
        const wr = TW_RE[j * stride], wi = TW_IM[j * stride], a = i + j, b = a + h;
        const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    for (let k = 0; k <= NFFT / 2; k++) out[k] = re[k] * re[k] + im[k] * im[k];
  }

  // MFCC 1..12 with the room sound (per band power) taken away
  function cep(frames, noise) {
    return frames.map((mp) => {
      const lg = new Float64Array(NMEL);
      for (let m = 0; m < NMEL; m++) lg[m] = Math.log(Math.max(mp[m] - 2 * noise[m], 0.05 * noise[m]) + 1e-10);
      const c = new Float32Array(NCEP);
      for (let i = 0; i < NCEP; i++) { let s = 0; const r = DCT[i]; for (let m = 0; m < NMEL; m++) s += r[m] * lg[m]; c[i] = s; }
      return c;
    });
  }

  // template t may start anywhere early in query q and may end early (>= rmin frames); the match ends at q's last frame
  function dtwFree(t, q, rmin) {
    const n = t.length, m = q.length;
    if (!n || !m) return 1e9;
    let Dp = new Float64Array(m + 1).fill(0), Lp = new Float64Array(m + 1).fill(0);
    let best = Infinity;
    for (let i = 1; i <= n; i++) {
      const D = new Float64Array(m + 1), L = new Float64Array(m + 1); D[0] = Infinity;
      const ti = t[i - 1];
      for (let j = 1; j <= m; j++) {
        const qj = q[j - 1]; let c = 0;
        for (let k = 0; k < NCEP; k++) { const d = ti[k] - qj[k]; c += d * d; }
        c = Math.sqrt(c);
        let b = Dp[j - 1], l = Lp[j - 1];
        if (Dp[j] < b) { b = Dp[j]; l = Lp[j]; }
        if (D[j - 1] < b) { b = D[j - 1]; l = L[j - 1]; }
        D[j] = b + c; L[j] = l + 1;
      }
      if (i >= rmin) { const v = D[m] / L[m]; if (v < best) best = v; }
      Dp = D; Lp = L;
    }
    return best;
  }
  const nfOf = (D) => Math.floor(D / 10) + 2;

  // ---------- the player's sounds ----------
  function createBank() {
    const bank = {}; let lims = {};
    const api = {
      bank,
      add(label, tmpl, peak, learned) {
        const list = (bank[label] = bank[label] || []);
        list.push({ t: tmpl, peak, learned: !!learned });
        if (learned) { const ls = list.filter((x) => x.learned); if (ls.length > P.adaptMax) list.splice(list.indexOf(ls[0]), 1); }
      },
      clear(label) { if (label) delete bank[label]; else for (const k in bank) delete bank[k]; },
      labels: () => Object.keys(bank),
      refPeak() { const v = []; for (const k in bank) for (const x of bank[k]) if (x.peak != null) v.push(x.peak); return v.length ? v.reduce((a, b) => a + b) / v.length : -20; },
      dist(q, tmpl, D) { const nf = nfOf(D); return dtwFree(tmpl.slice(0, nf + 4), q, Math.max(4, nf >> 1)); },
      score(q, D, skip) {         // per label: mean of the two closest takes
        const per = {};
        for (const l in bank) {
          const ds = [];
          bank[l].forEach((x, i) => { if (!(skip && skip[0] === l && skip[1] === i)) ds.push(api.dist(q, x.t, D)); });
          if (!ds.length) continue;
          ds.sort((a, b) => a - b); per[l] = ds.length > 1 ? (ds[0] + ds[1]) / 2 : ds[0];
        }
        return per;
      },
      selfQuery(tmpl, D) { const nf = nfOf(D), pad = []; for (let i = 0; i < P.pre; i++) pad.push(tmpl[0]); return pad.concat(tmpl.slice(0, nf)); },
      // acceptance line per sound and stage, from how alike the player's own takes are; plus takes that look like another sound
      tune() {
        lims = {}; const confused = [];
        for (const D of P.stages) {
          lims[D] = {};
          for (const l in bank) {
            const ds = [];
            bank[l].forEach((a, i) => bank[l].forEach((b, j) => { if (i !== j) ds.push(api.dist(api.selfQuery(a.t, D), b.t, D)); }));
            lims[D][l] = (ds.length ? ds.reduce((x, y) => x + y) / ds.length : 5) * P.k + P.kadd;
          }
        }
        const D = P.stages[1];
        for (const l in bank) bank[l].forEach((a, i) => {
          const per = api.score(api.selfQuery(a.t, D), D, [l, i]);
          const best = Object.keys(per).sort((x, y) => per[x] - per[y])[0];
          if (best && best !== l) confused.push({ label: l, as: best, take: i });
        });
        return { confused, lims };
      },
      get lims() { return lims; }, set lims(v) { lims = v; },
      decide(q, D, last) {
        const per = api.score(q, D), ls = Object.keys(per).sort((x, y) => per[x] - per[y]);
        if (!ls.length) return null;
        const l = ls[0], d1 = per[l], d2 = ls.length > 1 ? per[ls[1]] : 1e9, lim = (lims[D] && lims[D][l]) || 1e9;
        const sure = d1 <= P.aSure * lim && d1 <= P.rSure * d2, ok = d1 <= P.a * lim && d1 <= P.ratio * d2;
        if (!sure && !last) return null;
        return { label: sure || ok ? l : "?", guess: l, d1, d2, lim, sure };
      },
    };
    return api;
  }

  // ---------- microphone stream -> events ----------
  // vad: async (Float32Array(576), state) => [prob, state]
  function createEngine(opts) {
    const rate = opts.sampleRate, emit = opts.onEvent || (() => {}), vadRun = opts.vad, bank = opts.bank || createBank();
    // resampling to 16 kHz: low-pass, then read at fractional positions
    const step = rate / SR, taps = [];
    if (rate !== SR) {
      const fc = 7600 / rate, half = Math.ceil(4 * step) * 2 + 1;
      let s = 0;
      for (let i = -half; i <= half; i++) { const w = 0.5 + 0.5 * Math.cos((Math.PI * i) / (half + 1)), v = (i === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * i) / (Math.PI * i)) * w; taps.push(v); s += v; }
      for (let i = 0; i < taps.length; i++) taps[i] /= s;
    }
    const inHist = new Float32Array(taps.length || 1); let inN = 0, filt = [0, 0], filtN = 0, pos = 0;
    // 16 kHz signal kept for framing and the VAD
    const BUF = SR * 8, x16 = new Float32Array(BUF); let n16 = 0;
    const frames = []; let k0Base = 0;            // mel power frames; frames[i] is frame number k0Base + i
    let nextFrame = 0, nextChunk = 0, ctx = new Float32Array(CTX), state = null, busy = false;
    const probs = [];                              // VAD prob per chunk (recent)
    let seg = null, lastEnd = -1, recording = null, closed = false;
    let floorDb = -70;
    const frame = (k) => frames[k - k0Base];

    function pushSample16(v) { x16[n16 % BUF] = v; n16++; }
    function resample(chunk) {
      if (rate === SR) { for (let i = 0; i < chunk.length; i++) pushSample16(chunk[i]); return; }
      const L = taps.length;
      for (let i = 0; i < chunk.length; i++) {
        inHist[inN % L] = chunk[i]; inN++;
        if (inN < L) continue;
        let s = 0; for (let k = 0; k < L; k++) s += taps[k] * inHist[(inN - L + k) % L];
        filt = [filt[1], s]; filtN++;           // filtered sample number filtN-1 (delayed by half the filter)
        while (pos <= filtN - 1) { const f = pos - (filtN - 2); pushSample16(filt[0] + (filt[1] - filt[0]) * Math.max(0, Math.min(1, f))); pos += step; }
      }
    }
    function makeFrames() {
      const fr = new Float64Array(NFFT), pw = new Float64Array(NFFT / 2 + 1);
      while (nextFrame * HOP + WIN <= n16) {
        const a = nextFrame * HOP; let e = 0;
        for (let i = 0; i < NFFT; i++) fr[i] = i < WIN ? x16[(a + i) % BUF] * HANN[i] : 0;
        for (let i = 0; i < WIN; i++) { const v = x16[(a + i) % BUF]; e += v * v; }
        fftPow(fr, pw);
        const mp = new Float64Array(NMEL);
        for (let m = 0; m < NMEL; m++) { let s = 0; const row = FB[m]; for (let k = 0; k < row.length; k++) if (row[k]) s += row[k] * pw[k]; mp[m] = s; }
        frames.push(mp); nextFrame++;
        if (frames.length > P.keepFrames) { frames.shift(); k0Base++; }
        const db = 10 * Math.log10(e / WIN + 1e-12);
        floorDb = db < floorDb ? floorDb * 0.7 + db * 0.3 : floorDb + 0.01;
        emit({ type: "level", db, floor: floorDb });
        onFrame(nextFrame - 1, db);
      }
    }
    function pct(arr, q) { const s = Array.from(arr).sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))]; }
    function localFloor(kf) {             // room sound before the voice: 30th percentile per band, 0.7..0.3 s back
      const a = Math.max(k0Base, kf - 70), b = Math.max(a + 5, kf - 30), noise = new Float64Array(NMEL);
      for (let m = 0; m < NMEL; m++) { const v = []; for (let k = a; k < Math.min(b, nextFrame); k++) v.push(frame(k)[m]); noise[m] = (v.length ? pct(v, 0.3) : 1e-9) + 1e-10; }
      return noise;
    }
    function rise(k, noise) {
      const mp = frame(k), r = new Float64Array(NMEL);
      for (let m = 0; m < NMEL; m++) r[m] = 10 * Math.log10(mp[m] / noise[m] + 1e-12);
      r.sort(); let s = 0; for (let m = NMEL - 8; m < NMEL; m++) s += r[m]; return s / 8;
    }
    function frameDb(k) { let s = 0; for (const v of frame(k)) s += v; return 10 * Math.log10(s + 1e-12); }
    function query(s, D) {
      const nf = nfOf(D), a = Math.max(k0Base, s.k0 - P.pre), out = [];
      for (let k = a; k < s.k0 + nf; k++) out.push(frame(k));
      return cep(out, s.noise);
    }
    function onFrame(k, db) {
      const s = seg;
      if (!s) return;
      if (s.peak === undefined || k < s.k0 + nfOf(P.stages[0])) s.peak = Math.max(s.peak === undefined ? -99 : s.peak, frameDb(k));
      if (s.decided === undefined && !recording) tryDecide(false);
      else if (s.decided && !s.ended && !recording) emit({ type: "hold", t: k / 100, loud: loudOf(frameDb(k)) });
    }
    function loudOf(db) { return Math.max(0, Math.min(1, (db - bank.refPeak() + 12) / 20)); }
    function tryDecide(force) {
      const s = seg;
      while (s.stage < P.stages.length) {
        const D = P.stages[s.stage], nf = nfOf(D);
        if (nextFrame < s.k0 + nf) { if (!force) return; }
        const last = force || s.stage === P.stages.length - 1;
        const r = bank.decide(query(s, D), D, last);
        if (r) {
          s.decided = r.label; s.sure = r.sure;
          emit({ type: "sound", t: s.k0 / 100, at: Math.max(s.fired, (s.k0 + nf) / 100 + 0.012), label: r.label, guess: r.guess, d: r.d1, second: r.d2, lim: r.lim, sure: r.sure, stage: s.stage, loud: loudOf(s.peak) });
          return;
        }
        s.stage++;
      }
    }
    function onChunk(c, p) {
      probs.push(p);
      if (!seg) {
        if (p > P.gate && c > lastEnd) {
          const fired = ((c + 1) * CHUNK) / SR, kf = Math.min(Math.floor(fired * 100), nextFrame - 1), noise = localFloor(kf);
          let k = kf;
          while (k > k0Base && kf - k < 30 && rise(k - 1, noise) > P.rise) k--;
          seg = { k0: k, fired, noise, stage: 0, low: 0, ended: false };
          if (!recording) emit({ type: "onset", t: k / 100, at: fired });
          for (let j = k; j < nextFrame; j++) onFrame(j);
        }
        return;
      }
      seg.low = p < P.off ? seg.low + 1 : 0;
      if (seg.low >= P.hang) {
        const s = seg, end = ((c + 1 - P.hang) * CHUNK) / SR;
        s.ended = true;
        const take = () => {
          const tm = [], last = Math.min(nextFrame, s.k0 + P.tmplFrames);
          for (let k = s.k0; k < last; k++) tm.push(frame(k));
          let peak = -99; for (let k = s.k0; k < Math.min(nextFrame, Math.ceil(end * 100)); k++) peak = Math.max(peak, frameDb(k));
          let nf = 0; for (const v of s.noise) nf += v;
          return { tmpl: cep(tm, s.noise), t0: s.k0 / 100, t1: end, dur: end - s.k0 / 100, peak, floor: 10 * Math.log10(nf) };
        };
        if (recording) {
          const cb = recording; recording = null; cb(take());
        } else {
          if (s.decided === undefined) tryDecide(true);
          emit({ type: "end", t: end, dur: end - s.k0 / 100 });
          if (P.adapt && s.sure && s.decided && s.decided !== "?") { const r = take(); bank.add(s.decided, r.tmpl, r.peak, true); bank.tune(); }
        }
        seg = null; lastEnd = c;
      }
    }
    let queue = Promise.resolve();
    async function runVad() {
      while (!closed && (nextChunk + 1) * CHUNK <= n16) {
        const a = nextChunk * CHUNK, inp = new Float32Array(CTX + CHUNK);
        inp.set(ctx, 0); for (let i = 0; i < CHUNK; i++) inp[CTX + i] = x16[(a + i) % BUF];
        ctx = inp.slice(CHUNK, CHUNK + CTX);
        const [p, st] = await vadRun(inp, state); state = st;
        onChunk(nextChunk, p); nextChunk++;
      }
    }
    return {
      bank,
      push(chunk) { resample(chunk); makeFrames(); queue = queue.then(runVad).catch((e) => emit({ type: "error", error: e })); return queue; },
      record(cb) { recording = cb; },
      cancelRecord() { recording = null; },
      get recording() { return !!recording; },
      get floor() { return floorDb; },
      get time() { return n16 / SR; },
      close() { closed = true; },
    };
  }

  // Silero VAD v5 through onnxruntime (web or node)
  async function loadVad(ort, modelUrlOrBytes) {
    const sess = await ort.InferenceSession.create(modelUrlOrBytes, { executionProviders: ["wasm"] });
    const sr = new ort.Tensor("int64", BigInt64Array.from([BigInt(SR)]), []);
    return async (inp, state) => {
      const st = state || new ort.Tensor("float32", new Float32Array(2 * 128), [2, 1, 128]);
      const out = await sess.run({ input: new ort.Tensor("float32", inp, [1, inp.length]), state: st, sr });
      return [out.output.data[0], out.stateN];
    };
  }

  const api = { createEngine, createBank, loadVad, P, nfOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Voice = api;
})(typeof window !== "undefined" ? window : globalThis);
