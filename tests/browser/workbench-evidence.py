"""FF-011 browser and print evidence. Uses real controls on two local static servers."""
import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from math import isclose
import os
from pathlib import Path
import re
import shutil
import subprocess
from threading import Thread
from time import perf_counter

from playwright.sync_api import expect, sync_playwright

BASE = "18f719c6420921b6089cd38e38bfd4d20a7d9bc1"
ROOT = Path(__file__).resolve().parents[2]
PRIORITY = {
    "differential-thermal-expansion": (
        {"secA1Length": "500", "secA1Alpha": "11.7", "secA1Ti": "20", "secA1Tf": "100",
         "secB1Length": "500", "secB1Alpha": "23.6", "secB1Ti": "20", "secB1Tf": "100"},
        "secA1Length", "-1"
    ),
    "thread-strength": (
        {"majorDiameter": "12", "threadPitch": "1.75", "tensileStressArea": "84.3", "engagementLength": "12",
         "appliedLoad": "10", "boltStrength": "800", "internalStrength": "400"}, "majorDiameter", "-1"
    ),
    "press-fit": (
        {"interfaceDiameter": "50", "diametralInterference": "0.04", "hubOuterDiameter": "90",
         "shaftBoreDiameter": "0", "engagementLength": "30", "hubMaterial": "carbon-steel",
         "shaftMaterial": "carbon-steel"}, "interfaceDiameter", "-1"
    ),
    "multilayer-insulation": ({"thickness1": "100", "conductivity1": "0.04"}, "thickness1", "-1"),
}
WIDTHS = (320, 390, 430, 1440)
REPRESENTATIVES = ("cylinder-force", "ohms-law")


class QuietFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def site(directory):
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietFiles, directory=directory)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()


def git(*args, cwd=ROOT):
    return subprocess.check_output(["git", *args], cwd=cwd, text=True).strip()


def context(browser, width):
    touch = width != 1440
    ctx = browser.new_context(viewport={"width": width, "height": 860 if touch else 1000},
                              has_touch=touch, is_mobile=touch, reduced_motion="reduce")
    katex = os.environ.get("FORMULA_FOUNDRY_KATEX_DIR")
    if katex:
        ctx.route("**/katex@0.16.11/dist/**", lambda route:
                  route.fulfill(path=Path(katex) / route.request.url.split("/dist/")[1]))
    return ctx


def visit(page, url):
    response = page.goto(url, wait_until="domcontentloaded")
    assert response and response.ok, url
    page.evaluate("document.fonts.ready")


def check_width(page, width):
    widths = page.evaluate("() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]")
    assert widths == [width, width], (page.url, widths, width)


def capture(page, folder, name, *, full=True):
    path = folder / (name + ".png")
    if full:
        page.evaluate("window.scrollTo(0, 0)")
    page.screenshot(path=path, full_page=full, animations="disabled")
    return path.name


def click_calculate(page):
    page.get_by_role("button", name="Calculate", exact=True).click()
    expect(page.locator("#result .result-value").first).to_be_visible()


def check_thread_result(page, force_unit="kN", load="10", capacity="67.44"):
    expect(page.locator("#forceUnit")).to_have_value(force_unit)
    expect(page.locator("#appliedLoad")).to_have_value(load)
    result = page.locator("#result")
    for value in (
        f"Applied Tensile Load: {float(load):,g} {force_unit}",
        "Applied Fastener Stress: 118.62 MPa",
        f"Fastener Tensile Capacity: {capacity} {force_unit}",
        "Fastener Utilization: 14.828%",
    ):
        expect(result.get_by_text(value, exact=True)).to_be_visible()


def thread_report_entries(page):
    return page.evaluate("FormulaFoundryReport.store.load().entries")


def check_thread_pitch(page, folder):
    pitch = page.locator("#threadPitch")
    unit = page.locator("#pitchUnit")
    reset = page.get_by_role("button", name="Reset", exact=True)
    expected_tpi = 25.4 / 1.75

    def check(expected_unit, expected_value):
        expect(unit).to_have_value(expected_unit)
        value = float(pitch.input_value())
        assert isclose(value, expected_value, rel_tol=1e-12), (expected_unit, value, expected_value)
        return value

    check("mm", 1.75)
    for choice, value in [("in", 1.75 / 25.4), ("TPI", expected_tpi), ("mm", 1.75), ("TPI", expected_tpi)]:
        unit.select_option(choice)
        check(choice, value)
        click_calculate(page)
        check_thread_result(page)

    page.reload(wait_until="domcontentloaded")
    check("TPI", expected_tpi)
    click_calculate(page)
    check_thread_result(page)

    pitch.fill("20")
    unit.select_option("mm")
    check("mm", 1.27)
    unit.select_option("TPI")
    check("TPI", 20)
    reset.click()
    click_calculate(page)
    saved_tpi = check("TPI", expected_tpi)
    check_thread_result(page)
    shot = capture(page, folder, "thread-reset-remembered-tpi")

    for value in ["0", "-1", ""]:
        pitch.fill(value)
        unit.select_option("mm")
        expect(pitch).to_have_value(value)
        unit.select_option("TPI")
        expect(pitch).to_have_value(value)
        page.get_by_role("button", name="Calculate", exact=True).click()
        expect(page.locator(".workbench-state")).to_have_attribute("data-workbench-state", "invalid")

    reset.click()
    check("TPI", expected_tpi)
    page.get_by_text("Workbench preferences", exact=True).click()
    prefs = page.get_by_label("Small dimensions")
    prefs.select_option("in")
    check("in", 1.75 / 25.4)
    prefs.select_option("mm")
    check("mm", 1.75)
    click_calculate(page)
    check_thread_result(page)
    prefs.select_option("")
    return shot, saved_tpi


def check_thread_preferences(page, origin, folder, pinned_report):
    # Read and preserve a snapshot produced by the pinned baseline, then capture the corrected example.
    page.evaluate("(report) => localStorage.setItem(FormulaFoundryReport.STORAGE_KEY, report)", pinned_report)
    previous = thread_report_entries(page)
    assert len(previous) == 1
    page.get_by_role("button", name="Add to Project Report").click()
    expect(page.locator(".report-status")).to_contain_text("Added")
    entries = thread_report_entries(page)
    assert entries[:-1] == previous
    load = next(row for row in entries[-1]["inputs"] if row["label"].startswith("Applied Tensile Load"))
    assert float(load["value"]) == 10 and load["unit"] == "kN", load

    reset = page.get_by_role("button", name="Reset", exact=True)
    reset.click()
    expect(page.locator(".workbench-state")).to_have_attribute("data-workbench-state", "reset")
    click_calculate(page)
    check_thread_result(page)
    shots = [capture(page, folder, "thread-reset-defaults")]

    page.get_by_text("Workbench preferences", exact=True).click()
    prefs = page.get_by_label("Small dimensions")
    prefs.select_option("mm")
    expect(page.locator("#distanceUnit")).to_have_value("mm")
    reset.click()
    click_calculate(page)
    check_thread_result(page)
    prefs.select_option("in")
    expect(page.locator("#distanceUnit")).to_have_value("in")
    click_calculate(page)
    check_thread_result(page)

    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#distanceUnit")).to_have_value("in")
    reset.click()
    click_calculate(page)
    check_thread_result(page)
    shots.append(capture(page, folder, "thread-reset-remembered-inch"))

    page.locator("#forceUnit").select_option("N")
    click_calculate(page)
    check_thread_result(page, "N", "10000", "67,440")
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#distanceUnit")).to_have_value("in")
    click_calculate(page)
    check_thread_result(page, "N", "10000", "67,440")
    reset.click()
    click_calculate(page)
    check_thread_result(page, "N", "10000", "67,440")
    page.locator("#forceUnit").select_option("kN")
    click_calculate(page)
    check_thread_result(page)
    assert thread_report_entries(page) == entries
    report = page.context.new_page()
    try:
        visit(report, origin + "/report.html")
        expect(report.locator(".report-entry")).to_have_count(2)
        inputs = report.locator(".report-entry").last.get_by_role("table", name="Inputs", exact=True)
        row = inputs.get_by_role("row").filter(has_text=load["label"])
        expect(row.get_by_role("cell")).to_have_text([load["label"], "10", "kN"])
        row.screenshot(path=folder / "thread-report-load.png", animations="disabled")
        shots.append("thread-report-load.png")
    finally:
        report.close()
    page.get_by_text("Workbench preferences", exact=True).click()
    prefs.select_option("")
    return shots, load


def baseline_journey(page, baseline, tool, fields):
    start = perf_counter()
    visit(page, baseline + "/calculators/" + tool + ".html")
    for field, value in fields.items():
        control = page.locator("#" + field)
        if control.evaluate("(el) => el.tagName") == "SELECT":
            control.select_option(value)
        else:
            control.fill(value)
    click_calculate(page)
    return (perf_counter() - start) * 1000


def priorities(browser, origin, baseline, out, index):
    for width in WIDTHS:
        with context(browser, width) as ctx, context(browser, width) as old_ctx:
            page = ctx.new_page()
            old = old_ctx.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            for tool, (fields, first, invalid) in PRIORITY.items():
                folder = out / str(width) / tool
                folder.mkdir(parents=True)
                before = baseline_journey(old, baseline, tool, fields)
                shots = [capture(old, folder, "pinned-baseline-result")]
                start = perf_counter()
                visit(page, origin + "/calculators/" + tool + ".html")
                expect(page.locator(".workbench-state")).to_have_attribute("data-workbench-state", "draft")
                click_calculate(page)
                elapsed = (perf_counter() - start) * 1000
                check_width(page, width)
                if tool == "thread-strength":
                    check_thread_result(old)
                    check_thread_result(page)
                shots.append(capture(page, folder, "first-calculation"))

                jump = page.get_by_role("link", name="Jump to inputs")
                jump.focus()
                jump.press("Enter")
                expect(page.locator("#workbench-inputs")).to_be_focused()
                page.keyboard.press("Tab")
                assert page.evaluate("document.activeElement.closest('#workbench-inputs') !== null")
                focused = page.locator(":focus")
                assert focused.is_visible()
                focused.evaluate("(el) => el.scrollIntoView({block: 'center'})")
                assert focused.evaluate("""el => {
                    const r = el.getBoundingClientRect();
                    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                    return hit === el || el.contains(hit);
                }"""), (width, tool, focused.evaluate("(el) => el.outerHTML"))
                shots.append(capture(page, folder, "keyboard-and-result-summary", full=False))
                if width == 1440:
                    focused.evaluate("(el) => el.blur()")
                    summary = page.locator(".workbench-result-summary")
                    assert summary.evaluate("(el) => getComputedStyle(el).position") == "sticky"
                    target = page.locator("#" + first)
                    target.scroll_into_view_if_needed()
                    page.evaluate("window.scrollBy(0, 260)")
                    assert summary.evaluate("(el) => el.getBoundingClientRect().top >= 0")
                else:
                    assert page.locator(".workbench-result-summary").evaluate("(el) => getComputedStyle(el).position") == "static"

                page.locator("#" + first).fill(invalid)
                state = page.locator(".workbench-state")
                expect(state).to_have_attribute("data-workbench-state", "invalid")
                expect(page.locator("#result .result-value")).to_have_count(0)
                shots.append(capture(page, folder, "invalid"))
                page.get_by_role("button", name="Reset", exact=True).click()
                expect(state).to_have_attribute("data-workbench-state", "reset")
                expect(page.locator("#result .result-value")).to_have_count(0)
                page.get_by_role("link", name="Theory and assumptions").click()
                expect(page.locator("#theory details").first).to_have_attribute("open", "")
                shots.append(capture(page, folder, "reset-and-open-theory"))
                extra = {}
                if tool == "thread-strength":
                    old.get_by_role("button", name="Add to Project Report").click()
                    expect(old.locator(".report-status")).to_contain_text("Added")
                    pinned_report = old.evaluate("localStorage.getItem(FormulaFoundryReport.STORAGE_KEY)")
                    click_calculate(page)
                    more_shots, load = check_thread_preferences(page, origin, folder, pinned_report)
                    shots.extend(more_shots)
                    extra["thread_report_load"] = load
                    pitch_shot, pitch_tpi = check_thread_pitch(page, folder)
                    shots.append(pitch_shot)
                    extra["thread_pitch_tpi"] = pitch_tpi
                assert not errors, errors
                index.append({"width": width, "tool": tool, "path": str(folder.relative_to(out)),
                              "browser_actions_ms": {"baseline": round(before, 1), "workbench": round(elapsed, 1)},
                              "screenshots": shots, **extra})


def journeys(browser, origin, out):
    records = []
    for width in (390, 1440):
        folder = out / str(width) / "journeys"
        folder.mkdir(parents=True)
        shots = []
        with context(browser, width) as ctx:
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            visit(page, origin + "/index.html")
            page.get_by_text("Recent tools, favorites and unit preferences", exact=True).click()
            home = page.locator("#workbenchHome")
            expect(home).to_contain_text("No recent tools yet.")
            if width == 1440:
                page.get_by_role("button", name="Collapse navigation").click()
                expect(page.locator("body")).to_have_class(re.compile(r"\bstudio-rail\b"))
            home.get_by_label("Small dimensions").select_option("in")
            shots.append(capture(page, folder, "first-visit-home-and-inch-setting"))

            for slug in REPRESENTATIVES:
                visit(page, origin + "/calculators/" + slug + ".html")
                if slug == "cylinder-force":
                    expect(page.locator("#distanceUnit")).to_have_value("in")
                    assert abs(float(page.locator("#boreDiameter").input_value()) * 25.4 - 50) < 1e-9
                    click_calculate(page)
                else:
                    expect(page.locator("#result .result-value").first).to_be_visible()
                check_width(page, width)
                shots.append(capture(page, folder, slug))
            visit(page, origin + "/calculators/press-fit.html")
            page.locator("#hubMaterial").select_option("stainless-steel")
            page.get_by_role("button", name="Favorite this tool").click()
            click_calculate(page)
            shots.append(capture(page, folder, "inch-material-favorite"))
            visit(page, origin + "/index.html")
            page.get_by_text("Recent tools, favorites and unit preferences", exact=True).click()
            expect(home.get_by_label("Small dimensions")).to_have_value("in")
            expect(home.get_by_role("button", name="Remove Press Fit", exact=False)).to_be_visible()
            assert "press-fit" in home.locator("ul").first.locator("a").first.get_attribute("href")
            shots.append(capture(page, folder, "returning-user-recents-favorites"))
            home.locator("ul").last.get_by_role("link", name="Press Fit", exact=False).click()
            expect(page.locator("#distanceUnit")).to_have_value("in")
            expect(page.locator("#hubMaterial")).to_have_value("stainless-steel")
            page.get_by_text("Workbench preferences", exact=True).click()
            page.get_by_label("Small dimensions").select_option("mm")
            expect(page.locator("#distanceUnit")).to_have_value("mm")
            assert abs(float(page.locator("#interfaceDiameter").input_value()) - 50) < 1e-9
            shots.append(capture(page, folder, "metric-conversion-and-material"))
            page.get_by_role("button", name="Clear this tool’s preferences").click()
            expect(page.locator("#hubMaterial")).to_have_value("carbon-steel")
            page.reload(wait_until="domcontentloaded")
            expect(page.locator("#hubMaterial")).to_have_value("carbon-steel")
            expect(page.locator("#distanceUnit")).to_have_value("mm")
            visit(page, origin + "/index.html")
            page.get_by_text("Recent tools, favorites and unit preferences", exact=True).click()
            home.get_by_role("button", name="Clear recent tools").click()
            expect(home).to_contain_text("No recent tools yet.")
            home.get_by_role("button", name="Clear favorites").click()
            expect(home).to_contain_text("No favorite tools yet.")
            home.get_by_role("button", name="Clear all workbench data").click()
            expect(home.get_by_label("Small dimensions")).to_have_value("")
            if width == 1440:
                expect(page.locator("body")).to_have_class(re.compile(r"\bstudio-rail\b"))
            shots.append(capture(page, folder, "cleared-workbench-data"))

            page.get_by_role("link", name="Start the guided project").click()
            for slug, transfer in [
                ("pipe-flow", "Send flow and fluid properties to Pipe Pressure Drop"),
                ("pipe-pressure-drop", "Use segment loss as pump pressure rise"),
                ("pump-hydraulic-power", "Open pump duty sweep in Design Studies"),
            ]:
                assert f"/{slug}.html?guide=1" in page.url
                if slug == "pipe-pressure-drop":
                    expect(page.locator("#transferContext")).to_contain_text("From Pipe Flow")
                    assert abs(float(page.locator("#flow").input_value()) - 60) < 1e-9
                if slug == "pump-hydraulic-power":
                    expect(page.locator("#transferContext")).to_contain_text("From Pipe Pressure Drop")
                    assert float(page.locator("#pressure").input_value()) > 0
                click_calculate(page)
                if slug == "pipe-flow":
                    page.locator("#flow").fill("59")
                    expect(page.locator(".workbench-state")).to_have_attribute("data-workbench-state", "stale")
                    expect(page.locator("#expansionTransfer button")).to_have_count(0)
                    shots.append(capture(page, folder, "stale-transfer-cleared"))
                    page.locator("#flow").fill("60")
                    click_calculate(page)
                page.get_by_role("button", name="Add to Project Report", exact=True).click()
                expect(page.locator(".report-status")).to_contain_text("Added")
                check_width(page, width)
                shots.append(capture(page, folder, "guide-" + slug))
                page.get_by_role("button", name=transfer, exact=True).click()
            expect(page.locator("#studyWorkspace")).to_be_visible()
            expect(page.get_by_label("Input to vary")).to_have_value("flow")
            expect(page.get_by_label("Output to track")).to_have_value("shaftPower")
            page.get_by_role("button", name="Run sweep", exact=True).click()
            rows = page.locator("#sweepResult tbody tr")
            expect(rows).to_have_count(7)
            samples = [row.locator("td").all_text_contents() for row in rows.all()]
            assert float(samples[-1][1]) > float(samples[0][1]) > 0, samples
            page.get_by_role("button", name="Add sweep to project report").click()
            expect(page.locator("#studyStatus")).to_contain_text("Added")
            shots.append(capture(page, folder, "guide-sweep"))
            page.get_by_role("link", name="Open Project Reports", exact=True).last.click()
            expect(page.locator(".report-entry")).to_have_count(4)
            shots.append(capture(page, folder, "guide-project-report"))
            with page.expect_download() as download:
                page.locator("#exportProject").click()
            project = json.loads(download.value.path().read_text())
            assert len(project["entries"]) == 4, project
            assert [entry["calculatorId"] for entry in project["entries"]] == [
                "pipe-flow", "pipe-pressure-drop", "pump-hydraulic-power", "pump-hydraulic-power"]
            assert project["entries"][-1]["chart"]["points"], project["entries"][-1]
            if width == 1440:
                page.evaluate("window.print = () => { window.workbenchPrintRequested = true; }")
                page.locator("#printReport").click()
                assert page.evaluate("window.workbenchPrintRequested") is True
                page.emulate_media(media="print")
                expect(page.locator("#reportControls")).to_be_hidden()
                pdf = folder / "guided-project-report.pdf"
                page.pdf(path=pdf, prefer_css_page_size=True, print_background=True)
                assert pdf.read_bytes().startswith(b"%PDF-")
                printed = subprocess.check_output(["pdftotext", str(pdf), "-"], text=True)
                assert all(label in printed for label in ["Reynolds", "Pressure Drop", "Pump Hydraulic Power", "Sweep"]), printed
                subprocess.run(["pdftoppm", "-r", "100", "-png", str(pdf), str(folder / "print")], check=True)
                shots.extend([pdf.name, *(file.name for file in sorted(folder.glob("print-*.png")))])
            assert not errors, errors

        with context(browser, width) as blocked:
            blocked.add_init_script("""for (const name of ['localStorage', 'sessionStorage']) {
                Object.defineProperty(window, name, {
                    get() { throw new DOMException('Blocked for this test', 'SecurityError'); }
                });
            }""")
            page = blocked.new_page()
            visit(page, origin + "/calculators/fillet-weld.html")
            expect(page.locator(".workbench-storage")).to_contain_text("storage is unavailable")
            expect(page.locator("#weldLegUnit")).to_have_value("mm")
            click_calculate(page)
            page.get_by_role("button", name="Favorite this tool").click()
            expect(page.get_by_role("button", name="Remove favorite")).to_be_visible()
            shots.append(capture(page, folder, "storage-unavailable-calculation"))
            visit(page, origin + "/calculators/pipe-flow.html?guide=1")
            click_calculate(page)
            page.get_by_role("button", name="Send flow and fluid properties to Pipe Pressure Drop").click()
            expect(page.locator("#expansionTransfer")).to_contain_text("Tab storage is unavailable")
            expect(page.locator("#expansionTransfer a")).to_have_attribute("href", "pipe-pressure-drop.html?guide=1#workbench-inputs")
            shots.append(capture(page, folder, "storage-unavailable-transfer"))
        records.append({"width": width, "path": str(folder.relative_to(out)),
                        "screenshots": shots, "exported_calculators": [e["calculatorId"] for e in project["entries"]],
                        "sweep_samples": samples})
    return records


def main(out, baseline_path):
    out.mkdir(parents=True)
    index = {"assignment": "FF-011", "runner_commit": git("rev-parse", "HEAD"),
             "runner_worktree_dirty": bool(git("status", "--porcelain")), "target": "local",
             "baseline_commit": git("rev-parse", "HEAD", cwd=baseline_path),
             "baseline_dirty": bool(git("status", "--porcelain", cwd=baseline_path)),
             "run_id": os.environ.get("GITHUB_RUN_ID"), "attempt": os.environ.get("GITHUB_RUN_ATTEMPT"),
             "priority": [], "journeys": [],
             "timing_method": "Navigation through first visible result using browser actions. Baseline fills example inputs; workbench uses prefills. Single synthetic trial per tool/viewport.",
             "outcome": "failed"}
    try:
        assert index["baseline_commit"] == BASE and not index["baseline_dirty"], index
        with sync_playwright() as playwright, site(ROOT) as origin, site(baseline_path) as baseline:
            browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
            index["browser"] = {"name": "Chromium", "version": browser.version}
            priorities(browser, origin, baseline, out, index["priority"])
            index["journeys"] = journeys(browser, origin, out)
            browser.close()
        index["outcome"] = "passed"
    except Exception as error:
        index["error"] = str(error)
        raise
    finally:
        (out / "index.json").write_text(json.dumps(index, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("out", type=Path)
    parser.add_argument("baseline", type=Path)
    args = parser.parse_args()
    main(args.out.resolve(), args.baseline.resolve())
