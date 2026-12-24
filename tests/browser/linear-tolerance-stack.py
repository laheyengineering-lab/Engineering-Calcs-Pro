"""Exercise the public catalog, stack workspace, and printed Project Report using Chromium."""
import json
import os
import shutil
import subprocess
import sys
from contextlib import contextmanager
from datetime import datetime, timezone
from filecmp import cmp
from importlib import import_module
from pathlib import Path
from xml.etree import ElementTree

from playwright.sync_api import expect, sync_playwright

browser_support = import_module("bolted-joint")
STUDIO = "/workflows/linear-tolerance-stack.html"
REPORT = "/report.html"
HEIGHT = browser_support.HEIGHT
WIDTHS = (320, 390, 430)
PAPERS = browser_support.evidence.PAPERS


def open_from_catalog(page, origin):
    browser_support.open_page(page, origin, "/#catalog")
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
    directions(page)
    expect(page.get_by_role("button", name="Add to Project Report")).to_be_enabled()
    assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth"), f"Page overflows at {width}px"
    for selector, filename in [
        ('[aria-labelledby="stackChainTitle"]', "chain.png"),
        ("#stackEditor", "editor.png"),
        ('[aria-labelledby="stackResultsTitle"]', "interval.png"),
    ]:
        page.locator(selector).screenshot(path=output / filename, animations="disabled")


def export_json(page, name):
    with page.expect_download() as pending:
        page.get_by_role("button", name=name, exact=True).click()
    return pending.value.path().read_text(encoding="utf-8")


def import_json(page, name, data):
    page.locator("#stackFile").set_input_files({
        "name": name, "mimeType": "application/json", "buffer": data.encode()
    })


def print_report(page, origin, output, paper):
    expect(page).to_have_url(origin + REPORT)
    entry = page.locator(".report-entry")
    expect(entry).to_have_count(1)
    expect(entry.locator("h2")).to_contain_text("Linear Tolerance Stack · Baseline")
    expect(entry.locator(".report-profile-diagram svg")).to_be_visible()
    expect(entry.locator(".katex-display")).to_have_count(3)

    page.emulate_media(media="print")
    style = page.add_style_tag(content="@page { size: Letter; }") if paper == "Letter" else None
    path = output / "report.pdf"
    try:
        expect(page.locator("#reportControls")).to_be_hidden()
        page.evaluate("document.fonts.ready")
        page.pdf(path=path, print_background=True, prefer_css_page_size=True)
    finally:
        if style:
            style.evaluate("node => node.remove()")
        page.emulate_media(media="screen")
    assert path.read_bytes().startswith(b"%PDF-"), f"{paper}: Chromium did not produce a PDF"

    text = subprocess.check_output(["pdftotext", "-layout", path, "-"], text=True)
    words = " ".join(text.split())
    for fragment in ("Linear Tolerance Stack · Baseline", "Positive clearance", "Minimum gap 0.55 mm",
                     "Maximum gap 1.45 mm", "Insert − (subtracts) mm 14 -0.2 0.3", "Upper · -14.3 mm",
                     "independent"):
        assert fragment in words, f"{paper}: printed baseline missing {fragment!r}"

    box = subprocess.check_output(["pdftotext", "-bbox", path, "-"])
    pages = ElementTree.fromstring(box).findall(".//pdf:page", browser_support.evidence.PDF_NS)
    assert pages, f"{paper}: PDF has no pages"
    sizes = [[float(page.get("width")), float(page.get("height"))] for page in pages]
    assert all(all(abs(a - b) < 1 for a, b in zip(size, PAPERS[paper])) for size in sizes), (
        f"{paper}: unexpected page sizes {sizes}"
    )
    subprocess.run(["pdftoppm", "-r", "110", "-png", path, output / "page"], check=True)
    images = sorted(output.glob("page-*.png"))
    assert len(images) == len(pages), f"{paper}: incomplete PDF page renders"
    return text, images, sizes


def desktop(page, origin, print_phase):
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
    print_phase("captured")
    before = json.loads(export_json(page, "Export Project JSON"))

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

    project_json = export_json(page, "Export workflow JSON")
    original = json.loads(project_json)
    invalid = json.loads(project_json)
    invalid["project"]["alternative"][2]["lower"] = 10
    import_json(page, "inverted.json", json.dumps(invalid))
    expect(page.locator("#stackProjectStatus")).to_contain_text("lower deviation greater")
    gaps(page, "0 in", "-0.0177165 in", "0.0177165 in")
    page.get_by_role("spinbutton", name="Lower deviation").fill("2")
    expect(page.locator("#stackStatus")).to_contain_text("lower deviation greater")
    expect(page.get_by_role("button", name="Add to Project Report")).to_be_disabled()
    expect(page.locator("#stackResults")).to_be_empty()
    import_json(page, "stack.json", project_json)
    expect(page.locator("#stackProjectStatus")).to_have_text("Workflow JSON imported.")
    gaps(page, "0 in", "-0.0177165 in", "0.0177165 in")
    assert json.loads(export_json(page, "Export workflow JSON")) == original

    # An exact contact case uses fixed dimensions in different input units.
    contact = original
    contact["project"]["alternative"] = [
        {"name": "Opening", "direction": 1, "unit": "mm", "nominal": 25.4, "lower": 0, "upper": 0},
        {"name": "Insert", "direction": -1, "unit": "in", "nominal": 1, "lower": 0, "upper": 0}
    ]
    import_json(page, "contact.json", json.dumps(contact))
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
    print_phase("after-edit")
    assert json.loads(export_json(page, "Export Project JSON")) == before


def run(output):
    if Path.cwd() != browser_support.REPO or output.is_relative_to(browser_support.REPO):
        raise SystemExit("Run from the repository root with an output directory outside it.")
    if "FORMULA_FOUNDRY_BASE_URL" in os.environ:
        raise SystemExit("Unset FORMULA_FOUNDRY_BASE_URL for synthetic loopback evidence.")
    if output.exists() and any(output.iterdir()):
        raise SystemExit("Use a new or empty output directory.")
    output.mkdir(parents=True, exist_ok=True)
    git = browser_support.git
    index = {
        "workflow": "linear-tolerance-stack",
        "started_utc": datetime.now(timezone.utc).isoformat(),
        "runner_commit": git("rev-parse", "HEAD"),
        "runner_worktree_dirty": bool(git("status", "--porcelain")),
        "target": "local",
        "run_id": os.environ.get("GITHUB_RUN_ID"),
        "attempt": os.environ.get("GITHUB_RUN_ATTEMPT"),
        "browser": None,
        "outcome": "incomplete",
        "cases": [],
    }

    def save_index():
        (output / "index.json").write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")

    @contextmanager
    def run_case(page, name, urls):
        case = {
            "case": name,
            "outcome": "incomplete",
            "urls": urls,
            "viewport_css_px": [page.viewport_size["width"], page.viewport_size["height"]],
            "touch_emulation": page.evaluate("navigator.maxTouchPoints > 0"),
        }
        folder = output / name
        folder.mkdir()
        index["cases"].append(case)
        save_index()
        try:
            yield case, folder
            case["outcome"] = "passed"
        except Exception as error:
            case.update(outcome="failed", error=str(error))
            raise
        finally:
            case["artifacts"] = sorted(str(path.relative_to(output)) for path in folder.iterdir())
            save_index()

    try:
        katex = Path(os.environ["FORMULA_FOUNDRY_KATEX_DIR"]).resolve()
        with browser_support.site() as origin, sync_playwright() as playwright:
            index["origin"] = origin
            browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
            index["browser"] = {"name": "Chromium", "version": browser.version, "headless": True}
            catalog = origin + "/#catalog"
            for width in WIDTHS:
                with browser_support.browser_page(browser, width, origin, katex) as page:
                    with run_case(page, f"touch-{width}", [catalog, origin + STUDIO]) as (_, folder):
                        mobile(page, origin, width, folder)

            with browser_support.browser_page(browser, 1440, origin, katex) as page:
                captured = {}

                def print_phase(phase):
                    for paper in PAPERS:
                        name = f"{phase}-{paper.lower()}"
                        with run_case(page, name, [origin + REPORT]) as (case, folder):
                            text, images, sizes = print_report(page, origin, folder, paper)
                            case.update(paper=paper, page_sizes_pt=sizes)
                            if phase == "captured":
                                captured[paper] = (text, images)
                            else:
                                before_text, before_images = captured[paper]
                                assert text == before_text, f"{paper}: PDF text changed after live edit"
                                assert len(images) == len(before_images) and all(
                                    cmp(before, after, shallow=False) for before, after in zip(before_images, images)
                                ), f"{paper}: rendered PDF pages changed after live edit"
                                case["matches_capture"] = True

                with run_case(page, "desktop", [catalog, origin + STUDIO, origin + REPORT]):
                    desktop(page, origin, print_phase)
            browser.close()
        index["outcome"] = "passed"
        print(f"Linear Tolerance Stack evidence passed: {output / 'index.json'}")
    except Exception as error:
        index.update(outcome="failed", error=str(error))
        raise
    finally:
        save_index()


if __name__ == "__main__":
    run(Path(sys.argv[1]).resolve())
