import os
import time, sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
        "--use-file-for-fake-audio-capture=" + os.environ.get("FAKE_MIC", "/tmp/fake_mic.wav"), "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, permissions=["microphone"]); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.goto(URL); pg.wait_for_selector("#more")
    for rnd in (1, 2, 3):
        pg.click("#more"); pg.click("#b8"); pg.wait_for_selector("#pt", timeout=120000); pg.fill("#pt", "팍")
        time.sleep(12); log = pg.inner_text("#plog").split("\n"); msg = pg.inner_text("#msg")
        print(f"round {rnd}: {len(log)} results, msg={msg!r}"); print("  ", "\n   ".join(l[:110] for l in log[:4]))
        if rnd == 2: pg.click("#dg")
        pg.click("#back"); pg.wait_for_selector("#more"); time.sleep(1)
    print("errors", errs[:5]); b.close()
