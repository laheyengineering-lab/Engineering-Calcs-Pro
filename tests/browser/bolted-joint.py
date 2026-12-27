"""Run from the repository root with Chromium, Python Playwright and the pinned KaTeX distribution."""
import argparse
import json
import os
import re
import shutil
import subprocess
from contextlib import contextmanager
from datetime import datetime, timezone
from filecmp import cmp
from importlib import import_module
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

site = import_module("building-thermal").site
evidence = import_module("bolted-joint-evidence")
REPO = Path(__file__).resolve().parents[2]
HEIGHT = 900


def open_page(page, origin, route):
    url = origin + route
    response = page.goto(url)
    assert response and response.ok and page.url == url, f"Could not load the exact test URL: {url}"


def check_reference(page):
    for label, value in zip(evidence.KEY_LABELS, evidence.REFERENCE):
        metric(page, label, value + " N")


def capture_report(page, touch=False):
    button = page.locator("#addReport")
    (button.tap if touch else button.click)()
    expect(page.locator("#reportStatus")).to_have_text("Added to Project Report.")


def edit(page, name, value):
    field = page.locator("#joint-" + name)
    field.fill(str(value))
    field.press("Tab")


def solve(page):
    page.get_by_role("button", name="Solve joint", exact=True).click()


def metric(page, label, value):
    expect(page.locator("#resultValues div").filter(has=page.get_by_text(label, exact=True)).locator("dd")).to_have_text(value)


def discard_edits(page, touch=False):
    service = page.locator("#joint-service")
    discard = page.locator("#discard")
    report = page.locator("#addReport")
    run_sweep = page.locator("#runSweep")
    sweep = page.locator("#sweepResults")
    (run_sweep.tap if touch else run_sweep.click)()
    expect(sweep).to_be_visible()
    samples = sweep.locator("table").inner_text()

    page.evaluate("""() => {
        window.discardEvents = [];
        const service = document.querySelector('#joint-service');
        for (const type of ['change', 'blur']) {
            service.addEventListener(type, () => window.discardEvents.push(type));
        }
        document.querySelector('#discard').addEventListener('click', () => window.discardEvents.push('click'), true);
    }""")
    cases = [(6000, "tap"), (-1, "tap")] if touch else [
        (6000, "click"), (-1, "click"), (6000, "Enter"), (-1, "Space"), (6000, "Escape"), (-1, "Escape")
    ]
    for value, action in cases:
        page.evaluate("window.discardEvents.length = 0")
        service.fill(str(value))
        expect(report).to_be_disabled()
        expect(run_sweep).to_be_disabled()
        expect(sweep).to_be_hidden()
        expect(page.locator("#resultValues")).to_be_empty()
        if action == "tap":
            discard.tap()
        elif action == "click":
            discard.click()
        elif action == "Escape":
            service.press("Escape")
        else:
            service.press("Tab")
            expect(discard).to_be_focused()
            expect(service).to_have_value(str(value))
            expect(report).to_be_disabled()
            discard.press(action)

        # This exact value survives the original blur-before-click race.
        expect(service).to_have_value("5000")
        if action != "Escape":
            events = page.evaluate("window.discardEvents")
            assert events[:3] == ["change", "blur", "click"], (action, events)
        expect(service).to_be_focused()
        expect(service).to_have_attribute("aria-invalid", "false")
        expect(discard).to_be_hidden()
        expect(page.locator("#editStatus")).to_be_empty()
        expect(report).to_be_enabled()
        expect(run_sweep).to_be_enabled()
        expect(sweep).to_be_visible()
        assert sweep.locator("table").inner_text() == samples
        metric(page, "Total bolt force", "11,000 N")
        expect(page.locator('[data-joint-force="service"]')).to_have_text("5,000 N")

    if not touch:
        service.fill("-1")
        service.press("Enter")
        expect(service).to_have_attribute("aria-invalid", "true")
        expect(report).to_be_disabled()
        service.press("Escape")
        service.fill("6000")
        service.press("Enter")
        metric(page, "Total bolt force", "11,200 N")
        expect(sweep).to_be_empty()
        service.fill("5000")
        service.press("Enter")
        metric(page, "Total bolt force", "11,000 N")


def desktop(page, origin, output):
    open_page(page, origin, evidence.STUDIO)
    expect(page.locator("#worked-example .katex-display")).to_have_count(4)
    check_reference(page)
    evidence.studio_layout(page)
    metric(page, "Nominal bolt stress", "189.655172 MPa")
    metric(page, "Estimated installation torque", "20 N·m")
    expect(page.locator("#jointDiagram")).to_contain_text("6,000 N")
    page.screenshot(path=output / "joint-desktop.png", animations="disabled")

    page.locator("#jointDiagram [data-component=members] rect").first.click()
    expect(page.locator("#inspectorTitle")).to_contain_text("Clamped member properties")
    discard_edits(page)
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
        expect(page.locator('[data-joint-force="service"]')).to_have_text(f"{service:,} N")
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
    evidence.studio_layout(page)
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
    open_page(page, origin, evidence.REPORT)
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


def mobile_comparison(page, output, width, fault=None):
    comparison = page.locator("#comparison .joint-table")
    expect(page.locator("#comparisonHint")).to_be_visible()
    expect(comparison.get_by_role("rowheader")).to_have_text(["Reference joint (baseline)", "Higher service load"])
    expect(comparison.get_by_role("columnheader")).to_have_text([
        "Configuration", "Contact / proof assessment", "Bolt force", "Remaining compression",
        "Nominal stress", "Separation load", "Inputs changed from baseline",
    ])

    comparison.scroll_into_view_if_needed()
    expect(comparison).to_have_js_property("scrollLeft", 0)
    alternatives = page.locator("#alternatives")
    alternatives.evaluate("node => node.scrollIntoView({block: 'center', behavior: 'instant'})")
    alternatives.screenshot(path=output / f"comparison-{width}-left.png", animations="disabled")
    if fault == "narrow-number":
        style = page.add_style_tag(content="""
            #comparison tbody tr:last-child td:nth-child(3) {
                display: block; inline-size: 1ch; box-sizing: content-box;
                white-space: normal; overflow-wrap: anywhere;
            }
        """)
        try:
            comparison.locator("tbody tr:last-child td:nth-child(3)").scroll_into_view_if_needed()
            comparison.screenshot(path=output / "narrow-number.png", animations="disabled")
            evidence.studio_layout(page)
        finally:
            style.evaluate("node => node.remove()")
        raise AssertionError("The one-character numeric column did not trigger the layout assertion")
    evidence.studio_layout(page)
    assert comparison.evaluate("region => [...region.querySelectorAll('th, td')].every(cell => "
                               "parseFloat(getComputedStyle(cell).fontSize) >= 14)")

    # Drag on the table as a phone user would and verify scrolling stays local.
    # A full section screenshot can leave the table outside the touch viewport.
    comparison.evaluate("region => region.scrollIntoView({block: 'center', behavior: 'instant'})")
    bounds = comparison.bounding_box()
    y = round(bounds["y"] + bounds["height"] / 2)
    start_x = round(bounds["x"] + bounds["width"] * 0.8)
    end_x = round(bounds["x"] + bounds["width"] * 0.25)
    assert comparison.evaluate(
        "(region, [x, y]) => region.contains(document.elementFromPoint(x, y))", [start_x, y]
    ), "Comparison touch did not start within the visible table"
    evidence.pan(page, (start_x, y), (end_x, y))
    page.wait_for_function("document.querySelector('#comparison .joint-table').scrollLeft > 40")
    # Let the touch fling settle before moving to exact columns for the captures.
    evidence.wait_for_pan(comparison, "scrollLeft")
    assert page.evaluate("window.scrollX") == 0

    for index, value in [(1, "12.4998 kN"), (2, "0.0008 kN"), (4, "12.5 kN"), (3, "215.513793 MPa")]:
        expect(comparison.locator("tbody tr").last.locator("td").nth(index)).to_have_text(value)

    capture_table_columns(comparison, output, f"comparison-{width}")


def capture_table_columns(region, output, name):
    # Bring each column's heading and its values fully into view together.
    for index, heading in enumerate(region.get_by_role("columnheader").all(), 1):
        assert heading.evaluate("""heading => {
            const region = heading.closest('.joint-table');
            const column = heading.cellIndex;
            const cells = [...region.querySelectorAll('tr')].map(row => row.cells[column]);
            const bounds = heading.getBoundingClientRect();
            const left = region.getBoundingClientRect().left + region.clientLeft;
            region.scrollLeft += bounds.left - left + (bounds.width - region.clientWidth) / 2;
            return cells.every(cell => {
                const range = document.createRange();
                range.selectNodeContents(cell);
                const text = range.getBoundingClientRect();
                return text.left >= left - 1 && text.right <= left + region.clientWidth + 1;
            });
        }"""), heading.inner_text()
        region.screenshot(path=output / f"{name}-column-{index}.png", animations="disabled")


def mobile(page, origin, output, width, fault=None):
    open_page(page, origin, evidence.STUDIO)
    assert page.evaluate("window.innerWidth") == width, f"Expected a {width} CSS px viewport"
    assert page.evaluate("navigator.maxTouchPoints > 0"), "Touch emulation is unavailable"
    expect(page.locator("#worked-example .katex-display")).to_have_count(4)
    check_reference(page)
    evidence.studio_layout(page)
    if not fault:
        capture_report(page, touch=True)
    page.evaluate("window.scrollTo(0, 0)")
    evidence.pan(page, (width // 2, 660), (width // 2, 320))
    page.wait_for_function("window.scrollY > 80 && window.scrollX === 0")
    evidence.wait_for_pan(page.locator("html"), "scrollTop")
    assembly = page.locator("#jointDiagram")
    for name in ["Hex head", "Plates", "Hex nut"]:
        expect(assembly.get_by_text(name, exact=True)).to_be_visible()
    assembly.locator('[data-component="members"] rect').first.tap()
    expect(assembly.get_by_role("button", name="Clamped members")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#joint-km")).to_be_visible()
    discard_edits(page, touch=True)
    edit(page, "service", 12500)
    solve(page)
    metric(page, "Remaining member compression", "0 N")

    # Tap the head rather than the center of the bolt group's bounding box.
    assembly.locator("[data-bolt-body]").tap(position={"x": 20, "y": 8})
    expect(assembly.get_by_role("button", name="Bolt", exact=True)).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#joint-kb")).to_be_visible()
    page.locator("#units").select_option("customary")
    expect(page.locator("label[for=joint-area]")).to_contain_text("in²")
    page.locator("#units").select_option("metric")

    page.locator("#loadExample").tap()
    page.locator("#duplicate").tap()
    page.locator("#configName").fill("Higher service load")
    page.locator("#configName").press("Tab")
    assembly.locator('[data-component="members"] rect').first.tap()
    edit(page, "service", 12499)
    solve(page)
    expect(assembly.locator('[data-joint-force="service"]')).to_have_text("12,499 N")
    expect(page.locator("#resultStatus")).to_contain_text("Contact maintained")

    assembly.scroll_into_view_if_needed()
    page.locator(".joint-cross-section").screenshot(path=output / f"assembly-{width}.png", animations="disabled")
    unreadable = assembly.evaluate("""host => {
        const svg = host.querySelector('svg');
        const box = svg.getBoundingClientRect();
        const context = document.createElement('canvas').getContext('2d');
        context.textAlign = 'left';
        const labels = [...svg.querySelectorAll('[data-forces] text, .ff-leader text')];
        return labels.flatMap(label => {
            const style = getComputedStyle(label);
            context.font = style.font;
            const ink = context.measureText(label.textContent);
            // SVG's logical text box includes font bearings outside the visible glyphs.
            const start = label.getStartPositionOfChar(0);
            const matrix = label.getScreenCTM();
            const topLeft = new DOMPoint(start.x - ink.actualBoundingBoxLeft,
                                         start.y - ink.actualBoundingBoxAscent).matrixTransform(matrix);
            const bottomRight = new DOMPoint(start.x + ink.actualBoundingBoxRight,
                                             start.y + ink.actualBoundingBoxDescent).matrixTransform(matrix);
            const fontSize = parseFloat(style.fontSize) * svg.getScreenCTM().a;
            return fontSize >= 11 && topLeft.x >= box.left && bottomRight.x <= box.right
                && topLeft.y >= box.top && bottomRight.y <= box.bottom
                ? [] : [{text: label.textContent, fontSize, topLeft, bottomRight, scene: box.toJSON()}];
        });
    }""")
    assert not unreadable, unreadable

    page.locator("#units").select_option("kilonewtons")
    mobile_comparison(page, output, width, fault)
    assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
    page.locator("#units").select_option("metric")
    page.locator("#sweepEnd").fill("15000")
    page.locator("#runSweep").tap()
    sweep = page.locator("#sweepResults")
    expect(sweep.locator(".joint-plot svg")).to_have_count(2)
    samples = sweep.get_by_role("region", name="Service-load samples")
    expect(samples.get_by_role("columnheader")).to_have_text(
        ["Service load", "Joint state", "Bolt force", "Member compression", "Nominal bolt stress"]
    )
    expect(samples.get_by_role("row").filter(has_text="Incipient separation").locator("td")).to_have_text(
        ["12,500 N", "Incipient separation", "12,500 N", "0 N", "215.517241 MPa"]
    )
    expect(sweep.get_by_role("row").last).to_contain_text("Above separation")
    evidence.studio_layout(page)
    expect(samples).to_have_js_property("scrollLeft", 0)
    samples.focus()
    samples.press("ArrowRight")
    expect(samples).not_to_have_js_property("scrollLeft", 0)
    evidence.wait_for_pan(samples, "scrollLeft")
    assert page.evaluate("window.scrollX") == 0
    capture_table_columns(samples, output, f"sweep-{width}")
    capture_report(page, touch=True)
    page.get_by_role("link", name="Open Project Report").tap()
    expect(page).to_have_url(origin + evidence.REPORT)
    page.wait_for_load_state("load")
    evidence.check_report(page)
    entries = page.locator(".report-entry")
    for label, entry in zip(("reference", "alternative"), entries.all()):
        results = entry.locator(".report-bolted-results .report-table")
        expect(results.get_by_role("columnheader")).to_have_text(["Quantity", "Value", "Unit"])
        for text in ("Contact maintained", "MPa", "N·m"):
            expect(results.get_by_role("cell", name=text, exact=True)).to_be_visible()
        results.screenshot(path=output / f"report-{width}-{label}.png", animations="disabled")
    evidence.require_readable(evidence.layout_violations(
        page, [".report-bolted-results .report-table"], ".report-bolted-results td:last-child"
    ))


def prepare_print_report(page, origin):
    open_page(page, origin, evidence.STUDIO)
    check_reference(page)
    capture_report(page)
    page.locator("#duplicate").click()
    page.locator("#configName").fill("Higher service load")
    page.locator("#configName").press("Tab")
    page.locator("#components [data-component=members]").click()
    edit(page, "service", 12499)
    solve(page)
    for label, value in zip(evidence.KEY_LABELS, evidence.ALTERNATIVE):
        metric(page, label, value + " N")
    page.locator("#sweepEnd").fill("15000")
    page.locator("#runSweep").click()
    expect(page.locator("#sweepResults table")).to_be_visible()
    capture_report(page)
    page.locator("#save").click()
    page.get_by_role("link", name="Open Project Report").click()
    expect(page).to_have_url(origin + evidence.REPORT)
    evidence.check_report(page)


def edit_after_capture(page, origin):
    page.locator(".report-entry .report-source-link").last.click()
    expect(page).to_have_url(origin + evidence.STUDIO)
    expect(page.locator("#configName")).to_have_value("Higher service load")
    page.locator("#components [data-component=members]").click()
    edit(page, "service", 7500)
    solve(page)
    metric(page, "Total bolt force", "11,500 N")
    metric(page, "Remaining member compression", "4,000 N")
    page.get_by_role("link", name="Open Project Report").click()
    expect(page).to_have_url(origin + evidence.REPORT)
    evidence.check_report(page)


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="new or empty directory outside the repository")
    parser.add_argument("--preview-commit", help="full deployed SHA independently verified by the operator")
    parser.add_argument("--negative-control", choices=("narrow-number", "clipped-print", "pdf-unavailable"))
    return parser.parse_args()


@contextmanager
def browser_page(browser, width, origin, katex):
    touch = width != 1440
    context = browser.new_context(viewport={"width": width, "height": HEIGHT}, is_mobile=touch, has_touch=touch,
                                  locale="en-US", timezone_id="UTC", reduced_motion="reduce")
    katex_prefix = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/"

    def allow_test_resources(route):
        url = route.request.url
        if url.startswith(katex_prefix):
            relative = urlsplit(url).path.split("/dist/", 1)[1]
            path = (katex / relative).resolve()
            if path.is_relative_to(katex) and path.is_file():
                route.fulfill(path=path)
                return
        elif url.startswith(origin + "/"):
            route.continue_()
            return
        route.abort()

    try:
        context.route("**/*", allow_test_resources)
        page = context.new_page()
        page.clock.set_fixed_time(datetime(2026, 1, 1, 12, tzinfo=timezone.utc))
        page.set_default_timeout(6000)
        page.set_default_navigation_timeout(30000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("dialog", lambda dialog: dialog.accept())
        yield page
        assert not errors, errors
    finally:
        context.close()


def git(*args):
    return subprocess.check_output(["git", *args], cwd=REPO, text=True).strip()


def main():
    args = arguments()
    if Path.cwd() != REPO:
        raise SystemExit("Run from the repository root.")
    output = args.output.resolve()
    if output.is_relative_to(REPO) or (output.exists() and any(output.iterdir())):
        raise SystemExit("Evidence output must be a new or empty directory outside the repository.")
    preview = os.environ.get("FORMULA_FOUNDRY_BASE_URL")
    if preview is not None:
        url = urlsplit(preview)
        if (url.scheme != "https" or not url.hostname or url.username is not None or url.query or url.fragment
                or not re.fullmatch(r"[0-9a-f]{40}", args.preview_commit or "")):
            raise SystemExit("Supply a verified HTTPS preview site URL without credentials, query or fragment "
                             "and its full deployed SHA via --preview-commit.")
        if args.negative_control:
            raise SystemExit("Negative controls run only against the local site.")
    elif args.preview_commit:
        raise SystemExit("--preview-commit also requires FORMULA_FOUNDRY_BASE_URL.")
    output.mkdir(parents=True, exist_ok=True)
    index = {
        "started_utc": datetime.now(timezone.utc).isoformat(),
        "runner_commit": git("rev-parse", "HEAD"),
        "runner_worktree_dirty": bool(git("status", "--porcelain")),
        "target": "preview" if preview is not None else "local",
        "verified_preview_commit_supplied_by_operator": args.preview_commit,
        "negative_control": args.negative_control,
        "browser": None,
        "outcome": "incomplete",
        "cases": [],
        "skipped": [
            {"case": "physical devices and native printer dialogs", "reason": "Chromium emulation and headless PDFs"},
            {"case": "independent visual acceptance", "reason": "requires a separate reviewer"},
        ],
    }
    if preview is None:
        index["skipped"].append({"case": "preview", "reason": "operator did not supply a verified preview"})

    def save_index():
        (output / "index.json").write_text(json.dumps(index, indent=2) + "\n")

    widths = (1440, 320, 390, 430)
    plans = {}
    for width in widths:
        name = "desktop" if width == 1440 else f"touch-{width}"
        plans[name] = (width, [evidence.STUDIO, evidence.REPORT])
    for phase in ("captured", "after-edit"):
        for paper in evidence.PAPERS:
            routes = [evidence.STUDIO, evidence.REPORT] if paper == "A4" else [evidence.REPORT]
            plans[f"{phase}-{paper.lower()}"] = (1440, routes)
    if args.negative_control == "narrow-number":
        selected = {"touch-320"}
    elif args.negative_control:
        selected = {"captured-a4"}
    else:
        selected = set(plans)

    @contextmanager
    def run_case(name):
        case = cases[name]
        folder = output / name
        folder.mkdir()
        case["outcome"] = "incomplete"
        save_index()
        try:
            yield folder
            case["outcome"] = "passed"
        except Exception as error:
            case.update(outcome="failed", error=str(error))
            raise
        finally:
            case.pop("reason", None)
            case["artifacts"] = sorted(str(path.relative_to(output)) for path in folder.iterdir())
            save_index()

    try:
        with site() as origin:
            cases = {
                name: {"case": name, "viewport_css_px": [width, HEIGHT], "touch_emulation": width != 1440,
                       "urls": [origin + route for route in routes], "outcome": "skipped",
                       "reason": "prior setup or case failed" if name in selected else "outside this isolated control"}
                for name, (width, routes) in plans.items()
            }
            index["cases"] = list(cases.values())
            if args.negative_control == "narrow-number":
                cases["touch-320"]["urls"] = [origin + evidence.STUDIO]
            save_index()
            katex = Path(os.environ.get("FORMULA_FOUNDRY_KATEX_DIR", "")).resolve()
            if not (katex / "katex.min.js").is_file() or not (katex / "contrib/auto-render.min.js").is_file():
                raise RuntimeError("Set FORMULA_FOUNDRY_KATEX_DIR to the pinned KaTeX 0.16.11 dist directory.")
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
                index["browser"] = {"name": "Chromium", "version": browser.version, "headless": True}
                for width in widths:
                    name = "desktop" if width == 1440 else f"touch-{width}"
                    if name not in selected:
                        continue
                    with run_case(name) as folder, browser_page(browser, width, origin, katex) as page:
                        if width == 1440:
                            desktop(page, origin, folder)
                        else:
                            mobile(page, origin, folder, width, args.negative_control)
                if args.negative_control != "narrow-number":
                    captured = {}
                    with browser_page(browser, 1440, origin, katex) as page:
                        for phase in ("captured", "after-edit"):
                            for paper in evidence.PAPERS:
                                name = f"{phase}-{paper.lower()}"
                                if name not in selected:
                                    continue
                                with run_case(name) as folder:
                                    if name == "captured-a4":
                                        commands = evidence.pdf_tools()
                                        prepare_print_report(page, origin)
                                    if name == "after-edit-a4":
                                        edit_after_capture(page, origin)
                                    words, renders = evidence.print_report(
                                        page, folder, paper, commands, args.negative_control
                                    )
                                    if phase == "captured":
                                        captured[paper] = (words, renders)
                                    else:
                                        before_words, before_renders = captured[paper]
                                        assert words == before_words, f"{paper}: PDF text changed after live edit"
                                        assert all(cmp(before, after, shallow=False)
                                                   for before, after in zip(before_renders, renders, strict=True)), (
                                            f"{paper}: rendered PDF pages changed after live edit"
                                        )
                if not args.negative_control and preview is None:
                    # The approved CI driver invokes this entry point for clean runs.
                    # Keep FF-004's cases and control outputs isolated.
                    import_module("calculator-trust").run(
                        browser, browser_page, katex, output / "calculator-trust", index["runner_commit"], evidence.PAPERS
                    )
                    import_module("engineering-decisions").run(
                        browser, browser_page, origin, katex, output / "ff-012-decisions", index["runner_commit"]
                    )
                browser.close()
            assert not args.negative_control, "Negative control unexpectedly passed"
        index["outcome"] = "passed"
        print(f"Bolted Joint evidence {index['outcome']}: {output / 'index.json'}")
    except Exception as error:
        index.update(outcome="failed", error=str(error))
        raise
    finally:
        save_index()


if __name__ == "__main__":
    main()
