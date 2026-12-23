import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location("ci_browser_evidence",
    Path(__file__).resolve().parents[2] / "scripts/qa/ci_browser_evidence.py")
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)
HEAD = "a" * 40


class BrowserEvidenceTest(unittest.TestCase):
    def setUp(self):
        self.scratch = tempfile.TemporaryDirectory()
        self.addCleanup(self.scratch.cleanup)
        self.folder = Path(self.scratch.name)

    def fixture(self, control=None):
        index = dict(runner_commit=HEAD, runner_worktree_dirty=False, target="local",
                     negative_control=control, browser={"name": "Chromium"}, outcome="passed", cases=[])
        for name in MODULE.CASES:
            touch = name.startswith("touch-")
            case = dict(case=name, outcome="passed" if control is None else "skipped",
                        touch_emulation=touch, viewport_css_px=[int(name[6:]) if touch else 1440, 900])
            index["cases"].append(case)
            if control is None and name.startswith(("captured-", "after-edit-")):
                folder = self.folder / name
                folder.mkdir(exist_ok=True)
                (folder / "report.pdf").write_bytes(b"%PDF-example")
                (folder / "page-1.png").touch()
        if control:
            name, expected = MODULE.CONTROLS[control]
            case = next(c for c in index["cases"] if c["case"] == name)
            case.update(outcome="failed", error=" ".join(expected))
            index["outcome"] = "failed"
        return index

    def check(self, index, control=None, code=0):
        (self.folder / "index.json").write_text(json.dumps(index))
        MODULE.validate(self.folder, HEAD, control, code)

    def test_clean_and_findings(self):
        index = self.fixture()
        self.check(index)
        index["outcome"] = "passed-with-findings"
        self.check(index)

    def test_wrong_head(self):
        index = self.fixture()
        index["runner_commit"] = "b" * 40
        with self.assertRaises(RuntimeError):
            self.check(index)

    def test_missing_pdf(self):
        index = self.fixture()
        (self.folder / "captured-letter/report.pdf").unlink()
        with self.assertRaises(RuntimeError):
            self.check(index)

    def test_controls(self):
        for control in MODULE.CONTROLS:
            with self.subTest(control=control):
                index = self.fixture(control)
                self.check(index, control, 1)
                with self.assertRaises(RuntimeError):
                    self.check(index, control, 0)

    def test_wrong_failure(self):
        index = self.fixture("narrow-number")
        next(c for c in index["cases"] if c["case"] == "touch-320")["error"] = "browser not installed"
        with self.assertRaises(RuntimeError):
            self.check(index, "narrow-number", 1)

    def test_unavailable_pdf_must_not_exist(self):
        index = self.fixture("pdf-unavailable")
        (self.folder / "unexpected.pdf").touch()
        with self.assertRaises(RuntimeError):
            self.check(index, "pdf-unavailable", 1)


if __name__ == "__main__":
    unittest.main()
