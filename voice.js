// Voice command engine v2 (language-free, few-shot):
//  - Silero VAD (ONNX, trained on 6000+ languages) decides THAT a voice started and ended
//  - band energy pins WHEN it started (10 ms steps)
//  - the first 130/200/280 ms are compared with the player's own calibration takes (MFCC with the room
//    sound taken away, start-tolerant DTW); a clear match is decided early, an unclear one waits a little
//  - what is still not clear at 280 ms the letter check (phon.js, any language) hears too: which phones it finds
//    is compared with which it found in the takes
//  - then every short word is decided, for a late jump helps nobody. Only a held word still unclear gets one more look, at 400 ms
//  - one command per voice: the voice must end before the next one counts
// Runs in the browser (window.Voice) and in Node (module.exports) for the tests.
(function (root) {
  "use strict";
  const SR = 16000, HOP = 160, WIN = 400, NFFT = 512, NMEL = 26, NCEP = 12, CHUNK = 512, CTX = 64, EMB_T = 34;
  const P = {
    gate: 0.3, off: 0.25, hang: 3, rise: 6, drop: 20, earlyDb: 14, keepDb: 8, holdDrop: 12, loudMax: 60, heldMax: 190, longDur: 0.35, resetBelow: 0.15, resetAfter: 10, splitAfter: 20, dipDb: 12, reDb: 8, reNear: 10, aWide: 3.0, rWide: 0.8, rule: "own", bSure: 0.35, bOk: 0.75, bRatio: 0.8, pre: 10,
    stages: [130, 200, 280, 400], final: 280, pOk: 0.2, pSure: 0.5, pGap: 0.05, pHint: 0.12, gateLow: 0.1, riseTrig: 15, novL: 6, novMin: 12, novThr: 8, novDrop: 99, reDrop: 99, novMinShort: 8, sameShortGap: 35, cutShift: 5, pOkCut: 0.35, cutMinLoud: 10, splitAfterShort: 10, splitGap: 15, metric: "both", wDtw: 0.35, a: 1.45, ratio: 0.75, aSure: 1.1, rSure: 0.65, kaddN: 0.5, kaddE: 0.02, traceAll: false,
    tmplFrames: 60, keepFrames: 600, adapt: false, adaptMax: 3, fOk: 0.3, fSure: 0.7, fHint: 0.15, fOkCut: 0.45, fCutFloor: 0.12, fCutRatio: 3, fMemo: 1, fuse: 0, tOk: -1.3, tSure: -0.5, tHint: -2.0, tGap: 0.3, tSureGap: 1.0,
    lean: 1.5, leanUp: 1.5, leanDown: 0.8, leanOff: 0.4, leanAny: 0.15, leanFloor: 0.12,      // how much the word that fits the moment is favoured (createFollowBank, leans); lean 0 turns it off
    learn: 1, learnMax: 5, learnP: 0.3, learnOdd: 0.8, learnGap: 0.3,      // which sounds of the game are kept as further takes (createFollowBank, worth); learn 0 turns it off
    letters: 1, zClear: 0.4, zGap: 0.1, zWait: 200, zSlow: 120,      // the letter check: 0 turns it off; asked at 0.28 s only when the sound judge is less clear than this (it takes 0.05 s); ms to wait for its answer at most; slower than this on average (an old phone) and it is left out, tried again now and then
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
  // Each take keeps: t = MFCC frames from its start (for DTW), e = {D: fingerprint} from the trained model (optional).
  // Distances are divided by how far apart the player's own takes of that sound are ("own spread"), so one rule fits all sounds.
  function createBank() {
    const bank = {}; let spread = {};
    const W = () => (P.metric === "emb" ? 0 : P.metric === "dtw" ? 1 : P.wDtw);
    const api = {
      bank,
      add(label, tmpl, peak, learned, embs, dur) {
        const list = (bank[label] = bank[label] || []);
        list.push({ t: tmpl, e: embs || null, peak, learned: !!learned, dur: dur == null ? null : dur });
        if (learned) { const ls = list.filter((x) => x.learned); if (ls.length > P.adaptMax) list.splice(list.indexOf(ls[0]), 1); }
      },
      clear(label) { if (label) delete bank[label]; else for (const k in bank) delete bank[k]; },
      labels: () => Object.keys(bank),
      isLong(label) {          // a sound the player calibrated as a held one (우~ 이~): it walks as long as it lasts
        const d = (bank[label] || []).map((x) => x.dur).filter((v) => v != null).sort((a, b) => a - b);
        return d.length ? d[d.length >> 1] >= P.longDur : false;
      },
      refPeak() { const v = []; for (const k in bank) for (const x of bank[k]) if (x.peak != null) v.push(x.peak); return v.length ? v.reduce((a, b) => a + b) / v.length : -20; },
      dtw(q, tmpl, D) { const nf = nfOf(D), t = tmpl.slice(0, nf + 4); return dtwFree(t, q, Math.min(t.length, Math.max(4, nf >> 1))); },
      emb(qe, te) { let s = 0; for (let i = 0; i < qe.length; i++) s += qe[i] * te[i]; return 1 - s; },
      // q = { c: MFCC frames (with P.pre frames before the start), e: fingerprint or null }
      raw(q, x, D) {
        const w = W(), out = {};
        if (w > 0) out.dtw = api.dtw(q.c, x.t, D);
        if (w < 1 && q.e && x.e && x.e[D]) out.emb = api.emb(q.e, x.e[D]);
        return out;
      },
      mix(r, D) {      // distances on one scale for all sounds: divided by the average own spread of all the player's sounds
        const w = W(), g = (spread[D] && spread[D]._g) || { dtw: 5, emb: 0.3 };
        if (w > 0 && w < 1 && r.emb !== undefined) return w * r.dtw / g.dtw + (1 - w) * r.emb / g.emb;
        if (w === 0 && r.emb !== undefined) return r.emb / g.emb;
        return r.dtw / g.dtw;
      },
      mixRaw(r, D) { return api.mix(r, D); },
      inter(D) {               // typical distance between two DIFFERENT sounds of this player (median), on the common scale
        const sp = spread[D]; if (!sp) return 3;
        if (sp._inter === undefined) {
          const v = []; for (const l1 in bank) for (const l2 in bank) if (l1 !== l2) bank[l1].forEach((a) => bank[l2].forEach((b) => { const m = api.mix(api.raw(api.selfQuery(a, D), b, D), D); if (isFinite(m)) v.push(m); }));
          v.sort((x, y) => x - y); sp._inter = v.length ? v[v.length >> 1] : 3;
        }
        return sp._inter;
      },
      limit(l, D) {    // this sound's own spread on that scale
        const sp = spread[D] && spread[D][l];
        return sp ? api.mix(sp, D) : 1;
      },
      score(q, D, skip) {         // per label: mean of the two closest takes
        const per = {};
        for (const l in bank) {
          const ds = [];
          bank[l].forEach((x, i) => { if (!(skip && skip[0] === l && skip[1] === i)) ds.push(api.mix(api.raw(q, x, D), D)); });
          if (!ds.length) continue;
          ds.sort((a, b) => a - b); per[l] = ds.length > 1 ? (ds[0] + ds[1]) / 2 : ds[0];
        }
        return per;
      },
      selfQuery(x, D) { const nf = nfOf(D), pad = []; for (let i = 0; i < P.pre; i++) pad.push(x.t[0]); return { c: pad.concat(x.t.slice(0, nf)), e: x.e ? x.e[D] : null }; },
      // own spread per sound and stage, plus takes that look more like another of the player's sounds
      tune() {
        spread = {}; const confused = [];
        for (const D of P.stages) {
          spread[D] = {};
          for (const l in bank) {
            const dd = [], de = [];
            bank[l].forEach((a, i) => bank[l].forEach((b, j) => { if (i === j) return; const r = api.raw(api.selfQuery(a, D), b, D); if (isFinite(r.dtw)) dd.push(r.dtw); if (isFinite(r.emb)) de.push(r.emb); }));
            const avg = (v, d) => (v.length ? v.reduce((x, y) => x + y) / v.length : d);
            spread[D][l] = { dtw: Math.max(0.5, avg(dd, 5) + P.kaddN), emb: Math.max(0.02, avg(de, 0.3) + P.kaddE) };
          }
          const ls = Object.keys(spread[D]);
          spread[D]._g = { dtw: ls.reduce((x, l) => x + spread[D][l].dtw, 0) / Math.max(1, ls.length), emb: ls.reduce((x, l) => x + spread[D][l].emb, 0) / Math.max(1, ls.length) };
        }
        const D = P.stages[1];
        for (const l in bank) bank[l].forEach((a, i) => {
          const per = api.score(api.selfQuery(a, D), D, [l, i]);
          const best = Object.keys(per).sort((x, y) => per[x] - per[y])[0];
          if (best && best !== l) confused.push({ label: l, as: best, take: i });
        });
        return { confused, spread };
      },
      get lims() { return spread; }, set lims(v) { spread = v; },
      judge(q, D) {
        const per = api.score(q, D), ls = Object.keys(per).sort((x, y) => per[x] - per[y]);
        if (!ls.length) return null;
        const l = ls[0], d1 = per[l], d2 = ls.length > 1 ? per[ls[1]] : 1e9, lim = api.limit(l, D), inter = api.inter(D);
        if (P.rule === "between") return { l, d1, d2, lim, inter, sure: d1 <= P.bSure * inter && d1 <= P.rSure * d2, ok: d1 <= P.bOk * inter && d1 <= P.bRatio * d2 };
        return { l, d1, d2, lim, inter, sure: d1 <= P.aSure * lim && d1 <= P.rSure * d2, ok: (d1 <= P.a * lim && d1 <= P.ratio * d2) || (d1 <= P.aWide * lim && d1 <= P.rWide * d2) };
      },
    };
    return api;
  }

  // ---------- preset sounds, no calibration ----------
  // A model trained on these four sounds from many people and languages gives 5 probabilities (4 sounds + "none").
  // Same interface as createBank, so the engine does not care which one it gets. q.e = the probabilities.
  function createPresetBank(names, longNames) {
    const peaks = [];
    const api = {
      bank: {}, preset: true,
      add() {}, clear() {}, tune() { return { confused: [], spread: {} }; },
      labels: () => names.slice(),
      isLong: (label) => longNames.includes(label),
      notePeak(p) { if (p != null && isFinite(p)) { peaks.push(p); if (peaks.length > 12) peaks.shift(); } },
      refPeak() { if (!peaks.length) return -20; const v = peaks.slice().sort((a, b) => a - b); return v[v.length >> 1]; },
      get lims() { return {}; }, set lims(v) {},
      judge(q, D) {
        const p = q.e; if (!p || p.length < names.length) return null;
        const order = names.map((_, i) => i).sort((a, b) => p[b] - p[a]);
        const i1 = order[0], p1 = p[i1], p2 = order.length > 1 ? p[order[1]] : 0, none = p[names.length] || 0;
        const okThr = P.pOk, sureThr = P.pSure;
        return { l: names[i1], d1: 1 - p1, d2: 1 - p2, lim: 1 - okThr, inter: none, p: p1, none,
          sure: p1 >= sureThr && p1 - p2 >= 0.3, ok: p1 >= okThr && p1 - p2 >= P.pGap, hint: p1 >= P.pHint };
      },
    };
    return api;
  }

  // ---------- follow-along: the player says each sound 3 times, a shared judge decides ----------
  // The judge (gradient-boosted trees, trained once on other people) answers "is this the same sound as these takes?"
  // from distances between the new sound and the takes. It knows nothing about the sounds themselves, so any new sound
  // works after 3 takes. While playing, the bar moves a little toward the word that fits the moment (leans), and clear sounds become further takes (worth, learn).
  function cosDtw(a, b) {
    const m = a.length, n = b.length; if (!m || !n) return 1;
    const na = a.map((v) => Math.hypot(...v) + 1e-9), nb = b.map((v) => Math.hypot(...v) + 1e-9);
    let prev = new Float64Array(n), cur = new Float64Array(n);
    for (let i = 0; i < m; i++) {
      const ai = a[i];
      for (let j = 0; j < n; j++) {
        const bj = b[j]; let d = 0; for (let k = 0; k < NCEP; k++) d += ai[k] * bj[k];
        const c = 1 - d / (na[i] * nb[j]);
        let best;
        if (i === 0 && j === 0) best = 0; else if (i === 0) best = cur[j - 1]; else if (j === 0) best = prev[j]; else best = Math.min(prev[j - 1], prev[j], cur[j - 1]);
        cur[j] = c + best;
      }
      const t = prev; prev = cur; cur = t;
    }
    return prev[n - 1] / (m + n);
  }
  // ---------- which phones the letter check heard ----------
  // L: its log odds per ~20 ms for every phone of any language (phon.js); m: lib/letters.json. -> [mean, step, step, ...], each m.dim numbers of length 1
  const LETTER_PRE = 2400, letterLen = (D) => LETTER_PRE + nfOf(D) * HOP + WIN - HOP, letterStages = () => P.stages.filter((D) => D >= P.final);      // samples it listens to: from 0.15 s before the sound to the end of the look
  function lettersOf(L, m) {
    const V = m.mu.length, K = m.dim, out = [new Float32Array(K)], v = new Float64Array(V);
    for (let t = m.from; t < L.length; t++) {
      let mean = 0; for (let i = 0; i < V; i++) mean += v[i] = Math.log(Math.exp(L[t][i]) + 1e-7);
      mean /= V;
      const y = new Float32Array(K); let n = 0;
      for (let k = 0; k < K; k++) { let s = 0; const w = k * V; for (let i = 0; i < V; i++) s += m.W[w + i] * (v[i] - mean - m.mu[i]); y[k] = s; out[0][k] += s; n += s * s; }
      n = Math.sqrt(n) + 1e-6; for (let k = 0; k < K; k++) y[k] /= n;
      out.push(y);
    }
    let n = 0; for (const x of out[0]) n += x * x; n = Math.sqrt(n) + 1e-6; for (let k = 0; k < K; k++) out[0][k] /= n;
    return out;
  }
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  function lettersDtw(a, b) {         // how far two of them are from each other, step by step (0 = the same phones)
    const m = b.length; let D = new Float64Array(m).fill(Infinity), L = new Float64Array(m); D[0] = 0;      // index 0 is the mean, not a step: it serves as the edge
    for (let i = 1; i < a.length; i++) {
      const E = new Float64Array(m), M = new Float64Array(m); E[0] = Infinity;
      for (let j = 1; j < m; j++) {
        let d = D[j - 1], l = L[j - 1]; if (D[j] < d) { d = D[j]; l = L[j]; } if (E[j - 1] < d) { d = E[j - 1]; l = M[j - 1]; }
        E[j] = d + 1 - dot(a[i], b[j]); M[j] = l + 1;
      }
      D = E; L = M;
    }
    return D[m - 1] / L[m - 1];
  }
  function gbm(model, x) {            // sklearn HistGradientBoosting (binary) exported as arrays
    let r = model.base;
    for (const t of model.trees) {
      let i = 0;
      while (!t.leaf[i]) { const v = x[t.f[i]]; i = (v !== v ? t.nl[i] : v <= t.th[i]) ? t.l[i] : t.r[i]; }
      r += t.v[i];
    }
    return 1 / (1 + Math.exp(-r));
  }
  function createFollowBank(longNames, model, presetNames) {
    const bank = {}; let stats = {}, peakMean = -20; const peaks = [], memo = new Map();
    const cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
    const selfQ = (t, nf) => { const pad = []; for (let i = 0; i < P.pre; i++) pad.push(t[0]); return pad.concat(t.slice(0, nf)); };
    // What the game says fits right now (api.fits: () => { sound: 0..1 }, set by the game) -> what to add to the log odds of each sound: up for a sound that fits when others do not, a little down for the rest.
    // This only moves the bar, and only while the game knows what is going on (nothing fits, or no fits at all: every sound is judged as before).
    function leans(ps) {
      const f = P.lean && api.fits ? api.fits() : null; let sum = 0, any = false; if (!f) return false;
      for (const x of ps) { const v = (x.fit = f[x.l] || 0); sum += P.leanAny + v; if (v > 0) any = true; }
      if (any) for (const x of ps) x.add = Math.max(-P.leanDown, Math.min(P.leanUp, P.lean * Math.log((P.leanAny + (f[x.l] || 0)) * ps.length / sum))) - P.leanOff;
      return any;
    }
    const api = {
      bank, preset: true, follow: true, model, letters: null, dump: null, textFn: null, fits: null, playing: () => true, get wantAudio() { return P.fuse === 5 && !!api.textFn; },
      add(label, tmpl, peak, learned, embs, dur, meta) {
        const loud = meta && meta.loud || null; P.stages.forEach((D, i) => { for (const o of [embs, loud]) if (o && i && o[D] === undefined) o[D] = o[P.stages[i - 1]]; });      // takes saved before there was a look at 400 ms
        (bank[label] = bank[label] || []).push({ t: tmpl, e: embs || null, z: meta && meta.z || null, peak, dur: dur == null ? null : dur, maxP: meta && meta.maxP != null ? meta.maxP : 0.9, loud, learned: !!learned });
      },
      get wantLetters() { return !!(P.letters && api.letters); },
      // Learning while playing: a sound that was taken for a word becomes one more take of it, next to the follow-along ones, which always stay. The last few are kept.
      // An unclear sound (learnP) only when the word fits the moment, otherwise a clear one (learnOdd); always well ahead of the other words. About one in twelve is wrong all the same, and the judge was trained with that.
      worth: (r) => !!P.learn && api.playing() && r.raw >= (r.fit >= 0.5 ? P.learnP : P.learnOdd) && r.p - (1 - r.d2) >= P.learnGap,
      learn(label, r) {
        const list = bank[label]; if (!list) return;      // the word was changed meanwhile
        api.add(label, r.tmpl, r.peak, true, r.embs, null, r);
        const more = list.filter((x) => x.learned); if (more.length > P.learnMax) list.splice(list.indexOf(more[0]), 1);
      },
      clear(label) { if (label) delete bank[label]; else for (const k in bank) delete bank[k]; stats = {}; },
      labels: () => Object.keys(bank),
      isLong: (label) => longNames.includes(label),
      notePeak(p) { if (p != null && isFinite(p)) { peaks.push(p); if (peaks.length > 12) peaks.shift(); } },
      refPeak() { if (!peaks.length) return peakMean; const v = peaks.slice().sort((a, b) => a - b); return v[v.length >> 1]; },
      get lims() { return stats; }, set lims(v) {},
      cutNeed(prev) { return prev === "-" || prev === "?" ? P.fSure : P.fOkCut; },
      tune() {                      // from the follow-along takes only, per stage: how far each sound's own takes are from each other, and from the other sounds
        stats = {}; const all = []; for (const l in bank) bank[l].forEach((x, i) => { if (!x.learned) all.push({ l, i, x }); });
        const pk = all.map((a) => a.x.peak).filter((v) => v != null && isFinite(v)); peakMean = pk.length ? pk.reduce((a, b) => a + b) / pk.length : -20;
        for (const D of P.stages) {
          const nf = nfOf(D), st = (stats[D] = {}), T = (x) => x.t.slice(0, Math.min(x.t.length, nf + 15));
          const cd = all.map((a) => all.map((b) => (a === b ? NaN : cosDtw(a.x.t.slice(0, nf), T(b.x)))));
          for (const l in bank) {
            const ii = all.map((a, k) => (a.l === l ? k : -1)).filter((k) => k >= 0), oo = all.map((a, k) => (a.l !== l ? k : -1)).filter((k) => k >= 0);
            const sib = ii.map((k) => Math.min(...ii.filter((j) => j !== k).map((j) => cd[k][j])).valueOf()).filter(isFinite);
            const cross = ii.map((k) => Math.min(...oo.map((j) => cd[k][j]))).filter(isFinite);
            const fs = []; ii.forEach((k) => ii.forEach((j) => { if (j !== k) fs.push(dtwFree(all[j].x.t.slice(0, nf + 4), selfQ(all[k].x.t, nf), Math.min(nf + 4, Math.max(4, nf >> 1)))); }));
            let es = 1; if (all[ii[0]] && all[ii[0]].x.e) es = Math.min(...ii.map((k) => Math.max(...ii.filter((j) => j !== k).map((j) => cos(all[k].x.e[D], all[j].x.e[D])))));
            const durs = ii.map((k) => all[k].x.dur).filter((v) => v != null);
            st[l] = { looMax: sib.length ? Math.max(...sib) : 0.1, looMean: sib.length ? sib.reduce((a, b) => a + b) / sib.length : 0.1, cross: cross.length ? cross.reduce((a, b) => a + b) / cross.length : 0.3,
              fSpread: fs.length ? fs.reduce((a, b) => a + b) / fs.length : 5, sib: isFinite(es) ? es : 1, dur: durs.length ? durs.reduce((a, b) => a + b) / durs.length : 0.3 };
          }
        }
        // a take the judge itself would clearly call another sound (left out of its own set): record that sound again.
        // Only clear cases: 팍 and 벧 always share a bit, that alone is fine.
        const confused = [], D = P.stages[1], nf = nfOf(D);
        if (api.model) all.forEach((a) => {
          const pad = []; for (let i = 0; i < P.pre; i++) pad.push(a.x.t[0]);
          const q = { c: pad.concat(a.x.t.slice(0, nf)), e: a.x.e ? a.x.e[D] : null, m: { pre: P.pre, peak: a.x.peak, maxP: a.x.maxP, split: 0, loudN: a.x.loud ? a.x.loud[D] : nf, nf } };
          const rows = api.features(q, D, a.x); if (!rows) return;
          const ps = rows.map((r) => ({ l: r.l, p: gbm(api.model, r.x) })).sort((u, v) => v.p - u.p), own = (ps.find((x) => x.l === a.l) || { p: 0 }).p;
          if (ps[0].l !== a.l && ps[0].p >= own + 0.5) confused.push({ label: a.l, as: ps[0].l, take: a.i });
        });
        return { confused, spread: stats };
      },
      features(q, D, skip) {        // one row per sound: is the new sound THIS one?  (skip: a take to leave out)  The last two: learned takes of this sound, and of the others
        const st = stats[D], ls = Object.keys(bank); if (!st || !ls.length) return null;
        const takes = (l) => bank[l].filter((x) => x !== skip), more = (l) => bank[l].filter((x) => x.learned).length;
        const nf = nfOf(D), m = q.m || { pre: P.pre, peak: -20, maxP: 0, split: 0, loudN: 0, nf }, cq0 = q.c.slice(m.pre);
        const per = {};
        for (const l of ls) {
          const T = (x) => x.t.slice(0, Math.min(x.t.length, nf + 15));
          const tk = takes(l);
          if (!tk.length) { per[l] = { d: 1, dm: 1, f: 50, e: -1, e2: -1 }; continue; }
          const d = tk.map((x) => cosDtw(cq0, T(x))), f = tk.map((x) => dtwFree(x.t.slice(0, nf + 4), q.c, Math.min(nf + 4, Math.max(4, nf >> 1))));
          const e = q.e && tk[0].e ? tk.map((x) => cos(q.e, x.e[D])).sort((a, b) => b - a) : [0, 0];
          per[l] = { d: Math.min(...d), dm: d.reduce((a, b) => a + b) / d.length, f: Math.min(...f), e: e[0], e2: (e[0] + (e.length > 1 ? e[1] : e[0])) / 2 };
        }
        const rank = (key, desc) => { const o = ls.slice().sort((a, b) => (desc ? per[b][key] - per[a][key] : per[a][key] - per[b][key])); return (l) => o.indexOf(l); };
        const rd = rank("d"), rf = rank("f"), re = rank("e", true);
        return ls.map((l) => {
          const p = per[l], s = st[l], o = ls.filter((x) => x !== l);
          const dO = o.length ? Math.min(...o.map((x) => per[x].d)) : 1, fO = o.length ? Math.min(...o.map((x) => per[x].f)) : 50, eO = o.length ? Math.max(...o.map((x) => per[x].e)) : -1;
          return { l, x: [p.d, p.dm, dO, p.d / dO, p.d - dO, s.looMax, p.d / s.looMax, p.d / s.looMean, p.d / s.cross,
            p.f, fO, p.f / fO, p.f / s.fSpread, p.e, p.e2, eO, p.e - eO, s.sib, p.e - s.sib, rd(l), rf(l), re(l),
            (m.peak == null ? -20 : m.peak) - peakMean, m.maxP, D, m.split, s.dur, m.loudN / nf, more(l), o.length ? o.reduce((a, x) => a + more(x), 0) / o.length : 0] };
        });
      },
      // one row per sound: are the phones of the new sound those of this one's takes?  null when a word has no take with letters
      letterFeatures(z, D) {
        const ls = Object.keys(bank), per = {};
        for (const l of ls) {
          const tk = bank[l].filter((x) => x.z && x.z[D]).map((x) => x.z[D]); if (!tk.length) return null;
          const c = tk.map((x) => dot(z[0], x[0])), d = tk.map((x) => lettersDtw(z, x)), avg = (v) => v.reduce((a, b) => a + b) / v.length;
          per[l] = { c: Math.max(...c), cm: avg(c), d: Math.min(...d), dm: avg(d) };
        }
        return ls.map((l) => {
          const p = per[l], o = ls.filter((x) => x !== l), cO = o.length ? Math.max(...o.map((x) => per[x].c)) : 0, dO = o.length ? Math.min(...o.map((x) => per[x].d)) : 1;
          return [p.c, p.cm, p.d, p.dm, cO, p.c - cO, dO, p.d - dO];
        });
      },
      selfScores() {
        const out = {};
        for (const D of P.stages) {
          const nf = nfOf(D), v = [];
          for (const l in bank) for (const x of bank[l]) {
            const pad = []; for (let i = 0; i < P.pre; i++) pad.push(x.t[0]);
            const q = { c: pad.concat(x.t.slice(0, nf)), e: x.e ? x.e[D] : null, m: { pre: P.pre, peak: x.peak, maxP: x.maxP, split: 0, loudN: x.loud ? x.loud[D] : nf, nf } };
            const rows = api.features(q, D, x); if (!rows) continue;
            const r = rows.find((r) => r.l === l); v.push(api.model ? gbm(api.model, r.x) : 0);
          }
          v.sort((a, b) => a - b); out[D] = v;
        }
        return out;
      },
      async judge(q, D) {
        const rows = api.features(q, D); if (!rows) return null;
        // spelled words (fuse 5): the phone recognizer's score for each word joins the follow-along judge
        let tsc = null; if (P.fuse === 5 && api.textFn && q.audio && q.audio.length >= 1600) tsc = await api.textFn(q.audio);
        const more = q.z && api.letters ? api.letterFeatures(q.z, D) : null;      // with letters another judge decides, taught with both
        if (api.dump) api.dump({ D, t: q.m && q.m.t, split: q.m ? q.m.split : 0, rows: rows.map((r, i) => ({ l: r.l, x: more ? r.x.concat(more[i]) : r.x })) });
        let ps = rows.map((r, i) => ({ l: r.l, p: more && api.letters.trees ? gbm(api.letters, r.x.concat(more[i])) : api.model ? gbm(api.model, r.x) : 0 }));
        if (tsc) ps = ps.map((x) => (tsc[x.l] === undefined ? x : { l: x.l, p: (x.p + Math.exp(tsc[x.l])) / 2 }));
        else if (P.fuse && q.e2 && presetNames) ps = ps.map((x) => {
          const i = presetNames.indexOf(x.l); if (i < 0) return x;
          const pp = q.e2[i];
          return { l: x.l, p: P.fuse === 1 ? (x.p + pp) / 2 : P.fuse === 2 ? 1 - (1 - x.p) * (1 - pp) : P.fuse === 3 ? Math.sqrt(x.p * pp) : Math.max(x.p, pp) };
        });
        const afterHeld = q.m && q.m.prev && api.isLong(q.m.prev);   // a part cut off right after a held 우~/이~
        if (P.fMemo && afterHeld && !more) {        // (the letters judge such a part better alone than together with the earlier looks)
          const key = q.m.t.toFixed(2), seen = memo.get(key) || {};
          ps = ps.map((x) => ({ l: x.l, p: Math.max(x.p, seen[x.l] || 0) })); if (!q.first) ps.forEach((x) => (seen[x.l] = x.p));
          memo.set(key, seen); if (memo.size > 30) memo.delete(memo.keys().next().value);
        }
        for (const x of ps) x.raw = x.p;
        const heard = Math.max(...ps.map((x) => x.p));       // before leaning: whether it was like any of the words at all
        if (leans(ps)) for (const x of ps) if (x.p >= P.leanFloor || x.add < 0) x.p = x.p / (x.p + (1 - x.p) * Math.exp(-x.add)); else x.add = 0;
        ps.sort((a, b) => b.p - a.p);
        const p1 = ps[0].p, p2 = ps.length > 1 ? ps[1].p : 0;
        // after a held sound, that sound itself is no rival (if it wins, the held sound simply goes on)
        const prev = q.m && q.m.prev, rival = ps.filter((x, i) => i > 0 && x.l !== prev), p2c = rival.length ? rival[0].p : 0;
        const cutOk = prev && api.isLong(prev) ? p1 >= P.fCutFloor && p1 >= P.fCutRatio * p2c : p1 >= P.fOk && p1 - p2 >= P.pGap && p1 >= api.cutNeed(prev);
        return { l: ps[0].l, d1: 1 - p1, d2: 1 - p2, lim: 1 - P.fOk, inter: 0, p: p1, none: 0,
          sure: p1 >= P.fSure && p1 - p2 >= 0.3, ok: p1 >= P.fOk && p1 - p2 >= P.pGap, hint: heard >= P.fHint, lean: ps[0].add || 0, raw: ps[0].raw, fit: ps[0].fit || 0,
          clear: p1 >= P.zClear && p1 - p2 >= P.zGap && (!prev || cutOk), cutOk };      // cutOk: a new sound straight after another (우~벧) only has to stand out clearly from the other sounds
      },
    };
    return api;
  }

  // ---------- by spelling: the player writes a word for each action; a phone recognizer judges every sound ----------
  // scoreFn(audio16k) -> Promise<{ word: score }>  (score per written phone, 0 = exactly heard, more negative = further)
  function createTextBank(words, longNames, scoreFn) {
    let peaks = []; const memo = new Map();
    const api = {
      preset: true, text: true, wantAudio: true, words, dump: null,
      labels: () => api.words.slice(), isLong: (l) => longNames.includes(l),
      notePeak(p) { if (p != null && isFinite(p)) { peaks.push(p); if (peaks.length > 12) peaks.shift(); } },
      refPeak() { if (!peaks.length) return -20; const v = peaks.slice().sort((a, b) => a - b); return v[v.length >> 1]; },
      cutNeed: () => 0, lims: {}, add() {}, clear() {}, tune: () => ({ confused: [] }),
      async judge(q, D) {
        if (!q.audio || q.audio.length < 1600) return null;
        let sc = await scoreFn(q.audio);
        // a short sound right after a held one: its clearest moment counts (later windows add silence)
        const afterHeld = q.m && q.m.prev && api.isLong(q.m.prev);
        if (afterHeld) { const key = q.m.t.toFixed(2), seen = memo.get(key) || {}; sc = Object.fromEntries(Object.entries(sc).map(([w, v]) => [w, Math.max(v, seen[w] ?? -99)])); memo.set(key, sc); if (memo.size > 30) memo.delete(memo.keys().next().value); }
        if (api.dump) api.dump({ D, t: q.m && q.m.t, split: q.m ? q.m.split : 0, sc });
        const o = api.words.map((w) => ({ l: w, s: sc[w] ?? -99 })).sort((a, b) => b.s - a.s), s1 = o[0].s, s2 = o.length > 1 ? o[1].s : -99;
        const prev = q.m && q.m.prev, rival = o.filter((x, i) => i > 0 && x.l !== prev), s2c = rival.length ? rival[0].s : -99;
        const p1 = Math.exp(s1), p2 = Math.exp(s2);
        return { l: o[0].l, d1: 1 - p1, d2: 1 - p2, lim: 1 - Math.exp(P.tOk), inter: 0, p: p1, none: 0, score: s1,
          ok: s1 >= P.tOk && s1 - s2 >= P.tGap, sure: s1 >= P.tSure && s1 - s2 >= P.tSureGap, hint: s1 >= P.tHint,
          cutOk: afterHeld ? s1 >= P.tOk && s1 - s2c >= P.tGap : s1 >= P.tSure && s1 - s2 >= P.tGap };
      },
    };
    return api;
  }

  // ---------- microphone stream -> events ----------
  // vad: async (Float32Array(576), state) => [prob, state]
  function createEngine(opts) {
    const rate = opts.sampleRate, emit = opts.onEvent || (() => {}), vadRun = opts.vad, embedRun = opts.embed || null, embedRun2 = opts.embed2 || null, lettersRun = opts.letters || null, bank = opts.bank || createBank();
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
    let seg = null, lastSeg = null, lastEnd = -1, recording = null, closed = false;
    let floorDb = -70, early = 0, lastEarly = -99, quietChunks = 0; const waiters = [];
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
        trackRoom(mp);
        if (frames.length > P.keepFrames) { frames.shift(); k0Base++; }
        const db = 10 * Math.log10(e / WIN + 1e-12);
        floorDb = db < floorDb ? floorDb * 0.7 + db * 0.3 : floorDb + 0.01;
        emit({ type: "level", db, floor: floorDb });
        if (!seg && !recording) {
          early = db > floorDb + P.earlyDb ? early + 1 : 0;
          if (early === 2 && nextFrame - lastEarly > 30) { lastEarly = nextFrame; emit({ type: "onset", early: true, t: (nextFrame - 2) / 100 }); }
        }
        onFrame(nextFrame - 1, db);
        for (let i = waiters.length - 1; i >= 0; i--) if (nextFrame >= waiters[i].need) { const w = waiters[i]; waiters.splice(i, 1); w.run(); }
      }
    }
    function pct(arr, q) { const s = Array.from(arr).sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))]; }
    // room sound per band from the last ~0.8 s of frames when no sound was going on (and not just after one),
    // so a previous command never counts as "room" (frames with digital silence are skipped)
    const quiet = []; let lastEndFrame = -99;
    function trackRoom(mp) {
      if (seg || nextFrame - lastEndFrame < 15) return;
      let e = 0; for (let m = 0; m < NMEL; m++) e += mp[m];
      if (e < 1e-12) return;
      quiet.push(mp); if (quiet.length > 80) quiet.shift();
    }
    function roomNow(kf) {
      if (quiet.length < 12) return localFloor(kf);
      const noise = new Float64Array(NMEL);
      for (let m = 0; m < NMEL; m++) noise[m] = pct(quiet.map((f) => f[m]), 0.3) + 1e-10;
      return noise;
    }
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
      const nf = nfOf(D), a = Math.max(k0Base, s.k0 - P.pre), b = Math.min(nextFrame, s.k0 + nf), out = [];
      for (let k = a; k < b; k++) out.push(frame(k));
      return cep(out, s.noise);
    }
    function embInput(s, D) {           // what the fingerprint model reads: log mel without the room sound, from 30 ms before the start
      const nf = nfOf(D), a = Math.max(k0Base, s.k0 - 3), b = Math.min(nextFrame, s.k0 + nf), L = Math.min(EMB_T, b - a);
      const x = new Float32Array(EMB_T * NMEL), m = new Float32Array(EMB_T); let sum = 0;
      for (let i = 0; i < L; i++) { const mp = frame(a + i); for (let j = 0; j < NMEL; j++) { const v = Math.log(Math.max(mp[j] - 2 * s.noise[j], 0.05 * s.noise[j]) + 1e-10); x[i * NMEL + j] = v; sum += v; } m[i] = 1; }
      const mean = sum / Math.max(1, L * NMEL);
      for (let i = 0; i < L * NMEL; i++) x[i] = (x[i] - mean) / 3;
      return [x, m];
    }
    // the letter check. Never waits long: without an answer in time the sound judge decides alone
    let lettersMs = 0;
    async function letters(s, D, take) {      // take: "asked" in the follow-along, "learned" while playing
      const had = (s.z = s.z || {}); if (had[D] || !lettersRun || !bank.wantLetters) return had[D] || null;
      if (take !== "asked" && lettersMs > P.zSlow) { if (!take) lettersMs *= 0.97; return null; }
      const x = new Float32Array(letterLen(D)), a = s.k0 * HOP - LETTER_PRE, t0 = Date.now();
      for (let i = Math.max(0, -a, n16 - BUF - a); i < x.length && a + i < n16; i++) x[i] = x16[(a + i) % BUF];
      const run = lettersRun(x).then((z) => (had[D] = z)).catch((e) => { emit({ type: "error", error: e }); return null; });
      const z = take ? await run : await Promise.race([run, new Promise((ok) => setTimeout(ok, P.zWait, null))]);
      if (!take) { s.zMs = Date.now() - t0; lettersMs += 0.3 * (s.zMs - lettersMs); }
      return z;
    }
    async function features(s, D) {
      const c = query(s, D);
      let e = null;
      let e2 = null;
      if (embedRun && P.metric !== "dtw") { const [x, m] = embInput(s, D); e = await embedRun(x, m); if (embedRun2) e2 = await embedRun2(x, m); }
      const nf = nfOf(D); let loudN = 0; for (let j = s.k0; j < Math.min(nextFrame, s.k0 + nf); j++) if (rise(j, s.noise) > P.keepDb) loudN++;
      let audio = null;
      if (bank.wantAudio) { const a = Math.max(n16 - BUF + 1, s.k0 * HOP - Math.round(0.1 * SR), 0), b = Math.min(n16, (s.k0 + nf) * HOP + WIN); audio = new Float32Array(Math.max(0, b - a)); for (let i = 0; i < audio.length; i++) audio[i] = x16[(a + i) % BUF]; }
      return { c, e, e2, z: null, audio, m: { pre: s.k0 - Math.max(k0Base, s.k0 - P.pre), peak: s.peak, maxP: s.maxP || 0, split: s.prev ? 1 : 0, loudN, nf, t: s.k0 / 100, prev: s.prev ? s.prev.label : null } };
    }
    function onFrame(k, db) {
      const s = seg;
      if (!s) return;
      if (s.peak === undefined || k < s.k0 + nfOf(P.stages[0])) s.peak = Math.max(s.peak === undefined ? -99 : s.peak, frameDb(k));
      if ((s.decided === undefined || P.traceAll) && !recording) tryDecide(s, false);
      if (s.decided && s.decided !== "-" && !s.ended && !recording) emit({ type: "hold", t: k / 100, loud: loudOf(frameDb(k)) });
      if (!recording && bank.preset && s.decided !== undefined && presetSplit(s, k)) return;
      // a new sound straight after the previous one (우~벧, 우~팍): its consonant makes a short dip, then a fresh attack
      if (!recording && !bank.preset && s.decided && s.decided !== "?" && bank.isLong(s.decided) && k - s.k0 > P.splitAfter) {   // only after a held 우~/이~
        const e = frameDb(k);
        if (s.top === undefined) s.top = e;
        if (s.dipN >= 2 && e >= s.dipMin + P.reDb && e >= s.top - P.reNear) { split(k); return; }
        if (e < s.top - P.dipDb) { s.dipN = (s.dipN || 0) + 1; s.dipMin = Math.min(s.dipMin === undefined ? 99 : s.dipMin, e); }
        else { s.dipN = 0; s.dipMin = 99; s.top = Math.max(s.top, e); }
      }
    }
    // preset mode: sounds said one after another with no pause (우~이~우~, 우~팍, 벧이~, 팍팍).
    // Cut where the loudness dips and comes back, or where the sound's shape (cepstrum) changes a lot while staying loud
    // (우 -> 이 has no dip). The part after the cut is judged again: the same held sound (or nothing) just carries on.
    const cepCache = new Map();
    function cepAt(k, noise) {
      let v = cepCache.get(k);
      if (!v) { v = cep([frame(k)], noise)[0]; cepCache.set(k, v); if (cepCache.size > 400) cepCache.delete(cepCache.keys().next().value); }
      return v;
    }
    function novelty(c, noise) {          // distance between the mean shape of the 60 ms before c and the 60 ms from c
      const L = P.novL, a = new Float64Array(12), b = new Float64Array(12);
      for (let i = 0; i < L; i++) { const x = cepAt(c - L + i, noise), y = cepAt(c + i, noise); for (let j = 0; j < 12; j++) { a[j] += x[j] / L; b[j] += y[j] / L; } }
      let d = 0; for (let j = 0; j < 12; j++) d += (a[j] - b[j]) ** 2; return Math.sqrt(d);
    }
    function presetSplit(s, k) {
      const label = s.carry || s.decided, long = bank.isLong(label);
      if (k - s.k0 < (s.cont ? P.splitAfterShort : long ? P.splitAfter : P.splitAfterShort) || (s.lastCut && k - s.lastCut < P.splitGap)) return false;
      const top = s.peakRise !== undefined ? s.peakRise : (s.prevTop || 20);
      // a) dip then a fresh attack
      const e = frameDb(k);
      if (s.top === undefined) s.top = e;
      // (a quiet 우 right after a loud 팍 counts too: it only has to climb out of the dip and be clearly above the room)
      if (s.dipN >= 2 && e >= s.dipMin + P.reDb && rise(k, s.noise) > Math.max(P.keepDb, top - P.reDrop)) { split(Math.max(s.dipK + 1, k - 6), false, true); return true; }
      if (e < s.top - P.dipDb) { s.dipN = (s.dipN || 0) + 1; if (e < (s.dipMin === undefined ? 99 : s.dipMin)) { s.dipMin = e; s.dipK = k; } }
      else { s.dipN = 0; s.dipMin = 99; s.top = Math.max(s.top, e); }
      // b) the shape changes while it stays loud (look 60 ms ahead, cut at a peak of change)
      const L = P.novL, c = k - L;
      if (c - L < s.k0 + (long && !s.cont ? P.novMin : P.novMinShort)) return false;
      let loudLow = 99; for (let j = c - L; j < c + L; j++) loudLow = Math.min(loudLow, rise(j, s.noise));
      s.nov = s.nov || {}; s.nov[c] = loudLow > Math.max(P.keepDb, top - P.novDrop) ? novelty(c, s.noise) : 0;   // not in a fading tail
      const p0 = s.nov[c - 2], p1 = s.nov[c - 1], p2 = s.nov[c];
      if (p1 !== undefined && p0 !== undefined && p1 >= P.novThr && p1 >= p0 && p1 > p2) { split(c - 1 + P.cutShift, true); return true; }
      return false;
    }
    function split(k, byShape, exact) {
      const s = seg, end = (k - 1) / 100;
      s.cutOff = true;                      // what comes now is another sound: nothing more to hear of this one
      if (bank.preset) {                    // the earlier sound's end waits until we know what the new part is
        s.ended = true;
        const finish = () => emit({ type: "end", t: end, dur: end - s.k0 / 100, trace: s.trace, k0: s.k0, fired: s.fired });
        const prev = { label: s.carry || s.decided, finish, done: false, k0: s.k0 };
        if (s.decided === undefined) { s.done = finish; if (!s.pending) tryDecide(s, true); prev.done = true; }
        lastEndFrame = nextFrame;
        const k0 = byShape || exact ? k : k - 1;
        seg = { k0, fired: Math.max(k, nextFrame) / 100, noise: s.noise, stage: 0, low: 0, ended: false, trace: [], split: true, prev, lastCut: k, maxP: 0, prevTop: s.peakRise };
        emit({ type: "voice", t: k0 / 100, at: nextFrame / 100, split: true });
        for (let j = k0; j < nextFrame; j++) if (seg) onFrame(j);
        return;
      }
      s.ended = true;
      const finish = () => emit({ type: "end", t: end, dur: end - s.k0 / 100, trace: s.trace, k0: s.k0, fired: s.fired });
      if (s.decided === undefined) { s.done = finish; if (!s.pending) tryDecide(s, true); } else finish();
      lastEndFrame = nextFrame;
      seg = { k0: k - 1, fired: k / 100, noise: s.noise, stage: 0, low: 0, ended: false, trace: [], split: true };
      emit({ type: "voice", t: (k - 1) / 100, at: k / 100, split: true });
    }
    function loudOf(db) { return Math.max(0, Math.min(1, (db - bank.refPeak() + 12) / 20)); }
    function tryDecide(s, force) {
      if (!s || s.pending || (s.decided !== undefined && !P.traceAll) || s.stage >= P.stages.length) return;
      const D = P.stages[s.stage], nf = nfOf(D);
      if (nextFrame < s.k0 + nf) {
        if (!force && !s.ended) return;
        if (D >= P.final && !s.cutOff) {      // the last looks hear all of their 0.28 s and 0.4 s, also when the sound is over before that
          if (s.waits !== D) { s.waits = D; waiters.push({ need: s.k0 + nf, run: () => tryDecide(s, true) }); }
          return;
        }
      }
      s.pending = true;
      const p = features(s, D).then(async (q) => {
        // the letters are heard at the last looks. At 0.28 s a word the sound judge is clear about does not wait for them
        const ask = D >= P.final && !s.cutOff; q.first = ask && D === P.final && !bank.dump;
        if (ask && !q.first) q.z = await letters(s, D);
        let r = await bank.judge(q, D);
        if (q.first && r && !r.clear) { q.first = false; q.z = await letters(s, D); r = await bank.judge(q, D); }
        s.pending = false;
        // preset mode: a short 팍/벧 must also sound like a voice to the voice detector (knocks, claps, cans do not)
        if (r && bank.preset && !bank.isLong(r.l) && (s.maxP || 0) < P.gate) { r.ok = false; r.sure = false; r.hint = false; }
        if (r && D > P.final && !bank.isLong(r.l)) { r.ok = r.sure = r.cutOk = false; }      // too late for a short word
        const last = s.cutOff || s.stage === P.stages.length - 1 || (D >= P.final && (s.prev || (r && r.ok)));      // a sound that is over goes through the looks that are left all the same
        if (r) s.trace.push({ D, l: r.l, d1: r.d1, d2: r.d2, lim: r.lim, inter: r.inter });
        if (s.decided === undefined && r && (r.sure || last) && s.prev) {
          const pv = s.prev;
          // a cut part must be a real sound: long enough above the room, and clearer than a fresh sound needs to be
          // (word endings like the t of "eight" are short bursts)
          let loudN = 0; for (let j = s.k0; j < Math.min(nextFrame, s.k0 + nf); j++) if (rise(j, s.noise) > P.keepDb) loudN++;
          const need = bank.cutNeed ? bank.cutNeed(pv.label) : pv.label === "-" || pv.label === "?" ? P.pSure : P.pOkCut;
          const v = (r.cutOk !== undefined ? r.cutOk : (r.ok || r.sure) && 1 - r.d1 >= need) && loudN >= P.cutMinLoud ? r.l : "-";
          emit({ type: "cut", t: s.k0 / 100, l: r.l, p: 1 - r.d1, none: r.none, prev: pv.label, stage: s.stage });
          const sameShort = !bank.isLong(pv.label) && v === pv.label && s.k0 - pv.k0 < P.sameShortGap;   // the tail of one 팍 is not a second 팍
          if (sameShort) { s.decided = "-"; if (!pv.done) { pv.done = true; pv.finish(); } }
          else if (bank.isLong(pv.label) && (v === pv.label || v === "-")) {     // the same held sound goes on (or a wobble in it): no new command
            s.decided = pv.label; s.carry = pv.label; s.cont = true;
          } else {
            if (!pv.done) { pv.done = true; pv.finish(); }
            s.decided = v; s.sure = r.sure;
            if (v !== "-") { bank.notePeak(s.peak); emit({ type: "sound", t: s.k0 / 100, at: Math.max(s.fired, (s.k0 + nf) / 100 + 0.012) + (q.z ? s.zMs / 1000 : 0), label: v, guess: r.l, d: r.d1, second: r.d2, sure: r.sure, stage: s.stage, loud: loudOf(s.peak), split: true, lean: r.lean, letters: q.z ? s.zMs : undefined }); }
          }
        } else if (s.decided === undefined && r && (r.sure || last)) {
          s.decided = r.ok || r.sure ? r.l : "?"; s.sure = r.sure;
          if (bank.preset && s.decided !== "?") bank.notePeak(s.peak);
          if (bank.preset && s.decided === "?" && !r.hint) s.decided = "-";   // clearly not one of the four: stay quiet
          if (bank.worth && s.decided !== "-" && s.decided !== "?" && bank.worth(r)) learnFrom(s, r);
          if (s.decided !== "-") emit({ type: "sound", t: s.k0 / 100, at: Math.max(s.fired, (s.k0 + nf) / 100 + 0.012) + (q.z ? s.zMs / 1000 : 0), label: s.decided, guess: r.l, d: r.d1, second: r.d2, sure: r.sure, stage: s.stage, loud: loudOf(s.peak), lean: r.lean, letters: q.z ? s.zMs : undefined });
        }
        s.stage++;
        if (s.decided === undefined && s.stage >= P.stages.length && s.prev && !s.prev.done) { s.prev.done = true; s.prev.finish(); }
        if (s.stage < P.stages.length && (s.decided === undefined || P.traceAll)) tryDecide(s, force);
        else if (s.ended && s.done) s.done();
      });
      s.wait = p;
    }
    function onChunk(c, p) {
      probs.push(p);
      if (!seg) {
        let trig = p > P.gate && c > lastEnd;
        // preset mode: a held vowel (이~ 우~) can look "not speech" to the voice detector (prob 0.2) although it is
        // clearly louder than the room; the sound model itself says "none" for noises, so let those through too
        if (!trig && bank.preset && p > P.gateLow && c > lastEnd) {
          const kf = Math.min(Math.floor(((c + 1) * CHUNK) / HOP), nextFrame - 1), noise = roomNow(kf);
          let R = -99; for (let j = Math.max(k0Base, kf - 3); j <= kf; j++) R = Math.max(R, rise(j, noise));
          trig = R >= P.riseTrig;
        }
        if (trig) {
          const fired = ((c + 1) * CHUNK) / SR, kf = Math.min(Math.floor(fired * 100), nextFrame - 1), noise = roomNow(kf);
          // walk back to where the sound began: while it stays within 20 dB of its own peak so far (one-frame dips allowed)
          let R = -99; for (let j = Math.max(k0Base, kf - 30); j <= kf; j++) R = Math.max(R, rise(j, noise));
          const thr = Math.max(P.rise, R - P.drop);
          let k = kf;
          while (k > k0Base + 1 && kf - k < 30) {
            if (rise(k - 1, noise) > thr) k--;
            else if (k > k0Base + 2 && rise(k - 2, noise) > thr) k -= 2;
            else break;
          }
          seg = { k0: k, fired, noise, stage: 0, low: 0, ended: false, trace: [], maxP: p };
          if (opts.debugSeg) opts.debugSeg(seg);
          if (!recording) emit({ type: "voice", t: k / 100, at: fired });
          for (let j = k; j < nextFrame; j++) onFrame(j);
        }
        return;
      }
      seg.maxP = Math.max(seg.maxP || 0, p);
      // the sound goes on while the voice detector says so OR it is still clearly louder than the room
      // (a long held 우~ / 이~ can look less "speech-like" to the detector after a while)
      let loud = -99;
      for (let k = Math.max(seg.k0, Math.floor((c * CHUNK) / HOP)); k < Math.min(nextFrame, Math.floor(((c + 1) * CHUNK) / HOP) + 1); k++) loud = Math.max(loud, rise(k, seg.noise));
      seg.peakRise = Math.max(seg.peakRise || -99, loud);
      // a held sound that was already recognised as a held one (우~ 이~) keeps going while it is clearly above the room;
      // anything else must also stay near its own level (so a fading tail does not swallow the next command)
      const held = seg.decided && seg.decided !== "?" && bank.isLong(seg.decided);
      const byLoud = p < P.off && loud > (held ? P.keepDb : Math.max(P.keepDb, seg.peakRise - P.holdDrop));
      seg.loudOnly = byLoud ? (seg.loudOnly || 0) + 1 : 0;
      seg.low = p < P.off && (!byLoud || seg.loudOnly > (held ? P.heldMax : P.loudMax)) ? seg.low + 1 : 0;
      if (seg.low >= P.hang) {
        const s = seg, end = ((c + 1 - P.hang) * CHUNK) / SR;
        s.ended = true;
        if (recording) {
          const cb = recording; recording = null;
          const need = s.k0 + P.tmplFrames;
          if (nextFrame >= need) takeOf(s, end).then(cb); else waiters.push({ need, run: () => takeOf(s, end).then(cb) });
        } else {
          const finish = () => {
            emit({ type: "end", t: end, dur: end - s.k0 / 100, trace: s.trace, k0: s.k0, fired: s.fired });
          };
          if (s.decided === undefined || (P.traceAll && s.stage < P.stages.length)) { s.done = finish; if (!s.pending) tryDecide(s, true); }
          else finish();
        }
        seg = null; lastSeg = s; lastEnd = c; lastEndFrame = nextFrame;
      }
    }
    function learnFrom(s, r) {            // keep this sound as one more take, once enough of it is in and only if nothing else began meanwhile
      const need = s.k0 + P.tmplFrames, run = () => {
        if (seg !== s && !(s.ended && !seg && lastSeg === s)) return;
        takeOf(s, need / 100, true).then((t) => { bank.learn(s.decided, t, r); emit({ type: "learn", t: t.t0, label: s.decided, p: r.raw, fit: r.fit }); }); };
      if (nextFrame >= need) run(); else waiters.push({ need, run });
    }
    async function takeOf(s, end, learned) {       // a sound as the bank keeps it: its first frames, fingerprints, loudness
      const tm = [], last = Math.min(nextFrame, s.k0 + P.tmplFrames);
      for (let k = s.k0; k < last; k++) tm.push(frame(k));
      let peak = -99; for (let k = s.k0; k < Math.min(nextFrame, Math.ceil(end * 100)); k++) peak = Math.max(peak, frameDb(k));
      let nf = 0; for (const v of s.noise) nf += v;
      let embs = null;
      let e2 = null;
      if (embedRun) { embs = {}; if (embedRun2) e2 = {}; for (const D of P.stages) { const [x, m] = embInput(s, D); embs[D] = await embedRun(x, m); if (embedRun2) e2[D] = await embedRun2(x, m); } }
      const z = {}; for (const D of letterStages()) { const v = await letters(s, D, learned ? "learned" : "asked"); if (v) z[D] = v; }
      const loud = {}; for (const D of P.stages) { let n = 0; for (let k = s.k0; k < Math.min(nextFrame, s.k0 + nfOf(D)); k++) if (rise(k, s.noise) > P.keepDb) n++; loud[D] = n; }
      return { tmpl: cep(tm, s.noise), embs, e2, z, t0: s.k0 / 100, t1: end, dur: end - s.k0 / 100, peak, floor: 10 * Math.log10(nf), maxP: s.maxP || 0, loud };
    }
    let queue = Promise.resolve();
    async function runVad() {
      while (!closed && (nextChunk + 1) * CHUNK <= n16) {
        const a = nextChunk * CHUNK, inp = new Float32Array(CTX + CHUNK);
        inp.set(ctx, 0); for (let i = 0; i < CHUNK; i++) inp[CTX + i] = x16[(a + i) % BUF];
        ctx = inp.slice(CHUNK, CHUNK + CTX);
        const [p, st] = await vadRun(inp, state); state = st;
        // Silero keeps a memory and, hearing the same short sounds over and over, slowly decides they are not speech.
        // After a short quiet gap (no sound going on) it starts fresh, so the 20th 우 counts like the first.
        quietChunks = p < P.resetBelow && !seg ? quietChunks + 1 : 0;
        if (quietChunks >= P.resetAfter) { state = null; quietChunks = 0; }
        onChunk(nextChunk, p); nextChunk++;
      }
    }
    return {
      bank,
      push(chunk) { resample(chunk); makeFrames(); queue = queue.then(runVad).catch((e) => emit({ type: "error", error: e })); return queue; },
      record(cb) { recording = cb; },
      cancelRecord() { recording = null; },
      get recording() { return !!recording; },
      get inVoice() { return !!seg; },
      get floor() { return floorDb; },
      get time() { return n16 / SR; },
      close() { closed = true; },
    };
  }

  // onnxruntime-web runs one model call at a time: every call goes through this queue
  let ortQ = Promise.resolve();
  function serial(fn) { const r = ortQ.then(fn); ortQ = r.catch(() => {}); return r; }

  // Silero VAD v5 through onnxruntime (web or node)
  async function loadVad(ort, modelUrlOrBytes) {
    const sess = await ort.InferenceSession.create(modelUrlOrBytes, { executionProviders: ["wasm"] });
    const sr = new ort.Tensor("int64", BigInt64Array.from([BigInt(SR)]), []);
    return async (inp, state) => {
      const st = state || new ort.Tensor("float32", new Float32Array(2 * 128), [2, 1, 128]);
      const out = await serial(() => sess.run({ input: new ort.Tensor("float32", inp, [1, inp.length]), state: st, sr }));
      return [out.output.data[0], out.stateN];
    };
  }

  async function loadEmbed(ort, modelUrlOrBytes) {
    const sess = await ort.InferenceSession.create(modelUrlOrBytes, { executionProviders: ["wasm"] });
    return async (x, m) => {
      const out = await serial(() => sess.run({ x: new ort.Tensor("float32", x, [1, EMB_T, NMEL]), m: new ort.Tensor("float32", m, [1, EMB_T]) }));
      return Float32Array.from(out.e.data);
    };
  }

  const api = { createEngine, createBank, createPresetBank, createFollowBank, createTextBank, loadVad, loadEmbed, lettersOf, letterLen, letterStages, LETTER_PRE, serial, P, nfOf, gbm };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Voice = api;
})(typeof window !== "undefined" ? window : globalThis);
