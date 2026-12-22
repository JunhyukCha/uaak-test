// 조절판: a slider for every number in config.js. The stage reads those numbers live, so a change is felt in the next step.
// Opens with the 조절판 button over the stage, the ` key (left of 1), or ?tune in the address.
// 저장 keeps the numbers in this browser only and copies them as text; pasted to Claude they become everybody's (config.js).
// 원래대로 goes back to config.js. Taking this file and its two lines out of index.html removes the panel and changes nothing else.
//
// From Claude Code Game Studios 1.3.0, .claude/docs/templates/one-shot-lean/tune.js
// (MIT, Copyright (c) 2026 Donchitos, licenses/claude-code-game-studios-MIT.txt). Changed here: Korean, the game's look, a button,
// works on the site and not only on one's own computer, and one 원래대로 in place of going back to the last save.
(() => {
  "use strict";
  const { CONFIG } = Config, keys = Object.keys(CONFIG), STORE = "uaak-tune-v1";
  const base = Object.fromEntries(keys.map((k) => [k, CONFIG[k].value]));      // config.js as written
  const snap = (k, v) => +Number(v).toFixed((String(CONFIG[k].step).split(".")[1] || "").length);
  const moved = () => keys.filter((k) => CONFIG[k].value !== base[k]);

  // A saved number stands only while config.js still holds the number it replaced: once it is written into config.js,
  // or config.js changes another way, this browser's copy is dropped.
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { saved = {}; }
  for (const k of keys) { const s = saved[k]; if (s && s.was === base[k] && typeof s.value === "number") CONFIG[k].value = Math.min(CONFIG[k].max, Math.max(CONFIG[k].min, s.value)); }
  function store() {
    try {
      const now = moved();
      if (now.length) localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(now.map((k) => [k, { value: CONFIG[k].value, was: base[k] }]))));
      else localStorage.removeItem(STORE);
      return true;
    } catch (e) { return false; }
  }

  // ---------- the panel ----------
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const button = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.onclick = () => { fn(); if (document.activeElement === b) b.blur(); }; return b; };   // without the blur the space bar would press it again instead of jumping
  const opener = document.getElementById("tune-open"), rows = {};
  let panel = null, out = null, note = null;
  function show(k) {
    const v = CONFIG[k].value;
    rows[k].input.value = v; rows[k].num.textContent = v === base[k] ? String(v) : `${v} (원래 ${base[k]})`; rows[k].num.classList.toggle("on", v !== base[k]);
    opener.textContent = moved().length ? "조절판 ●" : "조절판";
  }
  function save() {
    const kept = store(), lines = moved().map((k) => `${k} ${base[k]} → ${CONFIG[k].value}  (${CONFIG[k].label})`);
    out.hidden = !lines.length;
    if (!lines.length) { note.textContent = "바뀐 숫자가 없어요."; return; }
    out.value = ["우아악벧 조절판"].concat(lines).join("\n"); out.rows = lines.length + 1;
    const said = (ok) => { note.textContent = (kept ? "이 브라우저에 저장했어요. " : "이 브라우저에는 저장하지 못했어요. ") + (ok ? "글자로도 복사했어요. " : "아래 글자를 복사해서 ") + "Claude에게 붙여 넣으면 모두의 기본값으로 바꿔요."; };
    out.focus(); out.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    out.blur();
    const end = (ok) => { out.hidden = ok; said(ok); };            // the text itself is only needed when it could not be copied
    if (ok || !navigator.clipboard) end(ok); else navigator.clipboard.writeText(out.value).then(() => end(true), () => end(false));
  }
  function reset() { for (const k of keys) { CONFIG[k].value = base[k]; show(k); } store(); out.hidden = true; note.textContent = "원래 숫자로 돌아왔어요."; }
  function build() {
    const css = el("style", "", `
#tune{position:fixed;right:12px;top:var(--top,76px);width:300px;max-height:calc(100vh - var(--top,76px) - 14px);overflow-y:auto;z-index:5;background:rgba(255,250,240,.95);border:3px solid var(--ink);border-radius:18px;box-shadow:4px 4px 0 var(--ink);padding:10px 14px 12px;font-size:15px}
#tune[hidden],#tune [hidden]{display:none}
#tune .top,#tune .btns{display:flex;gap:8px;align-items:center;justify-content:space-between}
#tune .top b{font-size:20px;font-weight:400}
#tune button{background:#fff;border:2px solid var(--ink);border-radius:12px;padding:5px 12px 3px;min-height:40px;box-shadow:2px 2px 0 var(--ink)}
#tune .btns{margin-top:10px}#tune .btns button{flex:1}
#tune label{display:block;margin-top:7px}
#tune label span{display:flex;justify-content:space-between;gap:8px;line-height:1.2}
#tune .num{white-space:nowrap}#tune .num.on{color:#c8372b}
#tune input{display:block;width:100%;height:24px;margin:0;accent-color:var(--tomato)}
#tune p{margin:8px 0 0;font-size:14px;line-height:1.35;word-break:keep-all}
#tune textarea{display:block;width:100%;margin-top:6px;border:2px solid var(--ink);border-radius:8px;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;-webkit-user-select:text;user-select:text}
@media (max-width:600px){#tune{left:8px;right:8px;width:auto;max-height:max(150px,calc(72vh - var(--top,76px)))}}`);
    panel = el("div"); panel.id = "tune"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "조절판");
    const top = el("div", "top"); top.append(el("b", "", "조절판"), button("", "닫기", () => toggle(false))); panel.append(top);
    for (const k of keys) {
      const c = CONFIG[k], row = el("label"), head = el("span"), num = el("span", "num"), input = el("input");
      Object.assign(input, { type: "range", min: c.min, max: c.max, step: c.step }); input.dataset.key = k;
      input.oninput = () => { c.value = snap(k, input.value); show(k); };
      input.onpointerup = () => input.blur();                    // the arrow keys go back to the game
      head.append(el("span", "", c.label), num); row.append(head, input); panel.append(row);
      rows[k] = { input, num };
    }
    const btns = el("div", "btns"); btns.append(button("", "저장", save), button("", "원래대로", reset));
    note = el("p", "", "움직이면 바로 바뀌어요. 저장하지 않으면 새로고침할 때 사라져요."); note.setAttribute("aria-live", "polite");
    out = el("textarea"); out.readOnly = true; out.hidden = true; out.setAttribute("aria-label", "바꾼 숫자");
    panel.append(btns, note, out);
    for (const e of ["keydown", "keyup"]) panel.addEventListener(e, (ev) => ev.stopPropagation());   // keys used on a slider stay out of the game
    document.head.append(css); document.body.append(panel);
    keys.forEach(show);
  }
  function toggle(on) { if (!panel) { if (!on) return; build(); } panel.hidden = !on; if (on) place(); }
  const place = () => panel.style.setProperty("--top", Math.max(76, document.getElementById("hud").getBoundingClientRect().bottom + 12) + "px");   // under the buttons, however many lines they take
  addEventListener("resize", () => { if (isOpen()) place(); });
  const isOpen = () => !!panel && !panel.hidden;
  opener.onclick = () => { toggle(!isOpen()); opener.blur(); };
  if (moved().length) opener.textContent = "조절판 ●";
  // Taken before the game and the panel see it. Not while a word is being typed.
  addEventListener("keydown", (ev) => {
    if (ev.code !== "Backquote" || ev.repeat) return;
    const t = ev.target; if (t.matches && t.matches("input:not([type=range]),textarea") && !(panel && panel.contains(t))) return;
    ev.preventDefault(); ev.stopPropagation(); toggle(!isOpen());
  }, true);
  if (new URLSearchParams(location.search).has("tune")) toggle(true);
})();
