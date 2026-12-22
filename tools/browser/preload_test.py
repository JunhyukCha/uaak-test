import os
import time, sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--use-file-for-fake-audio-capture=" + os.environ.get("FAKE_MIC", "/tmp/fake_mic.wav")])
    pg = b.new_context(viewport={"width": 390, "height": 844}, permissions=["microphone"]).new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    t0 = time.time(); pg.goto(sys.argv[1]); pg.wait_for_selector("#prep"); seen = []
    while time.time() - t0 < 120:
        s = pg.inner_text("#prep")
        if not seen or seen[-1] != s: seen.append(s); print(f"{time.time()-t0:5.1f}s {s}")
        if "완료" in s or "못" in s: break
        time.sleep(0.3)
    pg.click("#roll"); pg.fill("#w0", "벧"); pg.fill("#w1", "우~"); pg.fill("#w2", "이~"); pg.fill("#w3", "팍")
    t1 = time.time(); pg.click("#b9"); pg.wait_for_function("() => document.getElementById('card').innerText.includes('조용히')", timeout=30000)
    print(f"시작 버튼 → 따라하기 화면까지 {time.time()-t1:.1f}s"); print("errors", errs); b.close()
