"""Chromium acceptance and review captures. See docs/beam-studio.md for prerequisites."""
import json
import math
import os
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def review(browser, origin, output, katex):
    errors = []
    context = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    page = context.new_page()
    page.set_default_timeout(6000)
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("dialog", lambda dialog: dialog.accept())

    def offline_assets(route):
        if route.request.url.startswith(origin + "/"):
            route.continue_()
        elif "/katex@" in route.request.url and "/dist/" in route.request.url:
            route.fulfill(path=katex / route.request.url.split("/dist/")[1])
        else:
            route.abort()

    context.route("**/*", offline_assets)
    loc = page.locator

    def shot(name, element=None):
        options = dict(path=output / (name + ".jpg"), type="jpeg", quality=88, animations="disabled")
        if element:
            loc(element).screenshot(**options)
        else:
            page.screenshot(**options)

    def top():
        page.evaluate("scrollTo(0,0)")

    def tool(name):
        loc('[data-tool="' + name + '"]').click()

    def set_number(selector, value):
        loc(selector).fill(str(value))
        loc(selector).press("Tab")

    def coord(fraction, above=0):
        # This measures the rendered SVG, including CSS transforms, scrolling and zoom.
        svg = loc("#canvas svg").first
        return svg.evaluate("""(s,[f,h])=>{
            const p=s.createSVGPoint();
            p.x=+s.dataset.left+f*(s.dataset.right-s.dataset.left);p.y=+s.dataset.beamY+h;
            const q=p.matrixTransform(s.getScreenCTM());return [q.x,q.y];
        }""", [fraction, above])

    def click_beam(fraction):
        loc("#canvas").scroll_into_view_if_needed()
        page.mouse.click(*coord(fraction))

    def drag(id_, fraction, handle=None):
        item = loc('#canvas [data-object="' + id_ + '"] ' +
                   ('[data-handle="' + handle + '"] .beam-grip' if handle else ".beam-tag-text"))
        item.scroll_into_view_if_needed()
        b = item.bounding_box()
        x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
        delta = coord(fraction)[0] - coord(0)[0]
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + delta, y, steps=9)
        page.mouse.up()

    def pick(id_):
        loc('#canvas [data-object="' + id_ + '"] .beam-tag-text').click()
        expect(loc("#selectedId")).to_have_text(id_)
        expect(loc('[data-select="' + id_ + '"]')).to_have_attribute("aria-pressed", "true")

    def no_overflow():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")

    def solved():
        expect(loc("#modelStatus")).to_have_text("Solved")
        expect(loc("#plots figure")).to_have_count(3)
        expect(loc("#addReport")).to_be_enabled()

    def stale():
        expect(loc("#resultBody")).to_be_hidden()
        expect(loc("#plots figure")).to_have_count(0)
        expect(loc("#addReport")).to_be_disabled()

    def exported(button):
        with page.expect_download() as download:
            loc(button).click()
        return Path(download.value.path()).read_text()

    path = origin + "/workflows/beam-studio.html"
    page.goto(path)
    expect(loc("#canvas svg")).to_be_visible()
    expect(loc("#modelStatus")).to_contain_text("Needs")
    no_overflow()
    shot("initial-workspace")
    tool("geometry")
    set_number("#beam-length", 5)
    loc("#section-type").select_option("hollow-rectangular")
    set_number("#material-youngsModulus", 205)
    loc("#material-id").select_option("carbon-steel")
    expect(loc("#material-youngsModulus")).to_have_value("200")

    tool("pin")
    click_beam(0)
    expect(loc("#object-x")).to_have_value("0")
    tool("roller")
    top()
    shot("support-placement")
    click_beam(1)
    drag("S2", -.1)
    assert math.isclose(float(loc("#object-x").input_value()), 4.5, abs_tol=.01)
    set_number("#object-x", 5)
    tool("point")
    click_beam(.30)
    set_number("#object-name", "Service load")
    set_number("#object-value", -7)
    top()
    shot("point-inspector")
    tool("select")
    pick("P1")
    tool("uniform")
    click_beam(.5)
    page.keyboard.press("Escape")
    expect(loc('[data-select="W1"]')).to_have_count(0)
    tool("uniform")
    click_beam(.5)
    click_beam(.9)
    set_number("#object-value", -1.25)
    tool("select")
    drag("W1", -.1, "start")
    assert math.isclose(float(loc("#object-start").input_value()), 2, abs_tol=.02)
    set_number("#object-start", 2)
    drag("W1", .05, "end")
    assert math.isclose(float(loc("#object-end").input_value()), 4.75, abs_tol=.02)
    top()
    shot("distributed-load-editing")

    tool("moment")
    click_beam(.7)
    set_number("#object-value", -1.2)
    tool("select")
    drag("M1", -.1)
    assert math.isclose(float(loc("#object-x").input_value()), 3, abs_tol=.02)
    expect(loc('[data-tool="pin"]')).to_be_disabled()
    tool("moment")
    set_number("#place-x", 0)
    loc("#placementForm button[type=submit]").click()
    expect(loc("#selectedId")).to_have_text("M2")
    tool("delete")
    expect(loc('[data-select="M2"]')).to_have_count(0)

    tool("select")
    pick("P1")
    loc("#zoomIn").click()
    loc("#panRight").click()
    assert loc("#canvas").evaluate("el=>el.scrollLeft") > 0
    loc("#panLeft").click()
    # Centering inside a taller SVG and local zoom exercise matrix inversion.
    loc("#canvas").evaluate("s=>s.style.transform='scale(.92)'")
    before = float(loc("#object-x").input_value())
    drag("P1", .1)
    after = float(loc("#object-x").input_value())
    assert math.isclose(after - before, .5, abs_tol=.025), (before, after)
    tool("undo")
    expect(loc("#object-x")).to_have_value(str(before).rstrip("0").rstrip("."))
    tool("redo")
    assert math.isclose(float(loc("#object-x").input_value()), after, abs_tol=1e-10)
    loc("#canvas").evaluate("s=>s.style.removeProperty('transform')")
    loc("#fit").click()
    set_number("#object-x", 2.13)
    loc("button[popovertarget=studio-project-actions]").click()
    loc("#studio-project-actions button[form=analysisForm]").click()
    solved()
    set_number("#stationExact", 2.13)
    expect(loc("#stationValues tbody tr")).to_have_count(2)
    expect(loc("#detailTables")).to_contain_text("Support reactions")
    for name in ["shear", "moment", "displacement"]:
        expect(loc('[data-plot="' + name + '"] .beam-plot-line')).to_be_visible()
    top()
    shot("selected-object")
    loc("#canvas").focus()
    page.keyboard.press("Control+z")
    stale()
    page.keyboard.press("Control+Shift+z")
    expect(loc("#object-x")).to_have_value("2.13")
    stale()
    loc("#solve").click()
    solved()
    # A native input shortcut must not consume a model-history operation.
    loc("#object-x").focus()
    page.keyboard.press("Control+z")
    loc("#object-x").press("Escape")
    page.keyboard.press("Control+k")
    expect(loc("#studio-palette")).to_be_visible()
    loc("#studio-query").fill("beam design studio")
    expect(loc("#studio-matches")).to_contain_text("Beam Design Studio")
    page.keyboard.press("Escape")
    print("A  Graphical construction, signed entries, dragging, station limits and history passed.", flush=True)

    loc("[data-example=mixed]").first.click()
    loc("#solve").click()
    solved()
    expect(loc("#metrics")).to_contain_text("8.58 kN·m")
    expect(loc("#metrics")).to_contain_text("2.22011 mm")
    expect(loc("#canvas svg").first).to_contain_text("5.6375 kN")
    top()
    shot("simply-supported")
    shot("engineering-plots", "#plots")
    loc("#duplicate").click()
    loc("#configName").fill("200 mm section")
    loc("#configName").press("Tab")
    set_number("#dim-height", 200)
    loc("#solve").click()
    solved()
    expect(loc("#comparisonTable")).to_contain_text("-36%")
    expect(loc("#comparisonTable")).to_contain_text("-48.8%")
    shot("configuration-comparison", "#comparison")
    loc("#study summary").click()
    loc("#runSweep").click()
    expect(loc("#sweepOutput tbody tr")).to_have_count(9)
    shot("position-study", "#study")
    before_source = json.loads(exported("#export"))
    loc("#units").select_option("us")
    solved()
    expect(loc("#metrics")).to_contain_text("lbf·ft")
    expect(loc("#sweepOutput")).to_contain_text("ft")
    after_source = json.loads(exported("#export"))
    for a, b in zip(before_source["project"]["configurations"], after_source["project"]["configurations"]):
        assert a["model"] == b["model"]
    ids = [c["id"] for c in after_source["project"]["configurations"]]
    loc("#configSelect").select_option(ids[0])
    solved()
    expect(loc("#units")).to_have_value("si")
    expect(loc("#metrics")).to_contain_text("2.22011 mm")
    print("B  Independent alternatives, section scaling, solver-backed sweep and display units passed.", flush=True)

    loc("#projectTitle").fill("Transfer rail")
    loc("#projectDescription").fill("Service load and partial uniform loading")
    loc("#projectNotes").fill("Compare the baseline with the 200 mm section.")
    loc("button[popovertarget=studio-project-actions]").click()
    loc("#studio-project-actions [data-command=save]").click()
    expect(loc("#saveStatus")).to_contain_text("saved in this browser")
    page.reload()
    expect(loc("#projectTitle")).to_have_value("Transfer rail")
    solved()
    loc("button[popovertarget=studio-project-actions]").click()
    data = exported("#studio-project-actions [data-command=export]")
    loc("#projectFile").set_input_files({"name": "beam.json", "mimeType": "application/json", "buffer": data.encode()})
    expect(loc("#saveStatus")).to_contain_text("imported")
    solved()
    invalid = json.loads(data)
    invalid["project"]["configurations"][0]["model"]["loads"][0]["x"] = -1
    loc("#projectFile").set_input_files({"name": "bad.json", "mimeType": "application/json", "buffer": json.dumps(invalid).encode()})
    expect(loc("#saveStatus")).to_contain_text("Import rejected")
    solved()
    loc("#addReport").click()
    expect(loc("#reportStatus")).to_contain_text("snapshot added")
    saved_entry = page.evaluate("FormulaFoundryReport.store.load().entries[0]")
    loc('[data-select="P1"]').click()
    set_number("#object-value", -10)
    stale()
    assert saved_entry == page.evaluate("FormulaFoundryReport.store.load().entries[0]")
    loc("#reload").click()
    solved()
    loc("#exampleA summary").click()
    expect(loc("#exampleA .katex-display")).to_have_count(6)
    expect(loc("#exampleA .katex-error")).to_have_count(0)
    shot("worked-example", "#exampleA")
    loc("#exampleB summary").click()
    loc("[data-example=cantilever]").click()
    solved()
    expect(loc("#metrics")).to_contain_text("1.9043 mm")
    expect(loc("#exampleB .katex-display")).to_have_count(3)
    expect(loc("#exampleB .katex-error")).to_have_count(0)
    top()
    shot("cantilever")

    page.goto(origin + "/report.html")
    expect(loc(".report-entry")).to_have_count(1)
    expect(loc(".report-entry")).to_contain_text("Transfer rail")
    expect(loc(".report-entry")).to_contain_text("Compare the baseline")
    report_data = exported("#exportProject")
    loc("#projectFile").set_input_files({"name": "report.json", "mimeType": "application/json", "buffer": report_data.encode()})
    expect(loc("#reportStatus")).to_contain_text("imported")
    expect(loc(".report-entry .beam-elevation")).to_have_count(1)
    expect(loc(".report-entry .study-chart")).to_have_count(1)
    expect(loc(".report-entry .katex-display").first).to_be_visible()
    assert page.evaluate("FormulaFoundryReport.store.load().entries[0]") == saved_entry
    expect(loc(".report-entry [data-object],.report-entry .beam-handle")).to_have_count(0)
    page.evaluate("""() => {
        const nativePrint = window.print.bind(window);
        window.print = () => { window.requestedBeamPrint = true; return nativePrint(); };
    }""")
    loc("#printReport").click()
    assert page.evaluate("window.requestedBeamPrint")
    page.emulate_media(media="print")
    expect(loc(".studio-bar")).to_be_hidden()
    expect(loc("#studio-sidebar")).to_be_hidden()
    expect(loc("#printReport")).to_be_hidden()
    page.pdf(path=output / "beam-report.pdf", format="A4", print_background=True, prefer_css_page_size=True)
    page.emulate_media(media="screen")
    print("C  Local reload, workflow and report JSON, immutable snapshots, KaTeX and A4 PDF passed.", flush=True)

    page.goto(path)
    page.set_viewport_size({"width": 1024, "height": 768})
    page.emulate_media(reduced_motion="reduce")
    pick("P1")
    top()
    no_overflow()
    shot("tablet-editing")
    loc("#studio-toggle").click()
    no_overflow()
    loc("#studio-toggle").click()
    # A touch-enabled mobile context uses real Chromium touch input and cancellation.
    mobile = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=1,
                                 reduced_motion="reduce", storage_state=context.storage_state())
    mobile.route("**/*", offline_assets)
    touch = mobile.new_page()
    touch.on("pageerror", lambda exc: errors.append(str(exc)))
    touch.goto(path)
    touch.locator("#studio-toggle").tap()
    expect(touch.locator("#studio-drawer")).to_be_visible()
    touch.locator("#studio-drawer .studio-close").tap()
    touch.locator('#canvas [data-object="P1"] .beam-tag-text').tap()
    expect(touch.locator("#selectedId")).to_have_text("P1")
    touch.locator("#object-x").fill("1.75")
    touch.locator("#object-x").press("Enter")
    expect(touch.locator("#addReport")).to_be_disabled()
    touch.locator("#solve").tap()
    expect(touch.locator("#modelStatus")).to_have_text("Solved")
    touch.locator("#canvas").scroll_into_view_if_needed()
    label = touch.locator('#canvas [data-object="P1"] .beam-tag')
    bounds = label.bounding_box()
    x, y = bounds["x"] + bounds["width"]/2, bounds["y"] + bounds["height"]/2
    session = mobile.new_cdp_session(touch)
    def contact(kind, dx=0, dy=0):
        pts = [] if kind in ("touchCancel", "touchEnd") else [{"x": x + dx, "y": y + dy, "id": 1}]
        session.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": pts})
    contact("touchStart")
    contact("touchMove", 30)
    expect(touch.locator("#modelStatus")).to_have_text("Move preview")
    contact("touchCancel")
    expect(touch.locator("#object-x")).to_have_value("1.75")
    expect(touch.locator("#modelStatus")).to_have_text("Solved")
    contact("touchStart")
    contact("touchMove", 35)
    contact("touchEnd")
    assert float(touch.locator("#object-x").input_value()) > 1.75
    expect(touch.locator("#resultBody")).to_be_hidden()
    touch.locator('[data-tool="undo"]').tap()
    expect(touch.locator("#object-x")).to_have_value("1.75")
    touch.locator("#solve").tap()
    touch.locator('[data-tool="point"]').tap()
    touch.locator("#canvas").scroll_into_view_if_needed()
    x, y = touch.locator("#canvas svg").first.evaluate("""s => {
        const p = s.createSVGPoint();
        p.x = (+s.dataset.left + +s.dataset.right) / 2; p.y = +s.dataset.beamY;
        const q = p.matrixTransform(s.getScreenCTM()); return [q.x, q.y];
    }""")
    initial_scroll = touch.evaluate("scrollY")
    contact("touchStart")
    contact("touchMove", 0, -45)
    contact("touchMove", 0, -92)
    contact("touchEnd")
    touch.wait_for_function("before => scrollY > before + 10", arg=initial_scroll)
    expect(touch.locator('#objects [data-select="P2"]')).to_have_count(0)
    touch.locator('[data-select="P1"]').tap()
    touch.locator("#inspector").scroll_into_view_if_needed()
    touch.screenshot(path=output / "mobile-inspector.jpg", type="jpeg", quality=88)
    touch.evaluate("scrollTo(0,0)")
    touch.screenshot(path=output / "mobile-model.jpg", type="jpeg", quality=88)
    assert touch.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    touch.locator("#plots").screenshot(path=output / "mobile-plots.jpg", type="jpeg", quality=88)
    for width in [360, 768, 1280]:
        page.set_viewport_size({"width": width, "height": 800})
        no_overflow()
    loc("[data-select='P1']").focus()
    page.keyboard.press("Tab")
    assert page.evaluate("document.activeElement.matches(':focus-visible')")
    assert not errors, errors
    print("D  Desktop, tablet and phone widths, keyboard focus, drawer, touch selection, scroll and cancellation passed.", flush=True)
    mobile.close()
    context.close()


def repeated_placement(browser, origin):
    path = origin + "/workflows/beam-studio.html"
    for mobile in (False, True):
        context = browser.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900},
                                      is_mobile=mobile, has_touch=mobile)
        context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin + "/") else route.abort())
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(path)
        loc = page.locator
        press = page.touchscreen.tap if mobile else page.mouse.click

        def tool(name):
            button = loc(f'[data-tool="{name}"]')
            (button.tap if mobile else button.click)()

        def beam(station):
            member = loc("#canvas .beam-member")
            member.scroll_into_view_if_needed()
            pos = loc("#canvas svg").evaluate("""(s, fraction) => {
                const p = s.createSVGPoint();
                p.x = +s.dataset.left + fraction * (s.dataset.right - s.dataset.left);
                p.y = +s.dataset.beamY;
                const point = p.matrixTransform(s.getScreenCTM());
                return [point.x, point.y];
            }""", station / 4)
            press(*pos)

        def selected(id_):
            expect(loc("#selectedId")).to_have_text(id_)
            expect(loc(f'#objects [data-select="{id_}"]')).to_have_attribute("aria-pressed", "true")
            expect(loc(f'#canvas [data-object="{id_}"]')).to_have_class("beam-object is-selected")
            expect(loc("#propertyForm")).to_be_visible()

        def active(name):
            expect(loc(f'[data-tool="{name}"]')).to_have_attribute("aria-pressed", "true")

        def count(loads):
            expect(loc("#objectCount")).to_contain_text(f"· {loads} / 20 loads")

        def disabled_supports(*names):
            for name in names:
                expect(loc(f'[data-tool="{name}"]')).to_be_disabled()

        if mobile:
            tool("point")
            for n, position in enumerate((.8, .8, 2.4), 1):
                beam(position)
                selected(f"P{n}")
                active("point")
                count(n)
            tool("uniform")
            for n, interval in enumerate(((.4, 1.2), (2, 3.2)), 1):
                for position in interval:
                    beam(position)
                selected(f"W{n}")
                active("uniform")
            tool("moment")
            beam(1.4)
            beam(3.6)
            selected("M2")
            active("moment")
            count(7)
            tool("select")
            active("select")
            assert not errors, errors
            context.close()
            continue

        expect(loc("#supportHint")).to_contain_text("overhangs allowed")
        tool("fixed")
        beam(2)
        expect(loc("#feedback")).to_contain_text("at a beam end")
        expect(loc('[data-tool="undo"]')).to_be_disabled()
        beam(4)
        selected("S1")
        expect(loc("#object-x")).to_have_value("4")
        disabled_supports("pin", "roller", "fixed")
        expect(loc("#supportHint")).to_contain_text("One end clamp")
        tool("undo")
        loc("#material-id").select_option("carbon-steel")
        tool("pin")
        beam(0)
        disabled_supports("pin", "fixed")
        expect(loc("#supportHint")).to_contain_text("Add a roller")
        tool("roller")
        beam(0)
        expect(loc("#feedback")).to_contain_text("Separate the supports")
        active("roller")
        expect(loc("#objectCount")).to_contain_text("1 support ·")
        beam(4)
        disabled_supports("pin", "roller", "fixed")
        expect(loc("#supportHint")).to_contain_text("pair complete")
        loc("#solve").click()
        expect(loc("#modelStatus")).to_have_text("Solved")
        tool("point")
        expect(loc("#toolHint")).to_contain_text("Esc to exit")
        for n, position in enumerate((.8, 1.6, 2.4), 1):
            beam(position)
            selected(f"P{n}")
            active("point")
            expect(loc("#object-x")).to_have_value(str(position))
            expect(loc("#resultBody")).to_be_hidden()
            expect(loc("#addReport")).to_be_disabled()
            count(n)

        tool("uniform")
        beam(.4)
        expect(loc(".beam-placement-line")).to_have_count(1)
        count(3)
        page.keyboard.press("Escape")
        active("select")
        expect(loc(".beam-placement-line")).to_have_count(0)
        count(3)
        tool("uniform")
        for n, (first, second) in enumerate(((.4, 1.2), (3.2, 2.0)), 1):
            beam(first)
            expect(loc("#toolHint")).to_contain_text("other endpoint")
            count(n + 2)
            if n == 1:
                beam(first)
                expect(loc("#feedback")).to_contain_text("after its start")
                count(3)
            beam(second)
            selected(f"W{n}")
            expect(loc("#object-start")).to_have_value(f"{min(first, second):g}")
            expect(loc("#object-end")).to_have_value(f"{max(first, second):g}")
            expect(loc(".beam-placement-line")).to_have_count(0)
            active("uniform")
            expect(loc("#toolHint")).to_contain_text("first endpoint")
            count(n + 3)
        tool("moment")
        for n, position in enumerate((1.4, 3.6), 1):
            beam(position)
            selected(f"M{n}")
            active("moment")
            count(n + 5)

        ids = ["@beam", "S1", "S2", "P1", "P2", "P3", "W1", "W2", "M1", "M2"]
        def model_ids():
            return loc("#objects [data-select]").evaluate_all("items => items.map(item => item.dataset.select)")

        assert model_ids() == ids
        for existing in range(6, -1, -1):
            tool("undo")
            assert model_ids() == ids[:existing + 3]
        for existing in range(1, 8):
            tool("redo")
            assert model_ids() == ids[:existing + 3]
        expect(loc("#addReport")).to_be_disabled()
        loc("#solve").click()
        expect(loc("#modelStatus")).to_have_text("Solved")
        # Independent equilibrium: total downward force is 5 kN. Taking moments
        # about the pin, 4 RB = 4.8 + .8(.8) + 1.2(2.6) - 2 kN·m.
        reactions = loc("#detailTables table").filter(has_text="Support reactions")
        expect(reactions).to_contain_text("3.36 kN")
        expect(reactions).to_contain_text("1.64 kN")
        # At 2 m, V = 3.36 - 2 - .8, and M = 3.36(2) - 1.2 - .4 - .8(1.2) - 1.
        loc("#stationExact").fill("2")
        loc("#stationExact").press("Tab")
        expect(loc("#stationValues")).to_contain_text("0.56 kN")
        expect(loc("#stationValues")).to_contain_text("3.16 kN·m")
        # Independent virtual work: integral of M times the unit-load moment
        # min(x, 4-x)/2 is 5.6772 kN·m³. Divide by EI = 5461.3333 kN·m².
        expect(loc("#stationValues")).to_contain_text("-1.03953 mm")
        loc("#stationExact").fill("1.4")
        loc("#stationExact").press("Tab")
        expect(loc("#stationValues tbody tr")).to_have_count(2)
        expect(loc("#stationValues tbody tr").first).to_contain_text("3.624 kN·m")
        expect(loc("#stationValues tbody tr").last).to_contain_text("2.624 kN·m")

        tool("point")
        loc("#place-x").fill("0.333333")
        loc("#placementForm button[type=submit]").click()
        selected("P4")
        active("point")
        expect(loc("#object-x")).to_have_value("0.333333")
        # The focused edit must commit before the next viewport placement.
        loc("#object-value").fill("-7.123")
        beam(1.8)
        selected("P5")
        count(9)
        tool("undo")
        loc('[data-select="P4"]').click()
        expect(loc("#object-value")).to_have_value("-7.123")
        tool("undo")
        expect(loc("#object-value")).to_have_value("-1")
        # Selecting another object graphically also commits a focused numeric edit.
        loc("#object-value").fill("-6.125")
        loc('#canvas [data-object="P1"] .beam-tag-text').click()
        selected("P1")
        loc('[data-select="P4"]').click()
        expect(loc("#object-value")).to_have_value("-6.125")
        tool("point")
        for i in range(12):
            beam(.12 + .34 * i)
        count(20)
        active("point")
        expect(loc("#toolHint")).to_contain_text("Delete a load")
        loc("#solve").click()
        expect(loc("#modelStatus")).to_have_text("Solved")
        loc("#object-value").fill("-4")
        expect(loc("#addReport")).to_be_disabled()
        page.keyboard.press("Escape")
        active("select")
        expect(loc("#object-value")).to_have_value("-1")
        expect(loc("#addReport")).to_be_enabled()
        tool("point")
        beam(2)
        count(20)
        expect(loc("#modelStatus")).to_have_text("Solved")
        expect(loc("#addReport")).to_be_enabled()
        tool("uniform")
        beam(1)
        expect(loc(".beam-placement-line")).to_have_count(0)
        expect(loc("#placementForm button[type=submit]")).to_have_count(0)
        tool("undo")
        count(19)
        expect(loc("#addReport")).to_be_disabled()
        tool("redo")
        count(20)
        assert len(set(model_ids())) == 23
        assert not errors, errors
        context.close()
    print("E  Repeat placement, exact edits, support restrictions, history, 20-load limit, equilibrium and mobile taps passed.", flush=True)


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2]
    os.chdir(root)
    output = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/beam-studio-review").resolve()
    output.mkdir(parents=True, exist_ok=True)
    katex = Path(os.environ["FORMULA_FOUNDRY_KATEX_DIR"]).resolve()
    assert (katex / "fonts").is_dir(), "Supply the pinned KaTeX dist directory including fonts"
    with ThreadingHTTPServer(("127.0.0.1", 0), StaticFiles) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"),
                                     args=["--no-sandbox", "--disable-dev-shm-usage"])
        print("Chromium", browser.version, flush=True)
        try:
            origin = "http://127.0.0.1:" + str(server.server_port)
            repeated_placement(browser, origin)
            review(browser, origin, output, katex)
        finally:
            browser.close()
            server.shutdown()
