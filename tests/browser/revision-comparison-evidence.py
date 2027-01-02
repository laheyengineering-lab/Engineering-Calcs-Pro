"""Capture FF-006's real local comparison and frozen report journeys."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from importlib import import_module
import json
import os
from pathlib import Path
import re
import subprocess
from xml.etree import ElementTree

from playwright.sync_api import expect, sync_playwright

workbench = import_module("workbench-evidence")
printing = import_module("bolted-joint-evidence")
PROJECTS = "formulaFoundry.connectedProjects"
REPORT = "formulaFoundry.projectReport"


def print_frozen(page, folder, phase):
    tools = printing.pdf_tools()
    reports = {}
    viewport = page.viewport_size
    page.emulate_media(media="print")
    try:
        expect(page.locator("#reportControls")).to_be_hidden()
        for paper, dimensions in printing.PAPERS.items():
            path = folder / f"{phase}-{paper.lower()}" / "report.pdf"
            path.parent.mkdir()
            override = page.add_style_tag(content="@page {size: Letter}") if paper == "Letter" else None
            try:
                page.pdf(path=path, prefer_css_page_size=True, print_background=True)
                printable_width = round((dimensions[0] - 2 * printing.SIDE_MARGIN_PT) * 96 / 72)
                page.set_viewport_size({"width": printable_width, "height": viewport["height"]})
                bearings = page.get_by_role("row").filter(
                    has=page.get_by_role("cell", name="L10 bearing life", exact=True)
                ).locator(".report-value-with-unit")
                expect(bearings).to_have_text(["1000 million rev", "125 million rev", "−875 million rev"])
                assert bearings.evaluate_all("""values => values.every(value => {
                    const range = document.createRange();
                    range.selectNodeContents(value);
                    const rect = range.getBoundingClientRect();
                    const cell = value.closest('td').getBoundingClientRect();
                    return range.getClientRects().length === 1 && rect.left >= cell.left - 1
                        && rect.right <= cell.right + 1 && rect.right <= document.documentElement.clientWidth;
                })"""), f"{paper}: split or clipped bearing values"
            finally:
                page.set_viewport_size(viewport)
                if override:
                    override.evaluate("style => style.remove()")
            text = subprocess.check_output([tools["pdftotext"], "-layout", path, "-"], text=True)
            normalized = " ".join(text.split())
            for piece in ("200 W", "300 W", "+100 W (+50%)", "1000 million rev", "125 million rev",
                          "−875 million rev (−87.5%)", "Accepted r1", "Accepted r2", "Source r1", "Source r2",
                          "Before configuration", "After configuration", "Stale", "Current",
                          "Hydraulic power 200 W 300 W +100 W (+50%) Physical change",
                          "L10 bearing life 1000 million rev 125 million rev −875 million rev (−87.5%) Physical change",
                          "Transfer method · Both revisions"):
                assert piece in normalized, (path, piece)
            assert "Accepted r3" not in normalized and "37.037" not in normalized
            boxes = subprocess.check_output([tools["pdftotext"], "-bbox-layout", path, "-"])
            pages = ElementTree.fromstring(boxes).findall(".//pdf:page", printing.PDF_NS)
            assert pages
            for sheet in pages:
                width, height = float(sheet.get("width")), float(sheet.get("height"))
                assert abs(width - dimensions[0]) < 1 and abs(height - dimensions[1]) < 1
                words = sheet.findall(".//pdf:word", printing.PDF_NS)
                assert words, f"Blank page in {path}"
                for word in words:
                    left, top, right, bottom = [float(word.get(key)) for key in ("xMin", "yMin", "xMax", "yMax")]
                    assert 40 <= left < right <= width - 40 and 47 <= top < bottom <= height - 8, (path, word.text)
            subprocess.run([tools["pdftoppm"], "-r", "110", "-png", path, path.parent / "page"], check=True)
            assert len(list(path.parent.glob("page-*.png"))) == len(pages)
            reports[paper] = {"path": str(path.relative_to(folder)), "paper": paper, "pages": len(pages), "text": text}
    finally:
        page.emulate_media(media="screen")
    return reports


def upload(locator, content):
    locator.set_input_files({"name": "revision.json", "mimeType": "application/json", "buffer": content})


def stored(page, key):
    return page.evaluate("key => localStorage.getItem(key)", key)


def persisted_state(page):
    return page.evaluate("keys => keys.map(key => localStorage.getItem(key))", [PROJECTS, REPORT])


def verify_transfer_startup(browser, base):
    """Exercise the cold 320px page while its actual initialization script is pending."""
    context = workbench.context(browser, 320)
    page = context.new_page()
    projects_url = base + "/projects.html"
    script = "**/js/projects-page.js"
    held = []
    page.route(script, lambda route: held.append(route))
    save = page.get_by_role("button", name="Save fluid example")
    review = page.get_by_role("button", name="Review pump transfer")
    try:
        with page.expect_request(script):
            page.goto(projects_url, wait_until="commit")
        for control in (save, review):
            expect(control).to_be_disabled()
            control.scroll_into_view_if_needed()
            box = control.bounding_box()
            page.touchscreen.tap(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        expect(page).to_have_url(projects_url)
        assert persisted_state(page) == [None, None]

        held.pop().continue_()
        expect(save).to_be_enabled()
        expect(review).to_be_disabled()
        save.tap()
        expect(page.locator("#fluid .source")).to_contain_text(re.compile(r"\br1\b"))
        before_review = persisted_state(page)
        fluid = json.loads(before_review[0])[0]["fluid"]
        assert len(fluid["sources"]) == 1 and fluid["accepted"] == []

        review.tap()
        expect(page.locator("#projects dialog")).to_be_visible()
        expect(page).to_have_url(projects_url)
        assert persisted_state(page) == before_review
    finally:
        for route in held:
            route.abort()
        context.close()


def check_bearing_difference(cell, width):
    signed_value = "−962.96296"
    expect(cell).to_have_text(signed_value + " million rev (−96.3%)")

    def intact():
        return cell.evaluate("""(cell, value) => {
            const first = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT).nextNode();
            const range = document.createRange();
            range.setStart(first, 0);
            range.setEnd(first, value.length);
            const rects = range.getClientRects();
            const bounds = cell.getBoundingClientRect();
            return first.data.startsWith(value) && rects.length === 1 && rects[0].width > 0 &&
                rects[0].left >= bounds.left - 1 && rects[0].right <= bounds.right + 1;
        }""", signed_value)

    assert intact(), f"{width}: bearing difference digits split or clipped"
    if width == 320:
        # Exercise wider font metrics, then verify that the same check catches a split.
        saved_style = cell.get_attribute("style")
        try:
            cell.evaluate("cell => { cell.style.fontSize = '1.15em'; }")
            assert intact(), "320: bearing difference digits split or clipped with wider font metrics"
            cell.evaluate("""cell => {
                cell.style.width = '7ch';
                cell.querySelector('span').style.whiteSpace = 'normal';
            }""")
            assert not intact(), "320: split-digit control was not detected"
        finally:
            cell.evaluate("""(cell, style) => {
                if (style === null) cell.removeAttribute('style');
                else cell.setAttribute('style', style);
                cell.querySelector('span')?.removeAttribute('style');
            }""", saved_style)


def capture(panel, page, width, folder, name):
    workbench.check_width(page, width)
    problems = panel.evaluate("""panel => [...panel.querySelectorAll('select, button, li, dd')].flatMap(node => {
        if (!node.checkVisibility()) return [];
        const bounds = node.getBoundingClientRect();
        if (bounds.left < 0 || bounds.right > document.documentElement.clientWidth ||
            node.scrollWidth > node.clientWidth + 1) return [node.textContent];
        return [];
    })""")
    assert not problems, (width, problems)
    panel.screenshot(path=folder / (name + ".png"), animations="disabled")
    return name + ".png"


def journey(browser, base, width, folder):
    context = workbench.context(browser, width)
    touch = width != 1440
    page = context.new_page()
    page.clock.set_fixed_time("2025-01-01T12:00:00Z")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    report_page = context.new_page()
    report_page.on("pageerror", lambda error: errors.append(str(error)))
    screenshots = []

    def activate(locator):
        locator.tap() if touch else locator.click()

    def open_comparison(kind):
        panel = page.locator(f"#{kind} .revision-comparison")
        activate(panel.locator(":scope > summary"))
        return panel

    def save_example(kind, revision):
        example = page.locator(f"#{kind} .example")
        expect(example).to_be_enabled()
        activate(example)
        expect(page.locator(f"#{kind} .source")).to_contain_text(re.compile(rf"\br{revision}\b"))

    def transfer(kind, confirm=True):
        review_button = page.locator(f"#{kind} > form button")
        expect(review_button).to_be_enabled()
        before = persisted_state(page)
        activate(review_button)
        review = page.locator("#projects dialog")
        expect(review).to_be_visible()
        if not confirm:
            review.evaluate("""dialog => {
                dialog.removeAttribute('data-close-observed');
                dialog.addEventListener('close', () => { dialog.dataset.closeObserved = 'yes'; }, { once: true });
            }""")
        activate(review.get_by_role("button", name="Confirm transfer" if confirm else "Cancel"))
        expect(review).to_be_hidden()
        if not confirm:
            expect(review).to_have_attribute("data-close-observed", "yes")
            assert persisted_state(page) == before, "Canceled transfer changed project or report storage"
            return

        # Closing the dialog queues the handler that persists the accepted transfer.
        project_id = page.locator("#library").input_value()
        original = json.loads(before[0])
        pair = next(project[kind] for project in original if project["id"] == project_id)
        revision, source_revision = len(pair["accepted"]) + 1, len(pair["sources"])
        page.wait_for_function("""([key, id, kind, revision, sourceRevision]) => {
            const project = JSON.parse(localStorage.getItem(key)).find(item => item.id === id);
            const accepted = project?.[kind].accepted;
            return accepted?.length === revision && accepted.at(-1).acceptedRevision === revision
                && accepted.at(-1).sourceRevision === sourceRevision;
        }""", arg=[PROJECTS, project_id, kind, revision, source_revision])
        after = persisted_state(page)
        saved = json.loads(after[0])
        saved_pair = next(project[kind] for project in saved if project["id"] == project_id)
        saved_pair["accepted"].pop()
        assert saved == original, f"Confirming {kind} r{revision} changed data outside the appended transfer"
        assert after[1] == before[1], f"Confirming {kind} r{revision} changed saved reports"
        return after

    def fluid_source(pressure, unit):
        # Build a portable workflow file and exercise the normal upload and transfer UI.
        raw = page.evaluate("""([pressure, unit]) => {
            const file = JSON.parse(ConnectedProjects.example('fluid', 2));
            const inputs = file.project.configurations[0].inputs;
            inputs.elevation = pressure / (1000 * 9.80665);
            inputs.units.pressure = unit;
            return JSON.stringify(file);
        }""", [pressure, unit]).encode()
        upload(page.locator("#fluid input[type=file]"), raw)
        return raw

    def field(panel, label):
        return panel.locator(".comparison-row").filter(has=page.get_by_role("heading", name=label, exact=True))

    def report():
        workbench.visit(report_page, base + "/report.html")
        expect(report_page.locator(".report-entry")).to_have_count(3)
        expect(report_page.get_by_role("heading", name=re.compile(r"Pump power revision comparison"))).to_be_visible()
        expect(report_page.get_by_role("heading", name=re.compile(r"Bearing life revision comparison"))).to_be_visible()
        workbench.check_width(report_page, width)

    try:
        workbench.visit(page, base + "/index.html")
        activate(page.get_by_role("link", name="Connected Engineering Projects").first)
        expect(page).to_have_url(base + "/projects.html")
        save_example("fluid", 1)
        transfer("fluid")
        panel = open_comparison("fluid")
        expect(panel.get_by_text("Accept two destination revisions", exact=False)).to_be_visible()
        activate(panel.locator(":scope > summary"))
        activate(page.locator("#fluid .history article button"))
        expect(page.locator("#status")).to_have_text("Report snapshot saved.")

        fluid_source(150000, "kPa")
        expect(page.locator("#fluid .source")).to_contain_text("r2")
        transfer("fluid", confirm=False)
        expect(page.locator("#fluid .history article")).to_have_count(1)
        expect(page.locator("#fluid .history")).to_contain_text("Stale")
        before_compare = transfer("fluid")
        panel = open_comparison("fluid")
        expect(panel.locator(".comparison-before")).to_have_value("1")
        expect(panel.locator(".comparison-after")).to_have_value("2")
        expect(panel.locator(".comparison-references")).to_contain_text(re.compile(r"Stale.*Current", re.S))
        expect(field(panel, "Hydraulic power").locator("dd")).to_have_text([
            "200 W", "300 W", "+100 W (+50%)", "Physical change"
        ])
        screenshots.append(capture(panel, page, width, folder, "pump-forward"))
        activate(panel.get_by_role("button", name="Swap before and after"))
        expect(field(panel, "Hydraulic power").locator("dd")).to_have_text([
            "300 W", "200 W", "−100 W (−33.33%)", "Physical change"
        ])
        screenshots.append(capture(panel, page, width, folder, "pump-reversed"))
        panel.locator(".comparison-after").select_option("2")
        expect(panel.get_by_role("status")).to_have_text("Choose two different saved revisions.")
        expect(panel.get_by_role("button", name="Add comparison to Project Report")).to_be_hidden()
        panel.locator(".comparison-before").select_option("1")
        assert persisted_state(page) == before_compare, "Comparison changed saved project or report bytes"
        activate(panel.get_by_role("button", name="Add comparison to Project Report"))
        expect(page.locator("#status")).to_have_text("Comparison snapshot saved.")

        save_example("shaft", 1)
        transfer("shaft")
        page.locator("#shaft input").first.fill("4000")
        save_example("shaft", 2)
        page.locator("#shaft [name=speed]").fill("1000")
        transfer("shaft")
        shaft = open_comparison("shaft")
        expect(field(shaft, "L10 bearing life").locator("dd")).to_have_text([
            "1000 million rev", "125 million rev", "−875 million rev (−87.5%)", "Physical change"
        ])
        expect(field(shaft, "L10 operating life").locator("dd")).to_have_text([
            "Unavailable", "2083.3333 h", "Unavailable", "Added"
        ])
        screenshots.append(capture(shaft, page, width, folder, "bearing"))
        activate(shaft.get_by_role("button", name="Add comparison to Project Report"))

        frozen = stored(page, REPORT)
        project = json.loads(stored(page, PROJECTS))[0]
        report()
        captured = print_frozen(report_page, folder, "captured") if not touch else {}

        bar_file = fluid_source(100000, "bar")
        expect(page.locator("#fluid .source")).to_contain_text("r3")
        before_unit_only = transfer("fluid")
        expect(panel.locator(".comparison-after")).to_have_value("2")
        expect(panel.locator(".comparison-references")).not_to_contain_text("Current")
        panel.locator(".comparison-after").select_option("3")
        expect(field(panel, "Required pressure rise").locator("dd")).to_have_text([
            "100 kPa", "100 kPa (1 bar saved)", "0 kPa (0%)", "Unit-only change"
        ])
        expect(field(panel, "Hydraulic power").locator("dd")).to_have_text(["200 W", "200 W", "0 W (0%)", "Unchanged"])
        screenshots.append(capture(panel, page, width, folder, "unit-only"))
        assert persisted_state(page) == before_unit_only, "Unit-only comparison changed project or report storage"

        page.locator("#shaft input").first.fill("6000")
        save_example("shaft", 3)
        page.locator("#shaft [name=side]").select_option("b")
        before_changed_assumption = transfer("shaft")
        shaft.locator(".comparison-after").select_option("3")
        expect(field(shaft, "Shaft support")).to_contain_text("Changed assumption")
        expect(field(shaft, "Equivalent radial load P")).to_contain_text("Incompatible quantity")
        check_bearing_difference(field(shaft, "L10 bearing life").locator("dd").nth(2), width)
        screenshots.append(capture(shaft, page, width, folder, "changed-assumption"))
        assert persisted_state(page) == before_changed_assumption, "Bearing comparison changed project or report storage"

        raw = stored(page, PROJECTS)
        current = json.loads(raw)[0]
        for kind in ("shaft", "fluid"):
            assert current[kind]["accepted"][:2] == project[kind]["accepted"]
        assert stored(page, REPORT) == frozen
        # Unsupported solver imports are reported at the existing FF-002 validation boundary.
        future = json.loads(bar_file)
        future["modelVersion"] = 2
        upload(page.locator("#fluid input[type=file]"), json.dumps(future).encode())
        expect(page.locator("#status")).to_contain_text("version is unsupported")
        assert stored(page, PROJECTS) == raw
        with page.expect_download() as pending:
            activate(page.locator("#export"))
        portable = pending.value.path().read_bytes()
        assert json.loads(portable) == current
        wrong = json.loads(portable)
        wrong["fluid"]["accepted"][1]["outputs"][0]["value"] = 0
        upload(page.locator("#import"), json.dumps(wrong).encode())
        expect(page.locator("#status")).to_have_text("Inconsistent transfer or result.")
        assert stored(page, PROJECTS) == raw
        page.locator("#metadata [name=title]").fill("Changed after capture")
        activate(page.locator("#metadata button"))
        with page.expect_event("dialog") as replacement:
            upload(page.locator("#import"), portable)
        replacement.value.dismiss()
        expect(page.locator("#metadata [name=title]")).to_have_value("Changed after capture")
        with page.expect_event("dialog") as replacement:
            upload(page.locator("#import"), portable)
        replacement.value.accept()
        expect(page.locator("#metadata [name=title]")).to_have_value(current["title"])
        panel = open_comparison("fluid")
        expect(panel.locator(".comparison-after")).to_have_value("3")
        expect(field(panel, "Hydraulic power")).to_contain_text("−100 W (−33.33%)")
        assert stored(page, REPORT) == frozen

        report()
        verify_frozen_bearing_table(report_page, width, folder)
        screenshots.append(workbench.capture(report_page, folder, "frozen-report"))
        after = print_frozen(report_page, folder, "after-edit") if not touch else {}
        pdfs = []
        for paper, previous in captured.items():
            latest = after[paper]
            assert previous.pop("text") == latest.pop("text")
            assert previous["pages"] == latest["pages"]
            for image in (folder / previous["path"]).parent.glob("page-*.png"):
                assert image.read_bytes() == (folder / latest["path"]).with_name(image.name).read_bytes()
            pdfs.extend([previous, latest])
        assert not errors, errors
        return {"width": width, "touch": touch, "path": folder.name, "screenshots": screenshots, "pdfs": pdfs}
    finally:
        context.close()


def verify_frozen_bearing_table(page, width, folder):
    heading = page.get_by_role("heading", name=re.compile(r"Bearing life revision comparison"))
    entry = page.locator(".report-entry").filter(has=heading)
    table = entry.get_by_role("table", name="Compared quantities", exact=True)
    expect(table.get_by_role("columnheader")).to_have_text(["Field", "Before", "After", "Difference", "Change"])
    bearing = table.get_by_role("row").filter(has=page.get_by_role("cell", name="L10 bearing life", exact=True))
    expect(bearing.get_by_role("cell")).to_have_text([
        "L10 bearing life", "1000 million rev", "125 million rev", "−875 million rev (−87.5%)", "Physical change"
    ])
    for label in (table.get_by_role("columnheader", name="Field"), table.get_by_role("cell", name="Equivalent radial load P")):
        assert label.evaluate(r"""cell => {
            const text = cell.firstChild;
            const range = document.createRange();
            return [...text.data.matchAll(/\S+/g)].every(word => {
                range.setStart(text, word.index);
                range.setEnd(text, word.index + word[0].length);
                return range.getClientRects().length === 1;
            });
        }"""), f"{width}: frozen comparison label splits inside a word"

    wrapper = table.locator("..")
    wrapper.scroll_into_view_if_needed()
    wrapper.screenshot(path=folder / "frozen-bearing-table-start.png", animations="disabled")
    if width != 1440:
        expect(entry.get_by_role("region", name="Compared quantities scroll area")).to_be_visible()
        expect(wrapper).to_have_attribute("tabindex", "0")
        wrapper.focus()
        wrapper.press("ArrowRight")
        page.wait_for_function("document.activeElement.scrollLeft > 0")
    difference = bearing.locator(".report-value-with-unit").last
    change = table.get_by_role("columnheader", name="Change", exact=True)
    for target in (difference, change):
        target.evaluate("cell => cell.scrollIntoView({block: 'nearest', inline: 'nearest'})")
        assert target.evaluate("""cell => {
            const bounds = cell.getBoundingClientRect();
            const viewport = cell.closest('.report-table-wrap').getBoundingClientRect();
            return bounds.width > 0 && bounds.left >= viewport.left - 1 && bounds.right <= viewport.right + 1;
        }"""), f"{width}: frozen comparison column is clipped or unreachable"
    if width != 1440:
        wrapper.screenshot(path=folder / "frozen-bearing-table-end.png", animations="disabled")
    wrapper.evaluate("wrapper => { wrapper.scrollLeft = 0; }")
    workbench.check_width(page, width)


def capture_width(base, width, folder):
    # A separate Playwright instance gives each concurrent viewport its own browser and storage.
    folder.mkdir()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--no-sandbox"])
        try:
            if width == 320:
                verify_transfer_startup(browser, base)
            case = journey(browser, base, width, folder)
            print(f"FF-006 browser evidence passed at {width} CSS px", flush=True)
            return browser.version, case
        finally:
            browser.close()


def main(output):
    output.mkdir(parents=True, exist_ok=False)
    index = {
        "assignment": "FF-006", "target": "local", "runner_commit": workbench.git("rev-parse", "HEAD"),
        "runner_worktree_dirty": bool(workbench.git("status", "--porcelain")),
        "browser": {"name": "Chromium", "version": None},
        "run_id": os.environ.get("GITHUB_RUN_ID"), "attempt": os.environ.get("GITHUB_RUN_ATTEMPT"),
        "outcome": "failed", "journeys": [],
    }
    try:
        with workbench.site(workbench.ROOT) as base, ThreadPoolExecutor(max_workers=4) as executor:
            jobs = [executor.submit(capture_width, base, width, output / str(width)) for width in workbench.WIDTHS]
            for job in jobs:
                version, case = job.result()
                assert index["browser"]["version"] in (None, version), "Browser version differed across viewports"
                index["browser"]["version"] = version
                index["journeys"].append(case)
        index["outcome"] = "passed"
    finally:
        (output / "index.json").write_text(json.dumps(index, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    main(parser.parse_args().output.resolve())
