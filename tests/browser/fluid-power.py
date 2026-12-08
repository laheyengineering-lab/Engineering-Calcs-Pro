"""Exercise the shipped workspace in Chromium. See docs/fluid-power-screenshots/README.md."""
import json
import math
import os
import re
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


class LocalFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Review:
    def __init__(self, browser, origin, katex, output, mobile=False):
        self.context = browser.new_context(
            viewport={"width": 390 if mobile else 1440, "height": 844 if mobile else 1000},
            has_touch=mobile, is_mobile=mobile, reduced_motion="reduce" if mobile else "no-preference",
            accept_downloads=True,
        )
        self.origin = origin
        self.output = output
        self.mobile = mobile
        self.errors = []

        def assets(route):
            url = route.request.url
            if url.startswith(origin + "/"):
                route.continue_()
            elif "/katex@" in url and "/dist/" in url:
                route.fulfill(path=katex / url.split("/dist/")[1])
            else:
                route.abort()

        self.context.route("**/*", assets)
        self.page = self.context.new_page()
        self.page.set_default_timeout(5000)
        self.page.on("pageerror", lambda exc: self.errors.append(str(exc)))
        self.page.on("dialog", lambda dialog: dialog.accept())
        self.loc = self.page.locator
        self.page.goto(origin + "/workflows/fluid-power.html")
        expect(self.loc("#canvas svg").first).to_be_visible()

    def shot(self, name, selector=None):
        capture = self.loc(selector) if selector else self.page
        capture.screenshot(path=self.output / (name + ".jpg"), type="jpeg", quality=87,
                           animations="disabled")

    def no_overflow(self):
        assert self.page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), (
            self.page.viewport_size, self.page.evaluate("document.documentElement.scrollWidth"))

    def click(self, selector):
        el = self.loc(selector)
        (el.tap if self.mobile else el.click)()

    def field(self, path):
        return self.loc(f'#propertyForm [data-path="{path}"]')

    def edit(self, path, value, commit=True):
        f = self.field(path)
        f.fill(str(value))
        if commit:
            f.press("Tab")

    def pick(self, name):
        self.click(f'#objects [data-select="{name}"]')

    def export(self, selector):
        with self.page.expect_download() as dl:
            self.click(selector)
        return json.loads(Path(dl.value.path()).read_text())

    def upload(self, data):
        self.loc("#projectFile").set_input_files({
            "name": "review.json", "mimeType": "application/json", "buffer": json.dumps(data).encode()
        })

    def action(self, command):
        self.click('button[popovertarget="studio-project-actions"]')
        return f'#studio-project-actions {command}'

    def physical(self):
        project = self.export(self.action('[data-command="export"]'))["project"]
        return {c["id"]: c["model"] for c in project["configurations"]}

    def solved(self):
        expect(self.loc("#modelStatus")).to_contain_text("Solved", ignore_case=True)
        expect(self.loc("#addReport")).to_be_enabled()

    def stale(self):
        expect(self.loc("#modelStatus")).not_to_contain_text("Solved", ignore_case=True)
        expect(self.loc("#addReport")).to_be_disabled()

    def top(self):
        self.page.evaluate("scrollTo(0,0)")

    def end(self):
        assert not self.errors, self.errors
        self.context.close()


def report_journey(r, snapshot):
    r.page.goto(r.origin + "/report.html")
    entry = r.loc(".report-entry")
    expect(entry).to_have_count(1)
    expect(entry).to_contain_text("Assembly station")
    data = r.export("#exportProject")
    r.upload(data)
    expect(r.loc("#reportStatus")).to_contain_text("imported", ignore_case=True)
    assert r.page.evaluate("FormulaFoundryReport.store.load().entries[0]") == snapshot
    expect(entry.locator("svg").first).to_be_visible()
    expect(entry.locator(".study-chart")).to_be_visible()
    expect(entry.locator("[data-object], [data-select]")).to_have_count(0)
    expect(entry.locator(".katex-display").first).to_be_visible()
    r.click("#printReport")
    r.page.emulate_media(media="print")
    expect(r.loc(".studio-bar")).to_be_hidden()
    expect(r.loc("#printReport")).to_be_hidden()
    r.page.pdf(path=r.output / "actuator-report.pdf", format="A4", print_background=True,
               prefer_css_page_size=True)
    r.page.emulate_media(media="screen")


def matches_number(locator, expected):
    # Compare reported engineering numbers at their displayed precision.
    values = [float(v) for v in re.findall(r"(?<![A-Za-z0-9])[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?",
                                          locator.inner_text().replace(",", ""), re.I)]
    assert any(math.isclose(v, expected, rel_tol=.00006, abs_tol=1e-6) for v in values), (
        expected, locator.inner_text())


def require_numbers(locator, expected):
    for value in expected:
        matches_number(locator, value)


def show_details(r, *groups):
    for group in groups:
        details = r.loc(f'#resultBody details[data-group="{group}"]')
        if details.get_attribute("open") is None:
            details.locator("summary").click()


def stage(r, name):
    r.click(f'#stages [data-select="{name}"]')


def load_example(r, mode):
    details = r.loc(f"#{mode}-example")
    if not details.get_attribute("open") == "":
        details.locator("summary").click()
    details.locator(f'[data-example="{mode}"]').click()
    r.solved()


def studies(r):
    region = r.loc("#studies")
    region.locator("select").select_option("bore-fixed")
    region.get_by_role("spinbutton", name="First sample").fill("15")
    region.get_by_role("spinbutton", name="Last sample").fill("65")
    region.get_by_role("spinbutton", name="Sample count").fill("6")
    region.get_by_role("button", name="Run study").click()
    expect(region.locator(".study-chart .chart-point")).to_have_count(5)
    expect(region.locator(".chart-missing")).to_have_count(1)
    expect(region.locator("tbody")).to_contain_text("rod", ignore_case=True)
    r.shot("bore-sensitivity", "#studies")
    region.locator("select").select_option("pressure")
    region.get_by_role("button", name="Run study").click()
    expect(region.locator(".chart-point")).to_have_count(6)
    expect(region.locator("tbody tr")).to_have_count(6)
    r.shot("pressure-sensitivity", "#studies")


def structural(r):
    r.click('#designTools [data-select="structure"]')
    r.field("structure.enabled").check()
    r.field("structure.material").select_option("carbon-steel")
    r.field("structure.end").select_option("pinned-pinned")
    r.edit("structure.length", 1000)
    r.edit("structure.load", 3000)
    r.edit("structure.requiredRatio", 3)
    r.click("#solve")
    r.solved()
    show_details(r, "structure")
    require_numbers(r.loc("#resultBody"), [15503.13834, 5.167713, 26.17994])
    r.shot("rod-assessment", "#resultBody table:has(caption:text-is('Preliminary rod assessment'))")


def graphical_objects(r):
    for part, label, expected in [
        ("supply", "Pump", "Pump supply"), ("return", "Return", "Return path"),
        ("valve", "Directional valve", "Directional valve"), ("cap", "A  Cap chamber", "Cap chamber"),
        ("rod", "B  Rod chamber", "Rod chamber"), ("load", "Axial pressure force", "Mechanical load"),
        ("cylinder", "Stroke", "Cylinder"),
    ]:
        r.loc(f'#canvas [data-object="{part}"] text').filter(has_text=label).first.click()
        expect(r.loc("#inspectorHeading")).to_have_text(expected)
        expect(r.loc(f'#objects [data-select="{part}"]')).to_have_attribute("aria-pressed", "true")
    for sid in ["extension", "extended-dwell", "retraction", "retracted-dwell"]:
        r.loc(f'#cycleChart [data-object="{sid}"] text').click()
        expect(r.loc("#canvas svg")).to_have_attribute("data-stage", sid)
        expect(r.loc(f'#stages [data-select="{sid}"]')).to_have_attribute("aria-pressed", "true")


def inverse_and_motion(r):
    r.pick("cylinder")
    r.edit("rod", 64)
    expect(r.loc("#feedback")).to_contain_text("Edit rejected")
    expect(r.field("rod")).to_have_value("20")
    r.solved()
    r.click('#designTools [data-select="sizing"]')
    r.field("sizing.constraint").select_option("ratio")
    r.edit("sizing.ratio", .4)
    r.edit("extensionLoad", 15000)
    r.click("#solve")
    matches_number(r.loc("#propertyForm"), 63)
    r.click('#propertyForm [data-action="apply-bore"]')
    r.stale()
    r.pick("cylinder")
    expect(r.field("bore")).to_have_value("63")
    expect(r.field("rod")).to_have_value("25.2")
    r.click("#undo"); r.click("#solve"); r.solved()
    stage(r, "extension")
    r.field("motion.basis").select_option("flow")
    r.edit("motion.extensionFlow", 28)
    r.click("#solve")
    show_details(r, "supply")
    matches_number(r.loc('#resultBody details[data-group="supply"]'), 28)
    r.click('[data-mode="pneumatic"]')
    r.stale()
    expect(r.field("motion.basis")).to_have_value("time")
    expect(r.field("motion.basis").locator('option[value="flow"]')).to_have_count(0)
    r.click('[data-mode="hydraulic"]')
    r.field("motion.basis").select_option("flow")
    expect(r.field("motion.extensionFlow")).to_have_value("28")
    r.click("#solve"); r.solved()


def workspace(r):
    p, loc = r.page, r.loc
    r.no_overflow()
    r.shot("initial-workspace")
    graphical_objects(r)
    r.click("#newProject")
    r.stale()
    r.click('[data-mode="hydraulic"]')
    r.pick("cylinder")
    # A focused dimension change must be published even when the next click is on the SVG.
    r.edit("bore", 55, commit=False)
    r.click('#canvas [data-object="cap"] rect:first-child')
    expect(r.field("hydraulic.extensionWorking")).to_be_visible()
    r.pick("cylinder")
    expect(r.field("bore")).to_have_value("55")
    r.edit("bore", 50)
    r.edit("rod", 20)
    r.edit("stroke", 150)
    r.top()
    r.shot("cylinder-geometry")
    r.pick("cap")
    r.edit("hydraulic.extensionWorking", 6)
    r.edit("hydraulic.retractionOpposing", .3)
    r.pick("rod")
    r.edit("hydraulic.retractionWorking", 6)
    r.edit("hydraulic.extensionOpposing", .3)
    r.pick("load")
    r.edit("extensionLoad", 12000)
    r.edit("retractionLoad", 9000)
    stage(r, "extension")
    r.edit("motion.extensionTime", .5)
    stage(r, "extended-dwell")
    r.edit("motion.extendedDwell", .3)
    stage(r, "retraction")
    r.edit("motion.retractionTime", .4)
    stage(r, "retracted-dwell")
    r.edit("motion.retractedDwell", .3)
    r.pick("supply")
    r.edit("hydraulic.loss", .5)
    r.edit("hydraulic.efficiency", 80)
    r.edit("hydraulic.inlet", 0)
    r.top()
    r.shot("supply-inspector")
    r.click(r.action('button[form="analysisForm"]'))
    r.solved()
    results = loc("#resultBody")
    show_details(r, "forces", "supply", "cycle", "sizing")
    require_numbers(results, [11286.1716, 9306.9682, 1.5, 40, 44.1786467, 5.0253211, 4.4031385])
    expect(results).to_contain_text("Not met", ignore_case=True)
    r.shot("requirements", "#resultBody table:has(caption:text-is('Design requirements'))")
    before = r.physical()
    stage(r, "extension")
    r.top()
    r.shot("hydraulic-extension")
    stage(r, "retraction")
    r.top()
    r.shot("hydraulic-retraction")
    expect(loc('#canvas [data-object="cap"]')).to_contain_text("0.3 MPa gauge")
    expect(loc('#canvas [data-object="rod"]')).to_contain_text("6 MPa gauge")
    expect(loc('#canvas [data-object="cap"]')).to_contain_text("44.18 L/min out")
    expect(loc('#canvas [data-object="load"]')).to_contain_text("-9.307 kN")
    expect(loc("#stageReadout")).to_contain_text("Retract", ignore_case=True)
    for profile in ("pressure", "force", "flow", "velocity"):
        loc("#profile").select_option(profile)
        expect(loc("#cycleChart svg").first).to_be_visible()
    r.shot("cycle-profile", "#cycle")
    r.click("#reset")
    r.click("#play")
    p.wait_for_function("+document.getElementById('cursor').value > .03")
    r.click("#pause")
    t = loc("#cursor").input_value()
    p.wait_for_timeout(100)
    assert loc("#cursor").input_value() == t
    slider = loc("#cursor")
    slider.scroll_into_view_if_needed()
    track = slider.bounding_box()
    slider.click(position={"x": track["width"] * .43, "y": track["height"] / 2})
    expect(loc("#canvas svg")).to_have_attribute("data-position-fraction", "1")
    expect(loc("#cycleChart svg")).to_have_attribute("data-stage", "extended-dwell")
    expect(loc("#stageReadout")).to_contain_text("dwell", ignore_case=True)
    assert r.physical() == before
    r.solved()
    print("A hydraulic setup, adverse margin, annotated motion and playback passed", flush=True)

    r.click('[data-mode="pneumatic"]')
    r.stale()
    r.pick("supply")
    r.edit("pneumatic.atmosphere", 101.325)
    r.edit("pneumatic.reference", 101.325)
    r.edit("pneumatic.temperature", 293.15)
    r.edit("pneumatic.referenceTemperature", 293.15)
    r.edit("pneumatic.supplyLimit", 100)
    r.pick("cap")
    r.edit("pneumatic.extensionWorking", .6)
    r.edit("pneumatic.retractionOpposing", .05)
    r.pick("rod")
    r.edit("pneumatic.retractionWorking", .6)
    r.edit("pneumatic.extensionOpposing", .05)
    r.click("#solve")
    r.solved()
    show_details(r, "forces", "supply")
    require_numbers(results, [1095.630438, 891.426915, 3.750953498, 150.0381399, 244.627402, 256.8587722])
    expect(results).to_contain_text("reference", ignore_case=True)
    expect(results).to_contain_text("Not met", ignore_case=True)
    r.pick("supply")
    r.top()
    r.shot("pneumatic-supply")
    load_example(r, "pneumatic")
    require_numbers(results, [1095.630438, 891.426915, 150.0381399])
    print("B pneumatic reference basis, independent pressures and capacity assessment passed", flush=True)

    load_example(r, "hydraulic")
    inverse_and_motion(r)
    load_example(r, "hydraulic")
    base_id = loc("#configSelect").input_value()
    baseline = r.physical()[base_id]
    r.click("#duplicate")
    loc("#configName").fill("63 mm alternative")
    loc("#configName").press("Tab")
    r.pick("cylinder")
    r.edit("bore", 63)
    r.click("#undo")
    expect(r.field("bore")).to_have_value("50")
    # Keyboard selection is available independently of SVG hit testing.
    loc('#objects [data-select="load"]').focus()
    p.keyboard.press("Enter")
    expect(loc("#inspectorHeading")).to_have_text("Mechanical load")
    r.pick("cylinder")
    loc("#canvas").focus()
    p.keyboard.press("Control+Shift+z")
    expect(r.field("bore")).to_have_value("63")
    r.click("#solve")
    r.solved()
    expect(loc("#comparisonTable")).to_contain_text("63 mm alternative")
    r.shot("alternatives", "#comparisonTable")
    before = r.physical()
    assert before[base_id] == baseline
    compare = loc("#comparisonTable")
    require_numbers(compare, [11286.1716, 4.4031385])
    assert "baseline" in compare.inner_text().lower()
    r.click("#baseline")
    expect(loc("#baseline")).to_be_disabled()
    loc("#configSelect").select_option(base_id)
    r.click("#baseline")
    alt_id = next(id for id in before if id != base_id)
    loc("#configSelect").select_option(alt_id)
    r.solved()
    studies(r)
    loc("#units").select_option("us")
    r.solved()
    expect(results).to_contain_text("lbf")
    assert r.physical() == before
    loc("#configSelect").select_option(base_id)
    r.solved()
    expect(loc("#units")).to_have_value("si")
    show_details(r, "supply")
    require_numbers(results, [11286.1716, 4.4031385])
    p.keyboard.press("Control+k")
    expect(loc("#studio-palette")).to_be_visible()
    loc("#studio-query").fill("Fluid Power System Designer")
    expect(loc("#studio-matches")).to_contain_text("Fluid Power System Designer")
    p.keyboard.press("Escape")
    print("C independent alternatives, history, both sweeps and display changes passed", flush=True)

    structural(r)
    loc("#projectTitle").fill("Assembly station")
    loc("#projectDescription").fill("Indexing slide, one complete cycle.")
    loc("#projectNotes").fill("Review peak return capacity at the specified return time.")
    r.click(r.action('[data-command="save"]'))
    expect(loc("#saveStatus")).to_contain_text("saved", ignore_case=True)
    p.reload()
    expect(loc("#projectTitle")).to_have_value("Assembly station")
    r.solved()
    r.click("#reload")
    r.solved()
    envelope = r.export("#export")
    r.upload(envelope)
    expect(loc("#saveStatus")).to_contain_text("imported", ignore_case=True)
    r.solved()
    invalid = json.loads(json.dumps(envelope))
    invalid["project"]["configurations"][0]["model"]["rod"] = 1
    r.upload(invalid)
    expect(loc("#saveStatus")).to_contain_text("reject", ignore_case=True)
    assert r.export("#export") == envelope
    r.solved()
    r.click("#addReport")
    snapshot = p.evaluate("FormulaFoundryReport.store.load().entries[0]")
    r.pick("cylinder")
    r.edit("stroke", 175)
    r.stale()
    assert p.evaluate("FormulaFoundryReport.store.load().entries[0]") == snapshot
    if loc("#hydraulic-example").get_attribute("open") is None:
        loc("#hydraulic-example summary").click()
    expect(loc("#hydraulic-example .katex-display").first).to_be_visible()
    expect(loc("#fluidPowerExamples .katex-error")).to_have_count(0)
    r.shot("worked-example", "#hydraulic-example")
    report_journey(r, snapshot)
    print("D local reload, portable JSON, rejected import, report round trip and A4 PDF passed", flush=True)
    r.end()


def responsive(r):
    p, loc = r.page, r.loc
    for width in (1024, 390, 320):
        p.set_viewport_size({"width": width, "height": 820})
        r.no_overflow()
        r.pick("supply")
        expect(r.field("hydraulic.efficiency")).to_be_visible()
        r.pick("cylinder")
        r.edit("bore", 56)
        r.click("#solve")
        r.solved()
        r.click('#canvas [data-object="cap"] rect:first-child')
        expect(r.field("hydraulic.extensionWorking")).to_be_visible()
        stage(r, "retraction")
        expect(r.field("motion.retractionTime")).to_be_visible()
        expect(loc("#stageReadout")).to_contain_text("retract", ignore_case=True)
        r.no_overflow()
        r.top()
        r.shot("tablet" if width == 1024 else f"mobile-{width}")
        if width == 390:
            r.shot("mobile-cycle", "#cycle")
            r.loc("#inspector").scroll_into_view_if_needed()
            r.shot("mobile-inspector")
            r.click("#studio-toggle")
            expect(loc("#studio-drawer")).to_be_visible()
            r.click("#studio-drawer .studio-close")
            expect(loc("#studio-drawer")).to_be_hidden()
            # A native touch pan beginning inside the diagram scrolls the page.
            r.loc("#canvas").scroll_into_view_if_needed()
            box = r.loc("#canvas").bounding_box()
            x, y = box["x"] + box["width"] * .45, box["y"] + box["height"] * .6
            before = p.evaluate("scrollY")
            cdp = r.context.new_cdp_session(p)
            for action, dy in [("touchStart",0), ("touchMove",-40), ("touchMove",-95), ("touchEnd",0)]:
                cdp.send("Input.dispatchTouchEvent", {"type":action,
                    "touchPoints":[] if action == "touchEnd" else [{"x":x,"y":y+dy}]})
            p.wait_for_function("start => scrollY > start + 10", arg=before)
            cdp.detach()
    expect(loc("#previewPlay")).to_have_text("Next stage")
    time = loc("#cursor").input_value()
    r.click("#previewPlay")
    stepped = loc("#cursor").input_value()
    assert stepped != time
    p.wait_for_timeout(150)
    assert loc("#cursor").input_value() == stepped
    assert p.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
    r.end()
    print("E touch selection, tablet and narrow layouts and reduced-motion emulation passed", flush=True)


def main():
    root = Path(__file__).resolve().parents[2]
    os.chdir(root)
    output = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/fluid-power-review").resolve()
    output.mkdir(parents=True, exist_ok=True)
    katex = Path(os.environ["FORMULA_FOUNDRY_KATEX_DIR"]).resolve()
    assert (katex / "fonts").is_dir(), "Supply the pinned KaTeX dist directory with fonts"
    with ThreadingHTTPServer(("127.0.0.1", 0), LocalFiles) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        origin = "http://127.0.0.1:" + str(server.server_port)
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"),
                                     args=["--no-sandbox", "--disable-dev-shm-usage"])
        print("Chromium", browser.version, flush=True)
        try:
            workspace(Review(browser, origin, katex, output))
            responsive(Review(browser, origin, katex, output, mobile=True))
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    main()
