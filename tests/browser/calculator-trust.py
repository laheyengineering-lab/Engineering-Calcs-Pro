"""Batched Chromium regression evidence for FF-010."""
import json
import os
import re
import subprocess
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from xml.etree import ElementTree

from playwright.sync_api import expect


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def send_error(self, code, message=None, explain=None):
        if code != 404:
            return super().send_error(code, message, explain)
        # Emulate the static host convention for unknown paths on the local server.
        with open("404.html", "rb") as page:
            body = page.read()
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)


@contextmanager
def local_site():
    with ThreadingHTTPServer(("127.0.0.1", 0), StaticFiles) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()


def open_page(page, origin, path, status=200):
    response = page.goto(origin + path, wait_until="domcontentloaded")
    assert response.status == status and page.url == origin + path, (path, response.status, page.url)


def layout(page, width):
    page.evaluate("document.fonts.ready")
    actual = page.evaluate("() => [innerWidth, document.documentElement.scrollWidth]")
    if actual != [width, width]:
        edges = page.evaluate("""width => [...document.querySelectorAll("body *")].flatMap(node => {
            if (node.closest(".katex-mathml")) return [];
            const bounds = node.getBoundingClientRect();
            const parent = node.parentElement;
            if (bounds.width && bounds.right > width + 1
                && parent.getBoundingClientRect().right <= width + 1
                && !node.closest(".katex-display, .formula-box, svg")) {
                return [[node.tagName, node.id, node.getAttribute("class"), Math.round(bounds.right)]];
            }
            return [];
        }).slice(0, 12)""", width)
        raise AssertionError((page.url, actual, edges))
    # Inspect KaTeX's first visual term independently of the total document width.
    overflow = page.locator(".katex-display").evaluate_all("""nodes => nodes.flatMap(node => {
        if (!node.clientWidth || node.scrollWidth <= node.clientWidth + 1) return [];
        const visible = node.querySelector('.katex-html .base');
        if (!visible) return [];
        return [visible.getBoundingClientRect().left - node.getBoundingClientRect().left];
    })""")
    assert all(left >= -1 for left in overflow), (page.url, overflow)


def capture(page, folder, name):
    page.screenshot(path=folder / (name + ".png"), full_page=True, animations="disabled")


def buckling(page, origin):
    open_page(page, origin, "/calculators/column-buckling.html")
    page.locator("#material").select_option("carbon-steel")
    page.locator("#length").fill("2")
    for unit, diameter in [("mm", "25.4"), ("in", "1")]:
        page.locator("#outerDiameterUnit").select_option(unit)
        page.locator("#outerDiameter").fill(diameter)
        page.get_by_role("button", name="Calculate", exact=True).click()
        expect(page.locator("#result")).to_contain_text("I = 2.04317e-8 m⁴")
        expect(page.locator("#result .result-value")).to_have_text("Pcr = 10.0826 kN")


def search(page, keyword, route):
    page.get_by_role("button", name="Find a tool").click()
    query = page.get_by_role("combobox", name="Find a tool")
    expect(query).to_be_focused()
    query.fill(keyword)
    option = page.get_by_role("option").first
    expect(option).to_have_attribute("href", re.compile(re.escape(route) + "$"))
    expect(option).to_have_attribute("aria-selected", "true")
    query.press("Enter")
    expect(page).to_have_url(re.compile(re.escape(route) + "$"))


VISUAL_TOOLS = ["column-buckling", "multilayer-insulation", "thermal-expansion",
                "pipe-pressure-drop", "hertzian-contact", "rlc-impedance"]


def narrow_evidence(page, origin, folder):
    cylinder = "/calculators/cylinder-force.html"
    open_page(page, origin, cylinder)
    expect(page.locator(".formula-box .katex-display math").first).to_be_attached()
    fields = {"boreDiameter": "100", "rodDiameter": "50", "workingPressure": "100", "efficiency": "90"}
    for name, value in fields.items():
        page.locator("#" + name).fill(value)
    for name, unit in {"distanceUnit": "mm", "pressureUnit": "bar", "forceUnit": "kN"}.items():
        expect(page.locator("#" + name)).to_have_value(unit)
    calculate = page.get_by_role("button", name="Calculate", exact=True)
    calculate.click()
    values = page.locator("#result .result-value")
    expect(values).to_have_text(["Extension: 78.5398 kN", "Retraction: 58.9049 kN"])
    layout(page, 320)
    bounds = {}
    for label, locator in {**{name: page.locator("#" + name) for name in fields},
                           "calculate": calculate, "extension": values.first, "retraction": values.last}.items():
        expect(locator).to_be_visible()
        locator.scroll_into_view_if_needed()
        box = locator.bounding_box()
        assert box and 0 <= box["x"] < box["x"] + box["width"] <= 320, (label, box)
        assert 0 <= box["y"] < box["y"] + box["height"] <= page.viewport_size["height"], (label, box)
        bounds[label] = box
    capture(page, folder, "cylinder-force-solved")

    hertz = "/calculators/hertzian-contact.html"
    open_page(page, origin, hertz)
    example = page.locator(".example-box")
    expect(example).to_contain_text("50 mm (equivalent R = 12.5 mm), F = 1000 N")
    expect(example).to_contain_text("E = 200 GPa and ν = 0.30")
    equations = {}
    for name, source in {"sphere-radius": "109.89", "sphere-pressure": "2464"}.items():
        display = example.locator(".katex-display").filter(has=page.locator("annotation", has_text=source))
        expect(display).to_have_count(1)
        expect(display.locator("math")).to_be_attached()
        layout(page, 320)
        positions = {}
        for side in ("start", "end"):
            geometry = display.evaluate("""(node, side) => {
                node.scrollLeft = side === "start" ? 0 : node.scrollWidth;
                const port = node.getBoundingClientRect();
                const terms = [...node.querySelectorAll(".katex-html .base")]
                    .map(term => term.getBoundingClientRect());
                return {scroll: node.scrollLeft, width: node.clientWidth, content: node.scrollWidth,
                    portLeft: port.left, portRight: port.right, terms: terms.length,
                    first: Math.min(...terms.map(term => term.left)),
                    last: Math.max(...terms.map(term => term.right))};
            }""", side)
            assert geometry["terms"] and 0 <= geometry["portLeft"] < geometry["portRight"] <= 320, geometry
            if side == "start":
                assert geometry["first"] >= geometry["portLeft"] - 1, geometry
            else:
                assert geometry["last"] <= geometry["portRight"] + 1, geometry
                assert abs(geometry["scroll"] - (geometry["content"] - geometry["width"])) <= 1, geometry
            filename = f"hertzian-contact-{name}-{side}.png"
            display.screenshot(path=folder / filename, animations="disabled")
            positions[side] = {"capture": filename, **geometry}
        equations[name] = {"tex": display.locator("annotation").text_content(), "positions": positions}

    return {
        "viewport_css_px": 320,
        "cylinder_force": {"route": cylinder, "inputs": {"bore_mm": 100, "rod_mm": 50,
                            "pressure_bar": 100, "efficiency_percent": 90},
                           "results": ["78.5398 kN extension", "58.9049 kN retraction"],
                           "capture": "cylinder-force-solved.png", "bounds_css_px": bounds},
        "hertzian_contact": {"route": hertz, "worked_inputs": {"diameters_mm": [50, 50],
                             "equivalent_radius_mm": 12.5, "force_N": 1000,
                             "elastic_moduli_GPa": [200, 200], "poisson_ratios": [0.3, 0.3]},
                             "equations": equations}
    }


def visual_cases(page, origin, folder, width):
    buckling(page, origin)
    layout(page, width)
    capture(page, folder, "column-buckling")
    for slug in VISUAL_TOOLS[1:]:
        open_page(page, origin, "/calculators/" + slug + ".html")
        expect(page.locator(".formula-box .katex-display math").first).to_be_attached()
        if slug == "thermal-expansion":
            disclosure = page.get_by_role("link", name="Theory and assumptions", exact=True)
            if disclosure.is_visible():
                disclosure.click()
                expect(page.locator("#theory details").first).to_have_attribute("open", "")
            expect(page.get_by_role("heading", name="Variable Definitions")).to_have_count(1)
            page.locator("#alpha").fill("0.000012")
            page.locator("#originalLength").fill("2")
            page.locator("#temperatureChange").fill("0")
            page.locator("#outputLengthUnit").select_option("mm")
            page.get_by_role("button", name="Calculate", exact=True).click()
            expect(page.locator("#result .result-value")).to_have_text("ΔL = 0 mm")
        if slug == "multilayer-insulation":
            page.locator(".expansion-units summary").click()
            expect(page.get_by_label("Layer thickness", exact=True)).to_be_visible()
            expect(page.locator("#expansionUnits")).not_to_contain_text("stroke and roughness")
        layout(page, width)
        if slug in VISUAL_TOOLS[1:4]:
            capture(page, folder, slug)

    open_page(page, origin, "/about.html")
    categories = page.evaluate("[...new Set(calculators.map(tool => tool.category))].sort()")
    assert sorted(page.locator('[aria-labelledby="about-coverage"] li strong').all_text_contents()) == categories
    layout(page, width)
    if width == 320:
        capture(page, folder, "about")

    open_page(page, origin, "/invalid/nested/ff010", status=404)
    expect(page.get_by_role("heading", name="Page not found")).to_be_visible()
    catalog = page.get_by_role("link", name="Browse the calculator catalog")
    expect(catalog).to_have_attribute("href", "/index.html#catalog")
    expect(page.get_by_role("link", name="Browse engineering workflows")).to_have_attribute("href", "/workflows/index.html")
    layout(page, width)
    if width == 320:
        capture(page, folder, "404-recovery")
    search(page, "column buckling", "/calculators/column-buckling.html")
    open_page(page, origin, "/invalid/nested/ff010", status=404)
    catalog.click()
    expect(page).to_have_url(origin + "/index.html#catalog")
    page.locator("#searchInput").fill("Ohm")
    expect(page.locator('.calculator-card[href="calculators/ohms-law.html"]')).to_be_attached()
    search(page, "column buckling", "/calculators/column-buckling.html")
    routes = page.evaluate("calculators.filter(tool => tool.status !== 'coming-soon').map(tool => tool.path)")
    for route in routes:
        if route.removeprefix("calculators/").removesuffix(".html") in VISUAL_TOOLS:
            continue
        open_page(page, origin, "/" + route)
        expect(page.locator(".katex-display math").first).to_be_attached()
        layout(page, width)
    for slug in WORKFLOWS:
        open_page(page, origin, "/workflows/" + slug + ".html")
        layout(page, width)
    return len(routes)


def transfer(page, origin, folder):
    open_page(page, origin, "/calculators/pipe-flow.html")
    for field, value in {"diameter": "100", "flow": "9.42477796076938",
                         "density": "1000", "dynamicViscosity": "1"}.items():
        page.locator("#" + field).fill(value)
    page.get_by_role("button", name="Calculate", exact=True).click()
    expect(page.locator("#result")).to_contain_text("2000")
    page.locator("#expansionTransfer").get_by_role("button", name=re.compile("pressure drop", re.I)).click()
    expect(page).to_have_url(origin + "/calculators/pipe-pressure-drop.html")
    expect(page.locator("#transferContext")).to_contain_text("From Pipe Flow")
    page.locator("#length").fill("10")
    page.locator("#roughness").fill("0")
    page.get_by_role("button", name="Calculate", exact=True).click()
    # Laminar 64/2000, L/D=100 and rho*v²/2=0.2 Pa give 0.64 Pa.
    expect(page.locator("#result")).to_contain_text("6.4e-4 kPa")
    page.locator(".add-to-report-button").click()
    capture(page, folder, "transfer-provenance")


# Independent hub inventory, keyed by route and checked against card and report IDs.
WORKFLOWS = {
    "fluid-system": ("fluid-system", "#loadExample", "#calculate", "#addToReport"),
    "shaft-bearing": ("shaft-bearing", "#loadExample", "#calculate", "#addReport"),
    "beam-studio": ("beam-studio", ".beam-example-button", "#solve", "#addReport"),
    "fluid-power": ("fluid-power-studio", None, "#solve", "#addReport"),
    "building-thermal": ("building-thermal-studio", '[data-example="workshop"]', "#solve", "#addReport"),
    "bolted-joint": ("bolted-joint-studio", "#loadExample", "#analysisForm button", "#addReport"),
    "assembly-fit": ("assembly-fit-studio", '[data-template="plates"]', '#analysisForm button[type="submit"]', "#addReport"),
}


def save_assembly_fit(page, origin, solve):
    page.locator('#parts [data-id="offset"]').click()
    page.locator("#max").fill("0.14")
    page.locator(solve).click()
    # Offset capacity 0.15 mm minus the edited [0.12, 0.14] mm interval.
    margin = "0.01 to 0.03 mm"
    expect(page.locator("#headline")).to_contain_text(margin)
    page.locator("#save").click()
    expect(page.locator("#saveStatus")).to_have_text("Saved in this browser.")
    page.reload()
    expect(page.locator("#headline")).to_contain_text(margin)
    # A fresh chooser has no template in history.state. Require the local save.
    open_page(page, origin, "/workflows/assembly-fit.html")
    page.locator("#restore").click()
    expect(page).to_have_url(origin + "/workflows/assembly-fit.html?template=plates")
    page.locator('#parts [data-id="offset"]').click()
    expect(page.locator("#max")).to_have_value("0.14")
    expect(page.locator("#headline")).to_contain_text(margin)


def workflows(page, origin, folder):
    open_page(page, origin, "/workflows/index.html")
    cards = page.locator("#workflowCards .workflow-card")
    expect(cards).to_have_count(len(WORKFLOWS))
    for slug, (workflow_id, example, solve, report) in WORKFLOWS.items():
        open_page(page, origin, "/workflows/index.html")
        card = page.locator(f'#workflowCards .workflow-card[data-workflow-id="{workflow_id}"]')
        expect(card).to_have_count(1)
        link = card.locator(".workflow-open-link")
        expect(link).to_have_attribute("href", f"../workflows/{slug}.html")
        link.click()
        expect(page).to_have_url(origin + "/workflows/" + slug + ".html")
        if example:
            button = page.locator(example)
            if slug == "building-thermal":
                details = page.locator("#workshopExample")
                details.locator("summary").press("Enter")
                expect(details).to_have_attribute("open", "")
                expect(details.locator(".katex-display").first).to_be_visible()
            button.click()
        if slug == "assembly-fit":
            save_assembly_fit(page, origin, solve)
        else:
            if page.locator(solve).is_enabled():
                page.locator(solve).click()
            saved_before = page.evaluate("Object.entries(localStorage)")
            page.locator('[data-workspace-action="save"]').click()
            page.wait_for_function("before => JSON.stringify(Object.entries(localStorage)) !== JSON.stringify(before)",
                                   arg=saved_before)
            page.reload()
        page.locator(report).click()
        status = "#saveStatus" if slug == "assembly-fit" else "#reportStatus"
        expect(page.locator(status)).to_contain_text(re.compile("added", re.I))
        capture(page, folder, slug)


def sweep(page, origin, folder):
    open_page(page, origin, "/design-studies.html")
    page.locator("#newStudyName").fill("FF-010 moment sweep")
    page.locator("#newStudyCalculator").select_option("moment")
    page.get_by_role("button", name="Create study").click()
    page.locator("#addScenario").click()
    page.locator('[data-study-field="force"] input').fill("10")
    page.locator('[data-study-field="distance"] input').fill("2")
    page.get_by_role("button", name="Recalculate").click()
    page.get_by_label("Input to vary").select_option("force")
    page.get_by_label(re.compile("Start value")).fill("-10")
    page.get_by_label(re.compile("End value")).fill("10")
    page.get_by_role("spinbutton", name=re.compile("Number of samples")).fill("3")
    page.get_by_role("button", name="Run sweep").click()
    rows = page.locator("#sweepResult tbody tr")
    expect(rows).to_have_count(3)
    for row, values in zip(rows.all(), [["-10", "-20", "OK"], ["0", "failed", "Please enter both a force and a distance."], ["10", "20", "OK"]], strict=True):
        expect(row.locator("td")).to_have_text(values)
    capture(page, folder, "design-study-sweep")
    page.get_by_role("button", name="Save sweep to study").click()
    study = page.locator("#studySelect").input_value()
    page.reload()
    page.locator("#studySelect").select_option(study)
    expect(page.locator("#savedSweeps")).to_contain_text("3 samples")
    page.locator("#savedSweeps").get_by_role("button", name="Add to project report").click()


def report_round_trip(page, context_page, origin, output):
    open_page(page, origin, "/report.html")
    # One entry per studio plus buckling, the pressure-drop transfer and the Moment sweep.
    expected_count = len(WORKFLOWS) + 3
    expect(page.locator(".report-entry")).to_have_count(expected_count)
    with page.expect_download() as download:
        page.locator("#exportProject").click()
    source = download.value.path()
    original = json.loads(source.read_text())
    saved = sorted((entry["path"], entry["calculatorId"]) for entry in original["entries"]
                   if entry["path"].startswith("workflows/"))
    assert saved == sorted((f"workflows/{slug}.html", spec[0]) for slug, spec in WORKFLOWS.items()), saved
    assembly = next(entry for entry in original["entries"] if entry["calculatorId"] == "assembly-fit-studio")
    assert {"label": "Center offset", "value": "0.12 to 0.14", "unit": "mm"} in assembly["inputs"]
    assert {"label": "Radial assembly margin", "value": "0.01 to 0.03", "unit": "mm"} in assembly["outputs"]
    assert assembly["diagram"]["model"]["offset"] == 0.14
    column = next(entry for entry in original["entries"] if entry["calculatorId"] == "column-buckling")
    inertia = next(row["value"] for row in column["outputs"] if row["label"] == "Section inertia")
    assert abs(inertia - 2.043171232590885e-8) < 1e-16, inertia
    assert inertia != 2.04317e-8, inertia
    transferred = next(entry for entry in original["entries"] if entry["calculatorId"] == "pipe-pressure-drop")
    assert "From Pipe Flow" in str(transferred), transferred
    assert any(entry.get("study", {}).get("kind") == "sweep" for entry in original["entries"])

    open_page(context_page, origin, "/report.html")
    expect(context_page.locator(".report-entry")).to_have_count(0)
    context_page.locator("#projectFile").set_input_files(source)
    expect(context_page.locator(".report-entry")).to_have_count(expected_count)
    context_page.reload()
    expect(context_page.locator(".report-entry")).to_have_count(expected_count)
    expect(context_page.locator('.report-entry [data-diagram-id="assembly-fit-studio"]')).to_be_visible()
    with context_page.expect_download() as downloaded:
        context_page.locator("#exportProject").click()
    restored = json.loads(downloaded.value.path().read_text())
    assert restored["entries"] == original["entries"], "Report snapshots changed across export and reimport"
    context_page.screenshot(path=output / "reimported-report.png", animations="disabled")


def print_report(page, output, papers):
    page.emulate_media(media="print")
    expect(page.locator("#reportControls")).to_be_hidden()
    for paper, dimensions in papers.items():
        folder = output / paper.lower()
        folder.mkdir()
        style = page.add_style_tag(content=f"@page {{ size: {paper}; }}")
        pdf = folder / "report.pdf"
        page.pdf(path=pdf, prefer_css_page_size=True, print_background=True)
        style.evaluate("node => node.remove()")
        xml = subprocess.check_output(["pdftotext", "-bbox", str(pdf), "-"])
        pages = ElementTree.fromstring(xml).findall(".//{http://www.w3.org/1999/xhtml}page")
        assert pages and all(abs(float(page.get(axis)) - size) < 1
                             for page in pages for axis, size in zip(("width", "height"), dimensions, strict=True))
        assert b"FF-010" in xml, f"{paper}: study missing from printed report"
        inertia_lines = []
        for printed_page in pages:
            words = printed_page.findall(".//{http://www.w3.org/1999/xhtml}word")
            for word in words:
                if word.text == "2.04317e-8":
                    y = float(word.get("yMin"))
                    row = sorted((cell for cell in words if abs(float(cell.get("yMin")) - y) < 1),
                                 key=lambda cell: float(cell.get("xMin")))
                    inertia_lines.append(" ".join(cell.text for cell in row))
        assert "Section inertia 2.04317e-8 m⁴" in inertia_lines, (paper, inertia_lines)
        subprocess.run(["pdftoppm", "-f", "1", "-l", "2", "-r", "96", "-png", str(pdf), str(folder / "page")],
                       check=True)
    page.emulate_media(media="screen")


def run(browser, browser_page, katex, output, head, papers):
    output.mkdir()
    index = {"runner_commit": head, "browser": browser.version, "target": "local",
             "ci_run_id": os.environ.get("GITHUB_RUN_ID"), "ci_attempt": os.environ.get("GITHUB_RUN_ATTEMPT"),
             "assignment": "FF-010", "outcome": "incomplete", "passed": [],
             "limitations": ["Local 404 status exercises the static-host convention",
                             "Chromium keyboard and MathML assertions; physical device and screen reader review pending"]}
    try:
        with local_site() as origin:
            for width in (320, 390, 430, 1440):
                folder = output / str(width)
                folder.mkdir()
                with browser_page(browser, width, origin, katex) as page:
                    route_count = visual_cases(page, origin, folder, width)
                    if width == 320:
                        index["narrow_evidence"] = narrow_evidence(page, origin, folder)
                index["passed"].append(f"A01–A07 regressions, {route_count} calculator routes and "
                                       f"{len(WORKFLOWS)} workflow layouts at {width} CSS px")
            with browser_page(browser, 1440, origin, katex) as page:
                folder = output / "journeys"
                folder.mkdir()
                buckling(page, origin)
                page.locator(".add-to-report-button").click()
                transfer(page, origin, folder)
                workflows(page, origin, folder)
                sweep(page, origin, folder)
                with browser_page(browser, 1440, origin, katex) as restored:
                    report_round_trip(page, restored, origin, folder)
                    print_report(restored, output, papers)
                index["passed"].append(f"A09 transfer, {len(WORKFLOWS)} workflow captures, signed Design Study sweep, "
                                       "report reimport and reload, A4 and Letter")
        index["outcome"] = "passed"
    except Exception as error:
        index.update(outcome="failed", error=str(error))
        raise
    finally:
        (output / "index.json").write_text(json.dumps(index, indent=2) + "\n")
