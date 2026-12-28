"""Synthetic FF-008 catalog, editing, portability and immutable print journeys."""
import argparse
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
ROOT = workbench.ROOT
WIDTHS = workbench.WIDTHS
FIXTURES = ROOT / "tests" / "fixtures"


def print_frozen(page, folder, phase):
    tools = printing.pdf_tools()
    pdfs = {}
    page.emulate_media(media="print")
    try:
        expect(page.locator("#reportControls")).to_be_hidden()
        for paper, dimensions in printing.PAPERS.items():
            path = folder / f"{phase}-{paper.lower()}" / "report.pdf"
            path.parent.mkdir()
            style = page.add_style_tag(content="@page {size: Letter}") if paper == "Letter" else None
            try:
                page.evaluate("document.fonts.ready")
                page.pdf(path=path, prefer_css_page_size=True, print_background=True)
            finally:
                if style:
                    style.evaluate("node => node.remove()")
            text = subprocess.check_output([tools["pdftotext"], "-layout", path, "-"], text=True)
            normalized = " ".join(text.split())
            for expected in ["Single pin in bore", "10.000 to 10.020", "9.970 to 9.990", "0.005 to 0.025 mm",
                             "Pin through two plates", "0.12 to 0.12 mm", "0.03 to 0.03 mm", "Overlapping",
                             "Stepped pin in stepped bore", "11.75 to 11.85 mm", "0.05 to 0.35 mm",
                             "4.03 to 4.06 mm", "Advanced axial chain", "0.55 to 1.45 mm", "Spacer"]:
                assert expected in normalized, (path, expected)
            assert "12.15 to 12.25" not in normalized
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
            images = sorted(path.parent.glob("page-*.png"))
            assert len(images) == len(pages)
            pdfs[paper] = {"path": str(path.relative_to(folder)), "paper": paper, "pages": len(pages), "text": text}
    finally:
        page.emulate_media(media="screen")
    return pdfs


def layout(page, width):
    workbench.check_width(page, width)
    issues = page.evaluate("""() => {
        const issues = [];
        for (const node of document.querySelectorAll('#main button, #main select, #main input')) {
            if (!node.checkVisibility()) continue;
            const box = node.getBoundingClientRect();
            if (box.height < 44 || box.left < 0 || box.right > innerWidth) issues.push(node.id || node.textContent);
        }
        for (const label of document.querySelectorAll('#section svg text')) {
            const bounds = label.closest('svg').getBoundingClientRect(), box = label.getBoundingClientRect();
            if (box.left < bounds.left-1 || box.right > bounds.right+1 || box.top < bounds.top-1 ||
                box.bottom > bounds.bottom+1) issues.push('clipped: '+label.textContent);
        }
        return issues;
    }""")
    assert not issues, issues


def download(page, selector):
    with page.expect_download() as pending:
        page.locator(selector).click()
    return pending.value.path().read_bytes()


def legacy_token_issues(table):
    return table.evaluate("""table => {
        const port = table.closest('.report-table-wrap');
        const left = port.getBoundingClientRect().left + port.clientLeft;
        const right = Math.min(left + port.clientWidth, document.documentElement.clientWidth);
        return [...table.tBodies[0].rows].flatMap((row, index) =>
            [2, 3, 4, 5].flatMap(column => {
                const cell = row.cells[column];
                const range = document.createRange();
                range.selectNodeContents(cell);
                const rects = [...range.getClientRects()].filter(rect => rect.width && rect.height);
                const box = cell.getBoundingClientRect();
                const text = cell.textContent;
                if (!cell.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}) || !rects.length) {
                    return [{row: index, text, issue: 'hidden'}];
                }
                if (rects.length !== 1) return [{row: index, text, issue: 'wrapped'}];
                const rect = rects[0];
                if (rect.left < Math.max(left, box.left) - 1 || rect.right > Math.min(right, box.right) + 1
                    || rect.top < box.top - 1 || rect.bottom > box.bottom + 1) {
                    return [{row: index, text, issue: 'clipped'}];
                }
                return [];
            }));
    }""")


def verify_legacy_report(page, width):
    entry = page.locator(".report-entry")
    expect(entry.get_by_role("heading", name=re.compile(r"Linear Tolerance Stack · Baseline"))).to_be_visible()
    for label, value in [("Minimum gap", "0.55"), ("Maximum gap", "1.45")]:
        row = entry.get_by_role("row").filter(has=page.get_by_role("cell", name=label, exact=True))
        expect(row.locator("td")).to_have_text([label, value, "mm"])
    expect(entry.locator('[data-diagram-id="linear-tolerance-stack"]')).to_be_visible()
    table = entry.get_by_role("table", name="Ordered dimensions")
    expect(table.locator("tbody td")).to_have_text([
        "1. Opening A", "+ (adds)", "mm", "10", "-0.1", "0.2",
        "2. Opening B", "+ (adds)", "mm", "5", "-0.05", "0.05",
        "3. Insert", "− (subtracts)", "mm", "14", "-0.2", "0.3",
    ])
    page.evaluate("document.fonts.ready")
    workbench.check_width(page, width)
    assert not (issues := legacy_token_issues(table)), (width, issues)
    if width == 1440:
        return
    # Remove only the correction to reproduce the archived mobile layout.
    table.evaluate("table => table.classList.remove('report-axial-ordered')")
    try:
        wrapped = [(issue["row"], issue["text"]) for issue in legacy_token_issues(table)
                   if issue["issue"] == "wrapped"]
        assert all((row, "mm") in wrapped for row in range(3)), (width, wrapped)
        if width == 320:
            assert any((1, deviation) in wrapped for deviation in ("-0.05", "0.05")), (width, wrapped)
    finally:
        table.evaluate("table => table.classList.add('report-axial-ordered')")
    assert not (issues := legacy_token_issues(table)), (width, issues)


def journey(browser, base, width, folder):
    context = workbench.context(browser, width)
    page = context.new_page()
    touch = width != 1440
    errors, screenshots = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def activate(selector):
        item = page.locator(selector)
        item.tap() if touch else item.click()

    def capture(name):
        layout(page, width)
        screenshots.append(workbench.capture(page, folder, name))

    def result(text):
        expect(page.locator("#assessment")).to_be_visible()
        expect(page.locator("#headline, #facts").filter(has_text=text).first).to_be_visible()

    def feature(key):
        activate(f'#parts [data-id="{key}"]')

    def save_report():
        activate("#addReport")
        expect(page.locator("#saveStatus")).to_contain_text("Snapshot added")

    try:
        workbench.visit(page, base + "/index.html#catalog")
        assert page.evaluate("navigator.maxTouchPoints > 0") == touch
        page.locator("#searchInput").fill("pin/hole alignment")
        activate('#workflowResultCards a[href="workflows/assembly-fit.html"]')
        expect(page.locator("#templates button")).to_have_count(4)
        expect(page.locator(".example-box .katex-display")).to_have_count(5)
        expect(page.locator(".katex-error")).to_have_count(0)
        capture("templates")
        activate('[data-template="single"]')
        result("0.01 to 0.05 mm")
        result("0.005 to 0.025")
        save_report()
        page.locator("#target").fill("0.015")
        page.locator("#targetMax").fill("0.040")
        result("Sometimes meets target")
        capture("single")
        page.go_back()
        expect(page.locator("#choose")).to_be_visible()
        activate('[data-template="plates"]')
        result("0.03 to 0.03 mm")
        save_report()
        activate('#section [data-feature="offset"] text')
        expect(page.locator("#min")).to_have_value("0.12")
        capture("free")
        page.locator("#placement").select_option("first")
        result("-0.07 to -0.07 mm")
        capture("constrained")
        page.locator("#placement").select_option("free")
        page.locator("#max").fill("0.15")
        page.locator("#min").fill("0.15")
        result("Exact contact throughout")
        capture("tangent")
        page.locator("#min").fill("0.10")
        page.locator("#max").fill("0.16")
        result("-0.01 to 0.05 mm")
        capture("conditional")
        page.locator("#min").fill("-1")
        expect(page.locator("#addReport")).to_be_disabled()
        expect(page.locator("#assessment")).to_be_hidden()
        capture("invalid")
        page.locator("#min").fill("0.10")
        activate("#back")
        activate('[data-template="axial"]')
        result("0.55 to 1.45 mm")
        save_report()
        feature("a3")
        page.locator("#nominal").fill("15")
        result("-0.45 to 0.45 mm")
        activate('#editor button:has-text("Move earlier")')
        expect(page.locator("#parts button").nth(1)).to_have_attribute("data-id", "a3")
        result("-0.45 to 0.45 mm")
        capture("axial")
        activate("#back")
        activate('[data-template="stepped"]')
        feature("projection")
        result("0.05 to 0.35 mm")
        result("4.03 to 4.06 mm")
        capture("stepped")
        save_report()
        activate("#report a")
        expect(page.locator(".report-entry")).to_have_count(4)
        expect(page.locator(".report-entry svg[data-diagram-id]")).to_have_count(4)
        workbench.check_width(page, width)
        before = download(page, "#exportProject")
        captured = print_frozen(page, folder, "captured") if not touch else {}
        page.go_back(wait_until="domcontentloaded")
        result("0.05 to 0.35 mm")
        activate("#copy")
        page.locator("#altName").fill("Longer projection")
        feature("projection")
        page.locator("#max").fill("12.25")
        page.locator("#min").fill("12.15")
        result("-0.35 to -0.05 mm")
        expect(page.locator("#compare > div").first).to_contain_text("0.05 to 0.35 mm")
        capture("alternative")
        activate("#save")
        portable = download(page, "#export")
        workbench.visit(page, base + "/index.html#catalog")
        page.locator("#searchInput").fill("stepped bore")
        activate('#workflowResultCards a[href="workflows/assembly-fit.html"]')
        activate("#restore")
        result("Bottom-out before seat")
        expect(page.locator("#altName")).to_have_value("Longer projection")
        page.locator("#config").select_option("baseline")
        feature("projection")
        expect(page.locator("#min")).to_have_value("11.75")
        result("0.05 to 0.35 mm")
        capture("returning")
        # Change the originally captured configuration too, then restore both
        # configurations from a portable file.
        page.locator("#max").fill("12.25")
        page.locator("#min").fill("12.15")
        result("-0.35 to -0.05 mm")
        page.locator("#file").set_input_files({"name": "v2.json", "mimeType": "application/json", "buffer": portable})
        expect(page.locator("#config")).to_have_value("alternative")
        result("-0.35 to -0.05 mm")
        activate("#report a")
        expect(page.locator(".report-entry")).to_have_count(4)
        assert json.loads(download(page, "#exportProject")) == json.loads(before)
        workbench.check_width(page, width)
        assert page.evaluate("""() => [...document.querySelectorAll('.report-table td:last-child')]
            .filter(cell=>cell.textContent==='mm').every(cell=>{
              const r=document.createRange(); r.selectNodeContents(cell); return r.getClientRects().length===1;
            })""")
        screenshots.append(workbench.capture(page, folder, "frozen-report"))
        after = print_frozen(page, folder, "after-edit") if not touch else {}
        pdfs = []
        for paper, first in captured.items():
            second = after[paper]
            assert first.pop("text") == second.pop("text")
            assert first["pages"] == second["pages"]
            for image in (folder / first["path"]).parent.glob("page-*.png"):
                assert image.read_bytes() == (folder / second["path"]).with_name(image.name).read_bytes()
            pdfs.extend([first, second])

        page.once("dialog", lambda dialog: dialog.accept())
        page.locator("#projectFile").set_input_files({"name": "frozen.json", "mimeType": "application/json", "buffer": before})
        expect(page.locator("#reportStatus")).to_contain_text("Project imported and saved")
        expect(page.locator(".report-entry svg[data-diagram-id]")).to_have_count(4)
        page.once("dialog", lambda dialog: dialog.accept())
        page.locator("#projectFile").set_input_files(FIXTURES / "axial-report-v1.json")
        expect(page.locator(".report-entry")).to_have_count(1)
        verify_legacy_report(page, width)
        archived = json.loads((FIXTURES / "axial-report-v1.json").read_text())
        assert json.loads(download(page, "#exportProject")) == archived
        screenshots.append(workbench.capture(page, folder, "legacy-report"))
        activate(".report-source-link")
        expect(page).to_have_url(re.compile(r"assembly-fit\.html\?template=axial$"))
        page.locator("#file").set_input_files(FIXTURES / "axial-v1.json")
        expect(page.locator("#rowName")).to_have_value("Opening A")
        result("0.55 to 1.45 mm")
        capture("legacy-import")
        assert not errors, errors
        return {"width": width, "touch": touch, "path": folder.name, "screenshots": screenshots, "pdfs": pdfs}
    finally:
        context.close()


def main(output):
    output.mkdir(parents=True, exist_ok=False)
    with workbench.site(ROOT) as base, sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--no-sandbox"])
        index = {
            "assignment": "FF-008", "target": "local", "runner_commit": workbench.git("rev-parse", "HEAD"),
            "runner_worktree_dirty": bool(workbench.git("status", "--porcelain")),
            "browser": {"name": "Chromium", "version": browser.version},
            "run_id": os.environ.get("GITHUB_RUN_ID"), "attempt": os.environ.get("GITHUB_RUN_ATTEMPT"),
            "outcome": "failed", "journeys": [],
        }
        try:
            for width in WIDTHS:
                folder = output / str(width)
                folder.mkdir()
                index["journeys"].append(journey(browser, base, width, folder))
            index["outcome"] = "passed"
        finally:
            (output / "index.json").write_text(json.dumps(index, indent=2) + "\n")
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    main(parser.parse_args().output.resolve())
