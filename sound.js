// 우아악벧 sound engine: turns microphone samples into sound events.
// Pure JS with no browser APIs, so the same file runs in the page and in Node tests.
//
//   analyzer  samples -> one frame every 10 ms: loudness (dB), 12 MFCCs, pitch
//   detector  frames  -> onset (the instant a sound starts), sound (which one, after DECIDE frames
//                        or when it ends), hold (every frame while it lasts), end
//   matcher   compares the start of a sound with the player's own recorded samples (open-end DTW)
(function (root) {
  "use strict";

  // ---------- analysis ----------
  function fftTables(n) {
    const rev = new Uint32Array(n), bits = Math.log2(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
    const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
    return { rev, cos, sin };
  }
  function fft(re, im, T) {
    const n = re.length;
    for (let i = 0; i < n; i++) { const j = T.rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let s = 0; s < n; s += size) for (let k = 0; k < half; k++) {
        const c = T.cos[k * step], si = T.sin[k * step], a = s + k, b = a + half;
        const tr = re[b] * c - im[b] * si, ti = re[b] * si + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  }
  const mel = (f) => 2595 * Math.log10(1 + f / 700), imel = (m) => 700 * (Math.pow(10, m / 2595) - 1);
  function melBank(sr, n, count, lo, hi) {
    const pts = [], m0 = mel(lo), m1 = mel(hi);
    for (let i = 0; i < count + 2; i++) pts.push(Math.floor((n + 1) * imel(m0 + (m1 - m0) * i / (count + 1)) / sr));
    const bank = [];
    for (let m = 1; m <= count; m++) {
      const f = [];
      for (let k = pts[m - 1]; k < pts[m + 1]; k++) {
        const w = k < pts[m] ? (k - pts[m - 1]) / Math.max(1, pts[m] - pts[m - 1]) : (pts[m + 1] - k) / Math.max(1, pts[m + 1] - pts[m]);
        if (w > 0) f.push([k, w]);
      }
      bank.push(f);
    }
    return bank;
  }

  const NCEP = 12;                 // c1..c12 (c0, the overall level, is left out: loudness is its own value)
  function createAnalyzer(sampleRate) {
    const N = sampleRate > 32000 ? 1024 : 512;
    const hop = Math.round(sampleRate / 100);
    const T = fftTables(N), win = new Float32Array(N);
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
    const bank = melBank(sampleRate, N, 26, 80, Math.min(7600, sampleRate / 2 - 100));
    const dct = [];
    for (let c = 1; c <= NCEP; c++) { const row = new Float32Array(26); for (let m = 0; m < 26; m++) row[m] = Math.cos(Math.PI * c * (m + 0.5) / 26); dct.push(row); }
    const ring = new Float32Array(N), circ = new Float32Array(N); let w = 0, filled = 0, sinceHop = 0, t = 0;
    const re = new Float32Array(N), im = new Float32Array(N), logm = new Float32Array(26);
    const dsN = N >> 1, ds = new Float32Array(dsN);
    // Formants by linear prediction (the usual way, as in Praat): resample to ~11 kHz, fit a 10-pole filter to the
    // frame, and read F1/F2 off the angles of its poles. Close formants (오, 우) stay apart, unlike a smoothed spectrum.
    const dec = Math.max(1, Math.round(sampleRate / 11000)), fsL = sampleRate / dec, nL = Math.floor(N / dec), ORDER = 10;
    const xl = new Float64Array(nL), wl = new Float64Array(nL);
    for (let i = 0; i < nL; i++) wl[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (nL - 1));
    function lpcPoly() {
      for (let i = 0; i < nL; i++) { let s = 0; for (let k = 0; k < dec; k++) s += ring[i * dec + k]; xl[i] = s / dec; }
      for (let i = nL - 1; i > 0; i--) xl[i] = (xl[i] - 0.97 * xl[i - 1]) * wl[i];
      xl[0] *= wl[0];
      const r = new Float64Array(ORDER + 1);
      for (let l = 0; l <= ORDER; l++) { let s = 0; for (let i = l; i < nL; i++) s += xl[i] * xl[i - l]; r[l] = s; }
      if (r[0] <= 0) return null;
      r[0] *= 1.0001;
      let a = new Float64Array(ORDER + 1); a[0] = 1; let e = r[0];
      for (let i = 1; i <= ORDER; i++) {                      // Levinson-Durbin
        let acc = r[i]; for (let j = 1; j < i; j++) acc += a[j] * r[i - j];
        const k = -acc / e, n = a.slice();
        for (let j = 1; j < i; j++) n[j] = a[j] + k * a[i - j];
        n[i] = k; a = n; e *= 1 - k * k; if (e <= 0) return null;
      }
      return a;
    }
    function roots(a) {                                         // Durand-Kerner on z^p + a1 z^(p-1) + ... + ap
      const n = ORDER, zr = new Float64Array(n), zi = new Float64Array(n);
      for (let i = 0; i < n; i++) { const ang = 2 * Math.PI * i / n + 0.4; zr[i] = 0.9 * Math.cos(ang); zi[i] = 0.9 * Math.sin(ang); }
      for (let it = 0; it < 60; it++) {
        let moved = 0;
        for (let i = 0; i < n; i++) {
          let pr = 1, pi = 0;                                   // p(z) by Horner
          for (let j = 1; j <= n; j++) { const t = pr * zr[i] - pi * zi[i] + a[j]; pi = pr * zi[i] + pi * zr[i]; pr = t; }
          let dr = 1, di = 0;                                   // product of (z - z_j)
          for (let j = 0; j < n; j++) if (j !== i) { const ar = zr[i] - zr[j], ai = zi[i] - zi[j], t = dr * ar - di * ai; di = dr * ai + di * ar; dr = t; }
          const den = dr * dr + di * di || 1e-30, qr = (pr * dr + pi * di) / den, qi = (pi * dr - pr * di) / den;
          zr[i] -= qr; zi[i] -= qi; moved += Math.abs(qr) + Math.abs(qi);
        }
        if (moved < 1e-9) break;
      }
      return [zr, zi];
    }
    function formants() {
      const a = lpcPoly(); if (!a) return [];
      const [zr, zi] = roots(a), out = [];
      for (let i = 0; i < ORDER; i++) {
        if (zi[i] <= 0) continue;
        const f = Math.atan2(zi[i], zr[i]) * fsL / (2 * Math.PI), bw = -Math.log(Math.hypot(zr[i], zi[i])) * fsL / Math.PI;
        if (f > 180 && f < 4200 && bw < 700) out.push(f);
      }
      return out.sort((x, y) => x - y);
    }
    const binHz = sampleRate / N;
    const minLag = Math.floor(sampleRate / 2 / 700), maxLag = Math.min(dsN - 8, Math.floor(sampleRate / 2 / 75));
    function frame() {
      let e = 0;
      for (let i = 0; i < N; i++) { const s = ring[i]; e += s * s; re[i] = s * win[i]; im[i] = 0; }
      const rms = Math.sqrt(e / N), db = 20 * Math.log10(rms + 1e-9);
      fft(re, im, T);
      for (let m = 0; m < 26; m++) { let s = 0; for (const [k, w] of bank[m]) s += w * (re[k] * re[k] + im[k] * im[k]); logm[m] = Math.log(s + 1e-10); }
      let pw = 0, pc = 0;
      for (let k = 1; k < N / 2; k++) { const v = re[k] * re[k] + im[k] * im[k]; pw += v; pc += v * k * binHz; }
      const cent = pc / (pw + 1e-12);
      const mfcc = new Float32Array(NCEP);
      for (let c = 0; c < NCEP; c++) { let s = 0; const row = dct[c]; for (let m = 0; m < 26; m++) s += row[m] * logm[m]; mfcc[c] = s; }
      // pitch: normalized autocorrelation on the signal halved in rate; only worth it when there is sound
      let pitch = 0;
      if (db > -55) {
        for (let i = 0; i < dsN; i++) ds[i] = ring[2 * i] + ring[2 * i + 1];
        let best = 0, bestLag = 0, e0 = 0;
        for (let i = 0; i < dsN; i++) e0 += ds[i] * ds[i];
        for (let lag = minLag; lag <= maxLag; lag++) {
          let s = 0, e1 = 0;
          for (let i = 0; i + lag < dsN; i++) { s += ds[i] * ds[i + lag]; e1 += ds[i + lag] * ds[i + lag]; }
          const r = s / Math.sqrt(e0 * e1 + 1e-12);
          if (r > best) { best = r; bestLag = lag; }
        }
        if (best > 0.55 && bestLag) pitch = (sampleRate / 2) / bestLag;
      }
      let f1 = 0, f2 = 0;
      if (pitch) { const pk = formants(); f1 = pk[0] || 0; f2 = pk[1] || 0; }
      return { t, db, mfcc, pitch, cent, f1, f2 };
    }
    return {
      sampleRate, hop,
      // feeds samples; calls onFrame for every complete 10 ms hop
      push(samples, onFrame) {
        for (let i = 0; i < samples.length; i++) {
          circ[w] = samples[i]; w = (w + 1) % N;
          if (filled < N) filled++;
          if (++sinceHop >= hop) {
            sinceHop = 0; t += hop / sampleRate;
            if (filled >= N) { for (let k = 0; k < N; k++) ring[k] = circ[(w + k) % N]; onFrame(frame()); }
          }
        }
      },
    };
  }

  // ---------- matching ----------
  function frameDist(a, b) { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); }
  // open-end DTW: every frame of q is matched, the template may stop anywhere; mean cost per step of the path
  function dtw(q, t) {
    const n = q.length, m = t.length, band = Math.max(4, Math.ceil(Math.max(n, m) * 0.5));
    let prev = new Float64Array(m).fill(Infinity), prevL = new Float64Array(m);
    let cur = new Float64Array(m), curL = new Float64Array(m);
    for (let i = 0; i < n; i++) {
      cur.fill(Infinity);
      const j0 = Math.max(0, Math.floor(i * m / n) - band), j1 = Math.min(m - 1, Math.ceil(i * m / n) + band);
      for (let j = j0; j <= j1; j++) {
        const c = frameDist(q[i], t[j]);
        if (i === 0 && j === 0) { cur[j] = c; curL[j] = 1; continue; }
        let best = Infinity, L = 0;
        if (i > 0 && prev[j] < best) { best = prev[j]; L = prevL[j]; }
        if (j > 0 && cur[j - 1] < best) { best = cur[j - 1]; L = curL[j - 1]; }
        if (i > 0 && j > 0 && prev[j - 1] < best) { best = prev[j - 1]; L = prevL[j - 1]; }
        cur[j] = best + c; curL[j] = L + 1;
      }
      [prev, cur] = [cur, prev]; [prevL, curL] = [curL, prevL];
    }
    let out = Infinity;
    for (let j = 0; j < m; j++) if (prev[j] < Infinity) out = Math.min(out, prev[j] / prevL[j]);
    return out;
  }

  // MFCCs with their change from frame to frame appended (half weight): a burst and a smooth vowel start differ in motion
  const DW = (typeof process !== "undefined" && process.env && process.env.DW) ? +process.env.DW : 0;   // off for now: on test voices it added wrong commands
  function withDeltas(seq) {
    const n = seq.length, out = [];
    for (let i = 0; i < n; i++) {
      const a = seq[Math.max(0, i - 1)], b = seq[Math.min(n - 1, i + 1)], f = new Float32Array(NCEP * 2);
      for (let c = 0; c < NCEP; c++) { f[c] = seq[i][c]; f[NCEP + c] = (b[c] - a[c]) * DW; }
      out.push(f);
    }
    return out;
  }
  function createMatcher() {
    const bank = {};                        // label -> [sequence of mfcc arrays]
    const feats = {};                       // the same with deltas, for comparing
    let limit = Infinity;
    const api = {
      bank,
      clear(label) { if (label) { delete bank[label]; delete feats[label]; } else for (const k in bank) { delete bank[k]; delete feats[k]; } },
      add(label, seq) { (bank[label] = bank[label] || []).push(seq); (feats[label] = feats[label] || []).push(withDeltas(seq)); },
      labels() { return Object.keys(bank); },
      // nearest label by its closest sample; q is the start of a sound (array of mfcc)
      classify(q, skip) {
        const per = {}, qf = withDeltas(q);
        for (const label in feats) for (let k = 0; k < feats[label].length; k++) {
          if (skip && skip[0] === label && skip[1] === k) continue;
          const d = dtw(qf, feats[label][k]);
          if (!(label in per) || d < per[label]) per[label] = d;
        }
        const ranked = Object.entries(per).sort((a, b) => a[1] - b[1]);
        if (!ranked.length) return { label: null, d: Infinity, ok: false, per };
        const [label, d] = ranked[0], second = ranked[1] ? ranked[1][1] : Infinity;
        const ok = d <= limit && d < second * 0.85;
        const sure = ok && d < second * 0.72;     // clearly this one: no need to listen longer
        return { label, d, second, ok, sure, per };
      },
      // after recording: how far apart the player's own samples are, which sets how far a sound may be and
      // still count; also lists the samples that come out as another sound (to record again)
      tune(prefix) {
        const within = [], confused = [];
        for (const label in bank) bank[label].forEach((seq, k) => {
          const r = api.classify(seq.slice(0, prefix), [label, k]);
          if (r.label === label) within.push(r.d); else confused.push({ label, k, as: r.label });
        });
        within.sort((a, b) => a - b);
        const typical = within.length ? within[Math.floor(within.length * 0.75)] : 30;
        limit = typical * 1.6 + 1.5;
        return { limit, confused };
      },
      get limit() { return limit; }, set limit(v) { limit = v; },
    };
    return api;
  }

  // ---------- detector ----------
  const DECIDE = 9;            // frames of a sound heard before deciding which one it is (~90 ms), when it is clear
  const DECIDE_MAX = 15;       // otherwise listen up to ~150 ms
  const MIN_LEN = 6;           // shorter than ~60 ms is a click or a breath, not a command
  const END_QUIET = 11;        // quiet frames that end a sound (~110 ms): the closing 'ㅌ' of 벧 stays part of it
  const REST = 12;             // after a sound, ~120 ms in which a new one cannot start
  const MAX_LEN = 400;         // frames (4 s)
  function createDetector(matcher, emit, opts) {
    const DEC = (opts && opts.decide) || DECIDE, DEC_MAX = Math.max(DEC, (opts && opts.decideMax) || DECIDE_MAX);
    let floor = -62, state = "idle", frames = [], quiet = 0, decided = false, peak = -99, pitchSum = 0, pitchN = 0, rest = 0, onsetSent = false;
    let recording = null;                 // when set, the next whole sound is handed to it instead of matched
    const onLevel = () => Math.max(floor + 18, -50), offLevel = () => Math.max(floor + 10, -57);
    // returns false when it is not clear yet and more of the sound should be heard
    function decide(force) {
      const n = Math.min(frames.length, DEC_MAX);
      const r = matcher.classify(frames.slice(0, n).map((f) => f.mfcc));
      if (!force && !r.sure && frames.length < DEC_MAX) return false;
      decided = true;
      emit({ type: "sound", t: frames[0].t, at: frames[n - 1].t, label: r.ok ? r.label : "?", guess: r.label, d: r.d, second: r.second, loud: loudness(), pitch: pitchN ? pitchSum / pitchN : 0 });
      return true;
    }
    const loudness = () => Math.max(0, Math.min(1, (peak - onLevel()) / 26));
    function finish() {
      const dur = frames.length / 100;
      if (recording) { const cb = recording; recording = null; cb({ seq: frames.map((f) => f.mfcc), frames: frames.slice(), dur, peak, floor, t0: frames[0].t, t1: frames[frames.length - 1].t }); }
      else if (frames.length < MIN_LEN && !decided) { if (onsetSent) emit({ type: "end", t: frames[frames.length - 1].t, dur, dropped: true }); }
      else { if (!decided) decide(true); emit({ type: "end", t: frames[frames.length - 1].t, dur }); }
      state = "idle"; frames = []; quiet = 0; decided = false; peak = -99; pitchSum = 0; pitchN = 0; rest = REST; onsetSent = false;
    }
    return {
      get floor() { return floor; }, set floor(v) { floor = v; },
      get state() { return state; },
      record(cb) { recording = cb; },
      cancelRecord() { recording = null; },
      frame(f) {
        if (state === "idle") {
          // the room's own noise: follow quickly down, slowly up
          if (f.db < floor) floor = floor * 0.7 + f.db * 0.3; else if (f.db < floor + 10) floor += 0.03;
          if (rest > 0) rest--;
          else if (f.db > onLevel()) {
            state = "on"; frames = [f]; quiet = 0; peak = f.db;
            if (!recording) { emit({ type: "onset", t: f.t, db: f.db }); onsetSent = true; }
          }
          emit({ type: "level", db: f.db, floor });
          return;
        }
        frames.push(f); peak = Math.max(peak, f.db);
        if (f.pitch) { pitchSum += f.pitch; pitchN++; }
        emit({ type: "level", db: f.db, floor });
        if (f.db < offLevel()) quiet++; else quiet = 0;
        if (!recording && !decided && frames.length >= DEC && quiet === 0) decide(false);
        if (!recording && decided && quiet === 0) emit({ type: "hold", t: f.t, dur: frames.length / 100, db: f.db, loud: Math.max(0, Math.min(1, (f.db - onLevel()) / 26)), pitch: f.pitch });
        if (quiet >= END_QUIET || frames.length >= MAX_LEN) { frames.length -= Math.min(quiet, frames.length - 1); finish(); }
      },
    };
  }

  // Korean vowels, F1/F2 of adult speakers (Hz); a speaker's own formants may sit up to ~30% higher
  const VOWELS = { a: [738, 1372], e: [500, 1960], i: [341, 2219], o: [457, 847], u: [369, 981], eu: [405, 1488], eo: [608, 1121] };
  const VOWEL_KO = { a: "아", e: "에", i: "이", o: "오", u: "우", eu: "으", eo: "어" };
  function vowelOf(f1, f2) {
    const out = [];
    for (const [v, [a, b]] of Object.entries(VOWELS)) {
      let best = Infinity;
      for (let s = 0.9; s <= 1.32; s += 0.03) { const d1 = Math.log(f1 / (a * s)), d2 = f2 ? Math.log(f2 / (b * s)) : 0; best = Math.min(best, Math.sqrt(d1 * d1 * (f2 ? 1.3 : 2.5) + d2 * d2)); }
      out.push([v, best]);
    }
    return out.sort((x, y) => x[1] - y[1]);
  }
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  // what a recorded sound looks like: its vowel (from the middle of the voiced part) and how long it breathes before the voice starts
  function describe(frames) {
    const voiced = frames.filter((f) => f.pitch && f.f1);
    const mid = voiced.slice(Math.floor(voiced.length * 0.2), Math.ceil(voiced.length * 0.8) || 1);
    const f1 = median(mid.map((f) => f.f1)), f2 = median(mid.filter((f) => f.f2).map((f) => f.f2));
    let breath = 0;
    for (const f of frames) { if (f.pitch) break; if (f.cent > 1400) breath++; }
    const cent = median(mid.map((f) => f.cent));
    return { f1, f2, cent, breathMs: breath * 10, voicedMs: voiced.length * 10, vowels: f1 ? vowelOf(f1, f2) : [] };
  }
  // spec: { vowels: ["e"], not: ["u", "o", "a"], breath: true|undefined }. Lenient on purpose: it refuses only a vowel
  // that is clearly another one (in spec.not) and clearly nearer than the asked one; a wrong "no" is worse than a missed one.
  function verify(spec, frames) {
    const d = describe(frames);
    if (d.voicedMs < 30 || !d.vowels.length) return { ok: true, unsure: true, d };
    const [first] = d.vowels;
    const asked = d.vowels.find(([v]) => spec.vowels.includes(v));
    if (spec.not.includes(first[0]) && (!asked || asked[1] - first[1] > 0.12)) return { ok: false, why: "vowel", heard: VOWEL_KO[first[0]], d };
    if (spec.breath === true && d.breathMs < 10 && ["a", "eo"].includes(first[0])) return { ok: false, why: "breath", d };
    return { ok: true, d };
  }

  const api = { createAnalyzer, createMatcher, createDetector, dtw, DECIDE, describe, verify, vowelOf, VOWEL_KO };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Sound = api;
})(typeof self !== "undefined" ? self : this);
