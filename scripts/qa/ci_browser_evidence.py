"""Run synthetic browser suites and validate provenance, artifacts, and control outcomes."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys

GOOD = {"passed", "passed-with-findings"}
CASES = {"desktop", "touch-320", "touch-390", "touch-430", "captured-a4",
         "captured-letter", "after-edit-a4", "after-edit-letter"}
CONTROLS = {
    "narrow-number": ("touch-320", ('split rendered text', '12.4998 kN')),
    "clipped-print": ("captured-a4", ('clipped text', '11000')),
    "pdf-unavailable": ("captured-a4", ('Chromium PDF generation unavailable',)),
}
STACK_BRANCH = "feature/ff-005-linear-tolerance-stack"
STACK_WORKFLOW = "linear-tolerance-stack"
STACK_PAPERS = {"a4": ("A4", 595.28, 841.89), "letter": ("Letter", 612, 792)}
STACK_TOUCH = {"touch-320": 320, "touch-390": 390, "touch-430": 430}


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


def validate_tolerance_stack(folder, head, run_id, attempt, returncode):
    require((folder / "index.json").is_file(), "FF-005: missing case index")
    index = json.loads((folder / "index.json").read_text())
    require(index.get("workflow") == STACK_WORKFLOW, "FF-005: wrong workflow")
    require(index.get("runner_commit") == head and index.get("runner_worktree_dirty") is False
            and index.get("target") == "local", "FF-005: incorrect source provenance")
    require("run_id" in index and index["run_id"] == run_id and "attempt" in index and index["attempt"] == attempt,
            "FF-005: incorrect run or attempt provenance")
    require(returncode == 0 and index.get("outcome") == "passed", "FF-005: browser run failed")
    browser = index.get("browser") or {}
    require(browser.get("name") == "Chromium" and browser.get("headless") is True
            and re.fullmatch(r"[0-9]+(?:[.][0-9]+)+", browser.get("version", "")), "FF-005: missing Chromium provenance")
    origin = index.get("origin", "")
    require(re.fullmatch(r"http://127[.]0[.]0[.]1:[1-9][0-9]{0,4}", origin), "FF-005: expected loopback")
    catalog = origin + "/#catalog"
    studio = origin + "/workflows/linear-tolerance-stack.html"
    report = origin + "/report.html"
    plans = {"desktop": (1440, [catalog, studio, report])}
    plans.update({name: (width, [catalog, studio]) for name, width in STACK_TOUCH.items()})
    papers = {f"{phase}-{size}": paper for phase in ("captured", "after-edit")
              for size, paper in STACK_PAPERS.items()}
    plans.update({name: (1440, [report]) for name in papers})
    cases = {case["case"]: case for case in index["cases"]}
    require(set(cases) == set(plans) and len(index["cases"]) == len(plans), "FF-005: wrong case inventory")
    for name, (width, urls) in plans.items():
        case = cases[name]
        require(case.get("outcome") == "passed", f"FF-005 {name}: not completed")
        require(case.get("viewport_css_px") == [width, 900]
                and case.get("touch_emulation") is (name in STACK_TOUCH), f"FF-005 {name}: incorrect viewport")
        require(case.get("urls") == urls, f"FF-005 {name}: wrong workflow routes")
        files = set()
        if name in STACK_TOUCH:
            files = {"chain.png", "editor.png", "interval.png"}
        if name in papers:
            paper, expected_width, expected_height = papers[name]
            sizes = case.get("page_sizes_pt")
            require(case.get("paper") == paper and isinstance(sizes, list) and sizes
                    and all(isinstance(size, list) and len(size) == 2
                            and all(isinstance(value, (int, float)) for value in size)
                            and abs(size[0] - expected_width) < 1 and abs(size[1] - expected_height) < 1
                            for size in sizes), f"FF-005 {name}: incorrect PDF paper size")
            if name.startswith("after-edit-"):
                require(case.get("matches_capture") is True, f"FF-005 {name}: missing print comparison")
            files = {"report.pdf", *(f"page-{number}.png" for number in range(1, len(sizes) + 1))}
        require(case.get("artifacts") == sorted(f"{name}/{file}" for file in files),
                f"FF-005 {name}: wrong artifact inventory")
        case_folder = folder / name
        require(case_folder.is_dir() and {path.name for path in case_folder.iterdir()} == files,
                f"FF-005 {name}: missing or unexpected files")
        for file in files:
            path = case_folder / file
            signature = b"%PDF-" if path.suffix == ".pdf" else b"\x89PNG\r\n\x1a\n"
            require(path.is_file() and path.stat().st_size > len(signature), f"FF-005 {name}: empty {file}")
            with path.open("rb") as handle:
                require(handle.read(len(signature)) == signature, f"FF-005 {name}: invalid {file}")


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
        for name, control in [("initial", None), *((key, key) for key in CONTROLS), ("rerun", None)]:
            folder = output / name
            cmd = [sys.executable, "tests/browser/bolted-joint.py", str(folder)]
            if control:
                cmd += ["--negative-control", control]
            code = subprocess.run(cmd, cwd=repo, env=env, check=False).returncode
            validate(folder, head, control, code)
            summary["checks"].append({"name": name, "exit_code": code, "verified": True})
        if env.get("GITHUB_HEAD_REF") == STACK_BRANCH:
            if env.get("GITHUB_ACTIONS") == "true":
                require(all(re.fullmatch(r"[1-9][0-9]*", value or "")
                            for value in (summary["run_id"], summary["attempt"])),
                        "FF-005: missing GitHub Actions run or attempt")
            folder = output / STACK_WORKFLOW
            cmd = [sys.executable, "tests/browser/linear-tolerance-stack.py", str(folder)]
            code = subprocess.run(cmd, cwd=repo, env=env, check=False).returncode
            validate_tolerance_stack(folder, head, summary["run_id"], summary["attempt"], code)
            summary["checks"].append({"name": STACK_WORKFLOW, "exit_code": code, "verified": True})
    finally:
        (output / "run.json").write_text(json.dumps(summary, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), sys.argv[3])
