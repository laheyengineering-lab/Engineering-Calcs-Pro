"""Run the FF-004 synthetic browser suite and enforce provenance and control outcomes."""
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
    finally:
        (output / "run.json").write_text(json.dumps(summary, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), sys.argv[3])
