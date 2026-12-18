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
    page.goto(origin + "/workflows/bolted-joint.html")
    expect(page.locator("#worked-example .katex-display")).to_have_count(4)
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


def mobile_comparison(page, output, width):
    comparison = page.locator("#comparison .joint-table")
    expect(page.locator("#comparisonHint")).to_be_visible()
    expect(comparison.get_by_role("rowheader")).to_have_text(["Reference joint (baseline)", "Higher service load"])
    expect(comparison.get_by_role("columnheader")).to_have_count(7)

    # Check rendered text ranges, not just the outer scroller. A word split
    # across lines has multiple rectangles, as does a value split from its unit.
    violations = comparison.evaluate(r"""region => {
        const violations = [];
        for (const cell of region.querySelectorAll('th, td')) {
            const text = cell.firstChild;
            const range = document.createRange();
            const wholeValue = cell.matches('tbody td:nth-child(n+3):nth-child(-n+6)');
            const tokens = wholeValue ? [[text.data]] : [...text.data.matchAll(/\S+/g)];
            for (const token of tokens) {
                range.setStart(text, token.index ?? 0);
                range.setEnd(text, (token.index ?? 0) + token[0].length);
                if (range.getClientRects().length !== 1) violations.push(token[0]);
            }
            if (parseFloat(getComputedStyle(cell).fontSize) < 14) violations.push('small text: ' + text.data);
        }
        return violations;
    }""")
    assert not violations, violations
    comparison.scroll_into_view_if_needed()
    expect(comparison).to_have_js_property("scrollLeft", 0)
    alternatives = page.locator("#alternatives")
    alternatives.evaluate("node => node.scrollIntoView({block: 'center', behavior: 'instant'})")
    alternatives.screenshot(path=output / f"comparison-{width}-left.png", animations="disabled")

    # Drag on the table as a phone user would and verify scrolling stays local.
    bounds = comparison.bounding_box()
    cdp = page.context.new_cdp_session(page)
    y = round(bounds["y"] + bounds["height"] / 2)
    start_x = round(bounds["x"] + bounds["width"] * 0.8)
    end_x = round(bounds["x"] + bounds["width"] * 0.25)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": start_x, "y": y}]})
    for i in range(1, 7):
        x = round(start_x + (end_x - start_x) * i / 6)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": y}]})
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.wait_for_function("document.querySelector('#comparison .joint-table').scrollLeft > 40")
    cdp.detach()
    # Let the touch fling settle before moving to exact columns for the captures.
    comparison.evaluate("""region => new Promise(resolve => {
        let last = region.scrollLeft;
        let stillFrames = 0;
        function check() {
            const current = region.scrollLeft;
            stillFrames = current === last ? stillFrames + 1 : 0;
            last = current;
            if (stillFrames >= 6) resolve();
            else requestAnimationFrame(check);
        }
        requestAnimationFrame(check);
    })""")
    assert page.evaluate("window.scrollX") == 0

    cells = comparison.locator("tbody tr").last.locator("td")
    for index, value in [(1, "12.4998 kN"), (2, "0.0008 kN"), (4, "12.5 kN"), (3, "215.513793 MPa")]:
        cell = cells.nth(index)
        expect(cell).to_have_text(value)
        cell.evaluate("""cell => cell.scrollIntoView({block: 'nearest', inline: 'center', behavior: 'instant'})""")
        heading = comparison.get_by_role("columnheader").nth(index + 1)
        for visible in [heading, cell]:
            assert visible.evaluate("""cell => {
                const region = cell.closest('.joint-table').getBoundingClientRect();
                const range = document.createRange();
                range.selectNodeContents(cell);
                const text = range.getBoundingClientRect();
                return text.left >= region.left && text.right <= region.right;
            }"""), visible.inner_text()
    comparison.screenshot(path=output / f"comparison-{width}-values.png", animations="disabled")


def mobile(page, origin, output, width):
    page.goto(origin + "/workflows/bolted-joint.html")
    expect(page.locator("#worked-example .katex-display")).to_have_count(4)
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
        const labels = [...svg.querySelectorAll('[data-forces] text, .ff-leader text')];
        return labels.flatMap(label => {
            const rect = label.getBoundingClientRect();
            const fontSize = parseFloat(getComputedStyle(label).fontSize) * svg.getScreenCTM().a;
            return fontSize >= 11 && rect.left >= box.left && rect.right <= box.right
                && rect.top >= box.top && rect.bottom <= box.bottom
                ? [] : [{text: label.textContent, fontSize, labelBounds: rect.toJSON(), scene: box.toJSON()}];
        });
    }""")
    assert not unreadable, unreadable

    page.locator("#units").select_option("kilonewtons")
    mobile_comparison(page, output, width)
    assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")


def main():
    output = Path(sys.argv[1]).resolve()
    output.mkdir(parents=True, exist_ok=True)
    katex = Path(os.environ["FORMULA_FOUNDRY_KATEX_DIR"])
    with site() as origin, sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
        for width in [1440, 320, 390, 430]:
            touch = width != 1440
            context = browser.new_context(viewport={"width": width, "height": 900},
                                          is_mobile=touch, has_touch=touch)
            context.route("**/katex@0.16.11/dist/**", lambda route:
                          route.fulfill(path=katex / route.request.url.split("/dist/")[1]))
            page = context.new_page()
            page.set_default_timeout(6000)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("dialog", lambda dialog: dialog.accept())
            if touch:
                mobile(page, origin, output, width)
            else:
                desktop(page, origin, output)
            assert not errors, errors
            context.close()
        browser.close()


if __name__ == "__main__":
    main()
