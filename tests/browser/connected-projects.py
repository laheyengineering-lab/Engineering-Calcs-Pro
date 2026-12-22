"""Run against a local static server with Playwright, Chromium and pdftotext."""
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

base = os.getenv("FORMULA_FOUNDRY_BASE_URL", "http://127.0.0.1:8078").rstrip("/")
with sync_playwright() as pw, tempfile.TemporaryDirectory() as folder:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "/index.html")
    page.get_by_role("link", name="Connected Engineering Projects").first.click()
    page.fill("[name=title]", "<b>Prototype</b>")
    page.click("#metadata button")
    for kind, expected in [("shaft", "1000 million rev"), ("fluid", "200 W")]:
        page.click("#" + kind + " .example")
        page.click("#" + kind + " form button")
        assert expected in page.inner_text("#proposal")
        assert not page.locator("#proposal b").count()
        page.click("[value=confirm]")
        page.click("#" + kind + " article button")
        assert "snapshot saved" in page.inner_text("#status")

    report = 'localStorage.getItem("formulaFoundry.projectReport")'
    before = page.evaluate(report)
    assert len(json.loads(before)["entries"]) == 2
    page.locator("#shaft input").first.fill("4000")
    page.click("#shaft .example")
    assert "Stale" in page.inner_text("#shaft article")
    page.click("#shaft form button")
    page.click("[value=cancel]")
    assert "1000 million" in page.inner_text("#shaft article")
    page.set_viewport_size({"width": 375, "height": 812})
    page.click("#shaft form button")
    assert page.eval_on_selector("dialog", "d => d.scrollWidth <= d.clientWidth")
    page.click("[value=confirm]")
    page.wait_for_selector("#shaft article:nth-child(2)")
    assert "125 million" in page.inner_text("#shaft article:first-child")
    page.click("#shaft .delete")
    assert "Source deleted" in page.inner_text("#shaft .history")
    with page.expect_download() as download:
        page.click("#export")
    path = Path(folder) / "project.json"
    download.value.save_as(path)
    page.fill("[name=title]", "Keep this")
    page.click("#metadata button")
    with page.expect_event("dialog") as prompt:
        page.set_input_files("#import", path)
    prompt.value.dismiss()
    page.once("dialog", lambda dialog: dialog.accept())
    assert page.input_value("[name=title]") == "Keep this"
    page.set_input_files("#import", path)
    page.wait_for_function("document.querySelector('[name=title]').value === '<b>Prototype</b>'")
    page.reload()
    assert "Source deleted" in page.inner_text("#shaft .history")
    assert page.evaluate("document.documentElement.scrollWidth") == 375
    assert before == page.evaluate(report)
    page.set_viewport_size({"width": 1280, "height": 960})
    page.goto(base + "/report.html")
    pdf = Path(folder) / "report.pdf"
    page.pdf(path=pdf, format="A4")
    text = subprocess.check_output(["pdftotext", pdf, "-"], text=True)
    for value in ["1000 million rev", "Missing speed", "200 W", "no thrust", "Hydraulic output"]:
        assert value in text, value
    assert "125 million" not in text
    assert not errors, errors
    browser.close()
