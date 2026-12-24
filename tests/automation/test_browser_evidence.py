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


class ToleranceStackEvidenceTest(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.folder = Path(scratch.name)
        self.origin = "http://127.0.0.1:41851"
        self.run_id, self.attempt = "12345", "2"

    def fixture(self):
        catalog = self.origin + "/#catalog"
        studio = self.origin + "/workflows/linear-tolerance-stack.html"
        report = self.origin + "/report.html"
        cases = []
        for width in (320, 390, 430):
            cases.append(dict(case=f"touch-{width}", viewport_css_px=[width, 900],
                              touch_emulation=True, urls=[catalog, studio]))
        cases.append(dict(case="desktop", viewport_css_px=[1440, 900],
                          touch_emulation=False, urls=[catalog, studio, report]))
        for phase in ("captured", "after-edit"):
            for paper, dimensions in (("A4", [595, 842]), ("Letter", [612, 792])):
                cases.append(dict(case=f"{phase}-{paper.lower()}", viewport_css_px=[1440, 900],
                                  touch_emulation=False, urls=[report], paper=paper,
                                  page_sizes_pt=[dimensions], matches_capture=phase == "after-edit"))
        for case in cases:
            folder = self.folder / case["case"]
            folder.mkdir(exist_ok=True)
            case["outcome"] = "passed"
            if case["touch_emulation"]:
                for screenshot in ("chain.png", "editor.png", "interval.png"):
                    (folder / screenshot).write_bytes(b"\x89PNG\r\n\x1a\nexample")
            if "paper" in case:
                (folder / "report.pdf").write_bytes(b"%PDF-example")
                (folder / "page-1.png").write_bytes(b"\x89PNG\r\n\x1a\nexample")
            case["artifacts"] = sorted(str(file.relative_to(self.folder)) for file in folder.iterdir())
        return dict(workflow="linear-tolerance-stack", runner_commit=HEAD, runner_worktree_dirty=False,
                    target="local", origin=self.origin, run_id=self.run_id, attempt=self.attempt,
                    browser={"name": "Chromium", "version": "156.0.8078.79", "headless": True},
                    outcome="passed", cases=cases)

    def check(self, index, code=0):
        (self.folder / "index.json").write_text(json.dumps(index))
        MODULE.validate_tolerance_stack(self.folder, HEAD, self.run_id, self.attempt, code)

    def test_passes_complete_evidence(self):
        self.check(self.fixture())

    def test_missing_index_or_cases(self):
        with self.assertRaisesRegex(RuntimeError, "missing case index"):
            MODULE.validate_tolerance_stack(self.folder, HEAD, self.run_id, self.attempt, 0)
        index = self.fixture()
        index["cases"].pop()
        with self.assertRaisesRegex(RuntimeError, "wrong case inventory"):
            self.check(index)

    def test_rejects_stale_head_run_or_attempt_and_dirty_source(self):
        for key, value in (("runner_commit", "b" * 40), ("runner_worktree_dirty", True),
                           ("run_id", "12344"), ("attempt", "1")):
            with self.subTest(key=key):
                index = self.fixture()
                index[key] = value
                with self.assertRaisesRegex(RuntimeError, "provenance"):
                    self.check(index)

    def test_rejects_failed_process_or_case(self):
        index = self.fixture()
        with self.assertRaisesRegex(RuntimeError, "browser run failed"):
            self.check(index, 1)
        index["outcome"] = "failed"
        with self.assertRaisesRegex(RuntimeError, "browser run failed"):
            self.check(index)
        index["outcome"] = "passed"
        index["cases"][0]["outcome"] = "failed"
        with self.assertRaisesRegex(RuntimeError, "touch-320: not completed"):
            self.check(index)

    def test_rejects_wrong_workflow_even_with_current_provenance(self):
        index = self.fixture()
        index["workflow"] = "bolted-joint-studio"
        with self.assertRaisesRegex(RuntimeError, "wrong workflow"):
            self.check(index)
        index["workflow"] = "linear-tolerance-stack"
        index["cases"][0]["urls"][1] = self.origin + "/workflows/bolted-joint.html"
        with self.assertRaisesRegex(RuntimeError, "wrong workflow routes"):
            self.check(index)

    def test_rejects_missing_mobile_and_print_files(self):
        for path in ("touch-390/chain.png", "captured-a4/report.pdf", "after-edit-letter/page-1.png"):
            with self.subTest(path=path):
                index = self.fixture()
                (self.folder / path).unlink()
                with self.assertRaisesRegex(RuntimeError, "missing or unexpected files"):
                    self.check(index)

    def test_rejects_wrong_paper_and_unverified_after_edit_print(self):
        index = self.fixture()
        letter = next(case for case in index["cases"] if case["case"] == "after-edit-letter")
        letter["page_sizes_pt"] = [[595, 842]]
        with self.assertRaisesRegex(RuntimeError, "incorrect PDF paper size"):
            self.check(index)
        letter["page_sizes_pt"] = [[612, 792]]
        letter["matches_capture"] = False
        with self.assertRaisesRegex(RuntimeError, "missing print comparison"):
            self.check(index)


if __name__ == "__main__":
    unittest.main()
