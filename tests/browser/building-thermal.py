"""Chromium acceptance journeys. Run from the repository root."""
import os
import threading
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


class QuietFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def site():
    configured = os.environ.get("FORMULA_FOUNDRY_BASE_URL")
    if configured:
        yield configured.rstrip("/")
        return
    with ThreadingHTTPServer(("127.0.0.1", 0), QuietFiles) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()


def main():
    os.chdir(Path(__file__).resolve().parents[2])
    with site() as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"),
                                     args=["--no-sandbox", "--disable-dev-shm-usage"])
        page = browser.new_page(viewport={"width": 1440, "height": 930})
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.goto(origin + "/workflows/building-thermal.html")
        page.locator('#canvas [data-object="roof"]').click()
        expect(page.locator("#inspectorHeading")).to_have_text("Roof / ceiling")
        page.locator('#objects [data-object="south"]').click()
        page.screenshot(path="/tmp/ff-thermal-first.png")
        page.locator("#duplicate").click()
        layer = page.locator('[data-scope="layer"][data-key="thickness"]')
        layer.fill("200")
        layer.press("Tab")
        expect(page.locator("#addReport")).to_be_disabled()
        page.locator("#solve").click()
        expect(page.locator("#resultBody")).to_contain_text("3008.531609")
        page.locator("#runStudy").click()
        expect(page.locator("#studyOutput svg")).to_be_visible()
        page.locator("#save").click()
        page.reload()
        expect(page.locator("#resultBody")).to_contain_text("3008.531609")
        page.locator("#addReport").click()
        expect(page.locator("#reportStatus")).to_contain_text("added")
        assert not errors, errors
        print("Chromium", browser.version, "schematic selection passed")
        browser.close()


if __name__ == "__main__":
    main()
