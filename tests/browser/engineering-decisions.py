"""FF-012 direct Chromium checks from independent analytical benchmarks."""
import argparse
import json
from importlib import import_module
from math import degrees, isclose, pi
import os
from pathlib import Path
import shutil
import subprocess

from playwright.sync_api import expect, sync_playwright

WIDTHS = (1440, 320, 390, 430)
CASES = ("below", "equal", "above", "unsupported", "missing", "invalid")
LBF = 4.4482216152605
INCH = 0.0254
PSI = 6894.757
BTUH = 1055.05585262 / 3600
ROOT = Path(__file__).resolve().parents[2]


def benchmark_tools(us):
    """Return direct page inputs and reference quantities, without loading app math."""
    force_unit, force_scale = ("lbf", LBF) if us else ("kN", 1000)
    stress_unit, stress_scale = ("ksi", 1000 * PSI) if us else ("MPa", 1e6)
    size_unit, size_scale = ("in", INCH) if us else ("mm", 0.001)
    span_unit, span_scale = ("ft", 0.3048) if us else ("m", 1)
    modulus_unit, modulus_scale = ("psi", PSI) if us else ("GPa", 1e9)
    torque_unit, torque_scale = ("lbf·in", 0.112984829) if us else ("N·m", 1)
    field = lambda key, unit: {"decision-" + key + "-basis": unit}
    beam_width, beam_height, span, E = 0.040, 0.060, 3.6, 210e9
    EI = E * beam_width * beam_height ** 3 / 12
    beam_force = (span / 360) * 48 * EI / span ** 3

    d, L = 0.0254, 2
    euler = pi ** 3 * 200e9 * d ** 4 / (64 * L ** 2)
    euler_stress = pi ** 2 * 200e9 / (4 * L / d) ** 2
    hertz_force = 1000
    sphere_radius = 0.025
    # Elastically identical half spaces with E=210 GPa and nu=0.30; sphere on flat.
    a = (3 * hertz_force * sphere_radius * 2 * (1 - 0.3 ** 2) / (4 * E)) ** (1 / 3)
    pressure = 3 * hertz_force / (2 * pi * a * a) / stress_scale
    # Independent symbolic derivative root z/a=0.480864485292895 and axial
    # principal-stress difference from Johnson's circular-contact equations.
    tresca = pressure * 0.620041003909043

    life = 1e6 * 8 / (60 * 1000)
    bolt_load = 10000 / force_scale
    bolt_area_m2 = 58e-6
    bolt_area_unit, bolt_area_scale = ("in²", INCH ** 2) if us else ("mm²", 1e-6)
    bolt_upper = 1.25 * bolt_load
    bolt_retained = 0.95 * 0.75 * bolt_load

    shaft_torque, shaft_length, shaft_diameter, G = -100, 1, 0.05, 80e9
    shaft_shear = 16 * abs(shaft_torque) / (pi * shaft_diameter ** 3) / stress_scale
    shaft_twist = degrees(32 * abs(shaft_torque) * shaft_length / (pi * G * shaft_diameter ** 4))
    weld_leg, weld_length = 0.006, 0.30
    weld_capacity = 0.75 * 0.6 * 70e3 * PSI * 0.707 * weld_leg * weld_length / force_scale
    heat_unit, heat_scale = ("BTU/h", BTUH) if us else ("W", 1)
    heat_loss = 120 / heat_scale

    return {
        "beam-deflection": (
            {"loadingCase": "ss-point", "lengthUnit": span_unit, "beamLength": span / span_scale,
             "loadUnit": force_unit, "pointLoad": beam_force / force_scale, "modulusUnit": modulus_unit,
             "youngsModulus": E / modulus_scale, "sectionType": "rectangular",
             "rectWidthUnit": size_unit, "rectWidth": beam_width / size_scale,
             "rectHeightUnit": size_unit, "rectHeight": beam_height / size_scale, "deflectionUnit": size_unit},
            {"decision-criterion": "360"}, [(span / 360 / size_scale, size_unit)]),
        "column-buckling": (
            {"material": "carbon-steel", "lengthUnit": span_unit, "length": L / span_scale,
             "outerDiameterUnit": size_unit, "outerDiameter": d / size_scale, "forceUnit": force_unit},
            {**field("compression", force_unit), **field("proportional", stress_unit), **field("yield", stress_unit),
             "decision-yield": 250e6 / stress_scale},
            [(euler_stress / stress_scale, stress_unit), (euler / force_scale, force_unit)]),
        "hertzian-contact": (
            {"configuration": "spheres", "shape2": "flat", "distanceUnit": size_unit, "diameter1": 0.05 / size_scale,
             "forceUnit": "lbf" if us else "N", "contactForce": hertz_force / (LBF if us else 1),
             "modulusUnit1": modulus_unit, "modulusUnit2": modulus_unit,
             "modulus1": E / modulus_scale, "modulus2": E / modulus_scale, "poisson1": 0.3, "poisson2": 0.3,
             "stressUnit": stress_unit, "contactUnit": size_unit},
            {**field("pressure", stress_unit), **field("yield", stress_unit), "decision-ductile": "yes"},
            [(pressure, stress_unit), (tresca, stress_unit)]),
        "bearing-life": (
            {"dynamicLoadRatingUnit": force_unit, "equivalentDynamicLoadUnit": force_unit,
             "dynamicLoadRating": 20000 / force_scale, "equivalentDynamicLoad": 10000 / force_scale, "speed": 1000},
            {"decision-reliability": 95, "decision-factor": 0.64, "decision-modification": "adjusted",
             "decision-operatingFactor": 0.8, "decision-viscosity": 1.2,
             "decision-contamination": "Synthetic application; filtered oil, supplier contamination assessment",
             "decision-source": "SKF 17000/1 EN Table 3 (a1); illustrative operating factor"},
            [(life * 0.64 * 0.8, "h")]),
        "bolt-torque": (
            {"unitSystem": "imperial" if us else "metric", "boltSize": 0.375 if us else 10,
             "loadUnit": force_unit, "torqueUnit": torque_unit, "clampLoad": bolt_load, "nutFactor": 0.2},
            {**field("minimum", force_unit), **field("proof", stress_unit), **field("area", bolt_area_unit),
             "decision-area": bolt_area_m2 / bolt_area_scale, "decision-scatter": 25, "decision-embedment": 5,
             "decision-source": "Synthetic proof test benchmark; example tensile area"},
            [(bolt_upper, force_unit), (bolt_retained, force_unit)]),
        "dc-wire-voltage-drop": (
            {"units-oneWayLength": "ft" if us else "m", "oneWayLength": 10 / span_scale,
             "units-area": "in²" if us else "mm²", "area": 2e-6 / (INCH ** 2 if us else 1e-6), "loadCurrent": 5},
            {**field("ambient", "°F" if us else "°C"), "decision-ambient": 86 if us else 30,
             "decision-insulation": "Example 75 °C copper insulation", "decision-installation": "Synthetic installation and terminal limits",
             "decision-source": "Synthetic corrected ampacity for test only"},
            [(5, "A")]),
        "factor-of-safety": (
            {"mode": "stress", "strengthUnit": stress_unit, "appliedStressUnit": stress_unit,
             "strength": 240e6 / stress_scale, "appliedStress": 100e6 / stress_scale},
            {"decision-mode": "Static uniaxial tensile yield"}, [(2.4, "")]),
        "shaft-torsion": (
            {"shaftType": "solid", "torqueUnit": torque_unit, "torque": shaft_torque / torque_scale, "diameterUnit": size_unit,
             "outerDiameter": shaft_diameter / size_scale, "lengthUnit": span_unit, "length": shaft_length / span_scale,
             "modulusUnit": modulus_unit, "shearModulus": G / modulus_scale, "stressUnit": stress_unit},
            field("shear", stress_unit), [(shaft_shear, stress_unit), (shaft_twist, "°")]),
        "fillet-weld": (
            {"weldLegUnit": size_unit, "weldLengthUnit": size_unit, "weldLeg": weld_leg / size_scale,
             "weldLength": weld_length / size_scale, "designMethod": "LRFD", "electrode": "E70XX",
             "loadDirection": "0", "forceUnit": force_unit},
            {}, [(weld_capacity, force_unit)]),
        "wall-heat-loss": (
            {"thermalMode": "Effective R-value", "units-resistance": "h·ft²·°F/BTU" if us else "m²·K/W",
             "units-area": "ft²" if us else "m²", "units-temperature": "°F" if us else "°C",
             "resistance": 2 * BTUH * 1.8 / 0.3048 ** 2 if us else 2,
             "area": 10 / 0.3048 ** 2 if us else 10, "inside": 75.2 if us else 24, "outside": 32 if us else 0,
             "duration": 1, "units-heatRate": heat_unit},
            field("maximum", heat_unit), [(heat_loss, heat_unit)]),
    }


def scenario(tool, name, benchmark, us):
    inputs, decision_defaults, reference = benchmark
    inputs, options = dict(inputs), {"decision-scope": "yes", **decision_defaults}
    status = [name] * len(reference)
    adjustment = {"below": 1.25, "equal": 1, "above": 0.8, "unsupported": 1, "missing": 1, "invalid": -1}[name]
    actual = [result for result, unit in reference]
    requirements = [result * adjustment for result in actual]
    if tool == "beam-deflection":
        if name in ("below", "above"):
            inputs["pointLoad"] /= adjustment
            actual[0] /= adjustment
        elif name == "missing":
            options["decision-criterion"] = ""
            requirements[0] = None
        elif name == "invalid":
            options.update({"decision-criterion": "custom-span", "decision-ratio": -360})
            requirements[0] = None
        if name not in ("invalid", "missing"):
            requirements[0] = reference[0][0]
    elif tool == "column-buckling":
        options["decision-proportional"] = requirements[0]
        options["decision-compression"] = actual[1] / adjustment if adjustment > 0 else -1
        actual[1], requirements[1] = options["decision-compression"], reference[1][0]
        if name == "above":
            # The load exceeds a valid Euler limit. Elastic applicability is a separate check.
            options["decision-proportional"] = actual[0] * 1.25
            requirements[0] = options["decision-proportional"]
            status[0] = "below"
        if name == "unsupported":
            inputs["length"] /= 8
            actual[0] *= 64
        if name in ("missing", "invalid"):
            options["decision-proportional"] = "" if name == "missing" else -1
            requirements[0] = None
        if name in ("unsupported", "missing", "invalid"):
            requirements[1] = None
    elif tool == "hertzian-contact":
        for index, key in enumerate(("pressure", "yield")):
            options["decision-" + key] = "" if name == "missing" else requirements[index]
        if name == "unsupported":
            options["decision-ductile"] = "no"
            status[0] = "equal"
    elif tool == "bearing-life":
        options["decision-hours"] = "" if name == "missing" else requirements[0]
        if name == "equal":
            options.update({"decision-reliability": 99, "decision-factor": 0.25})
            actual[0] *= 0.25 / 0.64
            requirements[0] = actual[0]
            options["decision-hours"] = actual[0]
        if name == "unsupported":
            options["decision-reliability"] = 99.5
            actual[0] = None
    elif tool == "bolt-torque":
        # Convert the desired proof load back to the entered tensile proof stress.
        multiplier = (LBF / (PSI * 1000) if us else 1000 / 1e6) / 58e-6
        options["decision-proof"] = requirements[0] * multiplier
        options["decision-minimum"] = requirements[1]
        if name == "missing":
            options.update({"decision-proof": "", "decision-embedment": ""})
            requirements[0] = None
            actual[1] = None
        if name == "invalid":
            options.update({"decision-scatter": 110, "decision-proof": reference[0][0] * multiplier})
            requirements[0] = reference[0][0]
            actual = [None, None]
    elif tool == "dc-wire-voltage-drop":
        options["decision-ampacity"] = "" if name == "missing" else requirements[0]
    elif tool == "factor-of-safety":
        options["decision-minimum"] = "" if name == "missing" else requirements[0]
    elif tool == "shaft-torsion":
        options["decision-shear"] = "" if name == "missing" else requirements[0]
        options["decision-twist"] = "" if name == "missing" else requirements[1]
    elif tool == "fillet-weld":
        inputs["appliedLoad"] = "" if name == "missing" else actual[0] / adjustment
        actual[0] = inputs["appliedLoad"] if name != "missing" else None
        requirements[0] = reference[0][0]
        if name == "unsupported":
            inputs["weldLength"] = inputs["weldLeg"] * 3
            requirements[0] = None
    elif tool == "wall-heat-loss":
        options["decision-maximum"] = "" if name == "missing" else requirements[0]
        if name == "unsupported":
            inputs["inside"], inputs["outside"] = inputs["outside"], inputs["inside"]
            actual[0] *= -1
    if name == "unsupported" and tool in ("beam-deflection", "bolt-torque", "dc-wire-voltage-drop", "factor-of-safety", "shaft-torsion"):
        options["decision-scope"] = "no"
    if name == "invalid":
        requirements = [target if target is None or target >= 0 else None for target in requirements]
    if name == "missing" and tool in ("hertzian-contact", "bearing-life", "dc-wire-voltage-drop", "factor-of-safety", "shaft-torsion", "wall-heat-loss"):
        requirements = [None] * len(reference)
    return {**inputs, **options}, status, list(zip(actual, requirements, (unit for _, unit in reference)))


def enter(page, inputs):
    for identifier, value in inputs.items():
        control = page.locator("#" + identifier)
        tag, current = control.evaluate("node => [node.tagName, node.value]")
        desired = str(value)
        if current == desired:
            continue
        if tag == "SELECT":
            control.select_option(desired)
        else:
            control.fill(desired)


def calculate(page, tool, touch):
    if tool == "dc-wire-voltage-drop":
        return
    button = page.locator(".calculator-column button[onclick^='calculate'], .calculator-column button[type='submit']").first
    (button.tap if touch else button.click)()


def numeric(actual, reference):
    if reference is None:
        assert actual == "Unavailable", (actual, reference)
    else:
        assert isinstance(actual, (int, float)) and isclose(actual, reference, rel_tol=3e-10, abs_tol=1e-10), (actual, reference)


def scenarios(page, origin, path, width, us, selection):
    touch = width != 1440
    for tool, benchmark in benchmark_tools(us).items():
        if selection and tool not in selection:
            continue
        response = page.goto(f"{origin}/calculators/{tool}.html")
        assert response and response.ok, (tool, response)
        controls = page.locator(".ff-decision-controls")
        controls.locator("summary").click()
        if tool == "wall-heat-loss":
            page.locator("#expansionForm details").first.locator("summary").click()
        for name in CASES:
            entries, expected, comparisons = scenario(tool, name, benchmark, us)
            enter(page, entries)
            calculate(page, tool, touch)
            cards = page.locator("[data-decision-status]")
            if tool == "fillet-weld" and name == "invalid":
                expect(page.locator("#result")).to_contain_text("Applied load must be")
                expect(cards).to_have_count(0)
                screenshot_area = page.locator("#result")
                tables = []
            else:
                expect(cards).to_have_count(len(expected))
                tables = page.evaluate("window.FormulaFoundryDecisionPage.snapshotTables()")
                for i, (status, (actual, requirement, unit)) in enumerate(zip(expected, comparisons, strict=True)):
                    expect(cards.nth(i)).to_have_attribute("data-decision-status", status)
                    for label in ("Actual", "Reason"):
                        expect(cards.nth(i).get_by_text(label, exact=True)).to_be_visible()
                    expect(page.locator(".ff-decision-context").get_by_text("Model limits", exact=True)).to_be_visible()
                    expect(page.locator(".ff-decision-results").get_by_text("Model limits", exact=True)).to_have_count(1)
                    table = tables[i]
                    values = {label: (result, units) for label, result, units in table["rows"]}
                    requirement_label = next(label for label in values if label.startswith("Requirement ("))
                    numeric(values["Actual"][0], actual)
                    numeric(values[requirement_label][0], requirement)
                    visible_actual = cards.nth(i).locator("dt").filter(has_text="Actual").locator("xpath=following-sibling::dd[1]").inner_text()
                    if actual is None:
                        assert visible_actual == "Unavailable", visible_actual
                    else:
                        assert values["Actual"][1] == unit, values
                        assert visible_actual.endswith(unit), visible_actual
                        number_text = visible_actual[:-len(unit)] if unit else visible_actual
                        assert isclose(float(number_text.replace(",", "")), actual, rel_tol=6e-8, abs_tol=1e-12), visible_actual
                    if status in ("above", "equal", "below"):
                        margin = actual - requirement if "minimum" in requirement_label else requirement - actual
                        numeric(values["Margin (positive is favorable)"][0], margin)
                screenshot_area = page.locator(".ff-decision-results")
            bounds = screenshot_area.bounding_box()
            assert bounds and bounds["x"] >= -1 and bounds["x"] + bounds["width"] <= width + 1, (tool, width, bounds)
            assert screenshot_area.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (tool, name, width)
            capture = f"{width}/{tool}-{name}.png"
            screenshot_area.screenshot(path=path / capture, animations="disabled")
            yield {"tool": tool, "case": name, "width": width, "touch": touch, "units": "US" if us else "SI",
                   "capture": capture, "checks": tables}
            # Freeze one representative result from every calculator, plus unevaluated
            # cases that must survive export without changing to a pass after edits.
            if width == 1440 and (name == "equal" or name == "missing" and tool in
                                  ("hertzian-contact", "dc-wire-voltage-drop") or name == "unsupported" and tool == "column-buckling"):
                page.locator(".add-to-report-button").click()
                expect(page.locator(".report-status").first).to_contain_text("Added to")
        # Reset must clear the decision inputs as well as the base form.
        reset = page.locator(".calculator-column button[onclick^='reset'], .calculator-column button[type='reset']").first
        (reset.tap if touch else reset.click)()
        expect(page.locator("#decision-scope")).to_have_value("")


def export_project(page, path):
    with page.expect_download() as download:
        page.locator("#exportProject").click()
    download.value.save_as(path)
    return json.loads(path.read_text())


def freeze_report(page, origin, output):
    page.goto(origin + "/report.html")
    expect(page.locator(".report-data-table").first).to_be_visible()
    saved = export_project(page, output / "frozen-project.json")
    # Live edits in a second tab must not affect the saved report, even across reload.
    edit = page.context.new_page()
    edit.goto(origin + "/calculators/dc-wire-voltage-drop.html")
    edit.locator("#loadCurrent").fill("17")
    expect(edit.locator(".ff-decision-results")).to_contain_text("17 A")
    edit.close()
    page.reload()
    assert saved == export_project(page, output / "after-live-edit.json"), "Frozen export changed"
    assert len(saved["entries"]) == 13, "Unexpected number of frozen decision snapshots"
    page.locator("#projectFile").set_input_files(output / "frozen-project.json")
    expect(page.locator("#reportStatus")).to_contain_text("Project imported")
    assert saved == export_project(page, output / "round-trip.json"), "Imported decision report changed"
    by_tool = {(entry["calculatorId"], table["caption"], table["rows"][0][1])
               for entry in saved["entries"] for table in entry["tables"]}
    assert ("beam-deflection", "Service deflection", "At requirement") in by_tool
    assert ("column-buckling", "Euler elastic regime", "Unevaluated — outside model") in by_tool
    assert ("hertzian-contact", "Peak contact pressure", "Unevaluated — missing governing data") in by_tool
    assert ("dc-wire-voltage-drop", "DC current versus installed ampacity", "Unevaluated — missing governing data") in by_tool
    expect(page.get_by_text("Subsurface Tresca yield screen", exact=True).first).to_be_visible()
    expect(page.get_by_text("Euler elastic regime", exact=True).first).to_be_visible()
    expect(page.get_by_text("DC current versus installed ampacity", exact=True).first).to_be_visible()
    page.locator(".report-data-table").first.screenshot(path=output / "frozen-report.png")
    pdf = output / "frozen-report.pdf"
    page.pdf(path=pdf, format="A4", print_background=True)
    printed = " ".join(subprocess.check_output(["pdftotext", "-layout", str(pdf), "-"], text=True).split())
    for phrase in ("Service deflection", "Subsurface Tresca yield screen", "DC current versus installed ampacity",
                   "Euler elastic regime", "At requirement", "missing governing data", "outside model"):
        assert phrase in printed, f"Missing printed decision text: {phrase}"
    return saved


def run(browser, browser_page, origin, katex, output, head, widths=WIDTHS, selection=None):
    output.mkdir(parents=True, exist_ok=False)
    checkout = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    assert head == checkout, (head, checkout)
    dirty = bool(subprocess.check_output(["git", "status", "--porcelain"], cwd=ROOT, text=True).strip())
    if os.environ.get("GITHUB_ACTIONS") == "true":
        assert not dirty, "CI evidence requires a clean exact-head checkout"
    index = {"assignment": "FF-012", "runner_commit": head, "runner_worktree_dirty": dirty, "target": "local",
             "run_id": os.environ.get("GITHUB_RUN_ID"), "attempt": os.environ.get("GITHUB_RUN_ATTEMPT"),
             "browser": {"name": "Chromium", "version": browser.version, "headless": True}, "cases": [], "outcome": "incomplete"}
    try:
        for width in widths:
            (output / str(width)).mkdir()
            with browser_page(browser, width, origin, katex) as page:
                index["cases"].extend(scenarios(page, origin, output, width, width in (390, 430), selection))
                if width == 1440 and selection is None:
                    index["frozen_project"] = freeze_report(page, origin, output)
        total = len(widths) * len(selection or benchmark_tools(False)) * len(CASES)
        assert len(index["cases"]) == total
        assert {(case["width"], case["tool"], case["case"]) for case in index["cases"]} == {
            (width, tool, case) for width in widths for tool in selection or benchmark_tools(False) for case in CASES
        }
        if 1440 in widths and selection is None:
            assert (output / "frozen-report.pdf").read_bytes().startswith(b"%PDF-")
            assert (output / "frozen-report.png").read_bytes().startswith(b"\x89PNG\r\n\x1a\n")
        for case in index["cases"]:
            assert (output / case["capture"]).read_bytes().startswith(b"\x89PNG\r\n\x1a\n")
        index["outcome"] = "passed"
    except Exception as error:
        index.update(outcome="failed", error=str(error))
        raise
    finally:
        (output / "index.json").write_text(json.dumps(index, indent=2, ensure_ascii=False) + "\n")
    print(f"FF-012 browser decision evidence: {output / 'index.json'}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--width", action="append", type=int)
    parser.add_argument("--tool", action="append")
    args = parser.parse_args()
    parent = import_module("bolted-joint")
    head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    katex = Path(os.environ["FORMULA_FOUNDRY_KATEX_DIR"])
    with parent.site() as origin, sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
        run(browser, parent.browser_page, origin, katex, args.output, head, args.width or WIDTHS, args.tool)
        browser.close()
