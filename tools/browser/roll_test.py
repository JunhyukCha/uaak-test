from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pg = b.new_context(viewport={"width": 390, "height": 844}).new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.goto(sys.argv[1]); pg.wait_for_selector("#w0")
    show = lambda: [pg.input_value(f"#w{i}") + pg.inner_text(f"#wi{i}") for i in range(4)]
    print("처음:", show(), "|", pg.inner_text("#b2"))
    for k in range(5): pg.click("#roll"); print("다시 뽑기:", show())
    pg.screenshot(path="/tmp/roll.png"); print("errors", errs); b.close()
