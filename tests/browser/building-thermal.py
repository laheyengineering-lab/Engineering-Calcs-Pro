"""Chromium acceptance journeys. Run from the repository root."""
import json
import os
import sys
import threading
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


class QuietFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def site():
    configured = os.environ.get("FORMULA_FOUNDRY_BASE_URL")
    if configured:
        yield configured.rstrip("/")
        return
    with ThreadingHTTPServer(("127.0.0.1", 0), QuietFiles) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()


class Workspace:
    def __init__(self, browser, origin, output, touch=False):
        self.output, self.origin, self.touch = output, origin, touch
        self.context = browser.new_context(viewport={"width": 390 if touch else 1440, "height": 844 if touch else 1000},
                                           is_mobile=touch, has_touch=touch, reduced_motion="reduce" if touch else "no-preference")
        katex = os.environ.get("FORMULA_FOUNDRY_KATEX_DIR")
        if katex:
            self.context.route("**/katex@0.16.11/dist/**", lambda route:
                               route.fulfill(path=Path(katex) / route.request.url.split("/dist/")[1]))
        self.page = self.context.new_page()
        self.page.set_default_timeout(6000)
        self.errors = []
        self.confirmations = []
        self.accept_confirmations = True
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.on("dialog", self.respond)
        self.loc = self.page.locator
        self.home()

    def respond(self, dialog):
        self.confirmations.append(dialog.message)
        if self.accept_confirmations:
            dialog.accept()
        else:
            dialog.dismiss()

    def home(self):
        self.page.goto(self.origin + "/workflows/building-thermal.html")
        expect(self.loc("#canvas svg")).to_be_visible()

    def click(self, selector):
        item = self.loc(selector)
        (item.tap if self.touch else item.click)()

    def shot(self, name, selector=None):
        opts = {"path":self.output / (name + ".jpg"), "type":"jpeg", "quality":87, "animations":"disabled"}
        if selector:
            self.page.evaluate("scrollTo(0,0)")
            opts["clip"] = self.loc(selector).bounding_box()
            opts["full_page"] = True
        self.page.screenshot(**opts)

    def pick(self, name):
        self.click(f'#objects [data-object="{name}"]')

    def field(self, scope, key):
        return self.loc(f'[data-scope="{scope}"][data-key="{key}"]')

    def edit(self, scope, key, val):
        field = self.field(scope, key)
        field.fill(str(val))
        field.press("Tab")

    def act(self, name):
        self.click(f'[data-action="{name}"]')

    def mark(self, x, sill):
        svg = self.loc("#canvas svg")
        svg.scroll_into_view_if_needed()
        point = svg.evaluate("""(svg, [x,z]) => {
            const {x0, z0, scale} = svg.dataset;
            const p = new DOMPoint(Number(x0)+x*scale,Number(z0)-z*scale).matrixTransform(svg.getScreenCTM());
            const rect=svg.getBoundingClientRect(); return {x:p.x-rect.left,y:p.y-rect.top};
        }""", [x, sill])
        (svg.tap if self.touch else svg.click)(position=point)
        scale = .3048 if self.loc("#units").input_value() == "us" else 1
        assert abs(float(self.field("placement","x").input_value())*scale-x) < .06

    def example(self, kind):
        button = self.loc(f'[data-example="{kind}"]')
        details = button.locator("..")
        if not details.evaluate("(e)=>e.open"):
            details.locator("summary").click()
        expect(details.locator(".katex-display").first).to_be_visible()
        expect(details.locator(".katex-error")).to_have_count(0)
        button.click()
        expect(self.loc("#modelStatus")).to_have_text("Solved")

    def export(self, selector):
        with self.page.expect_download() as download:
            self.click(selector)
        return json.loads(Path(download.value.path()).read_text())

    def upload(self, payload):
        self.loc("#projectFile").set_input_files({"name":"review.json","mimeType":"application/json",
                                                "buffer":json.dumps(payload).encode()})

    def actions(self):
        self.click('[popovertarget="studio-project-actions"]')
        return "#studio-project-actions "

    def no_overflow(self):
        assert self.page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), self.page.viewport_size

    def close(self):
        assert not self.errors, self.errors
        self.context.close()


def draw_from_scratch(r):
    r.shot("initial-workspace")
    r.click("#newProject")
    r.pick("building")
    for k, v in [("length",12),("width",7),("height",3)]:
        r.edit("geometry",k,v)
    r.edit("model","indoor",21)
    r.edit("model","outdoor",-12)
    r.click('#canvas [data-object="south"] .bt-face')
    r.act("local")
    r.edit("layer","thickness",140)
    r.click('[data-place="window"]')
    r.mark(1,.7)
    r.shot("window-placement","#model")
    r.act("place")
    r.mark(4,.7)
    r.act("place")
    r.mark(4,.7)
    r.act("place")
    expect(r.loc("#placementStatus")).to_contain_text("overlap")
    r.page.keyboard.press("Escape")
    expect(r.loc("#placement")).to_be_hidden()
    expect(r.loc("#canvas .bt-window")).to_have_count(2)
    r.click('[data-place="door"]')
    r.edit("placement","x",8)
    r.edit("placement","sill",0)
    r.act("place")
    r.act("cancel")
    r.act("move")
    r.mark(7.25,.15)
    r.act("place")
    r.edit("opening","sill",0)
    r.edit("opening","width",1.1)
    r.edit("opening","source","Workshop whole-door design input")
    r.shot("door-editing","#model")
    r.pick("roof")
    r.field("surface","boundary").select_option("specified")
    r.edit("surface","temperature",-7)
    r.pick("floor")
    r.edit("surface","temperature",8)
    r.pick("air")
    r.edit("air","rate",.35)
    r.edit("air","ventilation",90)
    r.edit("air","recovery",70)
    r.edit("air","density",1.2)
    r.edit("period","duration",12)
    r.click("#solve")
    expect(r.loc("#addReport")).to_be_enabled()
    assert "Mechanical ventilation" in r.loc("#resultBody").inner_text()
    r.pick("building")
    r.loc("#view").select_option("axon")
    r.shot("complete-building","#model")
    print("A · blank zone, numeric and graphic opening edits, two independent boundaries and separate air streams passed", flush=True)


def edit_construction(r):
    r.example("workshop")
    r.pick("south")
    r.shot("selected-wall","#model")
    r.act("add-layer")
    r.field("layer","preset").select_option("1")
    expect(r.field("layer","name")).to_have_value("Plywood sheathing")
    r.act("copy-layer")
    r.edit("layer","name","Outer sheet")
    r.act("up-layer")
    assert "Outer sheet" in r.loc(".bt-layer-list button").nth(1).inner_text()
    r.act("down-layer")
    r.act("remove-layer")
    r.act("remove-layer")
    r.act("add-path")
    r.edit("path","name","Timber framing")
    r.edit("layer","name","Timber")
    r.edit("layer","conductivity",.12)
    r.edit("layer","source","Illustrative timber path, Example C")
    r.click("#solve")
    expect(r.loc("#assemblyBody")).to_contain_text("0.454905")
    expect(r.loc("#assemblyBody")).to_contain_text("2.19826")
    expect(r.loc("#resultBody")).to_contain_text("3608.933544")
    r.shot("parallel-paths","#construction")
    r.click('#sectionDrawing [data-layer="gypsum"][data-path-id="cavity"]')
    expect(r.field("layer","name")).to_have_value("Gypsum board")
    expect(r.field("view","path")).to_have_value("cavity")
    r.shot("selected-layer","#construction")
    r.pick("north")
    expect(r.loc("#assemblyBody")).to_contain_text("0.454905")
    r.act("local")
    expect(r.loc("#assemblyBody")).to_contain_text("Assigned to North wall")
    r.click("#undo")
    expect(r.loc("#assemblyBody")).to_contain_text("Shared edits affect")
    r.click("#redo")
    expect(r.loc("#assemblyBody")).to_contain_text("Assigned to North wall")
    r.shot("assembly-editor","#construction")
    print("B · layer selection, preset, ordering, duplication, 85/15 benchmark and independent copy history passed", flush=True)


def compare_and_study(r):
    r.click("#newProject")
    r.example("workshop")
    expect(r.loc("#resultBody")).to_contain_text("3409.985294")
    r.loc("#view").select_option("axon")
    r.click("#heatView")
    expect(r.loc("#canvas .bt-thermal-arrow")).to_have_count(3)
    r.shot("heat-transfer","#model")
    r.shot("engineering-results","#results")
    r.click("#duplicate")
    r.loc("#configName").fill("200 mm wall insulation")
    r.loc("#configName").press("Tab")
    r.edit("layer","thickness",200)
    expect(r.loc("#addReport")).to_be_disabled()
    r.click("#solve")
    expect(r.loc("#resultBody")).to_contain_text("3008.531609")
    expect(r.loc("#comparisonTable")).to_contain_text("-11.773%")
    r.shot("comparison","#alternatives")
    r.loc("#studyStart").fill("100")
    r.loc("#studyEnd").fill("200")
    r.loc("#studyCount").fill("5")
    r.click("#runStudy")
    expect(r.loc("#studyOutput svg")).to_be_visible()
    expect(r.loc("#studyOutput")).to_contain_text("3409.99")
    expect(r.loc("#studyOutput")).to_contain_text("3008.53")
    r.shot("insulation-study","#studies")
    r.loc("#studyKind").select_option("infiltration")
    r.click("#runStudy")
    expect(r.loc("#studyOutput")).to_contain_text("150.75")
    r.shot("infiltration-study","#studies")
    original=r.export(r.actions()+'[data-command="export"]')
    r.loc("#units").select_option("us")
    expect(r.loc("#resultBody")).to_contain_text("BTU/h")
    expect(r.loc("#addReport")).to_be_enabled()
    assert r.export("#export")==original
    r.loc("#units").select_option("si")
    r.page.keyboard.press("Control+k")
    r.loc("#studio-query").fill("building thermal")
    expect(r.loc('#studio-matches a[href$="/workflows/building-thermal.html"]')).to_be_visible()
    r.page.keyboard.press("Escape")
    print("C · independent 3409.985294 / 3008.531609 W designs, both solver sweeps, unit invariance and command palette passed", flush=True)


def persistence_and_report(r):
    r.loc("#projectTitle").fill("Workshop envelope assessment")
    r.loc("#projectDescription").fill("Winter design comparison of two shared wall assemblies.")
    r.loc("#projectNotes").fill("Floor faces a specified adjacent space at 10°C.")
    r.loc("#projectNotes").press("Tab")
    r.click("#limits summary")
    r.edit("requirements","heating",2900)
    r.click(r.actions()+'button[form="analysisForm"]')
    expect(r.loc("#resultBody")).to_contain_text("Not met")
    r.click(r.actions()+'[data-command="save"]')
    r.page.reload()
    expect(r.loc("#resultBody")).to_contain_text("3008.531609")
    portable=r.export("#export")
    r.click("#newProject")
    r.click("#reload")
    expect(r.loc("#configName")).to_have_value("200 mm wall insulation")
    r.click("#newProject")
    r.upload(portable)
    expect(r.loc("#saveStatus")).to_contain_text("Imported project")
    assert portable==r.export("#export")
    corrupt=json.loads(json.dumps(portable))
    corrupt["project"]["configurations"][0]["model"]["openings"][0]["x"]=100
    r.upload(corrupt)
    expect(r.loc("#saveStatus")).to_contain_text("Import rejected")
    assert portable==r.export("#export")
    r.click("#addReport")
    expect(r.loc("#reportStatus")).to_contain_text("added")
    r.page.goto(r.origin+"/report.html")
    before=r.export("#exportProject")
    r.click("#clearReport")
    r.upload(before)
    expect(r.loc(".report-entry")).to_have_count(1)
    assert r.export("#exportProject")==before
    expect(r.loc('.report-entry [data-diagram-id="building-thermal-studio"]')).to_be_visible()
    expect(r.loc('.report-entry [data-diagram-id="building-thermal-path"]')).to_be_visible()
    expect(r.loc(".report-entry .katex-display").first).to_be_visible()
    expect(r.loc(".report-entry .katex-error")).to_have_count(0)
    r.page.evaluate("window.print = () => { document.body.dataset.printRequested = 'yes'; }")
    r.click("#printReport")
    expect(r.loc("body")).to_have_attribute("data-print-requested","yes")
    r.page.emulate_media(media="print")
    expect(r.loc("#reportControls")).to_be_hidden()
    expect(r.loc(".studio-bar")).to_be_hidden()
    expect(r.loc(".report-entry [data-object],.report-entry .bt-selected")).to_have_count(0)
    r.page.pdf(path=r.output/"workshop-report.pdf",format="A4",print_background=True,prefer_css_page_size=True)
    r.page.emulate_media(media="screen")
    r.home()
    r.edit("layer","thickness",150)
    expect(r.loc("#addReport")).to_be_disabled()
    r.page.goto(r.origin+"/report.html")
    assert r.export("#exportProject")==before
    r.home()
    r.loc("#workshopExample summary").click()
    r.shot("worked-example","#workshopExample")
    for kind,watts in [("framing","3608.933544"),("upgrade","3008.531609"),("workshop","3409.985294")]:
        r.example(kind)
        expect(r.loc("#resultBody")).to_contain_text(watts)
    print("D · local restore, workflow and report JSON, corrupt import rejection, failed criterion, immutable snapshot and A4 PDF passed", flush=True)


def responsive(r):
    for width in [768,390,320]:
        r.page.set_viewport_size({"width":width,"height":900})
        r.no_overflow()
        r.pick("floor")
        expect(r.loc("#view")).to_have_value("floor")
        r.pick("north")
        r.field("surface","name").fill("North boundary")
        r.pick("west")
        expect(r.loc('#objects [data-object="north"]')).to_have_text("North boundary")
    r.page.set_viewport_size({"width":390,"height":844})
    r.pick("air")
    r.pick("south")
    r.loc("#view").select_option("axon")
    r.click("#solve")
    r.page.evaluate("scrollTo(0,0)")
    r.shot("mobile-workspace")
    r.click('[data-place="window"]')
    r.edit("placement","width",.6)
    r.edit("placement","height",.7)
    r.mark(6.6,.8)
    r.act("place")
    r.act("cancel")
    r.no_overflow()
    svg=r.loc("#canvas svg")
    r.loc("#view").select_option("west")
    west=svg.locator('[data-object="west"]')
    west.focus()
    r.page.keyboard.press("Enter")
    expect(r.loc("#inspectorHeading")).to_have_text("West wall")
    r.page.keyboard.press("Tab")
    assert r.page.evaluate("getComputedStyle(document.activeElement).outlineStyle != 'none'")
    r.click('#sectionDrawing [data-layer="insulation"]')
    r.edit("layer","thickness",120)
    r.click("#solve")
    r.shot("mobile-assembly","#construction")
    r.no_overflow()
    r.click("#studio-toggle")
    expect(r.loc("#studio-drawer")).to_be_visible()
    r.click("#studio-drawer .studio-close")
    assert r.page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
    r.page.evaluate("scrollTo(0,0)")
    before=r.page.evaluate("scrollY")
    r.page.mouse.wheel(0,510)
    r.page.wait_for_function("scrollY > 100")
    assert before==0
    print("E · tablet and phone widths, touch placement, numerical and keyboard selection, focus, scrolling and navigation passed", flush=True)


def main():
    os.chdir(Path(__file__).resolve().parents[2])
    output=Path(sys.argv[1] if len(sys.argv)>1 else "/tmp/building-thermal-review").resolve()
    output.mkdir(parents=True,exist_ok=True)
    with site() as origin, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),
                                   args=["--no-sandbox","--disable-dev-shm-usage"])
        print("Chromium",browser.version,flush=True)
        try:
            desktop=Workspace(browser,origin,output)
            draw_from_scratch(desktop)
            edit_construction(desktop)
            compare_and_study(desktop)
            persistence_and_report(desktop)
            desktop.close()
            mobile=Workspace(browser,origin,output,touch=True)
            responsive(mobile)
            mobile.close()
        finally:
            browser.close()


if __name__ == "__main__":
    main()
