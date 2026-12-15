"""Repeat the New Hampshire UAT through the real workspace and print an A4 report."""
import json
import os
import sys
from importlib import import_module
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

Workspace, site = (getattr(import_module("building-thermal"), name) for name in ("Workspace", "site"))
VIEW_KEY = "formulaFoundry.buildingThermalStudioView"
WALLS = ["South", "East", "North", "West"]
FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "building-thermal-new-hampshire.json"


def unit(r, system):
    r.loc("#units").select_option(system)


def surface(r, face):
    r.loc("#assemblySurface").select_option(face)


def baseline(r):
    fixture = json.loads(FIXTURE.read_text())
    r.click("#newProject")
    unit(r, "us")
    r.pick("building")
    for name, number in fixture["geometry"].items():
        r.edit("geometry", name, number)
    for name in ("indoor", "outdoor"):
        r.edit("model", name, fixture["temperature"][name])
    r.pick("floor")
    r.field("surface", "boundary").select_option("specified")
    r.edit("surface", "temperature", fixture["temperature"]["floor"])
    surface(r, "south")
    films = r.loc("#assemblyBody details").first
    films.locator("summary").click()
    r.edit("assembly", "insideFilm", 0)
    r.edit("assembly", "outsideFilm", 0)
    r.field("view", "group").select_option("inside")
    r.act("remove-layer")
    r.field("view", "group").select_option("path")
    r.field("layer", "method").select_option("direct")
    r.edit("layer", "resistance", fixture["resistance"]["wall"])
    for face in ("roof", "floor"):
        surface(r, face)
        r.edit("layer", "resistance", fixture["resistance"][face])
    for opening in fixture["openings"]:
        r.pick(opening["wall"])
        r.click(f'[data-place="{opening["kind"]}"]')
        for key in ("width", "height", "x", "sill", "u"):
            r.edit("placement", key, opening[key])
        r.act("place")
        r.act("cancel")
    r.pick("air")
    air = fixture["air"]
    r.edit("air", "rate", air["infiltration"])
    r.edit("air", "ventilation", air["ventilation"])
    r.edit("air", "recovery", air["recovery"])
    unit(r, "si")
    for key in ("density", "specificHeat"):
        expect(r.field("air", key)).to_have_value(str(air[key]))
    unit(r, "us")
    r.click("#solve")
    expect(r.loc("#modelMetrics")).to_contain_text("213 ft²")
    expect(r.loc("#resultBody")).to_contain_text("20754.82612 BTU/h")
    expect(r.loc("#resultBody")).to_contain_text("100 cfm")
    r.loc("#projectTitle").fill("New Hampshire workshop")
    r.loc("#projectTitle").press("Tab")
    return r.export("#export")


def door_draft(r):
    r.pick("south")
    r.click('[data-place="door"]')
    expect(r.field("placement", "x")).to_be_focused()
    for key, number in (("width", 9), ("height", 8), ("u", .5), ("sill", 0)):
        r.edit("placement", key, number)


def reject_door(r, x):
    r.edit("placement", "x", x)
    r.loc('[data-action="place"]').press("Enter")
    expect(r.field("placement", "x")).to_have_value(str(x))
    expect(r.loc("#placement")).to_be_visible()
    expect(r.loc("#modelStatus")).to_have_text("Solved")
    expect(r.loc("#modelMetrics")).to_contain_text("213 ft²")
    expect(r.loc("#addReport")).to_be_enabled()


def opening_validation(r, original):
    # Importing the version-1 workflow clears the existing edit history.
    r.upload(original)
    expect(r.loc("#saveStatus")).to_contain_text("Imported project")
    assert not r.page.evaluate("document.body.classList.contains('studio-rail')")
    door_draft(r)
    r.mark(4 * .3048, .1)
    r.edit("placement", "sill", 0)
    reject_door(r, 4)
    expect(r.loc("#placementStatus")).to_contain_text("Door 4 overlaps Door 1")
    expect(r.loc("#canvas .bt-conflicting-opening")).to_have_attribute("aria-label", "Door 1 · opening conflict")
    r.page.evaluate("scrollTo(0,0)")
    expect(r.loc('[data-action="place"]')).to_be_in_viewport()
    expect(r.loc("#placementStatus")).to_be_in_viewport()
    r.shot("opening-overlap-expanded")
    r.click("#studio-toggle")
    assert r.page.evaluate("document.body.classList.contains('studio-rail')")
    reject_door(r, 37)
    expect(r.loc("#placementStatus")).to_contain_text("right edge of the south wall")
    edge = r.loc("#canvas .bt-conflicting-edge")
    assert edge.evaluate("line => line.getTotalLength() > 0 && getComputedStyle(line).stroke !== 'none'")
    r.page.evaluate("scrollTo(0,0)")
    r.shot("opening-boundary-collapsed")
    expect(r.loc("#undo")).to_be_disabled()
    expect(r.loc("#redo")).to_be_disabled()
    assert r.export("#export") == original
    r.page.keyboard.press("Escape")
    expect(r.loc("#placement")).to_be_hidden()
    expect(r.loc('[data-place="door"]')).to_be_focused()
    assert r.export("#export") == original
    door_draft(r)
    reject_door(r, 4)
    r.edit("placement", "x", 31)  # Touches Door 3 and the right edge without overlap.
    r.loc('[data-action="place"]').press("Enter")
    expect(r.loc("#modelMetrics")).to_contain_text("285 ft²")
    expect(r.loc("#addReport")).to_be_disabled()
    r.act("cancel")
    r.click("#undo")
    expect(r.loc("#modelMetrics")).to_contain_text("213 ft²")
    expect(r.loc("#undo")).to_be_disabled()
    r.click("#redo")
    expect(r.loc("#modelMetrics")).to_contain_text("285 ft²")
    r.click("#undo")
    r.click("#solve")
    r.pick("south")
    r.click('#canvas [aria-label="Select Door 1"] .bt-face')
    r.edit("opening", "x", 17)
    expect(r.loc("#propertyStatus")).to_contain_text("Door 2 overlaps Door 1")
    expect(r.field("opening", "x")).to_have_value("3")
    r.act("move")
    r.mark(18 * .3048, .1)
    r.act("place")
    expect(r.loc("#placementStatus")).to_contain_text("overlaps")
    r.mark(2 * .3048, .1)
    r.act("place")
    assert abs(float(r.field("opening", "x").input_value()) - 2) < .06
    r.edit("opening", "x", 3)
    r.edit("opening", "sill", 0)
    r.pick("building")
    r.click("#solve")
    r.edit("geometry", "length", 35)
    expect(r.loc("#propertyStatus")).to_contain_text("Window 4 extends beyond the right edge of the north wall")
    expect(r.field("geometry", "length")).to_have_value("40")
    assert r.export("#export") == original
    print("FF-02 · Expanded and collapsed navigation, named conflicts, edge contact, correction, cancel, exact edits and SVG moves passed", flush=True)


def recovery(r, original):
    for system in ("si", "us"):
        unit(r, system)
        r.pick("air")
        for percent in (0, 100, 70):
            r.edit("air", "recovery", percent)
            r.click("#solve")
            expect(r.field("air", "recovery")).to_have_value(str(percent))
            for label, expected in (
                ("Infiltration", 5934.14535 if system == "us" else 1739.12633),
                ("Mechanical ventilation", (2373.65814 if system == "us" else 695.65053) * (100-percent)/100),
            ):
                row = r.loc('#resultBody table').last.get_by_role("row").filter(has_text=label)
                assert abs(float(row.locator("td").last.inner_text().split()[0]) - expected) < .04
        for percent in (-1, 110):
            r.edit("air", "recovery", percent)
            expect(r.field("air", "recovery")).to_have_value("70")
            expect(r.loc("#propertyStatus")).to_contain_text("0% to 100%")
            expect(r.loc("#modelStatus")).to_have_text("Solved")
    r.shot("recovery-feedback", "#model")
    r.field("air", "mode").select_option("total")
    r.click("#solve")
    expect(r.field("air", "recovery")).to_have_count(0)
    saved = r.export("#export")["project"]["configurations"][0]["model"]["air"]
    assert saved["recovery"] == saved["ventilation"] == 0
    row = r.loc('#resultBody table').last.get_by_role("row").filter(has_text="Total outdoor air")
    expect(row).to_contain_text("140 cfm")
    expect(row).to_contain_text("8307.8 BTU/h")
    r.upload(original)
    expect(r.loc("#saveStatus")).to_contain_text("Imported project")
    restored = r.export("#export")["project"]["configurations"][0]["model"]["air"]
    assert abs(restored["recovery"] - .70) < 1e-15
    print("FF-03 · SI and US percentage endpoints, rejection, independent streams and unrecovered total flow passed", flush=True)


def new_alternative(r, name):
    r.loc("#configSelect").select_option(label="Baseline · baseline")
    r.click("#duplicate")
    r.loc("#configName").fill(name)
    r.loc("#configName").press("Tab")
    return r.loc("#configSelect").input_value()


def comparison_cell(r, label, column):
    return r.loc("#comparisonTable tbody tr").filter(has=r.page.get_by_role("rowheader", name=label, exact=True)).locator("td").nth(column)


def load_on(r, name):
    return r.loc("#resultBody table").first.get_by_role("row").filter(
        has=r.page.get_by_role("button", name=name, exact=True)).locator("td").last


def compare(r):
    west = new_alternative(r, "West R-20")
    surface(r, "west")
    r.act("local")
    r.edit("layer", "resistance", 20)
    r.click("#solve")
    expect(load_on(r, "West wall")).to_have_text("825")
    expect(r.loc("#resultBody")).to_contain_text("20479.82612 BTU/h")
    expect(comparison_cell(r, "Heating change vs baseline", 1)).to_contain_text("-275 BTU/h")
    expect(comparison_cell(r, "West wall construction", 1)).to_contain_text("R 20 ")
    expect(comparison_cell(r, "West wall construction", 1)).to_contain_text("Assignment changed")
    expect(comparison_cell(r, "West wall construction", 1)).to_contain_text("This surface only")
    for face in WALLS[:-1]:
        expect(comparison_cell(r, f"{face} wall construction", 1)).to_contain_text("R 15 ")
    r.loc("#alternatives h2").scroll_into_view_if_needed()
    r.page.evaluate("document.getElementById('alternatives').scrollIntoView({block:'start'})")
    r.shot("comparison-west-r20")
    new_alternative(r, "Shared R-25")
    surface(r, "east")
    r.edit("layer", "resistance", 25)
    r.click("#solve")
    expect(r.loc("#resultBody")).to_contain_text("19013.89279 BTU/h")
    for face in WALLS:
        expect(comparison_cell(r, f"{face} wall construction", 2)).to_contain_text("R 25 ")
        expect(comparison_cell(r, f"{face} wall construction", 2)).to_contain_text("Construction changed")
    new_alternative(r, "Half infiltration")
    r.pick("air")
    r.edit("air", "rate", .25)
    r.click("#solve")
    expect(r.loc("#resultBody")).to_contain_text("17787.75345 BTU/h")
    new_alternative(r, "Upper and lower envelope")
    surface(r, "roof")
    r.act("local")
    r.edit("layer", "resistance", 40)
    surface(r, "floor")
    r.edit("layer", "resistance", 12)
    r.click("#solve")
    expect(comparison_cell(r, "Roof / ceiling construction", 4)).to_contain_text("R 40 ")
    expect(comparison_cell(r, "Floor construction", 4)).to_contain_text("R 12 ")
    new_alternative(r, "West parallel paths")
    surface(r, "west")
    r.act("local")
    r.edit("layer", "resistance", 20)
    r.act("add-path")
    r.edit("path", "fraction", 25)
    r.edit("layer", "resistance", 5)
    r.click("#solve")
    expect(load_on(r, "West wall")).to_have_text("1443.75")
    expect(comparison_cell(r, "West wall construction", 5)).to_contain_text("U 0.0875 ")
    expect(comparison_cell(r, "West wall construction", 5)).to_contain_text("R 11.4286 ")
    new_alternative(r, "Stale after edit")
    r.click("#solve")
    surface(r, "west")
    r.edit("layer", "resistance", 17)
    expect(r.loc("#addReport")).to_be_disabled()
    new_alternative(r, "Unsolved draft")
    r.loc("#configSelect").select_option(west)
    expect(comparison_cell(r, "Calculation", 6)).to_have_text("Needs solve · edited")
    expect(comparison_cell(r, "Preliminary heating", 6)).to_have_text("—")
    expect(comparison_cell(r, "West wall construction", 6)).to_contain_text("R and U pending solve")
    expect(comparison_cell(r, "Calculation", 7)).to_have_text("Needs solve")
    r.no_overflow()
    print("FF-01 · West and shared wall upgrades, roof/floor, framing, eight alternatives and stale-result gating passed", flush=True)


def preferences_and_print(r):
    r.loc("#view").select_option("east")
    r.click("#save")
    expect(r.loc("#undo")).to_be_disabled()
    r.page.reload()
    expect(r.loc("#units")).to_have_value("us")
    expect(r.loc("#view")).to_have_value("east")
    expect(r.loc("#modelStatus")).to_have_text("Solved")
    r.click('#report a[href="../report.html"]')
    r.page.go_back()
    expect(r.loc("#units")).to_have_value("us")
    expect(r.loc("#view")).to_have_value("east")
    original = r.export("#export")
    unit(r, "si")
    r.loc("#view").select_option("floor")
    r.page.reload()
    expect(r.loc("#units")).to_have_value("si")
    expect(r.loc("#view")).to_have_value("floor")
    unit(r, "us")
    expect(r.loc("#addReport")).to_be_enabled()
    expect(r.loc("#undo")).to_be_disabled()
    assert r.export("#export") == original
    r.accept_confirmations = False
    r.loc("#projectTitle").fill("Unsaved title")
    r.loc("#projectTitle").press("Tab")
    count = len(r.confirmations)
    r.click("#reload")
    assert len(r.confirmations) == count + 1
    expect(r.loc("#projectTitle")).to_have_value("Unsaved title")
    r.accept_confirmations = True
    r.click("#reload")
    expect(r.loc("#saveStatus")).to_contain_text("Reloaded")
    expect(r.loc("#view")).to_have_value("floor")
    r.page.evaluate("(key)=>localStorage.setItem(key, '{broken')", VIEW_KEY)
    r.page.reload()
    expect(r.loc("#view")).to_have_value("axon")
    expect(r.loc("#units")).to_have_value("si")
    expect(r.loc("#configName")).to_have_value("West R-20")
    unit(r, "us")
    r.upload(original)
    expect(r.loc("#saveStatus")).to_contain_text("Imported project")
    assert r.export("#export") == original
    r.click("#addReport")
    expect(r.loc("#reportStatus")).to_contain_text("added")
    r.click('#report a[href="../report.html"]')
    frozen = r.export("#exportProject")
    assert frozen["schemaVersion"] == 1
    comparison = frozen["entries"][0]["tables"][-1]
    assert ["Stale after edit", "Preliminary heating", "—"] in comparison["rows"]
    assert ["Stale after edit", "Calculation", "Needs solve · edited"] in comparison["rows"]
    r.click("#clearReport")
    r.upload(frozen)
    assert r.export("#exportProject") == frozen
    report_table = r.page.get_by_role("table", name="Independent configurations · baseline envelope and changes")
    expect(report_table).to_contain_text("This surface only")
    expect(report_table).to_contain_text("R 20 ")
    expect(report_table).to_contain_text("R and U pending solve")
    r.page.emulate_media(media="print")
    expect(r.loc(".studio-bar")).to_be_hidden()
    r.page.pdf(path=r.output/"new-hampshire-uat-report.pdf",format="A4",print_background=True,prefer_css_page_size=True)
    r.page.emulate_media(media="screen")
    r.home()
    surface(r, "west")
    r.edit("layer", "resistance", 18)
    expect(r.loc("#addReport")).to_be_disabled()
    r.click('#report a[href="../report.html"]')
    assert r.export("#exportProject") == frozen
    print("FF-04 · Presentation preferences, cancelled local reload, older workflow JSON, immutable report JSON and A4 print passed", flush=True)
    return original


def touch_review(r, original, project):
    unit(r, "us")
    r.upload(original)
    expect(r.loc("#saveStatus")).to_contain_text("Imported project")
    for width,label in ((768,"tablet"), (390,"mobile"), (320,"narrow-phone")):
        r.page.set_viewport_size({"width":width,"height":926})
        door_draft(r)
        r.mark(4 * .3048, .1)
        r.act("place")
        expect(r.loc('[data-action="place"]')).to_have_css("color", "rgb(255, 255, 255)")
        expect(r.loc("#placementStatus")).to_contain_text("overlaps Door 1")
        expect(r.loc("#canvas .bt-conflicting-opening")).to_be_visible()
        r.no_overflow()
        if label!="narrow-phone":
            r.page.evaluate("document.getElementById('model').scrollIntoView({block:'start'})")
            r.shot("placement-"+label)
        r.act("cancel")
    r.page.set_viewport_size({"width":390,"height":844})
    r.upload(project)
    expect(r.loc("#saveStatus")).to_contain_text("Imported project")
    scroller = r.loc("#comparisonTable .bt-scroll")
    scroller.focus()
    scroller.evaluate("node => node.addEventListener('scrollend', () => node.dataset.qaScrollEnded = 'yes', {once:true})")
    r.page.keyboard.press("ArrowRight")
    expect(scroller).to_have_attribute("data-qa-scroll-ended", "yes")
    assert scroller.evaluate("node => node.scrollLeft > 0")
    scroller.evaluate("""node => {
        const [label,,west] = node.querySelectorAll('thead th');
        const left = node.scrollLeft + west.getBoundingClientRect().left - label.getBoundingClientRect().right;
        node.scrollTo({left,behavior:'instant'});
    }""")
    r.page.wait_for_function("""() => {
        const [label,,west] = document.querySelectorAll('#comparisonTable thead th');
        return Math.abs(label.getBoundingClientRect().right - west.getBoundingClientRect().left) <= 2;
    }""")
    r.page.evaluate("document.getElementById('alternatives').scrollIntoView({block:'start'})")
    r.shot("comparison-mobile")
    r.no_overflow()
    print("Touch · 768, 390 and 320 CSS pixels, named conflicts, responsive fields and local comparison scroll passed", flush=True)


def main():
    os.chdir(Path(__file__).resolve().parents[2])
    output=Path(sys.argv[1] if len(sys.argv)>1 else "/tmp/building-thermal-uat").resolve()
    output.mkdir(parents=True,exist_ok=True)
    with site() as origin, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),
                                   args=["--no-sandbox","--disable-dev-shm-usage"])
        print("Chromium",browser.version,flush=True)
        try:
            desktop=Workspace(browser,origin,output)
            desktop.page.set_viewport_size({"width":1348,"height":926})
            original=baseline(desktop)
            opening_validation(desktop, original)
            recovery(desktop, original)
            compare(desktop)
            project=preferences_and_print(desktop)
            desktop.close()
            touch=Workspace(browser,origin,output,touch=True)
            touch_review(touch, original, project)
            touch.close()
        finally:
            browser.close()


if __name__=="__main__":
    main()
