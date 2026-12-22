import os
import time, sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
        "--use-file-for-fake-audio-capture=" + os.environ.get("FAKE_MIC", "/tmp/fake_mic.wav"), "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, permissions=["microphone"]); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.goto(URL); pg.wait_for_selector("#w0", state="attached")
    for i, w in enumerate(["벧", "우~", "이~", "팍"]): pg.fill(f"#w{i}", w)
    while "완료" not in pg.inner_text("#prep"): time.sleep(0.2)
    # break the phone model's next runs on purpose (the first 3 runs of the 2nd word fail)
    pg.evaluate("""() => { const run = ort.InferenceSession.prototype.run; window.__breakAt = null; window.__phonRuns = 0;
      ort.InferenceSession.prototype.run = function (feeds, ...a) { if (feeds && feeds.x_lens) { window.__phonRuns++; if (window.__breakAt && window.__breakAt-- > 0) return Promise.reject(new Error('test failure')); } return run.call(this, feeds, ...a); }; }""")
    pg.click("#b2"); t0 = time.time(); msgs = []; worst = 0; since = None; broke = False
    while time.time() - t0 < 150:
        m = pg.evaluate("() => (document.getElementById('msg')||{}).textContent || ''")
        head = pg.evaluate("() => document.getElementById('card').innerText.split('\\n')[0]")
        if m == "확인 중…": since = since or time.time(); worst = max(worst, time.time() - since)
        else: since = None
        if m and (not msgs or msgs[-1][1] != m): msgs.append((head[:6], m))
        if not broke and head.startswith("2 / 4"): pg.evaluate("() => { window.__breakAt = 3; }"); broke = True
        if "너무 비슷해요" in pg.inner_text("#card") and pg.locator("#b1").count(): pg.click("#b1")
        if "소리 테스트" in head: break
        time.sleep(0.05)
    for h, m in msgs[:40]: print(h, "|", m)
    log = pg.evaluate("() => window.__uaak.log")
    print("longest '확인 중…':", round(worst, 2), "s | phon-error:", sum(1 for e in log if e.get("ev") == "phon-error"), "| js-error:", [e["msg"][:80] for e in log if e.get("ev") == "js-error"][:3])
    print("takes with failed check kept:", [(e["key"], e.get("err")) for e in log if e.get("ev") == "take" and e.get("phonFailed")])
    pg.screenshot(path="/tmp/heard_teach.png"); print("reached:", head, "| errors", errs[:3]); b.close()
