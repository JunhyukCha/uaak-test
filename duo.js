// 친구랑 둘이: two players, each at their own computer. One opens a room and sends the link, the other comes in through it. Every round each writes a word for the other,
// both say their new word 3 times, then they play the same two games together (sync.js) and hear each other all the while (net.js).
// This file: the cards that only two players see, what the two tell each other, and which games they get. The rest of a round is the same as alone and stays in game.js, which hands its tools over in G.
(() => {
  "use strict";
  const { ACTIONS, clean, bare, ipaOf, fit, problem, pickFor, shuffled } = Words, { icon } = Front;
  const RULES_NO = 1;                        // raise it when what the two send each other changes
  const START = ["ride", "rope"];            // the first round. After that every round has one game in which both steer the same thing and one in which each has their own friend to steer
  // in these the screen follows one player, and the other is soon out of sight. All on one screen is a rule of the game (CLAUDE.md), so two do not get them yet
  const APART = ["run", "cave", "cross", "ski", "statues"];
  const WHY = {
    none: "그 방이 없어요. 친구에게 새 링크를 받아 주세요.", full: "방에 이미 두 명이 있어요.", old: "이 브라우저로는 친구와 이을 수 없어요. 크롬에서 열어 주세요.",
    server: "친구를 이어 주는 서버에 닿지 못했어요. 잠시 뒤에 다시 해 주세요.", path: "두 컴퓨터를 잇지 못했어요. 한 사람이 다른 인터넷(집 와이파이나 핸드폰 핫스팟)으로 바꿔서 다시 해 보세요.",
  };
  const DOING = { word: () => "친구가 내 말을 짓고 있어요.", say: (w, n) => `친구가 외치는 중: '${w}' ${n}/3`, load: () => "친구가 발음 확인 파일을 받고 있어요.", try: () => "친구가 말을 연습하고 있어요.", points: () => "친구가 점수를 보고 있어요." };
  const num = (v) => (Number.isFinite(v) ? v : 0), idOf = (l) => l.id || l.kind;

  function create(G) {
    const { $, GAMES, show, ask, bigWord, HOME, sfx } = G;
    let line = null, room = "", me = 0, theirs = [], voiced = false, plan = null, game = 0, on = false;
    let said = new Set(), gifts = new Map(), mine = new Map(), doing = null, away = false, waiting = null, onStatus = null;
    let sync = null, key = "", past = new Set(), early = [], ended = null, still = 0;
    const you = () => 1 - me, face = (i) => `<canvas class="who" width="132" height="132" data-who="${i}" aria-hidden="true"></canvas>`, send = (m) => line && line.send(m);

    // the two friends themselves, wherever face() left a place for one
    const faces = () => Art.ready.then(() => document.querySelectorAll(".who").forEach((c) => { const p = c.getContext("2d"), k = c.width / 86; p.setTransform(k, 0, 0, k, c.width / 2, c.height - 2 * k); p.clearRect(-43, -84, 86, 86); Art.friend(p, +c.dataset.who, "idle", 0, 0); }));

    // two different versions of the game would soon show two different games. The text of the rules tells, without anybody having to count versions
    const version = () => { let h = RULES_NO; const all = [JSON.stringify(GAMES), ...GAMES.map((l) => String(l.make)), ...Object.values(G.RULES).map((r) => String(r.createStage)), JSON.stringify(Config.written), JSON.stringify(Match.POINTS), String(Sync.createHost), String(Sync.createGuest)].join("\n"); for (let i = 0; i < all.length; i++) h = (Math.imul(h, 31) + all.charCodeAt(i)) | 0; return h; };

    // ---------- the door ----------
    const EARS = `<p class="small">${icon("sound")}둘 다 <b>이어폰이나 헤드셋</b>을 껴 주세요. 스피커로 들으면 친구 목소리가 내 캐릭터를 움직여요.</p><p class="small">같은 방에 있는 친구에게는 내 마이크 소리가 바로 들려요. 녹음하거나 저장하지 않아요.</p>`;
    // before the microphone opens: what is going to happen. to: the room of the friend who sent the link, or "" to open one
    function door(to = "", msg = "") {
      G.home(); room = to; const kakao = /kakaotalk/i.test(navigator.userAgent);
      show(`<p class="ribbon">${to ? "친구가 불렀어요!" : "친구랑 둘이"}</p><h2>${to ? "이상한 말을 외쳐서 조종하는 게임이에요" : "링크를 보내면 친구가 들어와요"}</h2><p>서로 이상한 말을 지어 주고, 목소리를 들으며 같이 해요.</p>${EARS}
        ${kakao ? `<p>카카오톡 안에서는 마이크가 안 열릴 수 있어요.</p><div class="row"><button class="alt" id="outside" type="button">다른 브라우저로 열기</button></div>` : ""}<p class="msg" id="msg">${msg}</p>
        <div class="row"><button class="go" id="b1" type="button">${icon("mic")}${to ? "마이크 켜고 들어가기" : "마이크 켜고 방 만들기"}</button><button class="kb" id="b2" type="button">${icon("keys")}키보드로 ${to ? "들어가기" : "방 만들기"}</button></div><div class="row">${HOME}</div><p class="small" id="prep">${G.prep()}</p>`);
      $("b1").onclick = () => G.begin(() => enter(G.voice())); $("b2").onclick = () => { G.keysOnly(); enter(null); };
      if (kakao) $("outside").onclick = () => { location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(location.href); };
    }
    async function enter(voice) {
      const run = G.stop(), to = room; me = to ? 1 : 0; G.play(me);
      show(`<h2>${to ? "친구 방에 들어가는 중…" : "방을 만드는 중…"}</h2><p>잠깐만요.</p><div class="row">${HOME}</div>`, "breath");
      const mine = await Net.connect(to, voice, {
        open: (name) => { room = name; roomCard(); }, message,
        join: () => { if (line) enterTold(); else setTimeout(enterTold, 0); },
        leave: gone, fail: (why) => { if (!G.same(run) && !on) return; G.note({ ev: "net-fail", why }); line = null; on = false; door(to, WHY[why] || WHY.server); },
      });
      if (!G.same(run)) return mine.close();      // gone back to the first screen meanwhile
      line = mine; voiced = !!voice; line.hear(loud);
    }
    const enterTold = () => { if (line) send({ t: "hello", v: version(), w: myWords(), mic: voiced }); };
    const link = () => `${location.origin}${location.pathname}?room=${room}`;
    function roomCard(head = "이 링크를 친구에게 보내세요") {
      G.stop(); on = false;
      show(`<p class="ribbon">친구랑 둘이</p><h2>${head}</h2><div class="row"><input id="url" type="text" readonly value="${link()}" aria-label="친구에게 보낼 링크"></div>
        <div class="row"><button class="go" id="copy" type="button">링크 복사</button>${navigator.share ? '<button class="alt" id="share" type="button">보내기</button>' : ""}</div>
        <p class="msg" id="msg">친구를 기다리는 중…</p><p class="small">친구가 들어올 때까지 이 창을 닫지 마세요.</p><div class="row">${HOME}</div>`);
      const url = $("url"); url.onfocus = () => url.select();
      $("copy").onclick = async () => { let ok = false; try { await navigator.clipboard.writeText(link()); ok = true; } catch (e) { url.focus(); url.select(); try { ok = document.execCommand("copy"); } catch (e2) { ok = false; } } if ($("copy")) $("copy").textContent = ok ? "복사했어요!" : "위 글자를 복사해 주세요"; };
      if ($("share")) $("share").onclick = () => navigator.share({ title: document.title, url: link() }).catch(() => {});
    }

    // ---------- what comes in ----------
    // From another computer: a word goes through clean() before it is shown, everything else has to be a number or one of our own names.
    const wordsOf = (w) => (Array.isArray(w) && w.length === 4 ? w.map(clean) : theirs), whole = (v, top) => Number.isInteger(v) && v >= 0 && v < top;
    function message(m) {
      if (m.t === "hello") {
        if (m.v !== version()) { G.note({ ev: "net-version" }); G.stop(); leave(); show(`<h2>두 사람의 게임이 달라요</h2><p>게임이 방금 바뀌었나 봐요. 둘 다 새로고침한 다음 다시 만나 주세요.</p><div class="row"><button class="go" id="b1" type="button">새로고침</button>${HOME}</div>`, "sad"); $("b1").onclick = () => location.reload(); return; }
        theirs = wordsOf(m.w); on = true; doing = null; away = false; said.clear(); G.note({ ev: "net-join", me, mic: !!m.mic }); lobby(!!m.mic); return;
      }
      if (!on) return;
      if (m.t === "words") { theirs = wordsOf(m.w); if ($("theirs")) $("theirs").textContent = theirs.join("  "); }
      else if (m.t === "start" && me === 1) { const p = m.p; if (p && whole(m.g, 1e6) && Array.isArray(p.order) && p.order.every((s) => whole(s, 4)) && Array.isArray(p.games) && p.games.length === p.order.length && p.games.every((r) => Array.isArray(r) && r.length === 2 && r.every((n) => whole(n, GAMES.length))) && Array.isArray(p.seeds)) begin(m.g, p); }
      else if (m.t === "gift") { gifts.set(String(m.k), clean(m.w)); if (waiting && waiting.key === "gift" + m.k) waiting.done(); }
      else if (m.t === "ready") { said.add(String(m.k)); if (waiting && waiting.key === m.k) waiting.done(); }
      else if (m.t === "do") doing = DOING[m.c] ? [m.c, clean(m.w), num(m.n)] : null;
      else if (m.t === "away") { away = !!m.on; }
      else if (m.t === "in") { if (me === 0 && sync && m.g === key) { const e = Sync.sound(m.e, clean); if (e) sync.sound(1, e); } }
      else if (m.t === "f" || m.t === "end") { if (me === 1) game2(m); }
      if (onStatus) onStatus();
    }
    function game2(m) {
      if (m.g !== key || !sync) { if (!past.has(m.g) && early.length < 5000) early.push(m); return; }
      if (m.t === "f") sync.take({ ...m, e: Array.isArray(m.e) ? m.e.map((x) => Array.isArray(x) && whole(x[0], 2) && [x[0], Sync.sound(x[1], clean)]).filter((x) => x && x[1]) : null });
      else if (Array.isArray(m.r) && m.r.length === 2) ended = { n: num(m.n), r: m.r.map((r) => Object.fromEntries(["stars", "sec", "falls", "heard", "unknown", "fast"].map((k) => [k, num(r && r[k])]))) };
    }
    const status = () => (away ? "친구가 다른 창을 보고 있어요." : doing && DOING[doing[0]] ? DOING[doing[0]](doing[1], doing[2]) : "");
    const tellStatus = () => { const e = $("fdo"); if (e) e.textContent = status() || "\u00a0"; };
    onStatus = tellStatus;
    function gone(why) {
      G.note({ ev: "net-gone", why }); on = false; sync = null; waiting = null; if (me === 1) line = null; G.stop();
      show(`<h2>${why === "bye" ? "친구가 나갔어요" : "친구와 연결이 끊겼어요"}</h2><p>${me ? "같은 링크로 다시 들어갈 수 있어요." : "친구가 같은 링크로 다시 들어올 수 있어요."}</p><div class="row"><button class="go" id="b1" type="button">${me ? "다시 들어가기" : "친구 기다리기"}</button>${HOME}</div>`, "sad");
      $("b1").onclick = () => (me ? enter(G.voice()) : roomCard("같은 링크예요. 친구를 기다려요"));
    }
    function leave() { if (line) line.close(); line = null; on = false; sync = null; waiting = null; key = ""; early = []; plan = null; }
    document.addEventListener("visibilitychange", () => { if (on) send({ t: "away", on: document.hidden }); });

    // ---------- the two are together ----------
    let loud = true;
    const ears = () => { const b = $("fvoice"); if (b) b.textContent = loud ? "친구 목소리: 켜짐" : "친구 목소리: 꺼짐"; document.querySelectorAll(".fvoice").forEach((e) => { e.textContent = b.textContent; }); };
    const flip = () => { loud = !loud; if (line) line.hear(loud); ears(); };
    const myWords = () => G.SOUNDS.map((s) => s.key);
    function lobby(hears) {
      G.stop(); sfx.reveal();
      show(`<p class="ribbon">친구와 이어졌어요!</p><div class="pair"><div>${face(me)}<b>나</b><small>${myWords().join("  ")}</small></div><div>${face(you())}<b>친구</b><small id="theirs">${theirs.join("  ")}</small></div></div>
        <p>${hears && voiced ? "말해 보세요. 서로 들리나요?" : hears ? "친구 목소리가 들리나요?" : "친구는 키보드로 해요."}</p>
        ${me ? '<p class="msg">친구가 시작을 누르면 시작해요.</p>' : `<div class="row"><button class="go" id="b1" type="button">${icon("pencil")}새 말 지어 주며 시작</button><button class="alt" id="b2" type="button">${icon("say")}지금 말 그대로 시작</button></div>`}
        <p class="small">모두 ${Match.ROUNDS}판이고, 판마다 게임이 2개 나와요.</p><div class="row">${hears ? '<button class="fvoice" type="button"></button>' : ""}${HOME}</div>`, "cheer");
      ears(); faces(); card.querySelectorAll(".fvoice").forEach((b) => (b.onclick = flip));
      if (!me) { $("b1").onclick = () => start(false); $("b2").onclick = () => start(true); }
    }
    const card = $("card");
    // the host decides everything about a game before it begins: which action changes when, which games, and one number for the dice of each
    function start(asIs) {
      const fits = GAMES.map((l, n) => ({ l, n })).filter(({ l }) => !APART.includes(idOf(l)) && !START.includes(idOf(l))), decks = [shuffled(fits.filter(({ l }) => l.share)), shuffled(fits.filter(({ l }) => !l.share))];
      const order = Match.plan(ACTIONS.length), games = order.map((_, r) => (r ? decks.map((d) => d.pop().n) : START.map((id) => GAMES.findIndex((l) => idOf(l) === id)))), p = { asIs: !!asIs, order, games, seeds: games.map((g) => g.map(Sync.seed)) };
      send({ t: "start", g: game + 1, p }); begin(game + 1, p);
    }
    function begin(g, p) { game = g; plan = p; said.clear(); gifts.clear(); mine.clear(); early = []; past.clear(); doing = null; G.newMatch(!!p.asIs, p); }

    // both have to be here before it goes on
    function wait(k, here, text) {
      return ask((done) => {
        if (here()) return done();
        show(`<h2>${text}</h2><p class="msg" id="fdo"></p><div class="row">${HOME}</div>`); tellStatus();
        waiting = { key: k, done: () => { waiting = null; done(); } };
      });
    }
    const together = (what) => { const k = `${game}-${what}`; send({ t: "ready", k }); return wait(k, () => said.has(k), "친구를 기다리는 중…"); };
    let last = "";
    const tell = (c, w = "", n = 0) => { const s = c + w + n; if (!on || s === last) return; last = s; send({ t: "do", c, w, n }); };

    // 서로 말 지어 주기: writes one for the friend, and answers with the one the friend wrote
    async function trade(round, count, slot) {
      const s = ACTIONS[slot], k = `${game}-${round}`, head = `<p class="ribbon">${round + 1}번째 판 · 모두 ${count}판</p>`; tell("word");
      const w = await ask((done) => {
        show(`${head}<h2>친구의 '${s.act}' 말을 지어 주세요</h2><p class="small">${s.long ? "길게 끌 수 있는 말이 좋아요" : "짧은 말이 좋아요"}(예: ${s.ex}). 한글 4글자까지 돼요.<br>친구가 쓰는 다른 말: ${theirs.filter((_, i) => i !== slot).join(", ")}</p>
          <div class="row"><input id="nw" type="text" autocomplete="off" maxlength="20" aria-label="친구에게 줄 말"></div><p class="small" id="nwi">&nbsp;</p><p class="msg" id="werr"></p>
          <div class="row"><button class="go" id="use" type="button">이 말 주기</button><button id="any" type="button">${icon("dice")}아무거나 뽑기</button></div><div class="row">${HOME}</div>`);
        const f = $("nw"); f.focus(); const look = () => { const v = fit(f.value, slot); $("nwi").textContent = v ? `[${ipaOf(v)}]` : "\u00a0"; $("werr").textContent = ""; };
        const use = () => { const err = problem(f.value, slot, theirs); if (err) $("werr").textContent = err; else done(fit(f.value, slot)); };
        f.oninput = look; f.onkeydown = (ev) => { if (ev.key === "Enter" && !ev.isComposing) use(); };
        $("use").onclick = use; $("any").onclick = () => { f.value = bare(pickFor(slot, theirs, [f.value])); look(); };
      });
      mine.set(k, w); send({ t: "gift", k, w }); tell("try");
      await wait("gift" + k, () => gifts.has(k), "친구를 기다리는 중…");
      const got = fit(gifts.get(k), slot) || pickFor(slot, myWords());
      await ask((done) => {
        show(`${head}<h2>친구가 지어 준 '${s.act}' 말</h2>${bigWord(bare(got) + (s.long ? "~" : "!"), "big")}<div class="act"><small>[${ipaOf(got)}]</small></div><div class="row"><button class="go" id="b1" type="button">${G.keyboard() ? "좋아요" : "외치러 가기"}</button>${HOME}</div>`);
        G.pop("big"); sfx.reveal(); Front.hit("shout", 0.7); $("b1").onclick = () => done();
      });
      return got;
    }

    // ---------- the points of two ----------
    const lead = (a, b) => (a === b ? 0 : a > b ? 1 : -1);
    const table = (rows) => `<div class="duel"><span></span><b>${face(me)}나</b><b>${face(you())}친구</b>${rows.map(([what, a, b]) => `<div>${what}</div><b${a > b ? ' class="up"' : ""}>${a}</b><b${b > a ? ' class="up"' : ""}>${b}</b>`).join("")}</div>`;
    function roundEnd(match, course) {
      tell("points"); const n = match.rounds.length, r = match.rounds[n - 1], k = `${game}-${n - 1}`, all = [match.total(me), match.total(you())];
      show(`<p class="ribbon">${n}번째 판 끝 · 모두 ${match.count}판</p>${bigWord(`${match.points(r, me)} : ${match.points(r, you())}`, "big")}
        ${table(r.stages.map((s, i) => [`<canvas width="216" height="162" aria-hidden="true"></canvas><span>${course[i].name}<small>별 ${s[me].stars} : ${s[you()].stars} · ${s[me].sec.toFixed(0)}초</small></span>`, s[me].points.total, s[you()].points.total]))}
        ${plan.asIs ? "" : `<p>친구가 지어 준 말 <b>'${r.word}'</b> · 내가 지어 준 말 <b>'${mine.get(k)}'</b></p>`}
        ${n > 1 ? `<p class="small">지금까지 ${all[0]} : ${all[1]}</p>` : ""}<div class="row"><button class="go" id="b1" type="button">${match.over ? "최종 점수 보기" : "다음 판"}</button>${HOME}</div>`, lead(...all) >= 0 ? "cheer" : "sad");
      G.pictures(".duel div canvas", course); faces(); G.pop("big");
      $("b1").onclick = () => (match.over ? G.matchEnd() : together("n" + n).then(G.playRound));
    }
    function matchEnd(match, big) {
      const a = match.total(me), b = match.total(you()), won = lead(a, b);
      show(`<p class="ribbon">게임 끝!</p>${bigWord(won > 0 ? "내가 이겼어요!" : won ? "친구가 이겼어요!" : "비겼어요!", "big")}
        ${table([...match.rounds.map((r, i) => [`${i + 1}판 · ${r.stages.map((s) => s[me].game).join(", ")}`, match.points(r, me), match.points(r, you())]), ["모두", a, b]])}
        <div class="row"><button class="go" id="b1" type="button">${icon("again")}한 게임 더</button>${HOME}</div>`, "cheer", big);
      sfx.win(); faces(); G.pop("big"); $("b1").onclick = () => together("again").then(() => (me ? show("<h2>새 게임을 준비하는 중…</h2>") : start(plan.asIs)));
    }

    // ---------- the stage, on both computers ----------
    const stageKey = (match) => `${game}-${match.round}-${match.stage}`;
    function play(stage, match) {
      past.add(key); key = stageKey(match); ended = null; still = 0; const onSound = (i, e) => { if (i !== me) G.echo(i, e); };
      sync = me ? Sync.createGuest(stage, { onSound, onApart: (n, a, b) => G.note({ ev: "net-apart", game: stage.level.name, step: n, there: JSON.stringify(a), here: JSON.stringify(b) }) }) : Sync.createHost(stage, { onSound, send: (m) => send({ t: "f", g: key, ...m }) });
      const now = early.filter((m) => m.g === key); early = early.filter((m) => m.g !== key); now.forEach(game2);
      G.note({ ev: "net-stage", game: stage.level.name, rtt: Math.round(line.rtt) });
    }
    function advance(dt) { const k = sync.advance(dt, G.hush); still = k ? 0 : still + dt; const e = $("fnote"), t = away ? status() : still > 1 ? "친구 쪽 소식을 기다리는 중…" : ""; if (e.textContent !== t) e.textContent = t; e.hidden = !t; }
    // over on both at the same step, with the points the host counted
    function over(stage) {
      if (!me && !ended && stage.players.every((p) => p.goalT)) { ended = { n: sync.steps, r: stage.results() }; send({ t: "end", g: key, ...ended }); }
      return !!ended && sync.steps >= ended.n;
    }
    return {
      door, leave, flip, ears, trade, together, tell, roundEnd, matchEnd, play, advance, over, face, faces,
      get on() { return on; }, get plan() { return plan; }, get line() { return line; }, get sync() { return sync; }, get results() { return ended.r; },
      games: (round) => plan.games[round].map((n) => GAMES[n]), dice: (match) => Sync.dice(num(plan.seeds[match.round] && plan.seeds[match.round][match.stage])),
      words: () => send({ t: "words", w: myWords() }), sound: (e) => (me ? send({ t: "in", g: key, e }) : sync && sync.sound(0, e)),
    };
  }
  window.Duo = { create, APART };
})();
