"""Serve the repository on localhost:8078. Requires Playwright, Chromium and pdftotext."""
import json
import math
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = os.getenv("FORMULA_FOUNDRY_BASE_URL", "http://127.0.0.1:8078").rstrip("/")


def walkthrough(browser, width, height, folder):
    page = browser.new_page(viewport={"width": width, "height": height})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(5000)
    page.goto(base + "/index.html")
    page.get_by_role("link", name="Simulated assistant").click()
    status = page.locator("#plan-status")
    results = page.locator("#plan-results")
    history = page.locator("#plan-history")
    assert page.evaluate("document.documentElement.scrollWidth") == width

    def answer(selector, prompt, accept=True):
        prompts = []

        def reply(dialog):
            prompts.append(dialog.message)
            dialog.accept() if accept else dialog.dismiss()

        page.once("dialog", reply)
        page.click(selector)
        assert len(prompts) == 1 and prompt in prompts[0], prompts

    def export(selector, name):
        with page.expect_download() as download:
            page.click(selector)
        path = folder / name
        download.value.save_as(path)
        return json.loads(path.read_text())

    page.fill("#plan-pressure", "")
    page.click("#run-plan")
    expect(status).to_contain_text("Missing input — Pressure rise")
    expect(results).to_be_hidden()
    page.fill("#plan-pressure", "100")
    page.select_option("[name=meaning]", "frictionPressure")
    page.click("#run-plan")
    expect(status).to_contain_text("required pressure rise")
    page.select_option("[name=meaning]", "pumpPressure")
    page.fill("#plan-diameter", "1e200")
    answer("#run-plan", "Run Pipe Flow")
    expect(status).to_contain_text("Pump step blocked")
    expect(results).to_be_hidden()
    page.fill("#plan-diameter", "0.1")
    answer("#run-plan", "Run Pipe Flow", False)
    expect(results).to_be_hidden()
    answer("#run-plan", "Run Pipe Flow")
    expect(results).to_contain_text("0.00785398163 m³/s")
    expect(results).to_contain_text("785.398163 W")
    answer("#adopt-plan", "Adopt both steps", False)
    expect(history).to_contain_text("No adopted plans")
    assert "assistant" not in export("#export", "empty.json")

    # Recover after edits and a same-dimensional but physically invalid reference.
    page.fill("#plan-diameter", "100")
    expect(results).to_be_hidden()
    page.select_option("[name=diameterUnit]", "mm")
    page.fill("#plan-pressure", "1")
    page.select_option("[name=pressureUnit]", "bar")
    plan = export("#export-plan", "plan.json")
    page.click("#example-plan")
    plan["steps"][1]["inputs"]["efficiency"] = {"step": "pipe", "output": "reynolds"}
    bad = folder / "invalid.json"
    bad.write_text(json.dumps(plan))
    page.set_input_files("#import-plan", bad)
    expect(status).to_contain_text("Incompatible meaning for efficiency")
    expect(page.locator("#plan-diameter")).to_have_value("0.1")
    page.set_input_files("#import-plan", folder / "plan.json")
    expect(status).to_contain_text("Plan imported")
    expect(results).to_be_hidden()
    assert export("#export-plan", "copy.json") == json.loads((folder / "plan.json").read_text())

    answer("#run-plan", "Run Pipe Flow")
    expect(results).to_contain_text("785.398163 W")
    answer("#adopt-plan", "Adopt both steps")
    expect(status).to_contain_text("Adopted revision 1")
    page.click("#plan-history summary")
    expect(history).to_contain_text("Internal diameter = 100 mm")
    expect(history).to_contain_text("Pressure rise = 1 bar")
    page.click("#plan-history button")
    expect(history).to_contain_text("Report snapshot saved")
    page.fill("#plan-velocity", "2")
    expect(results).to_be_hidden()
    answer("#run-plan", "Run Pipe Flow")
    expect(results).to_contain_text("1570.79633 W")
    answer("#adopt-plan", "Adopt both steps")
    project = export("#export", "project.json")
    first, second = project["assistant"]["accepted"]
    assert first["sourceRevision"] == 1 and second["sourceRevision"] == 2
    assert first["plan"]["steps"][0]["inputs"]["velocity"]["value"] == 1
    page.click("#new")
    expect(history).to_contain_text("No adopted plans")
    page.once("dialog", lambda dialog: dialog.accept())
    page.set_input_files("#import", folder / "project.json")
    expect(history).to_contain_text("Revision 2")
    page.reload()
    expect(history).to_contain_text("Revision 1")
    assert page.evaluate("document.documentElement.scrollWidth") == width

    page.get_by_role("link", name="View Project Report").click()
    document = page.locator("#reportDocument")
    expect(document).to_contain_text("785.398")
    expect(document).not_to_contain_text("1570.8")
    expect(document).to_contain_text(first["sourceId"] + " r1")
    expect(document).to_contain_text(first["destinationId"] + " r1")
    report = export("#exportProject", "report.json")
    assert report["schemaVersion"] == 1 and len(report["entries"]) == 1
    entry = report["entries"][0]
    assert entry["equations"] and entry["assumptions"] and entry["warnings"]
    values = {item["label"]: item["value"] for item in entry["outputs"]}
    q = math.pi * (100 / 1000 / 2) ** 2 * 1
    assert abs(values["Volumetric flow"] - q) < 1e-12
    assert abs(values["Hydraulic output power"] - q * 100000) < 1e-6
    pdf = folder / "capture.pdf"
    page.pdf(path=pdf, format="A4")
    text = subprocess.check_output(["pdftotext", pdf, "-"], text=True)
    for value in ["785.398", "100 mm", "1 bar", "Pipe Flow v1", "Governing equations"]:
        assert value in text, value
    assert "1570.8" not in text
    assert not errors, errors
    print(width, height, values["Volumetric flow"], values["Hydraulic output power"], "PASS")
    page.close()


with sync_playwright() as pw, tempfile.TemporaryDirectory() as directory:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for size in [(1366, 980), (375, 812)]:
        walkthrough(browser, *size, Path(directory))
    browser.close()
