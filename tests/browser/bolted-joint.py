"""Run from the repository root with Chromium, Python Playwright and the pinned KaTeX distribution."""
import json
import os
import shutil
import sys
from importlib import import_module
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

site = import_module("building-thermal").site


def edit(page, name, value):
    field = page.locator("#joint-" + name)
    field.fill(str(value))
    field.press("Tab")


def solve(page):
    page.get_by_role("button", name="Solve joint", exact=True).click()


def metric(page, label, value):
    expect(page.locator("#resultValues div").filter(has=page.get_by_text(label, exact=True)).locator("dd")).to_have_text(value)


def desktop(page, origin, output):
    page.goto(origin + "/workflows/bolted-joint.html")
    expect(page.locator("#worked-example .katex-display")).to_have_count(4)
    metric(page, "Nominal bolt stress", "189.655172 MPa")
    metric(page, "Estimated installation torque", "20 N·m")
    expect(page.locator("#jointDiagram")).to_contain_text("6000 N")
    page.screenshot(path=output / "joint-desktop.png", animations="disabled")

    page.locator("#jointDiagram [data-component=members] rect").first.click()
    expect(page.locator("#inspectorTitle")).to_contain_text("Clamped member properties")
    for service, state, force, compression in [
        (0, "Contact maintained", "10,000 N", "10,000 N"),
        (12499, "Contact maintained", "12,499.8 N", "0.8 N"),
        (12500, "Incipient separation", "12,500 N", "0 N"),
        (12501, "Above separation", "Outside model", "Outside model"),
    ]:
        page.locator("#joint-service").fill(str(service))
        expect(page.locator("#addReport")).to_be_disabled()
        expect(page.locator("#resultValues")).to_be_empty()
        solve(page)
        expect(page.locator("#resultStatus")).to_contain_text(state)
        metric(page, "Total bolt force", force)
        metric(page, "Remaining member compression", compression)

    page.locator("#jointDiagram [data-component=bolt]").focus()
    page.keyboard.press("Space")
    expect(page.locator("#inspectorTitle")).to_have_text("Bolt properties")
    for name, value, error in [
        ("area", "0", "positive number"),
        ("kb", "-1", "positive number"),
        ("nutFactor", "", "Enter both nut factor and nominal diameter"),
    ]:
        edit(page, name, value)
        expect(page.locator("#error-" + name)).to_contain_text(error)
        expect(page.locator("#joint-" + name)).to_have_attribute("aria-invalid", "true")
        expect(page.locator("#addReport")).to_be_disabled()
        page.locator("#discard").click()

    edit(page, "nutFactor", "")
    edit(page, "diameter", "")
    solve(page)
    metric(page, "Estimated installation torque", "Not requested")
    page.locator("#loadExample").click()
    page.locator("#units").select_option("kilonewtons")
    expect(page.locator("#joint-area")).to_have_value("0.58")
    metric(page, "Total bolt force", "11 kN")
    page.locator("#duplicate").click()
    page.locator("#configName").fill("Higher service load")
    page.locator("#configName").press("Tab")
    page.locator("#components [data-component=members]").click()
    edit(page, "service", 12)
    expect(page.locator("#comparison tbody tr").last).to_contain_text("Solve configuration")
    solve(page)
    metric(page, "Total bolt force", "12.4 kN")
    expect(page.locator("#comparison tbody tr").first).to_contain_text("11 kN")
    expect(page.locator("#comparison tbody tr").last).to_contain_text("Tensile service load 12 kN")
    page.locator("#sweepEnd").fill("20")
    page.locator("#runSweep").click()
    expect(page.locator("#sweepResults tbody tr").filter(has_text="Incipient separation")).to_contain_text("12.5 kN")
    expect(page.locator("#sweepResults tbody tr").last).to_contain_text("Above separation")
    expect(page.locator("#sweepResults .study-chart").first.locator(".chart-missing").first).to_be_attached()
    page.screenshot(path=output / "joint-sweep.png", animations="disabled")

    page.locator("#addReport").click()
    expect(page.locator("#reportStatus")).to_have_text("Added to Project Report.")
    page.locator("#save").click()
    with page.expect_download() as workflow_download:
        page.locator("#export").click()
    workflow_json = output / "bolted-joint-project.json"
    workflow_download.value.save_as(workflow_json)
    page.reload()
    expect(page.locator("#configName")).to_have_value("Higher service load")
    metric(page, "Total bolt force", "12,400 N")

    invalid = json.loads(workflow_json.read_text())
    invalid["project"]["configurations"][0]["model"]["area"] = 0
    page.locator("#projectFile").set_input_files({
        "name": "invalid.json", "mimeType": "application/json", "buffer": json.dumps(invalid).encode()
    })
    expect(page.locator("#saveStatus")).to_contain_text("Import failed")
    metric(page, "Total bolt force", "12,400 N")

    page.locator("#projectFile").set_input_files(workflow_json)
    expect(page.locator("#saveStatus")).to_have_text("Workflow project imported.")
    page.locator("#components [data-component=members]").click()
    edit(page, "service", 14000)
    solve(page)
    expect(page.locator("#resultStatus")).to_contain_text("Above separation")
    page.goto(origin + "/report.html")
    expect(page.locator(".report-entry")).to_have_count(1)
    expect(page.locator(".report-entry [data-diagram-id=bolted-joint-studio]")).to_contain_text("12 kN")
    expect(page.locator(".report-entry")).to_contain_text("12.4 kN")
    expect(page.locator(".report-entry")).to_contain_text("Service-load samples")
    with page.expect_download() as report_download:
        page.locator("#exportProject").click()
    report_json = output / "bolted-joint-report.json"
    report_download.value.save_as(report_json)
    page.locator("#projectFile").set_input_files(report_json)
    expect(page.locator("#reportStatus")).to_contain_text("Project imported")
    expect(page.locator(".report-entry [data-diagram-id=bolted-joint-studio]")).to_be_visible()
    expect(page.locator(".report-entry .katex-display")).to_have_count(3)
    page.emulate_media(media="print")
    expect(page.locator("#reportControls")).to_be_hidden()
    page.pdf(path=output / "bolted-joint-report.pdf", prefer_css_page_size=True, format="A4", print_background=True)


def mobile(page, origin, output):
    page.goto(origin + "/workflows/bolted-joint.html")
    expect(page.locator("#worked-example .katex-display")).to_have_count(4)
    page.locator("#jointDiagram [data-component=members] rect").first.tap()
    expect(page.locator("#joint-km")).to_be_visible()
    edit(page, "service", 12500)
    solve(page)
    metric(page, "Remaining member compression", "0 N")
    page.locator("#jointDiagram [data-component=bolt] rect").first.tap()
    expect(page.locator("#joint-kb")).to_be_visible()
    page.locator("#units").select_option("customary")
    expect(page.locator("label[for=joint-area]")).to_contain_text("in²")
    assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
    page.locator("#jointDiagram").scroll_into_view_if_needed()
    page.screenshot(path=output / "joint-mobile.png", animations="disabled")
    page.set_viewport_size({"width": 320, "height": 820})
    assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")


def main():
    output = Path(sys.argv[1]).resolve()
    output.mkdir(parents=True, exist_ok=True)
    katex = Path(os.environ["FORMULA_FOUNDRY_KATEX_DIR"])
    with site() as origin, sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
        for touch, journey in [(False, desktop), (True, mobile)]:
            context = browser.new_context(viewport={"width": 390 if touch else 1440, "height": 900},
                                          is_mobile=touch, has_touch=touch)
            context.route("**/katex@0.16.11/dist/**", lambda route:
                          route.fulfill(path=katex / route.request.url.split("/dist/")[1]))
            page = context.new_page()
            page.set_default_timeout(6000)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("dialog", lambda dialog: dialog.accept())
            journey(page, origin, output)
            assert not errors, errors
            context.close()
        browser.close()


if __name__ == "__main__":
    main()
