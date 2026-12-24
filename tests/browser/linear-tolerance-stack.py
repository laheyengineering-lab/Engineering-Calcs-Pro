"""Exercise the public catalog, stack workspace, and printed Project Report using Chromium."""
import json
import os
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from importlib import import_module
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

site = import_module("building-thermal").site
STUDIO = "/workflows/linear-tolerance-stack.html"


def open_from_catalog(page, origin):
    page.goto(origin + "/#catalog")
    page.locator("#searchInput").fill("axial clearance")
    page.locator("#workflowResults").get_by_role("link", name="Linear Tolerance Stack Studio", exact=True).click()
    assert page.url == origin + STUDIO
    expect(page.get_by_role("heading", name="Linear Tolerance Stack Studio")).to_be_visible()
    expect(page.locator("#worked-example .katex-display")).to_have_count(3)


def gaps(page, nominal, minimum, maximum):
    expect(page.locator("#stackResults dd")).to_have_text([nominal, minimum, maximum])


def directions(page):
    # Each actual arrowhead must be on the signed side of its shaft origin.
    shapes = page.locator("[data-stack-lane]").evaluate_all("""lanes => lanes.map(lane => {
        const start = Number(lane.querySelector('.ff-arrow-shaft').getAttribute('x1'));
        const tip = Number(lane.querySelector('.ff-arrow-head').getAttribute('points').split(',')[0]);
        return Math.sign(tip - start);
    })""")
    assert shapes == [1, 1, -1], shapes
    expect(page.locator("#stackGapGraphic")).to_contain_text("0 · Contact")


def mobile(page, origin, width, output):
    open_from_catalog(page, origin)
    gaps(page, "1 mm", "0.55 mm", "1.45 mm")
    directions(page)
    page.get_by_role("button", name="3. Insert − ←").tap()
    expect(page.locator('[data-stack-lane="2"]')).to_have_class("stack-lane is-selected")
    field = page.get_by_role("spinbutton", name="Nominal length")
    expect(page.locator("#stackRowTitle")).to_have_text("Edit dimension 3")
    field.tap()
    field.fill("15")
    gaps(page, "0 mm", "-0.45 mm", "0.45 mm")
    expect(page.locator("#stackStatus")).to_have_text("Possible sign change")
    expect(page.get_by_role("button", name="Add to Project Report")).to_be_enabled()
    assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth"), f"Page overflows at {width}px"
    page.locator("#stackChain").screenshot(path=output / f"chain-{width}.png")
    page.locator("#stackEditor").screenshot(path=output / f"editor-{width}.png")
    page.locator("#stackInterval").screenshot(path=output / f"interval-{width}.png")


def export_json(page, name, path):
    with page.expect_download() as pending:
        page.get_by_role("button", name=name, exact=True).click()
    pending.value.save_as(path)


def print_report(page, path, entry):
    expect(entry.locator(".report-profile-diagram svg")).to_be_visible()
    expect(entry.locator(".katex-display")).to_have_count(3)
    page.pdf(path=path, print_background=True, prefer_css_page_size=True)
    text = subprocess.check_output(["pdftotext", "-layout", path, "-"], text=True)
    subprocess.run(["pdftoppm", "-r", "110", "-png", path, path.with_suffix("")], check=True)
    pages = [file.read_bytes() for file in sorted(path.parent.glob(path.stem + "-*.png"))]
    assert pages, f"No rendered pages for {path}"
    return text, pages


def desktop(page, origin, output):
    open_from_catalog(page, origin)
    directions(page)
    gaps(page, "1 mm", "0.55 mm", "1.45 mm")
    page.locator('[data-stack-lane="2"] rect').click()
    expect(page.get_by_role("button", name="3. Insert − ←")).to_be_focused()
    expect(page.locator("#stackRowTitle")).to_have_text("Edit dimension 3")
    page.get_by_role("button", name="1. Opening A + →").press("Enter")
    expect(page.locator('[data-stack-lane="0"]')).to_have_class("stack-lane is-selected")

    page.get_by_role("button", name="Add to Project Report").click()
    expect(page.locator("#stackReportStatus")).to_have_text("Snapshot added to Project Report.")
    page.get_by_role("link", name="Open Project Report", exact=True).click()
    entry = page.locator(".report-entry")
    expect(entry).to_contain_text("Positive clearance")
    before = print_report(page, output / "baseline-before.pdf", entry)
    assert all(value in before[0] for value in ("0.55", "1.45", "Insert", "subtracts", "Upper", "independent")), before[0]
    export_json(page, "Export Project JSON", output / "report-before.json")

    page.goto(origin + STUDIO)
    page.get_by_role("button", name="Copy baseline to alternative").click()
    page.get_by_role("button", name="3. Insert − ←").click()
    page.get_by_role("spinbutton", name="Nominal length").fill("15")
    gaps(page, "0 mm", "-0.45 mm", "0.45 mm")
    expect(page.locator("#stackComparison")).to_contain_text("0.55 mm")
    page.get_by_label("Result units").select_option("in")
    gaps(page, "0 in", "-0.0177165 in", "0.0177165 in")
    expect(page.get_by_label("Input unit")).to_have_value("mm")
    expect(page.get_by_role("spinbutton", name="Nominal length")).to_have_value("15")

    project_path = output / "stack.json"
    export_json(page, "Export workflow JSON", project_path)
    original = json.loads(project_path.read_text())
    invalid = json.loads(project_path.read_text())
    invalid["project"]["alternative"][2]["lower"] = 10
    page.locator("#stackFile").set_input_files({
        "name": "inverted.json", "mimeType": "application/json", "buffer": json.dumps(invalid).encode()
    })
    expect(page.locator("#stackProjectStatus")).to_contain_text("lower deviation greater")
    gaps(page, "0 in", "-0.0177165 in", "0.0177165 in")
    page.get_by_role("spinbutton", name="Lower deviation").fill("2")
    expect(page.locator("#stackStatus")).to_contain_text("lower deviation greater")
    expect(page.get_by_role("button", name="Add to Project Report")).to_be_disabled()
    expect(page.locator("#stackResults")).to_be_empty()
    page.locator("#stackFile").set_input_files(project_path)
    expect(page.locator("#stackProjectStatus")).to_have_text("Workflow JSON imported.")
    gaps(page, "0 in", "-0.0177165 in", "0.0177165 in")
    export_json(page, "Export workflow JSON", output / "stack-roundtrip.json")
    assert json.loads((output / "stack-roundtrip.json").read_text()) == original

    # An exact contact case uses fixed dimensions in different input units.
    contact = original
    contact["project"]["alternative"] = [
        {"name": "Opening", "direction": 1, "unit": "mm", "nominal": 25.4, "lower": 0, "upper": 0},
        {"name": "Insert", "direction": -1, "unit": "in", "nominal": 1, "lower": 0, "upper": 0}
    ]
    page.locator("#stackFile").set_input_files({
        "name": "contact.json", "mimeType": "application/json", "buffer": json.dumps(contact).encode()
    })
    expect(page.locator("#stackStatus")).to_have_text("Exact contact throughout")
    gaps(page, "0 in", "0 in", "0 in")
    page.get_by_role("button", name="Add dimension").click()
    expect(page.get_by_label("Direction")).to_have_value("")
    expect(page.get_by_role("button", name="Add to Project Report")).to_be_disabled()
    page.get_by_role("button", name="Remove dimension").click()
    page.get_by_role("button", name="Move earlier").click()
    expect(page.get_by_role("button", name="1. Insert − ←")).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="Save locally").click()
    expect(page.locator("#stackProjectStatus")).to_have_text("Workflow saved in this browser.")
    page.reload()
    expect(page.get_by_role("button", name="1. Insert − ←")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#stackStatus")).to_have_text("Exact contact throughout")
    page.get_by_label("Active configuration").select_option("baseline")
    page.get_by_label("Result units").select_option("mm")
    page.get_by_role("button", name="3. Insert − ←").click()
    page.get_by_role("spinbutton", name="Nominal length").fill("16")
    gaps(page, "-1 mm", "-1.45 mm", "-0.55 mm")

    page.get_by_role("link", name="Open Project Report", exact=True).click()
    after = print_report(page, output / "baseline-after.pdf", entry)
    assert before == after, "Saved baseline changed after modifying the workflow"
    export_json(page, "Export Project JSON", output / "report-after.json")
    assert json.loads((output / "report-before.json").read_text()) == json.loads((output / "report-after.json").read_text())


def run(output):
    output.mkdir(parents=True, exist_ok=True)
    katex = Path(os.environ["FORMULA_FOUNDRY_KATEX_DIR"])
    with site() as origin, sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
        print("Chromium", browser.version)
        for width in [1440, 320, 390, 430]:
            touch = width != 1440
            context = browser.new_context(viewport={"width": width, "height": 900}, is_mobile=touch, has_touch=touch)
            context.route("**/katex@0.16.11/dist/**", lambda route:
                          route.fulfill(path=katex / route.request.url.split("/dist/")[1]))
            page = context.new_page()
            page.clock.set_fixed_time(datetime(2026, 1, 15, 12, tzinfo=timezone.utc))
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            if touch:
                mobile(page, origin, width, output)
            else:
                desktop(page, origin, output)
            assert not errors, errors
            print(f"{width}px passed")
            context.close()
        browser.close()


if __name__ == "__main__":
    run(Path(sys.argv[1]))
