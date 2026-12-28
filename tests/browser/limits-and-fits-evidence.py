"""Exercise FF-007 through the public catalog, calculator, Press Fit, and print report."""
import argparse
from importlib import import_module
import json
from math import isclose
import os
from pathlib import Path
import re
import subprocess
from xml.etree import ElementTree

from playwright.sync_api import expect, sync_playwright

workbench = import_module("workbench-evidence")
print_evidence = import_module("bolted-joint-evidence")
WIDTHS = workbench.WIDTHS
ROOT = workbench.ROOT
REPORT_ROWS = {
    "Hole nominal diameter": "10.000", "Hole lower deviation": "0",
    "Hole upper deviation": "+0.020", "Shaft nominal diameter": "9.980",
    "Shaft symmetric tolerance (±)": "0.010", "Target minimum clearance": "0.010",
    "Target maximum clearance": "0.050",
    "Hole diameter minimum": "10.000", "Hole diameter maximum": "10.020",
    "Shaft diameter minimum": "9.970", "Shaft diameter maximum": "9.990",
    "Nominal clearance": "0.020", "Diametral clearance minimum": "0.010",
    "Diametral clearance maximum": "0.050", "Coaxial radial clearance minimum": "0.005",
    "Coaxial radial clearance maximum": "0.025",
    "Allowable shaft minimum ≥": "9.970", "Allowable shaft maximum ≤": "9.990",
}
SECTION_VALUES = {
    "holeNominal": "Nominal Ø10.000 mm", "holeMin": "Min Ø10.000 mm", "holeMax": "Max Ø10.020 mm",
    "shaftNominal": "Nominal Ø9.980 mm", "shaftMin": "Min Ø9.970 mm", "shaftMax": "Max Ø9.990 mm",
}


def diagram_labels(host, values):
    for name, text in values.items():
        expect(host.locator(f'[data-fit-dimension="{name}"]')).to_have_text(text)


def exact_option(page, width, css):
    item = page.locator(css)
    item.tap() if width != 1440 else item.click()


def enter_limits(page, feature, low, high, *, unit="mm"):
    page.locator(f"#{feature}-mode").select_option("limits")
    page.locator(f"#{feature}-nominal").fill("")
    page.locator(f"#{feature}-unit").select_option(unit)
    page.locator(f"#{feature}-min").fill(low)
    page.locator(f"#{feature}-max").fill(high)


def check_result(page, label, range_text):
    expect(page.locator("#result h3")).to_have_text(label)
    expect(page.locator("#result .result-value")).to_have_text(range_text)


def check_plot(page, expected):
    plot = page.locator("#fitPlot")
    zero = float(plot.locator("[data-fit-zero]").get_attribute("x1"))
    expect(plot.locator("[data-fit-axis-zero]")).to_have_text("0")
    expect(plot.get_by_text("Common scale (mm)", exact=True)).to_be_visible()
    positions = {}
    for name, values in expected.items():
        row = plot.locator(f'[data-fit-zone="{name}"]')
        positions[name] = tuple(float(row.locator(f'[data-endpoint="{which}"]').get_attribute("cx"))
                                for which in ("min", "max"))
        for value, x in zip(values, positions[name]):
            if value == 0:
                assert isclose(x, zero, abs_tol=1e-8)
            else:
                assert (x > zero) == (value > 0)
    ratios = [(x - zero) / value for name, values in expected.items()
              for value, x in zip(values, positions[name]) if value != 0]
    assert all(isclose(ratio, ratios[0], rel_tol=1e-8) for ratio in ratios), positions
    return positions


def fit_layout(page, width):
    workbench.check_width(page, width)
    errors = page.evaluate("""() => {
        const errors = [];
        for (const svg of document.querySelectorAll("#fitSection svg, #fitPlot svg")) {
            if (!svg.checkVisibility()) continue;
            const viewport = svg.getBoundingClientRect();
            for (const label of svg.querySelectorAll("text")) {
                const r = label.getBoundingClientRect();
                if (r.left < viewport.left - 1 || r.right > viewport.right + 1
                    || r.top < viewport.top - 1 || r.bottom > viewport.bottom + 1) {
                    errors.push("Diagram label clipped: " + label.textContent);
                }
            }
        }
        const width = document.documentElement.clientWidth;
        for (const node of document.querySelectorAll("#fitForm input, #fitForm select, #fitForm button")) {
            if (!node.checkVisibility()) continue;
            const box = node.getBoundingClientRect();
            if (box.height < 44 || box.left < 0 || box.right > width) errors.push("Control unreachable: " + node.id);
        }
        return errors;
    }""")
    assert not errors, errors


def verify_value_and_unit(row, label):
    # Text content alone also passes when each "m" occupies a different line.
    layout = row.evaluate("""row => {
        const [value, unit] = Array.from(row.cells).slice(1);
        const table = row.closest(".report-table-wrap");
        const textRects = cell => {
            const range = document.createRange();
            range.selectNodeContents(cell);
            return [...range.getClientRects()].filter(rect => rect.width && rect.height);
        };
        const values = textRects(value), units = textRects(unit);
        if (values.length !== 1 || units.length !== 1) {
            return { error: "split value or unit", valueLines: values.length, unitLines: units.length };
        }
        const [number] = values, [token] = units;
        const left = table.getBoundingClientRect().left + table.clientLeft;
        const right = left + table.clientWidth;
        const cell = unit.getBoundingClientRect();
        if (number.left < left - 1 || token.right > right + 1
            || token.left < cell.left - 1 || token.right > cell.right + 1
            || number.right > token.left + 1 || Math.abs(number.top - token.top) > 1) {
            return { error: "clipped or misaligned value/unit pair" };
        }
        return null;
    }""")
    assert layout is None, f"{row.page.viewport_size['width']} CSS px, {label}: {layout}"


def verify_report(page):
    expect(page.locator(".report-entry")).to_have_count(1)
    entry = page.locator(".report-entry")
    for label, number in REPORT_ROWS.items():
        row = entry.get_by_role("row").filter(has=page.get_by_role("cell", name=label, exact=True))
        expect(row.locator("td")).to_have_text([label, number, "mm"])
        verify_value_and_unit(row, label)
    results = entry.get_by_role("table", name="Results", exact=True)
    verify_value_and_unit(results.locator("thead tr"), "Results header")
    expect(entry.get_by_text("Guaranteed", exact=True)).to_be_visible()
    diagram_labels(entry.locator('[data-diagram-id="limits-and-fits"]'), SECTION_VALUES)
    expect(entry.locator('[data-diagram-id="limits-and-fits-plot"]')).to_be_visible()


def print_frozen(page, folder, phase):
    commands = print_evidence.pdf_tools()
    pages_by_paper = {}
    page.emulate_media(media="print")
    expect(page.locator("#reportControls")).to_be_hidden()
    try:
        for paper, dimensions in print_evidence.PAPERS.items():
            target = folder / f"{phase}-{paper.lower()}"
            target.mkdir()
            path = target / "report.pdf"
            style = page.add_style_tag(content="@page { size: Letter; }") if paper == "Letter" else None
            try:
                page.evaluate("document.fonts.ready")
                page.pdf(path=path, prefer_css_page_size=True, print_background=True)
            finally:
                if style:
                    style.evaluate("node => node.remove()")
            assert path.read_bytes().startswith(b"%PDF-"), path
            frozen_text = subprocess.check_output([commands["pdftotext"], "-layout", str(path), "-"], text=True)
            for label, value in REPORT_ROWS.items():
                assert re.search(rf"(?m)^\s*{re.escape(label)}\s+{re.escape(value)}\s+mm\s*$", frozen_text), (path, label, value)
            for text in SECTION_VALUES.values():
                assert text in frozen_text, (path, text)
            assert "Signed clearance" in frozen_text and "Common scale (mm)" in frozen_text
            assert "10.030 mm" not in frozen_text and "10.050 mm" not in frozen_text
            bounding_boxes = subprocess.check_output([commands["pdftotext"], "-bbox-layout", str(path), "-"])
            pages = ElementTree.fromstring(bounding_boxes).findall(".//pdf:page", print_evidence.PDF_NS)
            assert pages, path
            for printed_page in pages:
                width, height = float(printed_page.attrib["width"]), float(printed_page.attrib["height"])
                assert abs(width - dimensions[0]) < 1 and abs(height - dimensions[1]) < 1, (paper, width, height)
                words = printed_page.findall(".//pdf:word", print_evidence.PDF_NS)
                assert words, f"{path}: empty printed page"
                for word in words:
                    left, top, right, bottom = (float(word.attrib[key]) for key in ("xMin", "yMin", "xMax", "yMax"))
                    assert 40 <= left < right <= width - 40 and 47 <= top < bottom <= height - 8, (word.text, path)
            subprocess.run([commands["pdftoppm"], "-r", "120", "-png", str(path), str(target / "page")], check=True)
            assert len(list(target.glob("page-*.png"))) == len(pages)
            pages_by_paper[paper] = {
                "paper": paper, "path": str(path.relative_to(folder)), "pages": len(pages), "frozen_text": frozen_text
            }
    finally:
        page.emulate_media(media="screen")
    return pages_by_paper


def verify_transfer_return(page, low, high, clearance):
    page.go_back(wait_until="commit")
    expect(page).to_have_url(re.compile(r"/calculators/limits-and-fits\.html$"))
    expect(page.locator("#hole-mode")).to_have_value("deviations")
    expect(page.locator("#shaft-mode")).to_have_value("limits")
    expect(page.locator("#shaft-unit")).to_have_value("mm")
    expect(page.locator("#shaft-nominal")).to_have_value("9.980")
    expect(page.locator("#shaft-min")).to_be_visible()
    expect(page.locator("#shaft-min")).to_be_editable()
    expect(page.locator("#shaft-max")).to_be_visible()
    expect(page.locator("#shaft-max")).to_be_editable()
    expect(page.locator("#shaft-min")).to_have_value(low)
    expect(page.locator("#shaft-max")).to_have_value(high)
    expect(page.locator("#shaft-tolerance")).to_be_hidden()
    expect(page.locator("#target-mode")).to_have_value("interval")
    expect(page.locator("#target-min")).to_have_value("0.020")
    expect(page.locator("#target-max")).to_have_value("0.030")
    check_result(page, "Interference", clearance)
    page.get_by_role("button", name="Calculate", exact=True).click()
    check_result(page, "Interference", clearance)
    expect(page.locator("#result")).to_contain_text("Never meets target")


def journey(browser, base, width, folder):
    context = workbench.context(browser, width)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    screenshots = []
    try:
        workbench.visit(page, base + "/index.html#catalog")
        page.locator("#searchInput").fill("tolerance zone")
        link = page.locator('a.calculator-card[href="calculators/limits-and-fits.html"]')
        expect(link).to_have_count(1)
        link.tap() if width != 1440 else link.click()
        expect(page).to_have_url(re.compile(r"/calculators/limits-and-fits\.html$"))
        expect(page.locator(".example-box .katex-display")).to_have_count(11)
        expect(page.locator(".example-box .katex-error")).to_have_count(0)
        if width != 1440:
            expect(page.locator("[data-calculator-context-after] + .calculator-context .katex-display")).to_have_count(2)

        exact_option(page, width, "#fitExample")
        check_result(page, "Clearance", "0.010 to 0.050 mm")
        expect(page.locator("#result")).to_contain_text("Guaranteed")
        expect(page.locator("#result")).to_contain_text("0.005 mm")
        expect(page.locator("#result")).to_contain_text("0.025 mm")
        diagram_labels(page.locator("#fitSection"), SECTION_VALUES)
        check_plot(page, {"hole": (0.030, 0.050), "shaft": (0, 0.020), "clearance": (0.010, 0.050)})
        fit_layout(page, width)
        screenshots.append(workbench.capture(page, folder, "clearance-target"))

        page.locator("#target-min").fill("0.015")
        page.locator("#target-max").fill("0.040")
        expect(page.locator("#result")).to_contain_text("Sometimes meets target")
        expect(page.locator("#result")).to_contain_text("Minimum clearance below target minimum")
        expect(page.locator("#result")).to_contain_text("Maximum clearance above target maximum")
        page.locator("#target-min").fill("0.020")
        page.locator("#target-max").fill("0.030")
        expect(page.locator("#result")).to_contain_text("No positive shaft size range")
        page.locator("#target-mode").select_option("minimum")
        page.locator("#target-min").fill("0.010")
        expect(page.locator("#result")).to_contain_text("Guaranteed")
        expect(page.locator("#result")).to_contain_text("9.990 mm")
        exact_option(page, width, "#fitExample")
        exact_option(page, width, ".add-to-report-button")
        expect(page.locator(".report-status")).to_contain_text("Added to the project report")
        report = context.new_page()
        report.on("pageerror", lambda error: errors.append(str(error)))
        workbench.visit(report, base + "/report.html")
        verify_report(report)
        workbench.check_width(report, width)
        before = print_frozen(report, folder, "captured") if width == 1440 else {}

        # Unit identity and entry-mode equivalence, then the independent transition and interference cases.
        page.locator("#hole-mode").select_option("limits")
        check_result(page, "Clearance", "0.010 to 0.050 mm")
        page.locator("#shaft-mode").select_option("limits")
        check_result(page, "Clearance", "0.010 to 0.050 mm")
        page.locator("#target-mode").select_option("none")
        enter_limits(page, "hole", "25.4", "25.4")
        enter_limits(page, "shaft", "1", "1", unit="in")
        check_result(page, "Exact contact throughout", "0.000 to 0.000 mm")
        diagram_labels(page.locator("#fitSection"), {"holeMin": "Min Ø25.400 mm", "shaftMax": "Max Ø1.000 in"})
        check_plot(page, {"hole": (0, 0), "shaft": (0, 0), "clearance": (0, 0)})
        fit_layout(page, width)
        screenshots.append(workbench.capture(page, folder, "mixed-unit-contact"))

        enter_limits(page, "hole", "10.000", "10.020")
        enter_limits(page, "shaft", "10.010", "10.030")
        check_result(page, "Transition", "-0.030 to 0.010 mm")
        check_plot(page, {"hole": (-0.010, 0.010), "shaft": (0, 0.020), "clearance": (-0.030, 0.010)})
        assert page.locator("#fitTransfer button").count() == 1
        fit_layout(page, width)
        screenshots.append(workbench.capture(page, folder, "transition"))

        page.locator("#shaft-min").fill("10.040")
        expect(page.locator("#result")).to_contain_text("minimum must not exceed its maximum")
        expect(page.locator("#fitPlotFigure")).to_be_hidden()
        exact_option(page, width, ".add-to-report-button")
        expect(page.locator(".report-status")).to_contain_text("Nothing to add yet")
        page.locator("#shaft-min").fill("0")
        expect(page.locator("#result")).to_contain_text("limit diameters must be positive")
        fit_layout(page, width)
        screenshots.append(workbench.capture(page, folder, "invalid-limits"))

        enter_limits(page, "shaft", "10.030", "10.050")
        check_result(page, "Interference", "-0.050 to -0.010 mm")
        expect(page.locator("#result")).to_contain_text("0.050 mm")
        diagram_labels(page.locator("#fitSection"), {"shaftMin": "Min Ø10.030 mm", "shaftMax": "Max Ø10.050 mm"})
        check_plot(page, {"hole": (-0.030, -0.010), "shaft": (0, 0.020), "clearance": (-0.050, -0.010)})
        fit_layout(page, width)
        screenshots.append(workbench.capture(page, folder, "interference"))

        expect(page.get_by_role("link", name="Press Fit Calculator", exact=True)).to_have_attribute("href", "press-fit.html")
        exact_option(page, width, "#fitExample")
        page.locator("#target-min").fill("0.020")
        page.locator("#target-max").fill("0.030")
        page.locator("#shaft-mode").select_option("limits")
        page.locator("#shaft-min").fill("10.030")
        page.locator("#shaft-max").fill("10.050")
        page.get_by_role("button", name="Calculate", exact=True).click()
        exact_option(page, width, '#fitTransfer button:has-text("maximum")')
        expect(page).to_have_url(re.compile(r"/calculators/press-fit\.html\?from=limits-and-fits#workbench-inputs$"))
        expect(page.locator("#interferenceUnit")).to_have_value("mm")
        expect(page.locator("#diametralInterference")).to_have_value("0.05")
        for name in ["interfaceDiameter", "hubOuterDiameter", "shaftBoreDiameter", "engagementLength"]:
            expect(page.locator("#" + name)).to_have_value("")
        expect(page.get_by_text("Limits and Fits transferred maximum interference", exact=False)).to_be_visible()
        screenshots.append(workbench.capture(page, folder, "press-fit-transfer", full=False))

        verify_transfer_return(page, "10.030", "10.050", "-0.050 to -0.010 mm")
        screenshots.append(workbench.capture(page, folder, "transfer-return"))

        if width == 1440:
            page.locator("#shaft-min").fill("10.040")
            page.locator("#shaft-max").fill("10.060")
            exact_option(page, width, '#fitTransfer button:has-text("maximum")')
            expect(page.locator("#diametralInterference")).to_have_value("0.06")
            page.locator("#distanceUnit").select_option("mm")
            for name, value in {"interfaceDiameter": "10", "hubOuterDiameter": "20", "shaftBoreDiameter": "0",
                                "engagementLength": "8", "frictionCoefficient": "0.12"}.items():
                page.locator("#" + name).fill(value)
            page.locator("#hubMaterial").select_option("carbon-steel")
            page.locator("#shaftMaterial").select_option("carbon-steel")
            page.get_by_role("button", name="Calculate", exact=True).click()
            expect(page.locator("#result .result-value").first).to_contain_text("450")
            page.reload(wait_until="domcontentloaded")
            expect(page.get_by_text("Limits and Fits transferred maximum interference", exact=False)).to_have_count(0)

            verify_transfer_return(page, "10.040", "10.060", "-0.060 to -0.020 mm")

        report.reload(wait_until="domcontentloaded")
        verify_report(report)
        screenshots.append(workbench.capture(report, folder, "frozen-report"))
        results_image = "frozen-report-results.png"
        results = report.get_by_role("table", name="Results", exact=True)
        results.evaluate("""table => {
            const header = document.querySelector(".site-header");
            const top = header.getBoundingClientRect().bottom + 12;
            window.scrollBy(0, table.getBoundingClientRect().top - top);
        }""")
        table_box = results.bounding_box()
        last = results.get_by_role("row").filter(
            has=report.get_by_role("cell", name="Diametral clearance maximum", exact=True)).bounding_box()
        report.screenshot(path=folder / results_image, animations="disabled", clip={
            **table_box, "height": last["y"] + last["height"] - table_box["y"]
        })
        screenshots.append(results_image)
        after = print_frozen(report, folder, "after-edit") if width == 1440 else {}
        pdfs = []
        for paper, first in before.items():
            assert first.pop("frozen_text") == after[paper].pop("frozen_text"), paper
            pdfs.extend([first, after[paper]])
        assert not errors, errors
        return {"width": width, "touch": width != 1440, "path": folder.name, "screenshots": screenshots, "pdfs": pdfs}
    finally:
        context.close()


def main(output):
    output.mkdir(parents=True, exist_ok=False)
    with workbench.site(ROOT) as base, sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--no-sandbox"])
        index = {
            "assignment": "FF-007", "target": "local", "runner_commit": workbench.git("rev-parse", "HEAD"),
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
