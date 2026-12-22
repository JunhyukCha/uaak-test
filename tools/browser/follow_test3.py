import os
import time, sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
        "--use-file-for-fake-audio-capture=" + os.environ.get("FAKE_MIC", "/tmp/fake_mic.wav"), "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 1280, "height": 720}, permissions=["microphone"]); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300])); pg.on("console", lambda m: errs.append("console:" + m.text[:200]) if m.type == "error" else None)
    pg.goto(URL); pg.wait_for_selector("#b2")
    print("title:", pg.evaluate("() => document.getElementById('card').innerText").replace("\n", " | ")[:400])
    t0 = time.time(); pg.click("#b2"); seen = set()
    while time.time() - t0 < 200:
        txt = pg.evaluate("() => document.getElementById('card').innerText")
        head = txt.split("\n")[0][:60]
        if head not in seen: seen.add(head); print(f"{time.time()-t0:5.1f}s card:", txt.replace("\n", " | ")[:140])
        if "너무 비슷해요" in txt: pg.click("#b1")
        if "소리 테스트" in txt: break
        m = pg.evaluate("() => (document.getElementById(\"msg\")||{}).textContent || \"\"")
        if m and m not in seen: seen.add(m); print(f"   msg: {m}")
        time.sleep(0.5)
    pg.screenshot(path="/tmp/follow_test_screen.png")
    print("takes:", [ (e.get("key"), e.get("phon"), e.get("phonHeard"), e.get("err")[:20] if e.get("err") else "") for e in pg.evaluate("() => window.__uaak.log.filter((e) => e.ev === \"take\")")]); print("follow-along done in", round(time.time() - t0, 1), "s; takes:", pg.evaluate("() => Object.fromEntries(Object.entries(window.__uaak.bank.bank).map(([k, v]) => [k, v.length]))"),
          "model loaded:", pg.evaluate("() => !!window.__uaak.bank.model"))
    pg.click("#b1"); pg.wait_for_function("() => window.__uaak.mode === 'play'", timeout=10000)
    pg.evaluate("() => { window.__ev = []; window.__uaak.on((e) => { if (e.type === 'sound') window.__ev.push([+(e.t).toFixed(2), e.label, e.guess, Math.round((e.at - e.t) * 1000)]); }); }")
    time.sleep(40)
    ev = pg.evaluate("() => window.__ev"); print("sounds heard in play:", len(ev)); print(" ".join(f"{l}@{t}({ms}ms)" for t, l, g, ms in ev))
    print("hud:", pg.inner_text("#chips").replace("\n", " "), "|", pg.inner_text("#judge"), "|", pg.inner_text("#recal"), "| P:", pg.evaluate("() => [Voice.P.fOk, Voice.P.fSure, Voice.P.fHint, Voice.P.fOkCut]"))
    pg.screenshot(path="/tmp/follow_play.png")
    print("errors", errs[:5]); b.close()
