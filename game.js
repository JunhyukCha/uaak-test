// 우아악벧 (working title): steer a blob with silly sounds. This file: screens, microphone, drawing.
// The rules live in words.js (which word), match.js (rounds, points) and one file per kind of stage: stage.js (달리기), ride.js (욕조 타기), and the many small games in games/ (mini.js). Every stage takes the same four commands.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  // the player chooses the word for each action (nothing preset); key = the word, rom = its pronunciation [IPA]
  const { ACTIONS, clean, bare, ipaOf, pickWords, pickFor, fit, problem, shuffled } = Words;
  const SOUNDS = ACTIONS.map((a) => ({ ...a, key: "", rom: "" }));
  // every game there is. Each level says which kind it is, what it is called and what the four keys do in it
  const GAMES = [...Stage.LEVELS, ...Ride.LEVELS, ...Mini.LEVELS], FIRST = [...Stage.LEVELS, ...Ride.LEVELS];      // FIRST: the games of the first round. After that: any others, none twice before all have been played
  const PER_ROUND = 2, RULES = { run: Stage, ride: Ride, mini: Mini };
  const TAKES = 3, STORE = "uaak-follow-v2", VOICE_STORE = "uaak-voice-follow-v2", WORD_STORE = "uaak-words-v1";
  const LONG = [];   // words of the actions that go on while the sound goes on
  function setWords(ws) {
    SOUNDS.forEach((s, i) => { s.key = clean(ws[i]); s.rom = s.key ? ipaOf(s.key) : ""; });
    LONG.length = 0; SOUNDS.forEach((s) => { if (s.long && s.key) LONG.push(s.key); });
  }
  function savedWords() { try { const w = JSON.parse(localStorage.getItem(WORD_STORE)); return Array.isArray(w) && w.length === 4 && w.every(Boolean) ? w : null; } catch (e) { return null; } }
  setWords(savedWords() || pickWords());
  const actionOf = (label) => (SOUNDS.find((s) => s.key === label) || SOUNDS.find((s) => s.id === label) || {}).id;

  // ---------- microphone -> sound events ----------
  // 따라하기: the player says each sound 3 times; a shared judge (trained once on other people) decides "same sound or not"
  const bank = Voice.createFollowBank(LONG, null, null);
  Voice.P.fuse = 0;   // every word is judged the same way (no dedicated model for particular words)
  const MODEL_VER = "follow-7 (player words, spelled-sound check, letters at the last looks)";
  let actx = null, engine = null, vad = null, embed = null, micOn = false, ring = null, ringN = 0;
  let denoise = false, rnState = null, rnN = 0; const rnBuf = new Float32Array(480);
  const NOISY_DB = 99;               // noise removal off: RNNoise can erase a long held 우~/이~ (it hears a steady hum as noise)
  const subs = new Set();
  const on = (fn) => { subs.add(fn); return () => subs.delete(fn); };
  const diag = { rate: 0, buf: null, n: 0, log: [], settings: null };
  let engineBase = 0;   // where (in mic-buffer seconds) the current engine's clock started; engines are remade, the mic buffer is not
  const note = (e) => {
    if (diag.log.length >= 4000) return;
    for (const k of ["t", "t0", "t1", "at"]) if (typeof e[k] === "number" && e.ev !== "room") e[k] = +(e[k] + engineBase).toFixed(3);
    diag.log.push(e);
  };
  let muteUntil = 0;                      // while a recorded voice plays back, the mic must not turn it into commands
  const emit = (e) => { if (e.type !== "level" && performance.now() < muteUntil) return; for (const fn of [...subs]) fn(e); };
  let lastDb = -90, floorDb = -62;
  on((e) => {
    if (e.type === "level") { lastDb = e.db; floorDb = e.floor; return; }
    if (e.type === "hold") return;
    if (e.type === "error") { note({ ev: "error", msg: String(e.error && e.error.message || e.error) }); return; }
    note({ ev: e.type, t: +(e.t || 0).toFixed(3), label: e.label, guess: e.guess, d: e.d && +e.d.toFixed(2), second: e.second && +e.second.toFixed(2), lim: e.lim && +e.lim.toFixed(2), stage: e.stage, lean: e.lean && +e.lean.toFixed(2), p: e.p && +e.p.toFixed(2), at: e.at && +e.at.toFixed(3), letters: e.letters, dur: e.dur, mode });
  });

  async function loadModel() {            // Silero VAD (2 MB) + the sound model on the ONNX runtime; once per visit
    ort.env.wasm.wasmPaths = new URL("lib/", location.href).href; ort.env.wasm.numThreads = 1;
    const json = (b) => JSON.parse(new TextDecoder().decode(b));
    if (!vad) vad = await unpack("silero_vad_v5.onnx", (b) => Voice.loadVad(ort, b));
    if (!embed) embed = await unpack("fingerprint.onnx", (b) => Voice.loadEmbed(ort, b));
    if (!letterModel) letterModel = await unpack("letters.json", json);
    if (!bank.model) bank.model = await unpack("follow.json", json);
    return vad;
  }
  async function unpack(name, make, onPart) {      // models.js has been fetching the file since the page opened
    const bytes = await Models.take(name, onPart); await offStage();
    try { return await make(bytes); } catch (e) { Models.forget(name); throw e; }
  }
  const offStage = () => new Promise((ok) => { const look = () => (mode === "play" ? setTimeout(look, 300) : ok()); look(); });      // unpacking the big model stops the page for about a second: never in the middle of a game
  // everything is unpacked as soon as it is here, so the buttons do not wait
  let prepText = "";
  const prep = (s) => { prepText = s; const el = $("prep"); if (el) el.textContent = s; };
  let modelsLoading = null;
  function loadModelOnce() { if (!modelsLoading) modelsLoading = loadModel().catch((e) => { modelsLoading = null; throw e; }); return modelsLoading; }
  async function preloadAll() {
    try { prep("준비 중… 소리 인식 모델"); await loadModelOnce(); } catch (e) { prep("소리 인식 모델을 못 받았어요. 새로고침해 주세요."); return; }
    prep("준비 중… 발음 확인 모델"); await loadPhonModel();
    prep(phon ? "준비 완료 ✓" : "발음 확인 모델을 못 받았어요(따라하기 검사 없이 해요). 새로고침하면 다시 받아요.");
  }
  function makeEngine() {
    engineBase = ring && actx ? ringN / actx.sampleRate : 0;
    engine = Voice.createEngine({ sampleRate: actx.sampleRate, vad, embed, letters: hearLetters, bank, onEvent: emit });
    note({ ev: "engine", letters: !!bank.letters, base: +engineBase.toFixed(3) });
  }
  async function startMic() {
    if (micOn) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!actx) { try { actx = new AC({ latencyHint: "interactive", sampleRate: 48000 }); } catch (e) { actx = new AC({ latencyHint: "interactive" }); } }
    actx.resume();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error("no mic"), { name: "NoMic" });
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    try { diag.settings = stream.getAudioTracks()[0].getSettings(); } catch (e) { /* older browsers */ }
    await actx.resume();
    const src = actx.createMediaStreamSource(stream);
    const proc = actx.createScriptProcessor(512, 1, 1);
    const mute = actx.createGain(); mute.gain.value = 0;
    makeEngine();
    ring = new Float32Array(Math.round(actx.sampleRate * 8)); ringN = 0;
    diag.rate = actx.sampleRate; diag.buf = new Int16Array(Math.round(actx.sampleRate * 120)); diag.n = 0;
    proc.onaudioprocess = (ev) => {
      const x = ev.inputBuffer.getChannelData(0), D = diag.buf;
      for (let i = 0; i < x.length; i++) { ring[(ringN + i) % ring.length] = x[i]; D[(ringN + i) % D.length] = Math.max(-32768, Math.min(32767, x[i] * 32767)); }
      ringN += x.length; diag.n = ringN;
      if (!denoise || !rnState) { engine.push(x); return; }
      for (let i = 0; i < x.length; i++) {          // RNNoise works on 10 ms frames of 48 kHz audio
        rnBuf[rnN++] = x[i] * 32768;
        if (rnN === 480) { rnState.processFrame(rnBuf); const y = new Float32Array(480); for (let k = 0; k < 480; k++) y[k] = rnBuf[k] / 32768; engine.push(y); rnN = 0; }
      }
    };
    src.connect(proc); proc.connect(mute); mute.connect(actx.destination);
    window.__keepMic = [stream, src, proc, mute];
    micOn = true;
  }
  async function setDenoise(on) {       // RNNoise (BSD-3) for noisy rooms only: in a quiet room it shaves off the start of sounds
    if (on && !rnState && actx && actx.sampleRate === 48000) {
      try { const { Rnnoise } = await import(new URL("lib/rnnoise.js", location.href).href); rnState = (await Rnnoise.load()).createDenoiseState(); }
      catch (e) { note({ ev: "rnnoise-failed", msg: String(e && e.message || e) }); }
    }
    denoise = !!(on && rnState); note({ ev: "denoise", on: denoise });
    return denoise;
  }
  function roomDb(sec) {                // average loudness of the last sec seconds of raw mic sound
    if (!ring || !ringN) return -99;
    const n = Math.min(ringN, Math.round(sec * actx.sampleRate), ring.length); let s = 0;
    for (let i = 0; i < n; i++) { const v = ring[(ringN - n + i) % ring.length]; s += v * v; }
    return 10 * Math.log10(s / n + 1e-12);
  }
  const onLevel = () => Math.max(floorDb + 16, -52);
  const pct = (db) => Math.max(0, Math.min(100, (db + 70) / 60 * 100));

  function saveDiag() {                  // one .wav: the last 2 minutes of mic sound, with the engine's log inside a "uaak" chunk
    if (!diag.buf) return false;
    const D = diag.buf, len = Math.min(diag.n, D.length), first = diag.n - len, pcm = new Int16Array(len);
    for (let i = 0; i < len; i++) pcm[i] = D[(first + i) % D.length];
    const info = new TextEncoder().encode(JSON.stringify({ startT: first / diag.rate, rate: diag.rate, settings: diag.settings, ua: navigator.userAgent,
      floor: engine && engine.floor, sounds: SOUNDS.map((s) => s.key), follow: true, letters: !!bank.letters, model: MODEL_VER,
      p: { fOk: Voice.P.fOk, fSure: Voice.P.fSure, fHint: Voice.P.fHint, gate: Voice.P.gate, riseTrig: Voice.P.riseTrig }, log: diag.log }));
    const pad = info.length & 1, size = 44 + 8 + info.length + pad + pcm.byteLength - 8;
    const head = new DataView(new ArrayBuffer(44 + 8 + info.length + pad)); let o = 0;
    const str = (s) => { for (const c of s) head.setUint8(o++, c.charCodeAt(0)); }, u32 = (v) => { head.setUint32(o, v, true); o += 4; }, u16 = (v) => { head.setUint16(o, v, true); o += 2; };
    str("RIFF"); u32(size); str("WAVE"); str("fmt "); u32(16); u16(1); u16(1); u32(diag.rate); u32(diag.rate * 2); u16(2); u16(16);
    str("uaak"); u32(info.length); new Uint8Array(head.buffer).set(info, o); o += info.length + pad;
    str("data"); u32(pcm.byteLength);
    const blob = new Blob([head.buffer, pcm.buffer], { type: "audio/wav" }), a = document.createElement("a");
    const d = new Date(), stamp = `${d.getMonth() + 1}${String(d.getDate()).padStart(2, "0")}-${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
    a.href = URL.createObjectURL(blob); a.download = `uaak-diag-${stamp}.wav`; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return true;
  }

  // ---------- 들려주기: the takes each player recorded, played back to everyone ----------
  const voices = {};                      // key -> [{ rate, data: Float32Array }]
  function cut(r, pre = 0.05, post = 0.08) {   // the audio of a recording, from the ring buffer
    if (!ring) return null;
    const sr = actx.sampleRate, a = Math.round((r.t0 + engineBase) * sr) - Math.round(pre * sr), b = Math.round((r.t1 + engineBase) * sr) + Math.round(post * sr);
    const start = Math.max(a, ringN - ring.length + 1), end = Math.min(b, ringN), out = new Float32Array(Math.max(0, end - start));
    for (let i = 0; i < out.length; i++) out[i] = ring[(start + i) % ring.length];
    return { rate: sr, data: out };
  }
  function playVoice(v) {
    if (!actx || !v || !v.data.length) return 0;
    const buf = actx.createBuffer(1, v.data.length, v.rate); buf.copyToChannel(v.data, 0);
    const s = actx.createBufferSource(); s.buffer = buf; s.connect(actx.destination); s.start();
    muteUntil = Math.max(muteUntil, performance.now() + buf.duration * 1000 + 350);
    return buf.duration;
  }
  async function playAll(onEach) {
    for (const s of SOUNDS) {
      const v = (voices[s.key] || [])[0]; if (!v) continue;
      onEach && onEach(s.key);
      const d = playVoice(v); await new Promise((r) => setTimeout(r, d * 1000 + 350));
    }
    onEach && onEach(null);
  }
  function saveVoices() {                 // first take of each sound, 16 kHz, so it can still be played after a reload
    try {
      const out = {};
      for (const [k, list] of Object.entries(voices)) {
        const v = list[0]; if (!v || slotOf(k) < 0) continue;   // only the words in use: the browser's storage is small
        const step = v.rate / 16000, n = Math.floor(v.data.length / step), pcm = new Int16Array(n);
        for (let i = 0; i < n; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(v.data[Math.floor(i * step)] * 32767)));
        let bin = ""; const bytes = new Uint8Array(pcm.buffer);
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        out[k] = btoa(bin);
      }
      localStorage.setItem(VOICE_STORE, JSON.stringify(out));
    } catch (e) { /* storage full or private mode: playback only for this visit */ }
  }
  function loadVoices() {
    try {
      const d = JSON.parse(localStorage.getItem(VOICE_STORE) || "{}");
      for (const [k, b64] of Object.entries(d)) {
        const bin = atob(b64), pcm = new Int16Array(bin.length >> 1);
        for (let i = 0; i < pcm.length; i++) pcm[i] = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
        voices[k] = [{ rate: 16000, data: Float32Array.from(pcm, (v) => v / 32768) }];
      }
    } catch (e) { /* nothing saved */ }
  }

  // ---------- little sound effects (quiet: the mic should not hear them) ----------
  const sfx = {
    tone(f0, f1, dur, type = "sine", vol = 0.08) {
      if (!actx) return;
      const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
    },
    noise(dur, vol = 0.08, freq = 1200) {
      if (!actx) return;
      const n = Math.floor(actx.sampleRate * dur), b = actx.createBuffer(1, n, actx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
      f.type = "lowpass"; f.frequency.value = freq; g.gain.value = vol;
      s.buffer = b; s.connect(f); f.connect(g); g.connect(actx.destination); s.start();
    },
    jump(l) { this.tone(260, 620 + 300 * l, 0.16, "sine", 0.07); },
    bonk() { this.noise(0.08, 0.1, 900); this.tone(180, 90, 0.1, "square", 0.04); },
    crack() { this.noise(0.22, 0.12, 2400); },
    honk() { this.tone(300, 420, 0.12, "triangle", 0.05); },
    quack() { const f = 520 + Math.random() * 240; setTimeout(() => this.tone(f, f * 0.55, 0.1, "square", 0.015), Math.random() * 160); },
    splash() { this.noise(0.5, 0.12, 1500); this.tone(420, 90, 0.4, "sine", 0.06); },
    fall() { this.tone(700, 140, 0.55, "triangle", 0.06); },
    huh() { this.tone(330, 470, 0.12, "triangle", 0.05); setTimeout(() => this.tone(470, 330, 0.12, "triangle", 0.05), 120); },
    star() { this.tone(880, 1320, 0.12, "sine", 0.05); },
    reveal() { this.tone(392, 784, 0.18, "triangle", 0.05); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, f, 0.18, "square", 0.04), i * 110)); },
  };

  // ---------- cards (title, calibration, test, clear) ----------
  const overlay = $("overlay"), card = $("card"), { icon } = Front;
  let onLeave = null;      // what the card on screen has to stop when another one takes its place
  const swapCard = (html) => { card.className = "card"; if (onLeave) { const f = onLeave; onLeave = null; f(); } card.innerHTML = html; card.scrollTop = 0; };
  // mood: what the four friends at the card do; big: the big picture that stands there instead of the stage (both: front.js)
  const show = (html, mood = "watch", big = "") => {
    if (overlay.hidden || Front.scene_on) Front.enter();
    overlay.hidden = false; overlay.className = big; $("hud").hidden = true; Front.scene(big); Front.set(mood); swapCard(html); const h = $("home"); if (h) h.onclick = () => title();
  };
  const hide = () => { overlay.hidden = true; Front.scene(""); swapCard(""); };
  const bigWord = (text, id = "") => `<div class="big"${id && ` id="${id}"`} style="--n:${Math.max(3, [...text].length)}">${text}</div>`;   // a long word is written smaller, on one line
  const HOME = `<button id="home" type="button">${icon("home")}처음 화면</button>`;
  // A card the player answers. Going back to the first screen raises flow: whatever an older card was waiting for then never goes on.
  let flow = 0;
  const ask = (build) => { const run = flow; return new Promise((ok) => build((v) => { if (run === flow) ok(v); }, () => run === flow)); };
  let barTimer = 0;
  function levelBar(fillId, thrId) {          // live microphone bar in a card
    cancelAnimationFrame(barTimer);
    const tick = () => {
      const f = $(fillId), u = $(thrId), heard = !!(engine && engine.inVoice);
      if (!f) return Front.hear(0);
      f.style.width = pct(lastDb) + "%"; if (u) u.style.left = pct(onLevel()) + "%";
      f.style.background = heard ? "" : "#b9a98e";   // green only while the game hears a voice going on
      Front.hear(heard ? 0.15 + 0.85 * pct(lastDb) / 100 : 0);        // and the red friend at the card shouts along
      barTimer = requestAnimationFrame(tick);
    };
    tick();
  }
  const pop = (id) => { const el = $(id); if (!el) return; el.classList.add("pop"); setTimeout(() => el.classList.remove("pop"), 120); };

  // back to the beginning, whatever was going on
  function home() {
    if (match && !free && savedWords()) setWords(savedWords());      // gone in the middle of a new word: back to the words whose sounds are kept
    stop(); duo.leave(); match = null; play(0); mode = "title";
  }
  // whatever an older card was waiting for does not go on. The number it answers with tells later whether something else has begun since
  function stop() { flow++; if (engine) engine.cancelRecord(); if (mode === "play") mode = "clear"; return flow; }
  function play(i) { ME = Front.me = i; const two = !!i || duo.on; document.body.classList.toggle("duo", two); Config.plain = two; }
  function title(msg) {
    home(); if (new URLSearchParams(location.search).has("room")) history.replaceState(null, "", location.pathname);
    const d = load(), has = (w) => !!(d && w && d.bank[w] && d.bank[w].length >= TAKES), mine = d && [d.words, savedWords()].find((ws) => ws && ws.every(has));      // mine: the last four words with all their sounds kept
    show(`<h1 class="logo" aria-label="우아악벧">${Front.LOGO}</h1>
      <div class="board"><p>이상한 말을 외쳐서 조종하는 바보 게임</p>
        <div class="words">${SOUNDS.map((s, i) => `<label>${icon(s.id)}<input id="w${i}" type="text" value="${s.key}" placeholder="예: ${s.ex}" aria-label="${s.act} 말" autocomplete="off" maxlength="20"><small>${s.act}${s.long ? " (길게)" : ""} <span id="wi${i}"></span></small></label>`).join("")}</div>
        <div class="row"><button id="roll" type="button">${icon("dice")}다시 뽑기</button><button id="mine" type="button" hidden>저장한 말로 되돌리기</button></div>
        <p class="msg" id="werr"></p><p class="small" id="have"></p><p class="msg" id="msg">${msg || ""}</p><p class="small" id="prep">${prepText}</p></div>
      <div class="menu" id="menu"><button class="go" id="b2" type="button">게임 시작</button><button class="go" id="duo" type="button">친구랑 둘이</button>
        <button class="alt" id="same" type="button">${icon("say")}<span>이 말 그대로 시작</span></button><button class="leaf" id="free" type="button">${icon("pad")}<span>게임 하나씩 골라 하기</span></button>
        <button id="b9" type="button">소리 테스트</button><button class="kb" id="b3" type="button">키보드로 하기</button><button id="more" type="button">더 보기</button></div>
      <div class="board extra" id="extra" hidden>
        <p class="small">'게임 시작'은 판마다 새 말을 하나씩 받아요. '이 말 그대로 시작'은 말이 끝까지 안 바뀌어요. 둘 다 ${Match.ROUNDS}판이고, 판마다 게임이 ${PER_ROUND}개 나와요. '골라 하기'에는 게임이 ${GAMES.length}개 있어요.</p>
        <p class="small">말마다 ${TAKES}번씩 외치면, 그 목소리로 판정해요. 한 번 외친 소리는 이 브라우저에 저장돼요. 헤드셋·이어폰 마이크면 더 잘 돼요.</p>
        <p class="small kb">마이크가 없으면 키보드로도 돼요: → 오른쪽, ← 왼쪽, 스페이스 점프(Shift는 크게), X 액션</p>
        <div class="row"><button class="kb" id="freekeys" type="button">키보드로 골라 하기</button><button id="b7" type="button" hidden>따라하기 다시</button><button id="b8" type="button">글자 확인 테스트</button><button id="less" type="button">뒤로</button></div>
        <p class="small">시험판 · 발음 확인: <a href="https://github.com/lingjzhu/zipa" target="_blank" rel="noopener">ZIPA</a> (Zhu et al. 2025, CC BY 4.0) · 목소리 감지: Silero VAD (MIT) · 친구와 잇기: PeerJS (MIT)</p></div>`, "watch", "title");
    const more = (on) => { $("menu").hidden = on; $("extra").hidden = !on; $(on ? "less" : "more").focus(); };
    $("more").onclick = () => more(true); $("less").onclick = () => more(false);
    const read = () => SOUNDS.map((_, i) => clean($("w" + i).value));
    const ipa = () => { const ws = read(); ws.forEach((w, i) => { $("wi" + i).textContent = w ? `[${ipaOf(w)}]` : ""; }); Front.say(ws.map((w, i) => w && bare(w) + (SOUNDS[i].long ? "~" : "!"))); };      // Front.say: the four friends in the picture shout them
    const check = () => {
      const ws = read();
      if (ws.some((w) => !w)) return "네 동작 모두 소리를 적어 주세요.";
      if (new Set(ws).size < ws.length) return "같은 소리를 두 번 쓸 수 없어요.";
      const ip = ws.map(ipaOf);
      if (ip.some((x) => !x)) return "발음을 알 수 없는 글자가 있어요. 한글이나 영문자로 적어 주세요.";
      if (new Set(ip).size < ip.length) return "발음이 똑같은 소리가 있어요. 다르게 해 주세요.";
      return "";
    };
    // sounds followed before are kept: only words without a saved follow-along are asked for
    const buttons = () => {
      const ws = read().filter(Boolean), left = ws.filter((w) => !has(w));
      $("b7").hidden = left.length === ws.length; $("mine").hidden = !mine || mine.every((w, i) => w === read()[i]);
      $("have").textContent = !left.length ? "네 말 모두 소리가 저장돼 있어요. 다시 안 외쳐도 돼요." : left.length < ws.length ? `아직 안 외친 말만 ${TAKES}번씩 외치면 돼요: ${left.join(", ")}` : "";
    };
    SOUNDS.forEach((_, i) => ($("w" + i).oninput = () => { ipa(); buttons(); $("werr").textContent = ""; }));
    const fill = (ws) => { ws.forEach((w, i) => ($("w" + i).value = w)); ipa(); buttons(); $("werr").textContent = ""; };
    $("roll").onclick = () => fill(pickWords()); $("mine").onclick = () => fill(mine);
    ipa(); buttons();
    const take = () => {                     // the words as typed here -> the game's words
      const err = check(); if (err) { $("werr").textContent = err; return false; }
      setWords(read()); saveWords(); return true;
    };
    $("same").onclick = () => { if (take()) begin(playSame, false); };
    $("b2").onclick = () => { if (take()) begin(playMatch, false); };
    $("duo").onclick = () => { if (take()) duo.door(); };
    $("free").onclick = () => { if (take()) begin(freePlay, false); };
    $("b9").onclick = () => { if (take()) begin(practice, false); };
    $("b7").onclick = () => { if (take()) begin(practice, true); };
    $("b8").onclick = phonTest;
    const byKeys = (next) => () => { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (!take()) return; keyboardOnly = true; next(); };
    $("b3").onclick = byKeys(playMatch); $("freekeys").onclick = byKeys(freePlay);
  }
  let keyboardOnly = false;
  const examples = {}, EXAMPLE = { 벧: "bet", 우: "oo", 이: "ee", 팍: "pak" };   // generated voices exist only for these
  async function playExample(k) {           // a generated voice saying the sound, so anyone (any language) knows what to say
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    try {
      if (!examples[k]) { const b = await (await fetch(new URL(`lib/ex_${EXAMPLE[bare(k)]}.mp3`, location.href))).arrayBuffer(); examples[k] = await actx.decodeAudioData(b); }
      const s = actx.createBufferSource(); s.buffer = examples[k]; s.connect(actx.destination); s.start();
      muteUntil = Math.max(muteUntil, performance.now() + examples[k].duration * 1000 + 350);
      return new Promise((r) => setTimeout(r, examples[k].duration * 1000 + 350));
    } catch (e) { note({ ev: "example-failed", k, msg: String(e && e.message || e) }); }
  }
  async function openMic() {
    try { if (!vad || !embed || !bank.model) $("msg").textContent = "소리 인식 모델 받는 중…"; await loadModelOnce(); $("msg").textContent = ""; }
    catch (e) { $("msg").textContent = "음성 인식 모델을 못 불러왔어요. 새로고침해 주세요. (" + (e && e.message || e) + ")"; return false; }
    try { await startMic(); }
    catch (e) {
      $("msg").textContent = e.name === "NotAllowedError" ? "마이크 권한이 막혀 있어요. 주소창 옆 자물쇠에서 마이크를 허용해 주세요."
        : "여기서는 마이크를 열 수 없어요. PC 크롬이나 https 주소에서 열어 주세요.";
      return false;
    }
    makeEngine(); keyboardOnly = false; return true;
  }
  // 글자로 확인: a universal phone recognizer checks that each take is the written sound (any sound, nothing per word)
  let phon = null, phonLoading = null, phonPart = "", letterModel = null;      // phonPart: how much of the model is here
  const PHON_THR = -1.3;   // per written phone: how far from what the recognizer heard
  // ... and while playing it listens along at the last looks at an unclear sound (voice.js, letters). Only in a thread of its own: without one the picture would stand still each time
  const hearLetters = async (x) => (bank.letters ? Voice.lettersOf(await phon(x), bank.letters) : null);
  function loadPhonModel() {
    const load = (b) => Phon.loadPhonApart(new URL("phon_worker.js", location.href).href, b)
      .catch(async (e) => { note({ ev: "phon-here", msg: String(e && e.message || e).slice(0, 200) }); await offStage(); return Phon.loadPhon(ort, b); });
    if (!phonLoading) phonLoading = unpack("zipa.int8.onnx", load, (part) => { phonPart = Math.min(99, Math.round(part * 100)) + "%"; prep(`발음 확인 모델 ${phonPart} · 다 받기 전에 먼저 시작해도 돼요`); if ($("part")) $("part").textContent = phonPart; })
      .then((f) => { phon = f; if (f.apart) bank.letters = letterModel; return f; }).catch((e) => { note({ ev: "phon-failed", msg: String(e && e.message || e) }); phonLoading = null; return null; });
    return phonLoading;
  }
  async function phonCheck(s, r) {          // null = no model; { failed } = could not check this take (never hangs)
    if (!phon) return null;
    try {
      const v = cut(r, 0.1, 0.15); if (!v || !v.data.length) { note({ ev: "phon-error", msg: "empty cut", t0: r.t0, t1: r.t1, base: engineBase, n: ringN }); return { failed: true }; }
      const x = Phon.to16k(v.data, v.rate);
      const L = await Promise.race([phon(x), new Promise((_, no) => setTimeout(() => no(new Error("timeout 5s")), 5000))]);
      return { ...Phon.judge(L, s.say || s.key, SOUNDS.map((y) => y.say || y.key), PHON_THR), said: Phon.heardAs(L, s.key), ipa: Phon.heard(L) };
    } catch (e) { note({ ev: "phon-error", msg: String(e && (e.message || e)).slice(0, 200) }); return { failed: true }; }
  }
  // 글자 확인 테스트: type anything, say it, see whether it is heard as what you typed
  async function phonTest() {
    if (!(await openMic())) return;
    if (!phon) { $("msg").textContent = "발음 확인 모델 받는 중… 조금만 기다려 주세요"; await loadPhonModel(); }
    if (!phon) { $("msg").textContent = "발음 확인 모델을 못 받았어요. 새로고침해 주세요."; return; }
    mode = "phontest"; $("hud").hidden = true;
    show(`<h2>글자 확인 테스트</h2>
      <p class="small">아무 말이나 적고, 그 말을 소리 내 보세요. 적은 글자처럼 들리는지 보여 줘요.<br>${SOUNDS.some((s) => s.key) ? `게임처럼 내가 정한 소리(${SOUNDS.filter((s) => s.key).map((s) => s.key).join("·")})와도 비교해서, 그쪽에 더 가까우면 틀렸다고 해요. ` : ""}쉼표로 여러 개를 적을 수도 있어요(예: 우레렉,바나나).</p>
      <div class="row"><input id="pt" type="text" value="우레렉" autocomplete="off" aria-label="소리 낼 말"></div>
      <p>예상 발음: <b id="pipa"></b></p>
      <div class="bar"><i id="lb"></i><u id="lt"></u></div>
      <p class="msg" id="msg">소리 내 보세요</p>
      <div id="plog" class="small" style="text-align:left;max-height:40vh;overflow:auto"></div>
      <div class="row"><button id="dg" type="button">진단 저장</button><button id="back" type="button">${icon("home")}처음 화면</button></div>`, "follow");
    levelBar("lb", "lt");
    const words = () => $("pt").value.split(/[,，]/).map((w) => w.trim()).filter(Boolean);
    const showIpa = () => { $("pipa").textContent = words().map((w) => `${w} → [${Phon.toIPA(w).ipa}]`).join("   ") || "(글자를 적어 주세요)"; };
    $("pt").oninput = showIpa; showIpa();
    let live = true; const lines = [];
    $("back").onclick = () => { live = false; engine.cancelRecord(); title(); };
    $("dg").onclick = () => saveDiag();
    const listen = () => { if (!live || mode !== "phontest") return; engine.record(async (r) => {
      if (!live || mode !== "phontest") return;
      const ws = words(); if (!ws.length) return listen();
      $("msg").textContent = "확인 중…";
      let L = null; try { const v = cut(r, 0.1, 0.15); L = v && v.data.length ? await phon(Phon.to16k(v.data, v.rate)) : null; } catch (e) { note({ ev: "phon-error", msg: String(e && (e.message || e)).slice(0, 200) }); }
      if (!L) { $("msg").textContent = "다시 해 보세요"; return listen(); }
      // the typed words compete with the game's own sounds, as a sound of the game would
      const all = [...new Set([...ws, ...SOUNDS.map((x) => x.key).filter(Boolean)])], sc = all.map((w) => ({ w, s: Phon.score(L, w), mine: ws.includes(w) })).sort((a, b) => b.s - a.s);
      const best = sc[0], ok = best.mine && best.s >= PHON_THR, top = sc.find((x) => x.mine), heard = Phon.heard(L), said = Phon.heardAs(L, top.w);
      const head = ok ? (ws.length === 1 ? `✓ '${best.w}' 맞아요` : `✓ '${best.w}'${ro(best.w)} 들려요`)
        : !best.mine && best.s >= PHON_THR ? `✗ '${top.w}'보다 '${best.w}'에 더 가까워요` : `✗ '${top.w}'${ro(top.w)} 안 들려요`;
      $("msg").textContent = `${head} · 들린 소리 '${said || "?"}'`; Front.hit(ok ? "yes" : "no", 0.9, 0);
      lines.unshift(`<div>${head} · 들린 소리 <b>'${said || "?"}'</b> [${heard}] · 점수 ${top.s.toFixed(2)} (기준 ${PHON_THR}) · ${sc.slice(0, 5).map((x) => `${x.w} ${x.s.toFixed(1)}`).join(", ")}</div>`);
      $("plog").innerHTML = lines.slice(0, 30).join("");
      note({ ev: "phontest", t0: +r.t0.toFixed(3), t1: +r.t1.toFixed(3), words: ws, scores: sc.map((x) => [x.w, +x.s.toFixed(2)]), heard, said, ok });
      listen();
    }); };
    listen();
  }
  let starting = false;
  async function begin(next, fresh) {      // microphone and models first, then next(); fresh: forget the saved follow-along
    if (starting) return;
    starting = true;
    try {
      if (!(await openMic())) return;
      if (mode !== "title") return;
      if (fresh) bank.clear(); else { restore(); loadVoices(); hearSaved(); }
      heardRoom = false;
    } finally { starting = false; }
    next();
  }
  // 소리 테스트: follow along with the words on the first screen, then try them out (no game)
  async function practice() { mode = "calibrate"; await teachMissing(null); testScreen(); }

  // ---------- one game: rounds of [a new word -> say it 3 times -> the stages, one after another with the same words -> points] ----------
  let match = null, course = FIRST, deck = [], asIs = false;       // course: the stages of this round; deck: games still to come; asIs: the words stay as they are, nobody gets a new one
  function newMatch(keep, plan) { flow++; free = null; course = FIRST; deck = []; asIs = keep; match = Match.createMatch(plan ? plan.order : Match.plan(ACTIONS.length), plan ? 2 : 1, PER_ROUND); play(ME);      // plan: with a friend, the host has decided (duo.js)
    Front.fetchLater(ENDS[ended % ENDS.length]); playRound(); }
  const playMatch = () => newMatch(false), playSame = () => newMatch(true), keepWord = () => match.give(SOUNDS[match.slot].key, "same");
  function deal() { return Array.from({ length: PER_ROUND }, () => { if (!deck.length) deck = shuffled(GAMES.filter((l) => !FIRST.includes(l))); return deck.pop(); }); }
  async function playRound() {
    mode = "calibrate"; $("hud").hidden = true; if (duo.on) course = duo.games(match.round); else if (match.round) course = deal();
    if (duo.on && !asIs) await friendWord(); else if (asIs) { keepWord(); if (!keyboardOnly) await teachMissing(null); }
    else do await getWord(); while (!keyboardOnly && !(await teachMissing(match.slot)));   // "다른 말 받기" on the way: get another word
    testScreen();
  }
  // with a friend: the new word is the one the friend wrote. "다른 말 받기" takes one from the list, so that the friend need not write again
  async function friendWord() {
    const slot = match.slot; let w = await duo.trade(match.round, match.count, slot), from = "friend";
    for (;;) { setWord(slot, w); match.give(w, from); if (keyboardOnly || (await teachMissing(slot))) break; w = pickFor(slot, SOUNDS.map((s) => s.key), match.used); from = "list"; }
    duo.words();
  }
  // ---------- 골라 하기: any one game, as often as the player likes, with the words of the first screen ----------
  let free = null;                         // the best points so far in each game of this visit; null: not in 골라 하기
  async function freePlay() { flow++; match = null; mode = "calibrate"; free = {}; if (!keyboardOnly && !(await teachMissing(null))) return; pickGame(); }
  function pickGame() {
    mode = "calibrate"; match = null;
    show(`<p class="ribbon">무슨 게임 할까요?</p><div class="games">${GAMES.map((l, i) => `<button type="button" data-i="${i}"><canvas width="240" height="180" aria-hidden="true"></canvas><b>${l.name}</b><small>${free[l.name] === undefined ? "&nbsp;" : "최고 " + free[l.name] + "점"}</small></button>`).join("")}</div><div class="row">${HOME}</div>`);
    card.classList.add("wide");
    card.querySelectorAll(".games button").forEach((b) => (b.onclick = () => playOne(GAMES[b.dataset.i])));
    pictures(".games canvas", GAMES);
  }
  function pictures(where, levels) {       // small pictures of these games into these canvases, one after another so that the page never stands still
    const to = [...card.querySelectorAll(where)]; let k = 0;
    const next = () => { if (k >= to.length || !to[k].isConnected) return; picture(levels[k], to[k]); k++; setTimeout(next, 0); }; Promise.all([RunDraw.ready, RideDraw.ready]).then(next, next);
  }
  function playOne(level) { course = [level]; match = Match.createMatch([0], 1, 1); keepWord(); testScreen(); }
  function freeEnd() {
    const me = match.rounds[0].stages[0][ME], level = course[0], was = free[level.name], now = me.points.total; free[level.name] = Math.max(now, was || 0);
    show(`<p class="ribbon">${level.name}</p>${bigWord(now + "점", "big")}<dl class="sheet">${sheetLine(level, me)}</dl><p>${was === undefined ? "" : now > was ? `${icon("cup")}새 최고 점수!` : `최고 점수는 ${was}점`}</p>
      <div class="row"><button class="go" id="b1" type="button">${icon("again")}한 번 더</button><button class="alt" id="b2" type="button">${icon("pad")}다른 게임</button>${HOME}</div>`, me.points.star || me.points.fast ? "cheer" : "sad");
    pictures(".sheet canvas", [level]); pop("big");
    $("b1").onclick = () => playOne(level); $("b2").onclick = pickGame;
  }
  function setWord(slot, w) {              // the old word leaves the judge too, or it would keep answering in the stage
    const old = SOUNDS[slot].key;
    if (old !== w) { bank.clear(old); delete voices[old]; }
    setWords(SOUNDS.map((s, i) => (i === slot ? w : s.key)));
  }
  // 단어 받기: one action gets a new word, from the 100 or typed by a friend sitting next to the player
  const calm = window.matchMedia && matchMedia("(prefers-reduced-motion:reduce)").matches;
  function getWord() {
    return ask((done, live) => {
      const slot = match.slot, s = SOUNDS[slot], words = SOUNDS.map((x) => x.key), shown = [], big = (w) => bare(w) + (s.long ? "~" : "!");
      const head = `<p class="ribbon">${match.round + 1}번째 판 · 모두 ${match.count}판</p>`;
      const choose = () => {
        show(`${head}<h2>이번엔 '${s.act}' 말이 바뀌어요</h2><p>지금 말은 '${s.key}'. 새 말은 누가 정할까요?</p>
          <div class="row"><button class="go" id="list" type="button">${icon("dice")}목록에서 뽑기</button><button class="alt" id="friend" type="button">${icon("pencil")}친구가 적어 주기</button></div>
          <p class="small">옆에 친구가 있으면 친구에게 맡겨 보세요.</p><div class="row"><button id="keep" type="button">지금 말 그대로</button>${HOME}</div>`);
        $("list").onclick = roll; $("friend").onclick = write; $("keep").onclick = () => { keepWord(); done(); };
      };
      const roll = () => {
        const w = pickFor(slot, words, [...match.used, ...shown]); shown.push(w);
        if (calm) return reveal(w, "list");
        show(`${head}<h2>새 '${s.act}' 말은…</h2><div class="big" id="big"></div><div class="act">&nbsp;</div>`, "breath");
        const pool = s.long ? Words.HOLD : Words.SHORT, t0 = performance.now();
        const spin = setInterval(() => { if (performance.now() - t0 > 900) return reveal(w, "list"); $("big").textContent = big(pool[Math.floor(Math.random() * pool.length)]); }, 70);
        onLeave = () => clearInterval(spin);
      };
      const write = () => {
        show(`${head}<h2>친구가 '${s.act}' 말을 지어 주세요</h2><p>${icon("eye")}조종할 사람은 눈 감기!</p>
          <p class="small">${s.long ? "길게 끌 수 있는 말이 좋아요" : "짧은 말이 좋아요"}(예: ${s.ex}). 한글 4글자까지 돼요.</p>
          <div class="row"><input id="nw" type="text" autocomplete="off" maxlength="20" aria-label="새 말"></div><p class="small" id="nwi">&nbsp;</p>
          <p class="msg" id="werr"></p><div class="row"><button class="go" id="use" type="button">이 말로 하기</button><button id="back" type="button">뒤로</button></div>`, "hide");
        const f = $("nw"); f.focus();
        f.oninput = () => { const w = fit(f.value, slot); $("nwi").textContent = w ? `[${ipaOf(w)}]` : "\u00a0"; $("werr").textContent = ""; };
        const use = () => { const err = problem(f.value, slot, words); if (err) $("werr").textContent = err; else reveal(fit(f.value, slot), "friend"); };
        f.onkeydown = (ev) => { if (ev.key === "Enter" && !ev.isComposing) use(); };
        $("use").onclick = use; $("back").onclick = choose;
      };
      const reveal = (w, from) => {
        if (!live()) return;
        show(`${head}<h2>새 '${s.act}' 말</h2>${bigWord(big(w), "big")}<div class="act"><small>[${ipaOf(w)}]</small></div>
          <p>${from === "friend" ? "친구가 지어 준 말이에요." : "목록에서 나온 말이에요."}</p>
          <div class="row"><button class="go" id="b1" type="button">${keyboardOnly ? "출발!" : "외치러 가기"}</button><button id="again" type="button">${from === "friend" ? "다시 적기" : "다시 뽑기"}</button></div>`);
        pop("big"); sfx.reveal(); Front.hit("shout", 0.7);
        $("b1").onclick = () => { setWord(slot, w); match.give(w, from); done(); };
        $("again").onclick = from === "friend" ? write : roll;
      };
      choose();
    });
  }
  // 3번 외치기, only for words that have no takes yet (first round: all four; later: the new one).
  // slot = the action that just got a new word; the answer is false when the player wants another word for it
  const slotOf = (key) => SOUNDS.findIndex((s) => s.key === key);
  let heardRoom = false;
  async function teachMissing(slot) {
    const todo = SOUNDS.map((_, i) => i).filter((i) => (bank.bank[SOUNDS[i].key] || []).length < TAKES).sort((a, b) => (a === slot) - (b === slot));   // the new word last
    $("hud").hidden = true;
    if (todo.length) duo.tell("try"); if (todo.length && !heardRoom) { await quiet(); heardRoom = true; }
    if (todo.length && !phon) await checkReady();
    for (let k = 0; k < todo.length; k++) if ((await teach(todo[k], k + 1, todo.length, todo[k] === slot)) === "swap") return false;
    for (let n = 0; n < 3; n++) {           // a take that is closer to another of the player's sounds: record that sound again
      const { confused } = bank.tune();
      note({ ev: "tune", confused });
      const c = confused.find((x) => todo.includes(slotOf(x.label)) || todo.includes(slotOf(x.as)));   // sounds from earlier rounds already worked together
      if (!c) break;
      const i = todo.includes(slotOf(c.label)) ? slotOf(c.label) : slotOf(c.as), key = SOUNDS[i].key, other = key === c.label ? c.as : c.label;
      const a = await notice(`'${key}' 소리가 '${other}' 소리랑 너무 비슷해요.`, `'${key}'만 3번 다시 할게요. '${other}'${rang(other)} 확실히 다르게!`, i === slot);
      if (a === "swap" || (await teach(i, 1, 1, i === slot)) === "swap") return false;
    }
    bank.tune();
    save(); saveWords(); saveVoices();
    return true;
  }
  const topic = (w) => { const c = bare(w).charCodeAt(bare(w).length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? "은" : "는"; };   // 팍은 / 우는
  const rang = (w) => { const c = bare(w).charCodeAt(bare(w).length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? "이랑" : "랑"; };   // 벧이랑 / 우랑
  const SWAP = `<button id="swap" type="button">다른 말 받기</button>`;
  function notice(h, p, canSwap) {
    return ask((done) => {
      show(`<h2>${h}</h2><p>${p}</p><div class="row"><button class="go" id="b1" type="button">좋아요</button>${canSwap ? SWAP : ""}</div>`, "sad");
      $("b1").onclick = () => done(); if (canSwap) $("swap").onclick = () => done("swap");
    });
  }
  // the big model checks what is said in the follow-along, so this is the first place that needs it. Nearly always it is here by now
  function checkReady() {
    duo.tell("load"); return ask((done) => {
      show(`<h2>잠깐만요!</h2><p>발음을 확인해 주는 파일을 받고 있어요. 처음 한 번만 받으면 돼요.</p><p class="msg" id="part">${phonPart}</p><div class="row">${HOME}</div>`, "breath");
      loadPhonModel().then(() => done());      // without it the follow-along goes on unchecked
    });
  }
  function quiet() {
    return ask((done) => {
      show(`<h2>2초만 조용히!</h2><p>방 안의 기본 소음을 재고 있어요.</p><div class="bar"><i id="lb"></i></div>`, "breath");
      levelBar("lb");
      setTimeout(async () => {             // the engine listens to the room meanwhile
        const db = roomDb(1.5); note({ ev: "room", db: +db.toFixed(1) });
        if (await setDenoise(db > NOISY_DB)) { show(`<h2>소음 제거 켬</h2><p>방이 조금 시끄러워서 소음 제거를 켰어요.</p>`); setTimeout(done, 1200); } else done();
      }, 2000);
    });
  }
  // is the take really the asked sound? the dedicated four-sound model must hear it as that sound
  // (not perfect: it must be at least 10% sure and at least 0.3 x its best guess among the four)
  const ro = (w) => { const c = bare(w).charCodeAt(bare(w).length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 && c % 28 !== 8 ? "으로" : "로"; };   // 벧으로 / 우로
  function check(s, r) {
    if (r.peak - r.floor < 12) return "조금 더 크게!";
    if (r.dur < 0.05) return "너무 짧아요. 한 번 더!";
    if (s.long && r.dur < 0.25) return `더 길게! ${bare(s.key)}~~~ (${r.dur.toFixed(2)}초로 들렸어요)`;
    if (!s.long && r.dur > 1.0) return "짧게 끊어서!";
    if (r.dur > 3) return "너무 길어요. 한 번 더!";
    return "";
  }
  function teach(i, nth, of, canSwap) {     // -> "swap" when the player asks for another word instead
    const s = SOUNDS[i];
    return ask((done, live) => {
      bank.clear(s.key);
      show(`<p class="ribbon">${nth} / ${of} · ${TAKES}번 외쳐 보세요</p>
        ${bigWord(bare(s.key) + (s.long ? "~" : "!"), "big")}<div class="act">${icon(s.id)}${s.act} <small>[${s.rom}]</small></div><p>${s.hint}</p>
        <div class="dots" style="--c:${i}">${"<span></span>".repeat(TAKES)}</div><div class="bar"><i id="lb"></i><u id="lt"></u></div>
        <p class="msg" id="msg"></p><div class="row">${EXAMPLE[bare(s.key)] ? '<button id="ex" type="button">▶ 예시 듣기</button>' : ""}<button id="redo" type="button">이 소리 처음부터</button>${canSwap ? SWAP : ""}</div>
        <div class="row"><button id="dg" type="button">진단 저장</button>${HOME}</div>`, "follow");
      let left = false;                      // the player went on or away: a take still being checked must not touch the next card
      const gone = () => left || !live();
      if (canSwap) $("swap").onclick = () => { left = true; engine.cancelRecord(); done("swap"); };
      $("dg").onclick = () => { saveDiag(); $("msg").textContent = "진단 파일을 저장했어요."; };
      levelBar("lb", "lt");
      let got = 0, misses = 0, fails = 0; duo.tell("say", s.key, got);
      voices[s.key] = [];
      const dots = () => card.querySelectorAll(".dots span");
      let turn = 0;                          // "이 소리 처음부터" and the example start a new turn: a take of an older one no longer counts
      const next = () => { const mine = turn; engine.record(async (r) => {
        if (gone() || mine !== turn) return;
        let err = "", pc = null;
        try {
          err = check(s, r);
          if (!err && phon) {
            $("msg").textContent = "확인 중…"; pc = await phonCheck(s, r);
            if (pc && pc.failed) { if (++fails < 2) err = "잘 못 들었어요. 한 번 더!"; else fails = 0; }   // a second failure in a row: keep the take unchecked rather than get stuck
            else if (pc && !pc.ok) { fails = 0; const said = `들린 소리 '${pc.said || "?"}'`;
              err = pc.heard !== s.key && pc.scores[pc.heard] >= PHON_THR ? `✗ ${said} → '${pc.heard}'에 더 가까워요. 다시!` : `✗ ${said} → '${s.key}'${ro(s.key)} 안 들려요. 다시!`; }
            else fails = 0;
          }
        } catch (e) { note({ ev: "take-error", msg: String(e && (e.message || e)).slice(0, 200) }); err = "잘 못 들었어요. 한 번 더!"; }
        if (gone() || mine !== turn) return;
        note({ ev: "take", key: s.key, t0: +r.t0.toFixed(3), t1: +r.t1.toFixed(3), dur: +r.dur.toFixed(2), peak: +r.peak.toFixed(1), floor: +r.floor.toFixed(1), err,
          phon: pc && pc.score !== undefined ? +pc.score.toFixed(2) : null, phonHeard: pc && pc.heard, said: pc && pc.said, ipa: pc && pc.ipa, phonFailed: !!(pc && pc.failed) });
        if (err && !(err.startsWith("더 길게") && ++misses >= 2)) { $("msg").textContent = err; Front.hit("no", 0.9, 0); return next(); }   // length: accept on the 2nd try anyway
        misses = 0;
        const kept = pc && pc.ok ? `✓ 통과 · 들린 소리 '${pc.said || "?"}'` : "";
        bank.add(s.key, r.tmpl, r.peak, false, r.embs, r.dur, r); voices[s.key].push(cut(r)); got++; duo.tell("say", s.key, got);
        dots()[got - 1].classList.add("on"); pop("big"); Front.hit("yes", 0.9); $("msg").textContent = kept;
        if (got >= TAKES) setTimeout(() => { if (!gone() && mine === turn) { left = true; done(); } }, 900); else next();
      }); };
      // the example comes out of the speaker: listen only once it (and its echo in the room) is over
      const settle = () => new Promise((ok) => { let calm = 0, n = 0; const t = setInterval(() => { calm = engine.inVoice ? 0 : calm + 1; if (calm >= 5 || ++n > 60) { clearInterval(t); ok(); } }, 50); });
      // the example plays only when asked (button); meanwhile the mic must not record it
      const listen = async () => { const mine = ++turn; engine.cancelRecord(); $("msg").textContent = "예시 듣는 중…"; await playExample(s.key); await settle(); if (gone() || mine !== turn) return; $("msg").textContent = "이제 따라 하세요!"; next(); };
      if ($("ex")) $("ex").onclick = listen;
      $("redo").onclick = () => { turn++; engine.cancelRecord(); bank.clear(s.key); voices[s.key] = []; got = 0; misses = 0; dots().forEach((d) => d.classList.remove("on")); $("msg").textContent = "따라 하세요!"; next(); };
      $("msg").textContent = "따라 하세요!"; next();
    });
  }
  // the four sounds light up as they are heard: before every stage, and as 소리 테스트 from the first screen
  const KEYS = { jump: "스페이스", right: "→", left: "←", action: "X" };
  function testScreen() {
    if (match) { newStage(); mode = "calibrate"; }          // the game to come is seen behind the card
    const ready = () => (duo.on ? duo.together("s" + match.round + match.stage).then(startStage) : startStage()); duo.tell("try");
    const next = match && course[match.stage], before = match && match.stage ? course[match.stage - 1] : null;      // before: the stage just played with these same words
    const fresh = SOUNDS.map((s, i) => (before ? next.does[s.id] !== before.does[s.id] : !!match && !!match.card && match.card.from !== "same" && match.card.slot === i)), changed = before ? SOUNDS.filter((_, i) => fresh[i]) : [];
    show(`${before ? `<p class="ribbon">${before.name} 끝! 지금까지 ${match.total(ME)}점</p>` : match && !free ? `<p class="ribbon">${match.round + 1}번째 판 · 모두 ${match.count}판</p>` : ""}
      <h2>${before ? `다음은 ${next.name}!` : next ? `${next.name}!` : "소리 테스트"}</h2>
      ${next ? `<p>${next.tip}</p>` : ""}
      ${before && changed.length === 1 ? `<p>말은 그대로예요.${changed.map((s) => ` '${s.key}'${topic(s.key)} 이제 <b>${next.does[s.id]}</b>!`).join("")}</p>` : before ? "<p>말은 그대로, 하는 일이 바뀌어요!</p>" : keyboardOnly ? "" : `<p>하나씩 외쳐 보세요. 맞는 칸에 불이 들어오면 성공!</p>`}
      <div class="try"><div class="test">${SOUNDS.map((s, i) => `<div id="t-${s.key}"${fresh[i] ? ' class="new"' : ""}>${icon(s.id)}<b${bare(s.key).length > 2 ? ' class="long"' : ""}>${s.key}</b><small>${next ? next.does[s.id] : s.act}</small>${keyboardOnly ? `<small>${KEYS[s.id]}</small>` : `<button class="play" type="button" data-k="${s.key}" aria-label="내 '${s.key}' 들어보기">▶ 내 소리</button>`}</div>`).join("")}</div>
      <div>${keyboardOnly ? `<div class="row"><button class="go" id="b1" type="button">출발!</button>${HOME}</div>` : `<p id="tres" class="small">&nbsp;</p><div class="bar"><i id="lb"></i><u id="lt"></u></div>
      <div class="row"><button class="go" id="b1" type="button">${match ? "출발!" : "게임 시작"}</button>${match ? "" : `<button class="alt" id="same" type="button">이 말 그대로 시작</button>`}${HOME}</div>
      <details${match ? "" : " open"}><summary>소리가 이상할 때</summary>
        <div class="row"><button id="b5" type="button">실전 테스트 (20번)</button><button class="judge-btn" id="jb" type="button">판정: ${judgeName}</button>
        <button id="b3" type="button">내 소리 모두 들려주기</button><button id="b4" type="button">진단 녹음 저장</button>${match ? "" : `<button id="b2" type="button">처음부터 다시 따라하기</button>`}</div>
        <p class="small">소리 몇 번 내 본 뒤 진단 녹음 저장 → 그 파일을 Claude에게 첨부</p></details>`}</div></div>`);
    if (keyboardOnly) { $("b1").onclick = ready; return; }
    card.querySelectorAll(".play").forEach((b) => (b.onclick = () => { const list = voices[b.dataset.k] || []; playVoice(list[Math.floor(Math.random() * list.length)]); }));
    $("b4").onclick = () => { if (!saveDiag()) $("tres").textContent = "마이크를 켠 뒤에 저장할 수 있어요."; };
    $("b3").onclick = () => playAll((k) => { card.querySelectorAll(".test div").forEach((d) => d.classList.toggle("hit", d.id === "t-" + k)); });
    levelBar("lb", "lt");
    const off = on((e) => {
      if (e.type !== "sound") return;
      card.querySelectorAll(".test div").forEach((d) => d.classList.remove("hit"));
      const el = $("t-" + e.label); if (el) el.classList.add("hit"); Front.hit(el ? "shout" : "no", 0.5, 0);
      $("tres").textContent = e.label === "?" ? `모르는 소리예요 (제일 비슷한 건 '${e.guess}')` : `'${e.label}' · 소리 시작 ${Math.round((e.at - e.t) * 1000)}ms 뒤 판별 · 크기 ${Math.round(e.loud * 100)}%`;
    });
    onLeave = off;
    $("b1").onclick = () => (match ? ready() : playMatch()); if ($("same")) $("same").onclick = playSame;
    if ($("b2")) $("b2").onclick = () => { bank.clear(); practice(); };
    $("b5").onclick = drill;
    $("jb").onclick = nextJudge;
  }

  // 실전 테스트: the game asks for a sound, you say it, it counts what it heard (gives real numbers for your mic and room)
  async function drill() {
    const N = 5, order = SOUNDS.flatMap((s) => Array(N).fill(s.key));
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const res = [];
    for (let i = 0; i < order.length; i++) {
      const k = order[i], s = SOUNDS.find((x) => x.key === k);
      show(`<p class="ribbon">실전 테스트 ${i + 1} / ${order.length} · 게임할 때처럼 빠르게</p>${bigWord(bare(k) + (s.long ? "~" : "!"))}<div class="act">${s.rom} = ${s.act}</div>
        <div class="bar"><i id="lb"></i><u id="lt"></u></div><p class="msg" id="msg">&nbsp;</p><div class="row"><button id="stop" type="button">그만</button></div>`, "follow");
      levelBar("lb", "lt");
      let stopped = false; $("stop").onclick = () => { stopped = true; };
      note({ ev: "ask", key: k, t: engine ? +engine.time.toFixed(3) : 0 });
      const e = await new Promise((done) => {
        const t = setTimeout(() => { off(); done(null); }, 3000), off = on((ev) => { if (ev.type === "sound") { clearTimeout(t); off(); done(ev); } });
      });
      const r = { key: k, got: e ? e.label : "-", guess: e ? e.guess : "", ms: e ? Math.round((e.at - e.t) * 1000) : null };
      res.push(r); note({ ev: "result", ...r });
      $("msg").textContent = r.got === k ? `✓ ${r.ms}ms` : r.got === "-" ? "✗ 못 들었어요" : r.got === "?" ? `✗ 모르는 소리 ('${r.guess}'와 제일 비슷)` : `✗ '${r.got}'로 들었어요`;
      Front.hit(r.got === k ? "yes" : "no", 0.6, 0); await new Promise((d) => setTimeout(d, 650));
      if (stopped) break;
    }
    const ok = res.filter((r) => r.got === r.key), ms = ok.map((r) => r.ms).sort((a, b) => a - b);
    const per = SOUNDS.map((s) => { const a = res.filter((r) => r.key === s.key); return `${s.key} ${a.filter((r) => r.got === s.key).length}/${a.length}`; }).join(" · ");
    note({ ev: "drill", right: ok.length, n: res.length });
    show(`<h2>실전 테스트 결과</h2>${bigWord(`${ok.length} / ${res.length}`)}
      <p>${per}</p><p class="small">틀림 ${res.filter((r) => r.got !== r.key && r.got !== "?" && r.got !== "-").length} · 모르는 소리 ${res.filter((r) => r.got === "?").length} · 못 들음 ${res.filter((r) => r.got === "-").length}${ms.length ? ` · 판별 중간값 ${ms[ms.length >> 1]}ms` : ""}</p>
      <p class="small">이 결과 파일을 Claude에게 보내면 어디서 틀렸는지 바로 볼 수 있어요.</p>
      <div class="row"><button class="go" id="b4" type="button">결과 파일 저장</button></div>
      <div class="row"><button class="judge-btn" id="jb" type="button">판정: ${judgeName}</button><button id="b5" type="button">한 번 더</button><button id="b1" type="button">돌아가기</button></div>`);
    $("b4").onclick = () => saveDiag();
    $("b5").onclick = drill; $("b1").onclick = testScreen; $("jb").onclick = nextJudge;
  }
  function save() {
    try {
      const out = {};
      for (const [k, a] of Object.entries(bank.bank)) out[k] = a.filter((x) => !x.learned).map((x) => ({ peak: x.peak, dur: x.dur, maxP: x.maxP, loud: x.loud, t: x.t.map((f) => Array.from(f, (v) => Math.round(v * 1000) / 1000)),
        z: x.z ? Object.fromEntries(Object.entries(x.z).map(([D, v]) => [D, packLetters(v)])) : null, e: x.e ? Object.fromEntries(Object.entries(x.e).map(([D, v]) => [D, Array.from(v, (u) => Math.round(u * 10000) / 10000)])) : null }));
      localStorage.setItem(STORE, JSON.stringify({ bank: out, denoise, words: SOUNDS.map((s) => s.key) }));
    } catch (e) { /* private mode: calibrate each time */ }
  }
  const packLetters = (z) => z.map((r) => btoa(String.fromCharCode(...Array.from(r, (v) => Math.round(v * 127) + 128)))).join(" ");      // numbers from -1 to 1, a byte each
  const unpackLetters = (s) => s.split(" ").map((r) => Float32Array.from(atob(r), (c) => (c.charCodeAt(0) - 128) / 127));
  async function hearSaved() {             // words saved before the letter check listened along: it hears the one take that was kept as sound, so nobody has to say them again
    for (const s of SOUNDS) {
      const list = bank.bank[s.key], v = (voices[s.key] || [])[0]; if (!bank.letters || !list || !v || list.some((x) => x.z && Object.keys(x.z).length)) continue;
      const z = {}, a = Voice.LETTER_PRE - 800;      // it was kept from 0.05 s before the sound on
      try { for (const D of Voice.letterStages()) { const x = new Float32Array(Voice.letterLen(D)); x.set(Phon.to16k(v.data, v.rate).subarray(0, x.length - a), a); z[D] = await hearLetters(x); } list[0].z = z; } catch (e) { note({ ev: "phon-error", msg: String(e && e.message || e).slice(0, 200) }); }
    }
  }
  function saveWords() { try { localStorage.setItem(WORD_STORE, JSON.stringify(SOUNDS.map((s) => s.key))); } catch (e) { /* private mode */ } }
  function load() { try { const d = JSON.parse(localStorage.getItem(STORE)); return d && d.bank ? d : null; } catch (e) { return null; } }
  function restore() {                     // the judge ends up with the game's words only: takes of this visit first, then saved ones
    for (const k of Object.keys(bank.bank)) if (slotOf(k) < 0 || bank.bank[k].length < TAKES) bank.clear(k);
    const d = load(), had = new Set(Object.keys(bank.bank));
    setDenoise(false);
    if (d) for (const [k, a] of Object.entries(d.bank)) if (slotOf(k) >= 0 && !had.has(k)) a.forEach((x) => bank.add(k, x.t.map((f) => Float32Array.from(f)), x.peak, false, x.e ? Object.fromEntries(Object.entries(x.e).map(([D, v]) => [D, Float32Array.from(v)])) : null, x.dur, { maxP: x.maxP, loud: x.loud, z: x.z ? Object.fromEntries(Object.entries(x.z).map(([D, v]) => [D, unpackLetters(v)])) : null }));
    bank.tune();
  }

  // ---------- the stage ----------
  const cv = $("game"), cx = cv.getContext("2d");
  let ME = 0;                              // which blob this microphone steers: with a friend (duo.js) the one who opened the room is 0, the other 1
  const lookNow = () => LOOKS[stage.kind], colorOf = (i) => Art.COLORS[i % Art.COLORS.length];
  const shouts = Shout.createShouts((text) => { cx.font = `100px ${Shout.LOOK.font}`; return cx.measureText(text).width / 100; }), bits = Art.createBits();
  let mode = "title", stage = null, ending = false, flash = {}, view = { s: 1, w: 960, h: 540, dpr: 1 };
  const cam = { x: 0, y: 0 };              // the upper left corner of the screen, in stage units
  function newStage() {
    const level = course[match ? match.stage : 0];
    stage = RULES[level.kind].createStage(level, duo.on ? 2 : 1 + Friends.count, onFx, duo.on ? duo.dice(match) : undefined); stage.me = ME;
    bits.clear(); shouts.clear(); MiniDraw.clear(); cam.x = cam.y = null; ending = false; resize();
  }
  function startStage() {
    hide(); newStage(); if (duo.on) duo.play(stage, match); mode = "play"; $("hud").hidden = false; $("fnote").hidden = true; renderChips(); gear(false);
    cancelAnimationFrame(barTimer);
  }
  function renderChips() {
    $("chips").innerHTML = SOUNDS.map((s) => `<button class="chip" type="button" id="c-${s.id}" data-k="${s.key}" title="내 '${s.key}' 들어보기${s.rom ? ` [${s.rom}]` : ""}">${icon(s.id)}<b>${s.key || "?"}</b><small>${stage.level.does[s.id]}</small></button>`).join("");
    $("stat").innerHTML = `${keyboardOnly ? `<span>${icon("keys")}</span>` : `<span class="meter" title="마이크 소리 크기"><i id="lvl"></i><u id="thr"></u></span>`}${duo.on ? `<span>${duo.face(ME)}<b id="n-star"></b></span><span>${duo.face(1 - ME)}<b id="n-star2"></b></span>` : `<span>${icon("star")}<b id="n-star"></b></span>`}<span>${oops(stage.level)} <b id="n-oops"></b></span><span>${icon("clock")}<b id="n-time"></b></span><span>${free ? stage.level.name : `${match.round + 1}/${match.count}판`}</span>`;
    if (duo.on) duo.faces();
    $("chips").querySelectorAll(".chip").forEach((c) => (c.onclick = () => { playVoice((voices[c.dataset.k] || [])[0]); c.blur(); }));      // blur: the space bar is 점프, not this button again
  }
  function hitChip(k) { const el = $("c-" + k); if (!el) return; el.classList.add("hit"); clearTimeout(flash[k]); flash[k] = setTimeout(() => el.classList.remove("hit"), 260); }

  let hushed = false;                      // many steps at once, to catch up with the friend: without their sounds and flying bits
  function onFx(name, p, d) {              // what happened in the stage -> sounds and flying bits
    if (hushed) return;
    if (lookNow().fx(name, p, d, kit, stage)) return;
    if (name === "huh") sfx.huh();
    else if (name === "star") { bits.add("ring", d.x, d.y, { k: [0.3, 1.25], life: 0.42, va: calm ? 0 : 1.4 }); sfx.star(); }
    else if (name === "fall") { sfx.fall(); shouts.say(p.i, "풉", { hollow: true, sub: "떨어졌다", at: { x: p.x, y: p.y } }); }
    else if (name === "goal") sfx.win();
  }
  // a sound of player i (sync.js): what is seen of it, and what it does to the blob. With a friend the player's own word is on the screen at once, and does its work as soon as the host has given it a place in the game
  function echo(i, [kind, a, b, word]) {
    if (kind === "say") shouts.say(i, a === "?" ? "?" : bare(word), a === "?" ? { loud: b, hollow: true, sub: word ? `'${word}'?` : "" } : { loud: b, held: ACTIONS.some((x) => x.id === a && x.long) });
    else if (kind === "hold") shouts.hold(i, a); else if (kind === "off") shouts.end(i);
  }
  function sound(i, e) { echo(i, e); if (duo.on) duo.sound(e); else Sync.apply(stage, i, e); }
  const shout = (i, id, loud, word) => sound(i, ["say", id, loud, word]), hold = (i, loud) => sound(i, ["hold", loud]), hush = (i) => sound(i, ["off"]);
  function act(e) {                        // a sound this microphone heard -> a command for this player's blob
    if (e.label === "?") return shout(ME, "?", e.loud, e.guess || "");
    const id = actionOf(e.label); if (!id) return;
    hitChip(id); shout(ME, id, e.loud, SOUNDS.find((s) => s.id === id).key);
  }
  // what the stage asks for right now, as this player's words: the voice engine favours a word that fits (voice.js, leans). Only in a stage; the tests and cards judge every word alike
  bank.playing = () => mode === "play" && !keyboardOnly;      // the voice engine learns from what is shouted in a stage, never from the cards or a voice played back
  bank.fits = () => { const f = mode === "play" && stage.fits ? stage.fits(ME) : null; return f && Object.fromEntries(SOUNDS.map((s) => [s.key, f[s.id]])); };
  on((e) => {
    if (mode !== "play" || keyboardOnly) return;
    if (e.type === "onset") sound(ME, ["on"]);
    else if (e.type === "sound") act(e);
    else if (e.type === "hold") hold(ME, e.loud);
    else if (e.type === "end") hush(ME);
  });

  // keyboard stands in for the microphone
  const keys = {};
  addEventListener("keydown", (ev) => {
    if (mode !== "play" || ev.repeat) return;
    const k = ev.key, loud = ev.shiftKey ? 1 : 0.45;
    if (k === "ArrowRight" || k === "ArrowLeft") { keys[k] = 1; act({ label: k === "ArrowRight" ? "right" : "left", loud }); }
    else if (k === " " || k === "ArrowUp") { ev.preventDefault(); act({ label: "jump", loud }); }
    else if (k === "x" || k === "X") act({ label: "action", loud });
  });
  addEventListener("keyup", (ev) => {
    if (keys[ev.key]) { keys[ev.key] = 0; if (!keys.ArrowRight && !keys.ArrowLeft) hush(ME); }
  });

  function step(dt) {
    if (duo.on) duo.advance(dt); else { Friends.step(stage, ME, dt, { shout, hold, hush }); stage.step(dt); }
    lookNow().trail(stage, dt, kit); bits.step(dt);
    if (!ending && (duo.on ? duo.over(stage) : stage.players.slice(0, match.players).every((p) => p.goalT))) {           // everybody is there: let the last hop be seen, then the points
      ending = true; const mine = stage;
      setTimeout(() => { if (stage === mine && mode === "play") stageEnd(); }, stage.outro * 1000);
    }
  }
  // ---------- 점수 ----------
  const signed = (n) => (n < 0 ? "−" + -n : "+" + n);
  const FROM = { friend: "친구가 지은 말", list: "목록에서 나온 말", same: "그대로 둔 말" };
  function stageEnd() {                    // more stages with the same words, or the points of the round
    mode = "clear"; sfx.reveal();
    match.finish((duo.on ? duo.results : stage.results()).slice(0, match.players).map((r) => ({ ...r, game: stage.level.name })));
    if (free) freeEnd(); else if (match.stage) testScreen(); else roundEnd();
  }
  const oops = (level) => level.oops || "추락";       // what goes wrong in this game
  const starRow = (n, of) => `<div class="stars" aria-hidden="true">${icon("star").repeat(n)}${icon("star0").repeat(Math.max(0, of - n))}</div>`;
  const sheetLine = (level, me) => `<dt><canvas width="216" height="162" aria-hidden="true"></canvas><div>${level.name}${starRow(me.stars, level.stars.length)}<small>별 ${me.stars}/${level.stars.length}개 ${signed(me.points.star)} · ${me.sec.toFixed(1)}초 ${signed(me.points.fast)} · ${oops(level)} ${me.falls}번 ${me.points.fall ? signed(me.points.fall) : "0"}</small></div></dt><dd>${me.points.total}</dd>`;
  function roundEnd() {
    if (duo.on) return duo.roundEnd(match, course);
    const r = match.rounds[match.rounds.length - 1], mine = r.stages.map((s) => s[ME]), n = match.rounds.length, sum = (k) => mine.reduce((s, x) => s + x[k], 0);
    show(`<p class="ribbon">${n}번째 판 끝 · 모두 ${match.count}판</p>${bigWord(match.points(r, ME) + "점", "big")}
      <dl class="sheet">${mine.map((me, i) => sheetLine(course[i], me)).join("")}</dl>
      ${r.from === "same" ? "" : `<p>이번에 바뀐 말: ${ACTIONS[r.slot].act} <b>'${r.word}'</b> · ${FROM[r.from]}</p>`}
      ${keyboardOnly ? "" : `<p class="small">${sum("heard")}번 외쳤고, 그중 ${sum("unknown")}번은 게임이 못 알아들었어요.</p>`}
      ${n > 1 ? `<p class="small">지금까지 ${match.total(ME)}점</p>` : ""}
      <div class="row"><button class="go" id="b1" type="button">${match.over ? "최종 점수 보기" : "다음 판"}</button>${HOME}</div>`, sum("stars") ? "cheer" : "sad");
    pictures(".sheet canvas", course); pop("big");
    $("b1").onclick = () => (match.over ? matchEnd() : playRound());
  }
  const ENDS = ["star", "tub"]; let ended = 0;                        // the big pictures behind the last points, one game after the other
  function matchEnd() {
    if (duo.on) return duo.matchEnd(match, ENDS[ended++ % ENDS.length]);
    show(`<p class="ribbon">게임 끝!</p>${bigWord(match.total(ME) + "점", "big")}
      <dl class="sheet">${match.rounds.map((r, i) => `<dt>${i + 1}판 · ${asIs ? r.stages.map((s) => s[ME].game).join(", ") : `${ACTIONS[r.slot].act} '${r.word}' <small>${FROM[r.from]}</small>`}</dt><dd>${match.points(r, ME)}</dd>`).join("")}</dl>
      <div class="row"><button class="go" id="b1" type="button">${icon("again")}한 게임 더</button>${HOME}</div>`, "cheer", ENDS[ended++ % ENDS.length]);
    sfx.win(); pop("big");
    $("b1").onclick = () => newMatch(asIs);
  }
  const gear = (on) => { $("gear-box").hidden = !on; $("gear").setAttribute("aria-expanded", on); };
  $("recal").innerHTML = icon("home"); $("restart").innerHTML = icon("again"); $("gear").innerHTML = icon("gear");
  document.querySelectorAll(".tools button").forEach((b) => b.addEventListener("click", () => b.blur()));      // the space bar is 점프, not this button again
  $("gear").onclick = () => gear($("gear-box").hidden); $("tune-open").addEventListener("click", () => gear(false));
  $("fvoice").onclick = () => duo.flip();
  $("restart").onclick = () => { if (mode === "play") startStage(); };
  // how readily a sound counts: 엄격 = fewer accidental commands from talking/coughing, 너그럽게 = fewer "?"
  const JUDGE = { "엄격": [3.0, 0.8], "보통": [3.5, 0.87], "너그럽게": [5.0, 0.95] }, JUDGE_KEY = "uaak-judge";
  // follow-along judge: [accept, decide early, "?" instead of silence, a sound right after another]
  const FOLLOW_JUDGE = { "엄격": [0.5, 0.8, 0.3, 0.6], "보통": [0.3, 0.7, 0.15, 0.45], "너그럽게": [0.2, 0.6, 0.08, 0.3] };
  function setJudge(name) {
    if (!JUDGE[name]) name = "보통";
    [Voice.P.aWide, Voice.P.rWide] = JUDGE[name];
    [Voice.P.fOk, Voice.P.fSure, Voice.P.fHint, Voice.P.fOkCut] = FOLLOW_JUDGE[name];
    try { localStorage.setItem(JUDGE_KEY, name); } catch (e) {}
    document.querySelectorAll(".judge-btn, #judge").forEach((b) => { b.textContent = "판정: " + name; });
    note({ ev: "judge", name });
    return name;
  }
  let judgeName = setJudge((() => { try { return localStorage.getItem(JUDGE_KEY); } catch (e) { return null; } })() || "보통");
  const nextJudge = () => { const ks = Object.keys(JUDGE); judgeName = setJudge(ks[(ks.indexOf(judgeName) + 1) % ks.length]); };
  $("judge").onclick = nextJudge;
  $("diag").onclick = () => saveDiag();
  $("recal").onclick = () => title();   // words are changed and the follow-along redone from there

  // ---------- drawing ----------
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    const f = lookNow().frame, s = Math.min(cv.height / f.h, cv.width / f.w);
    view = { s, w: cv.width / s, h: cv.height / s, dpr };
  }
  addEventListener("resize", resize);
  // the words of a sign with this player's own words in it
  const say = (raw) => raw.replace(/\{(\w+)\}/g, (_, id) => { const s = SOUNDS.find((y) => y.id === id); return s && s.key ? bare(s.key) : s ? s.act : id; });
  function stepShouts(dt) {
    if (mode !== "play") shouts.hush();
    if (!shouts.list.length) return;
    const top = $("hud").getBoundingClientRect().bottom * view.dpr / view.s + cam.y;
    shouts.step(dt, stage.players, { x0: cam.x + 8, x1: cam.x + view.w - 8, y0: top + 6, y1: cam.y + view.h - 6 }, lookNow().walls(stage));
  }
  function rr(x, y, w, h, r) { cx.beginPath(); cx.roundRect ? cx.roundRect(x, y, w, h, r) : cx.rect(x, y, w, h); }
  // one look per kind of stage: how much of it fits the screen (frame), where the camera goes, what is drawn under and over the shouted words,
  // what a shouted word keeps off (walls), and its own sounds and flying bits (fx answers false for what is the same everywhere)
  const kit = { rr, blob: (p, t) => Art.blob(cx, p, t, calm), star: (x, y) => Art.star(cx, x, y), say, sfx, puff: bits.puff, wave: bits.wave, calm };
  const LOOKS = { run: RunDraw, ride: RideDraw, mini: MiniDraw };
  // a small picture of a game a few seconds in, for 골라 하기: drawn with the big pen, then copied
  function picture(level, to) {
    const was = { stage, view, x: cam.x, y: cam.y }, look = LOOKS[level.kind]; stage = RULES[level.kind].createStage(level, 1);
    if (stage.pilot) { stage.command(0, "action", 0.6); const quiet = { shout: (i, id, loud) => stage.command(i, id, loud), hold: stage.hold, hush: stage.release }, play = Mini.createRider(stage, 0, quiet); for (let k = 0; k < (level.scene || 6) * 30 && !stage.done; k++) { stage.step(1 / 30); play(1 / 30); } }
    else if (look.scene) { const d = look.scene; Object.assign(stage.car, { d, x: stage.road.mid(d) }); stage.command(0, "right", 0.6); stage.step(1 / 30); }
    else { stage.command(0, "right", 0.6); for (let k = 0; k < 45; k++) stage.step(1 / 30); }
    const w = cv.width, h = Math.min(cv.height, w * 0.75), f = look.frame, s = Math.min(h / Math.min(f.h, 540), w / f.w); view = { s, w: w / s, h: h / s, dpr: 1 }; cam.x = cam.y = null;
    Art.size(s); look.camera(stage, view, cam, 0); cx.setTransform(s, 0, 0, s, -cam.x * s, -cam.y * s); look.under(cx, stage, view, cam, kit, 1); look.over(cx, stage, view, cam, kit, 1);
    const pen = to.getContext("2d"), k = Math.max(to.width / w, to.height / h); pen.imageSmoothingQuality = "high"; pen.drawImage(cv, 0, 0, w, h, (to.width - w * k) / 2, (to.height - h * k) / 2, w * k, h * k);
    ({ stage, view } = was); cam.x = was.x; cam.y = was.y;
  }
  const tell = (id, v) => { const e = $(id); if (e && e.textContent !== String(v)) e.textContent = v; };
  let last = performance.now();
  function loop(now) {
    const dt = Math.max(0, Math.min(0.033, (now - last) / 1000)); last = now;       // never back in time: the first picture can carry an earlier time than `last`
    if (Front.scene_on) return requestAnimationFrame(loop);              // the big picture is in front of everything
    if (mode === "play") step(dt);
    const lead = stage.players[ME], look = lookNow(), t = now / 1000; look.camera(stage, view, cam, dt);
    cx.setTransform(view.s, 0, 0, view.s, -cam.x * view.s, -cam.y * view.s);
    stepShouts(dt); Art.size(view.s);
    look.under(cx, stage, view, cam, kit, t); Shout.draw(cx, shouts.list, colorOf, t, calm);     // behind everything the game is played with: a word never hides a blob, a star or an edge
    look.over(cx, stage, view, cam, kit, t); if (Art.loaded) bits.draw(cx);
    if (!overlay.hidden) {                  // behind a card the stage steps back, and the four friends come to look
      const f = parseFloat(getComputedStyle(card).fontSize), u = f * 0.074; cx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); cx.fillStyle = "rgba(20,24,46,.42)"; cx.fillRect(0, 0, innerWidth, innerHeight); Art.size(u * view.dpr); Front.draw(cx, card.getBoundingClientRect(), u, dt);
    }
    if (mode === "play") {
      if ($("lvl")) { $("lvl").style.width = pct(lastDb) + "%"; $("thr").style.left = pct(onLevel()) + "%"; }
      tell("n-star", lead.stars); if (duo.on) tell("n-star2", stage.players[1 - ME].stars); tell("n-oops", lead.falls); tell("n-time", stage.level.limit ? Math.ceil(stage.level.limit - stage.t) + "초 남음" : stage.t.toFixed(1) + "초");
    }
    requestAnimationFrame(loop);
  }
  const duo = Duo.create({ $, GAMES, RULES, SOUNDS, show, ask, bigWord, HOME, sfx, note, pictures, pop, echo, play, stop, home, begin: (next) => begin(next, false), newMatch, playRound, matchEnd, same: (n) => n === flow, prep: () => prepText,
    keysOnly() { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); keyboardOnly = true; }, keyboard: () => keyboardOnly, voice: () => (keyboardOnly || !window.__keepMic ? null : window.__keepMic[0]), hush: (yes) => { hushed = yes; } });
  newStage();
  requestAnimationFrame(loop);
  addEventListener("error", (e) => note({ ev: "js-error", msg: String(e.message).slice(0, 200), at: String(e.filename || "").split("/").pop() + ":" + e.lineno }));
  addEventListener("unhandledrejection", (e) => note({ ev: "js-error", msg: String(e.reason && (e.reason.stack || e.reason.message) || e.reason).slice(0, 300) }));
  { const room = new URLSearchParams(location.search).get("room"); if (Net.isRoom(room)) duo.door(room); else title(); }
  ort.env.wasm.wasmPaths = new URL("lib/", location.href).href; ort.env.wasm.numThreads = 1;
  preloadAll();
  window.__uaak = { get log() { return diag.log; }, voices, playVoice, bank, get engine() { return engine; }, get P() { return stage.players[ME]; }, get stage() { return stage; }, shouts, shout, hold, hush, duo, get match() { return match; }, get mode() { return mode; }, on, SOUNDS };
})();
