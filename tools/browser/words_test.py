import os
# custom words end to end: type 4 words, follow-along with a fake mic, play
import time, sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1]; W = sys.argv[2].split(",")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
        "--use-file-for-fake-audio-capture=" + os.environ.get("FAKE_MIC", "/tmp/fake_mic.wav"), "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, permissions=["microphone"]); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.goto(URL); pg.wait_for_selector("#w0")
    pg.fill("#w0", ""); pg.click("#b2"); print("empty start ->", pg.inner_text("#werr"))
    pg.fill("#w0", W[0]); pg.fill("#w1", W[0]); pg.fill("#w2", W[2]); pg.fill("#w3", W[3]); pg.click("#b2"); print("duplicate ->", pg.inner_text("#werr"))
    pg.fill("#w1", W[1]); print("ipa:", [pg.inner_text(f"#wi{i}") for i in range(4)])
    pg.screenshot(path="/tmp/words_title.png")
    t0 = time.time(); pg.click("#b2"); seen = set()
    while time.time() - t0 < 200:
        txt = pg.evaluate("() => document.getElementById('card').innerText"); head = txt.split("\n")[0][:50]
        if head not in seen: seen.add(head); print(f"{time.time()-t0:5.1f}s", txt.replace("\n", " | ")[:120])
        if "너무 비슷해요" in txt: pg.click("#b1")
        if "소리 테스트" in txt: break
        time.sleep(0.5)
    pg.screenshot(path="/tmp/words_teach.png")
    print("takes:", pg.evaluate("() => Object.fromEntries(Object.entries(window.__uaak.bank.bank).map(([k, v]) => [k, v.length]))"))
    pg.click("#b1"); pg.wait_for_function("() => window.__uaak.mode === 'play'", timeout=10000); time.sleep(20)
    print("chips:", pg.inner_text("#chips").replace("\n", " ")); pg.screenshot(path="/tmp/words_play.png")
    pg.click("#recal"); pg.wait_for_selector("#w0"); print("back to title, words kept:", [pg.input_value(f"#w{i}") for i in range(4)], "| button:", pg.inner_text("#b2"))
    print("errors", errs[:5]); b.close()
