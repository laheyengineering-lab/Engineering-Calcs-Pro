"""Layout and PDF evidence assertions for the Bolted Joint Chromium runner."""

import shutil
import subprocess
from pathlib import Path
from unittest.mock import patch
from xml.etree import ElementTree

from playwright.sync_api import Error, expect

LAYOUT = Path(__file__).with_name("bolted-joint-layout.js").read_text()
STUDIO_SECTIONS = [
    ".calculator-header", ".joint-toolbar", ".studio-model", "#results",
    "#alternatives", "#studies", "#project", "#report",
]
COMPARISON_VALUES = "#comparison tbody td:nth-child(n+3):nth-child(-n+6)"
SWEEP_VALUES = "#sweepResults tbody td:not(:nth-child(2))"
REPORT_VALUES = (
    ".report-entry td.num, .report-data-table tbody td:nth-child(n+3):nth-child(-n+6), "
    ".report-data-table:has(thead th:nth-child(5):last-child) tbody td:first-child"
)
KEY_LABELS = ("Total bolt force", "Remaining member compression")
REFERENCE = ("11,000", "6,000")
ALTERNATIVE = ("12,499.8", "0.8")
PRINTED_VALUES = (("11000", "6000"), ("12499.8", "0.8"))
STUDIO = "/workflows/bolted-joint.html"
REPORT = "/report.html"
PAPERS = {"A4": (595.28, 841.89), "Letter": (612, 792)}
SIDE_MARGIN_PT = 15 * 72 / 25.4
PDF_NS = {"pdf": "http://www.w3.org/1999/xhtml"}


def layout_violations(page, scopes, whole_values="", scrollers="", controls=""):
    return page.evaluate(LAYOUT, {
        "scopes": ", ".join(scopes), "wholeValues": whole_values,
        "scrollers": scrollers, "controls": controls,
    })


def require_readable(violations):
    assert not violations, "Layout violations:\n" + "\n".join(violations[:25])


def studio_layout(page):
    controls = ", ".join(f"{scope} :is(button, input, select, a[href])" for scope in STUDIO_SECTIONS)
    violations = layout_violations(page, STUDIO_SECTIONS, f"{COMPARISON_VALUES}, {SWEEP_VALUES}, #resultValues dd",
                                   ".joint-table, .joint-plot", controls)
    require_readable(violations)


def pan(page, start, end):
    cdp = page.context.new_cdp_session(page)
    try:
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart",
                 "touchPoints": [{"x": start[0], "y": start[1]}]})
        for step in range(1, 9):
            point = {axis: round(a + (b - a) * step / 8)
                     for axis, a, b in zip(("x", "y"), start, end)}
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [point]})
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    finally:
        cdp.detach()


def wait_for_pan(region, axis):
    region.evaluate("""(region, axis) => new Promise((resolve, reject) => {
        const deadline = performance.now() + 5000;
        let last = region[axis];
        let stillFrames = 0;
        function check() {
            const current = region[axis];
            stillFrames = current === last ? stillFrames + 1 : 0;
            last = current;
            if (stillFrames >= 6) resolve();
            else if (performance.now() > deadline) reject(new Error('Touch scrolling did not settle'));
            else requestAnimationFrame(check);
        }
        requestAnimationFrame(check);
    })""", axis)


def check_report(page):
    entries = page.locator(".report-entry")
    expect(entries).to_have_count(2)
    for entry, name, values, service in zip(
        [entries.nth(0), entries.nth(1)],
        ["Reference joint", "Higher service load"], PRINTED_VALUES, ["5,000 N", "12,499 N"],
    ):
        expect(entry.locator("h2")).to_contain_text(name)
        diagram = entry.locator("[data-diagram-id=bolted-joint-studio]")
        expect(diagram.locator('[data-joint-force="service"]')).to_have_text(service)
        for label, value in zip(KEY_LABELS, values):
            row = entry.get_by_role("row").filter(has=page.get_by_role("cell", name=label, exact=True))
            expect(row.locator("td")).to_have_text([label, value, "N"])
    expect(entries.last.get_by_text("Service-load samples", exact=True)).to_be_visible()
    expect(entries.last.get_by_text("Design alternatives", exact=False).first).to_be_visible()


def pdf_tools():
    commands = {name: shutil.which(name) for name in ("pdftotext", "pdftoppm")}
    missing = [name for name, path in commands.items() if not path]
    if missing:
        raise RuntimeError(f"PDF inspection unavailable (install Poppler): {', '.join(missing)}")
    return commands


def verify_pdf(path, paper, commands):
    """Read actual file geometry and tie each expected number and unit to its result label."""
    assert path.read_bytes().startswith(b"%PDF-"), f"{paper}: Chromium did not produce a PDF"
    bbox = path.with_suffix(".html")
    subprocess.run([commands["pdftotext"], "-bbox-layout", str(path), str(bbox)], check=True)
    pages = ElementTree.parse(bbox).findall(".//pdf:page", PDF_NS)
    assert pages, f"{paper}: PDF has no pages"
    assert len(list(path.parent.glob("page-*.png"))) == len(pages), f"{paper}: incomplete PDF page renders"
    expected = {(label, value) for values in PRINTED_VALUES for label, value in zip(KEY_LABELS, values)}
    supplemental_pairs = {("11,000", "N"), ("12,499.8", "N"),
                          ("189.655172", "MPa"), ("215.513793", "MPa")}
    expected_values = {value for _label, value in expected} | {value for value, _unit in supplemental_pairs}
    matched = set()
    matched_pairs = set()
    for number, page in enumerate(pages, start=1):
        width, height = float(page.get("width")), float(page.get("height"))
        expected_w, expected_h = PAPERS[paper]
        assert abs(width - expected_w) < 1 and abs(height - expected_h) < 1, (
            f"{paper} page {number}: got {width} × {height} pt, expected {expected_w} × {expected_h} pt"
        )
        words = page.findall(".//pdf:word", PDF_NS)
        assert words, f"{paper} page {number}: no readable text"
        for word in words:
            left, top, right, bottom = (float(word.get(key)) for key in ("xMin", "yMin", "xMax", "yMax"))
            # Allow glyph overhang. Use the report's 15 mm side and 18 mm top margins,
            # with room at the bottom for the page-number footer.
            assert 40 <= left < right <= width - 40 and 47 <= top < bottom <= height - 8, (
                f"{paper} page {number}: {word.text!r} outside report bounds at {left, top, right, bottom}"
            )
        for word in words:
            if word.text not in expected_values:
                continue
            x, y = float(word.get("xMin")), float(word.get("yMin"))
            line = sorted((item for item in words if abs(float(item.get("yMin")) - y) < 1),
                          key=lambda item: float(item.get("xMin")))
            left = " ".join(item.text for item in line if float(item.get("xMin")) < x)
            index = line.index(word)
            if index + 1 < len(line):
                unit = line[index + 1].text
                if unit == "N" and left in KEY_LABELS:
                    matched.add((left, word.text))
                if (word.text, unit) in supplemental_pairs:
                    matched_pairs.add((word.text, unit))
    assert matched == expected, f"{paper}: PDF result rows with intact values and N units differ: {matched}, expected {expected}"
    assert matched_pairs == supplemental_pairs, f"{paper}: split or missing supplemental PDF values: {supplemental_pairs - matched_pairs}"
    return [[word.text for word in page.findall(".//pdf:word", PDF_NS)] for page in pages]


def print_report(page, output, paper, commands, fault=None):
    page.emulate_media(media="print")
    expect(page.locator("#reportControls")).to_be_hidden()
    viewport = page.viewport_size
    style = page.add_style_tag(content="@page { size: Letter; }") if paper == "Letter" else None
    result_cell = page.locator(".report-entry").first.get_by_role("row").filter(
        has=page.get_by_role("cell", name=KEY_LABELS[0], exact=True)).locator("td.num")
    if fault == "clipped-print":
        # The text remains in the DOM. Clip it through a real print-only wrapper.
        result_cell.evaluate("""cell => {
            const span = document.createElement('span');
            span.style.cssText = 'display:block; width:2ch; overflow:hidden';
            span.append(...cell.childNodes);
            cell.append(span);
        }""")
    try:
        page.evaluate("document.fonts.ready")
        path = output / "report.pdf"
        try:
            if fault == "pdf-unavailable":
                with patch.object(page, "pdf", side_effect=Error("simulated Chromium printToPDF unavailable")):
                    page.pdf(path=path, prefer_css_page_size=True, print_background=True)
            else:
                page.pdf(path=path, prefer_css_page_size=True, print_background=True)
        except Error as error:
            raise RuntimeError(f"{paper}: Chromium PDF generation unavailable: {error}") from error
        subprocess.run([commands["pdftoppm"], "-r", "120", "-png", str(path), str(output / "page")], check=True)
        # Use the paper's printable width for the print DOM check. The PDF
        # itself is produced by Chromium using the site's actual page rules.
        printable_width = round((PAPERS[paper][0] - 2 * SIDE_MARGIN_PT) * 96 / 72)
        page.set_viewport_size({"width": printable_width, "height": viewport["height"]})
        require_readable(layout_violations(page, [".report-entry"], REPORT_VALUES))
        return verify_pdf(path, paper, commands), sorted(output.glob("page-*.png"))
    finally:
        if fault == "clipped-print":
            result_cell.evaluate("cell => cell.textContent = cell.textContent")
        if style:
            style.evaluate("node => node.remove()")
        page.set_viewport_size(viewport)
        page.emulate_media(media="screen")
