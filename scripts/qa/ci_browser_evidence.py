"""Run synthetic browser suites and enforce provenance and control outcomes."""
import json
from math import isclose
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

GOOD = {"passed", "passed-with-findings"}
CASES = {"desktop", "touch-320", "touch-390", "touch-430", "captured-a4",
         "captured-letter", "after-edit-a4", "after-edit-letter"}
CONTROLS = {
    "narrow-number": ("touch-320", ('split rendered text', '12.4998 kN')),
    "clipped-print": ("captured-a4", ('clipped text', '11000')),
    "pdf-unavailable": ("captured-a4", ('Chromium PDF generation unavailable',)),
}
WORKBENCH_BASE = "18f719c6420921b6089cd38e38bfd4d20a7d9bc1"
WORKBENCH_TOOLS = {"differential-thermal-expansion", "thread-strength", "press-fit", "multilayer-insulation"}
WORKBENCH_WIDTHS = {320, 390, 430, 1440}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def validate(folder, head, control, returncode):
    index = json.loads((folder / "index.json").read_text())
    require(index.get("runner_commit") == head and index.get("runner_worktree_dirty") is False
            and index.get("target") == "local" and index.get("negative_control") == control,
            f"{folder.name}: incorrect source provenance")
    require(index.get("browser", {}).get("name") == "Chromium", "Missing Chromium provenance")
    cases = {c["case"]: c for c in index["cases"]}
    require(set(cases) == CASES and len(index["cases"]) == len(CASES), "Wrong case inventory")
    if control is not None:
        selected, expected = CONTROLS[control]
        error = cases[selected].get("error", "")
        require(returncode != 0 and index["outcome"] == "failed"
                and cases[selected]["outcome"] == "failed"
                and all(piece in error for piece in expected),
                f"{control}: did not fail at intended assertion: {error}")
        require(all(c["outcome"] == "skipped" for k, c in cases.items() if k != selected),
                f"{control}: not isolated")
        if control == "pdf-unavailable":
            require(not list(folder.rglob("*.pdf")), "Unavailable PDF control generated a PDF")
        return
    require(returncode == 0 and index["outcome"] in GOOD, "Clean browser run failed")
    for name, case in cases.items():
        require(case["outcome"] in GOOD, f"{name}: not completed")
        if name.startswith("touch-"):
            width = int(name.split("-")[1])
            require(case["touch_emulation"] is True and case["viewport_css_px"][0] == width,
                    f"{name}: wrong emulated width")
        if name.startswith(("captured-", "after-edit-")):
            pdf = folder / name / "report.pdf"
            require(pdf.is_file() and pdf.read_bytes().startswith(b"%PDF-")
                    and bool(list((folder / name).glob("page-*.png"))),
                    f"{name}: missing PDF or rendered page")


def validate_workbench(folder, head, returncode, run_id, attempt):
    index = json.loads((folder / "index.json").read_text())
    require(returncode == 0 and index["outcome"] == "passed", "FF-011 browser run failed")
    require(index["assignment"] == "FF-011" and index["runner_commit"] == head
            and index["runner_worktree_dirty"] is False and index["baseline_commit"] == WORKBENCH_BASE
            and index["baseline_dirty"] is False and index["target"] == "local"
            and index["browser"]["name"] == "Chromium"
            and index["run_id"] == run_id and index["attempt"] == attempt,
            "Incorrect FF-011 evidence provenance")
    priority = index["priority"]
    require({(case["width"], case["tool"]) for case in priority}
            == {(width, tool) for width in WORKBENCH_WIDTHS for tool in WORKBENCH_TOOLS}
            and len(priority) == 16, "FF-011 priority screenshot inventory is incomplete")
    journeys = index["journeys"]
    require({case["width"] for case in journeys} == {390, 1440} and len(journeys) == 2,
            "FF-011 first and returning user journeys are incomplete")
    priority_files = {"pinned-baseline-result.png", "first-calculation.png", "keyboard-and-result-summary.png",
                      "invalid.png", "reset-and-open-theory.png"}
    journey_files = {"first-visit-home-and-inch-setting.png", "cylinder-force.png", "ohms-law.png",
                     "inch-material-favorite.png", "returning-user-recents-favorites.png",
                     "metric-conversion-and-material.png", "cleared-workbench-data.png",
                     "stale-transfer-cleared.png", "guide-pipe-flow.png", "guide-pipe-pressure-drop.png",
                     "guide-pump-hydraulic-power.png", "guide-sweep.png", "guide-project-report.png",
                     "storage-unavailable-calculation.png", "storage-unavailable-transfer.png"}
    for case in priority + journeys:
        path = folder / case["path"]
        files = set(case["screenshots"])
        require((priority_files if case in priority else journey_files) <= files,
                f"Missing required screen captures at {path}")
        if case.get("tool") == "thread-strength":
            require({"thread-reset-defaults.png", "thread-reset-remembered-inch.png",
                     "thread-reset-remembered-tpi.png", "thread-report-load.png"} <= files,
                    f"Missing Thread Strength reset or report captures at {path}")
            load = case["thread_report_load"]
            require(float(load["value"]) == 10 and load["unit"] == "kN",
                    f"Incorrect Thread Strength report load at {path}")
            require(isclose(case["thread_pitch_tpi"], 25.4 / 1.75, rel_tol=1e-12),
                    f"Incorrect Thread Strength pitch after TPI reset at {path}")
        for name in files:
            signature = b"%PDF-" if name.endswith(".pdf") else b"\x89PNG\r\n\x1a\n"
            require((path / name).read_bytes().startswith(signature), f"Invalid evidence file {name}")
    require(all(set(case["browser_actions_ms"]) == {"baseline", "workbench"}
                and all(value > 0 for value in case["browser_actions_ms"].values()) for case in priority),
            "Measured FF-011 timing comparison missing")
    require(all(len(case["sweep_samples"]) == 7 and len(case["exported_calculators"]) == 4 for case in journeys),
            "Incomplete FF-011 guided sweep or export")
    desktop = next(case["screenshots"] for case in journeys if case["width"] == 1440)
    require("guided-project-report.pdf" in desktop and any(name.startswith("print-") for name in desktop),
            "FF-011 print output missing")


def validate_limits_and_fits(folder, head, returncode, run_id, attempt):
    expected_images = {"clearance-target.png", "mixed-unit-contact.png", "transition.png",
                       "invalid-limits.png", "interference.png", "press-fit-transfer.png",
                       "frozen-report.png", "frozen-report-results.png", "transfer-return.png"}
    validate_viewport_and_print_journeys(folder, head, returncode, run_id, attempt, "FF-007", expected_images)


def validate_assembly_fit(folder, head, returncode, run_id, attempt):
    expected_images = {name + ".png" for name in (
        "templates", "single", "free", "constrained", "tangent", "conditional", "invalid",
        "axial", "stepped", "alternative", "returning", "frozen-report", "legacy-report", "legacy-import")}
    validate_viewport_and_print_journeys(folder, head, returncode, run_id, attempt, "FF-008", expected_images)


def validate_viewport_and_print_journeys(folder, head, returncode, run_id, attempt, assignment, expected_images):
    index = json.loads((folder / "index.json").read_text())
    require(returncode == 0 and index["outcome"] == "passed", f"{assignment} browser run failed")
    require(index["assignment"] == assignment and index["runner_commit"] == head
            and index["runner_worktree_dirty"] is False and index["target"] == "local"
            and index["browser"]["name"] == "Chromium"
            and index["run_id"] == run_id and index["attempt"] == attempt,
            f"Incorrect {assignment} evidence provenance")
    journeys = index["journeys"]
    widths = {320, 390, 430, 1440}
    require({case["width"] for case in journeys} == widths and len(journeys) == len(widths),
            f"Incomplete {assignment} browser widths")
    expected_pdfs = {f"{phase}-{paper.lower()}/report.pdf": paper
                     for phase in ("captured", "after-edit") for paper in ("A4", "Letter")}
    png = b"\x89PNG\r\n\x1a\n"
    for case in journeys:
        width = case["width"]
        require(case["path"] == str(width) and case["touch"] == (width != 1440),
                f"Incorrect {assignment} viewport evidence at {width}")
        subfolder = folder / str(width)
        require(set(case["screenshots"]) == expected_images
                and len(case["screenshots"]) == len(expected_images)
                and all((subfolder / image).read_bytes().startswith(png) for image in expected_images),
                f"Missing {assignment} screenshots at {width}")
        pdfs = case["pdfs"]
        if width != 1440:
            require(not pdfs, f"Unexpected print inventory at {width}")
            continue
        require({pdf["path"]: pdf["paper"] for pdf in pdfs} == expected_pdfs and len(pdfs) == len(expected_pdfs),
                f"Incomplete {assignment} frozen report PDFs")
        for pdf in pdfs:
            file = subfolder / pdf["path"]
            pages = list(file.parent.glob("page-*.png"))
            require(file.read_bytes().startswith(b"%PDF-") and len(pages) == pdf["pages"] > 0
                    and all(page.read_bytes().startswith(png) for page in pages),
                    f"Invalid {assignment} report or page render at {file.parent.name}")


def main(repo, output, head):
    require(re.fullmatch(r"[0-9a-f]{40}", head), "Expected full commit SHA")
    require(subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True).strip() == head,
            "CI checkout is not PR head")
    require(not subprocess.check_output(["git", "status", "--porcelain"], cwd=repo, text=True).strip(),
            "Evidence source is dirty")
    output.mkdir(parents=True, exist_ok=False)
    summary = {"head": head, "target": "local", "run_id": os.environ.get("GITHUB_RUN_ID"),
               "attempt": os.environ.get("GITHUB_RUN_ATTEMPT"), "checks": [],
               "independent_visual_acceptance": "not performed by CI"}
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1")
    env.pop("FORMULA_FOUNDRY_BASE_URL", None)
    try:
        clean = []
        for name, control in [("initial", None), *((key, key) for key in CONTROLS), ("rerun", None)]:
            folder = output / name
            cmd = [sys.executable, "tests/browser/bolted-joint.py", str(folder)]
            if control:
                cmd += ["--negative-control", control]
            code = subprocess.run(cmd, cwd=repo, env=env, check=False).returncode
            validate(folder, head, control, code)
            summary["checks"].append({"name": name, "exit_code": code, "verified": True})
            if control is None:
                clean.append(folder)
        if (repo / "tests/browser/workbench-evidence.py").is_file():
            with TemporaryDirectory(dir=output.parent) as temporary:
                baseline = Path(temporary) / "baseline"
                subprocess.run(["git", "init", "--quiet", str(baseline)], check=True)
                has_base = subprocess.run(["git", "cat-file", "-e", WORKBENCH_BASE + "^{commit}"],
                                          cwd=repo, check=False, stderr=subprocess.DEVNULL)
                source = str(repo) if has_base.returncode == 0 else "https://github.com/laheyengineering-lab/Engineering-Calcs-Pro.git"
                subprocess.run(["git", "fetch", "--quiet", "--depth=1", source, WORKBENCH_BASE], cwd=baseline, check=True)
                subprocess.run(["git", "checkout", "--quiet", "--detach", WORKBENCH_BASE], cwd=baseline, check=True)
                for folder in clean:
                    workbench = folder / "ff-011-workbench"
                    code = subprocess.run([sys.executable, "tests/browser/workbench-evidence.py", str(workbench), str(baseline)],
                                          cwd=repo, env=env, check=False).returncode
                    validate_workbench(workbench, head, code, summary["run_id"], summary["attempt"])
                    summary["checks"].append({"name": folder.name + "/ff-011-workbench", "exit_code": code, "verified": True})
        if (repo / "tests/browser/limits-and-fits-evidence.py").is_file():
            for folder in clean:
                size_fit = folder / "ff-007-limits-and-fits"
                code = subprocess.run([sys.executable, "tests/browser/limits-and-fits-evidence.py", str(size_fit)],
                                      cwd=repo, env=env, check=False).returncode
                validate_limits_and_fits(size_fit, head, code, summary["run_id"], summary["attempt"])
                summary["checks"].append({"name": folder.name + "/ff-007-limits-and-fits", "exit_code": code, "verified": True})
        if (repo / "tests/browser/assembly-fit-evidence.py").is_file():
            for folder in clean:
                assembly = folder / "ff-008-assembly-fit"
                code = subprocess.run([sys.executable, "tests/browser/assembly-fit-evidence.py", str(assembly)],
                                      cwd=repo, env=env, check=False).returncode
                validate_assembly_fit(assembly, head, code, summary["run_id"], summary["attempt"])
                summary["checks"].append({"name": folder.name + "/ff-008-assembly-fit", "exit_code": code, "verified": True})
        for folder in clean:
            comparison = folder / "ff-006-revision-comparison"
            code = subprocess.run([sys.executable, "tests/browser/revision-comparison-evidence.py", str(comparison)],
                                  cwd=repo, env=env, check=False).returncode
            validate_viewport_and_print_journeys(
                comparison, head, code, summary["run_id"], summary["attempt"], "FF-006",
                {"pump-forward.png", "pump-reversed.png", "bearing.png", "unit-only.png",
                 "changed-assumption.png", "frozen-report.png"})
            summary["checks"].append({"name": folder.name + "/ff-006-revision-comparison",
                                      "exit_code": code, "verified": True})
    finally:
        (output / "run.json").write_text(json.dumps(summary, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), sys.argv[3])
