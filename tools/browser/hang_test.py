import os
# custom words, follow-along with a fake mic, then refresh and redo; flags any "확인 중…" that lasts over 3 s
import time, sys, json
from playwright.sync_api import sync_playwright
URL = sys.argv[1]; W = sys.argv[2].split(","); RUN = float(sys.argv[3]) if len(sys.argv) > 3 else 70
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
        "--use-file-for-fake-audio-capture=" + os.environ.get("FAKE_MIC", "/tmp/fake_mic.wav"), "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, permissions=["microphone"]); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append("pageerror " + str(e)[:300]))
    pg.on("console", lambda m: m.type == "error" and errs.append("console " + m.text[:300]))
    def session(tag, quick):
        pg.wait_for_selector("#w0", state="attached")
        if not quick:
            for i in range(4): pg.fill(f"#w{i}", W[i])
            while "완료" not in pg.inner_text("#prep"): time.sleep(0.2)
        again = pg.evaluate("() => !document.getElementById('b7').hidden")      # sounds of an earlier visit are kept: 따라하기 다시, behind 더 보기
        if again: pg.click("#more")
        pg.click("#b7" if again else "#b9")
        t0 = time.time(); since = None; worst = 0; lastTxt = ""
        while time.time() - t0 < RUN:
            m = pg.evaluate("() => (document.getElementById('msg')||{}).textContent || ''")
            if m == "확인 중…":
                since = since or time.time(); worst = max(worst, time.time() - since)
            else: since = None
            txt = pg.evaluate("() => document.getElementById('card').innerText.split('\\n').slice(0,2).join(' ')")
            if "너무 비슷해요" in pg.inner_text("#card") and pg.locator("#b1").count(): pg.click("#b1")
            if "소리 테스트" in txt: break
            time.sleep(0.1)
        log = pg.evaluate("() => window.__uaak.log")
        takes = [e for e in log if e.get("ev") == "take"]
        print(f"[{tag}] takes {len(takes)}, longest '확인 중…' {worst:.1f}s, phon-failed {sum(1 for e in log if e.get('ev')=='phon-failed')}, last screen: {txt[:60]}")
        print("   take results:", [(e['key'], e.get('phon'), e.get('phonHeard'), (e.get('err') or 'ok')[:12]) for e in takes[-6:]])
    pg.goto(URL); session("first visit", False)
    pg.reload(); session("after refresh (clicked right away)", True)
    pg.reload(); session("after 2nd refresh (clicked right away)", True)
    print("errors", errs[:8]); b.close()
