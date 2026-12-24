"""Offline GitHub fixture driving the production coordinator, including its writes."""
import json
import os
from pathlib import Path
import re
from subprocess import CompletedProcess
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts/automation"))
from campaign import (BOT, OWNER, REPO, WEB, assignment, associated, contract, deployment, eligible,
                      parse, qa_result, record, roadmap)
from coordinate import GitHub, GitHubAPIError, coordinate, publish

ROADMAP_SOURCE = (ROOT / "ROADMAP.md").read_text()
# The mocked repository starts before the first assignment, with an empty journal.
roadmap(ROADMAP_SOURCE)
SOURCE = ROADMAP_SOURCE.replace('"status": "complete"', '"status": "queued"')
ROWS = roadmap(SOURCE)
BASE, HEAD, MERGE = "a"*40, "b"*40, "c"*40
DATE = "2026-12-16T12:00:00Z"
URL = "https://engineering-calcs-123abc456-lahey-engineering.vercel.app"


class GitHubFixture:
    def __init__(self):
        self.issues = []
        self.comments = {}
        self.prs = []
        self.seq = 100
        self.main = BASE
        self.status = "completed"
        self.conclusion = "success"
        self.attempt = 1
        self.preview = True
        self.prod = False
        self.sources = {BASE: SOURCE}
        self.interrupt = False

    def file(self, path, sha):
        return self.sources[sha] if path == "ROADMAP.md" else path

    def comment(self, number, body, login):
        self.seq += 1
        c = dict(id=self.seq, body=body, user={"login": login}, created_at=DATE, updated_at=DATE,
                 html_url=f"{WEB}/pull/{number}#issuecomment-{self.seq}")
        self.comments.setdefault(number, []).append(c)
        return c.copy()

    def api(self, path, *, pages=False, method=None, **fields):
        if path == "git/ref/heads/main":
            return {"object": {"sha": self.main}}
        if path.startswith("compare/"):
            return {"status": "ahead"}
        if path.startswith("issues?"):
            return list(self.issues)
        if path == "issues":
            n = len(self.issues)+1
            self.issues.append(dict(number=n, state="open", user={"login": BOT}, **fields))
            if self.interrupt:
                raise ConnectionError("response lost")
            return self.issues[-1]
        if m := re.match(r"issues/(\d+)/comments", path):
            n = int(m[1])
            return self.comment(n, fields["body"], BOT) if method else list(self.comments.get(n, []))
        if m := re.fullmatch(r"issues/(\d+)", path):
            self.issues[int(m[1])-1].update(fields)
            return {}
        if path.startswith("pulls?"):
            return list(self.prs)
        if path.startswith("pulls/") and "/files?" in path:
            return [dict(filename="ROADMAP.md")]
        if path.startswith("pulls/"):
            return self.prs[-1]
        pr = self.prs[-1]
        if path.startswith("actions/workflows"):
            runs = [dict(id=27, head_sha=pr["head"]["sha"], head_repository={"full_name": REPO},
                         head_branch=pr["head"]["ref"], created_at=DATE, updated_at=DATE, pull_requests=[],
                         status=self.status, conclusion=self.conclusion, run_attempt=self.attempt,
                         html_url=WEB+"/actions/runs/27")]
            return dict(total_count=1, workflow_runs=runs)
        if path.startswith("actions/runs"):
            return dict(total_count=1, jobs=[dict(name="test", status=self.status, conclusion=self.conclusion)])
        if path.startswith("deployments?"):
            sha = path.split("sha=")[1][:40]
            prod = sha == pr.get("merge_commit_sha")
            return [dict(id=2 if prod else 1, sha=sha, creator={"login":"vercel[bot]"},
                         environment="Production" if prod else "Preview")] if (self.prod if prod else self.preview) else []
        if path.startswith("deployments/"):
            return [dict(id=11, state="success", creator={"login":"vercel[bot]"}, environment_url=URL)]
        raise AssertionError(path)

    def tick(self, start=False):
        with patch.dict(os.environ, FF_ENABLED="true", FF_PROBE="", GITHUB_REPOSITORY=REPO), \
             patch("coordinate.subprocess.check_output", return_value=self.main), \
             patch("coordinate.Path.read_text", return_value=self.sources[self.main]):
            return coordinate(self, start)

    def open_pr(self):
        issue = self.issues[-1]
        row = ROWS[issue["number"]-1]
        n = 20+issue["number"]
        src = self.sources[self.main]
        self.sources[HEAD] = src.replace('"status": "queued"', '"status": "complete"', 1)
        self.prs.append(dict(number=n, changed_files=1, head=dict(repo={"full_name":REPO}, ref=row["branch"], sha=HEAD),
                             base=dict(repo={"full_name":REPO}, ref="main"), state="open", merged=False,
                             created_at=DATE, html_url=f"{WEB}/pull/{n}", body=contract(row, issue["number"], self.main) + "\nFF-LIMITATIONS Fixture only\nFF-DELIVERABLES Fixture docs and tests"))

    def qa(self, disposition="ACCEPTED"):
        n = self.prs[-1]["number"]
        ready = next(parse(c["body"], "FF-QA-READY") for c in reversed(self.comments[n])
                     if c["body"].startswith("FF-QA-READY"))
        del ready["actions"], ready["limitations"], ready["deliverables"]
        data = dict(**ready, schema=1, disposition=disposition, date=DATE, browser="Fixture Chromium",
                    benchmarks="Fixture: compression 6000 N observed; expected 6000 N.", coverage="Fixture journey",
                    graphics="Fixture desktop and phone", limitations="Offline simulation", retest="On revision change",
                    findings=[] if disposition=="ACCEPTED" else [dict(priority="blocking", severity="major", reproduction="Fixture steps")])
        self.comment(n, record("FF-QA-RESULT", data), OWNER)
        return data

    def merge(self):
        pr = self.prs[-1]
        self.main = ("%040x" % pr["number"])
        self.sources[self.main] = self.sources[pr["head"]["sha"]]
        pr.update(state="closed", merged=True, merge_commit_sha=self.main, merged_at=DATE, merged_by={"login": OWNER})

    def smoke(self):
        self.prod = True
        issue = self.issues[-1]["number"]
        self.comment(issue, f"FF-PRODUCTION-SMOKE PASS {ROWS[issue-1]['id']} {self.main} 2\nFixture observations", OWNER)


class GitHubAdapterTests(unittest.TestCase):
    def test_comment_post_sends_json_and_deduplicates_success(self):
        body = 'FF-QA-READY\nFF-WAKE-TEST "quoted" — $(id)'
        comment = dict(body=body, user={"login": BOT}, created_at=DATE, updated_at=DATE)
        comments = []
        response = CompletedProcess([], 0, stdout=json.dumps(comment), stderr="")
        with patch("coordinate.subprocess.run", return_value=response) as run:
            publish(GitHub(), 54, comments, body)
            publish(GitHub(), 54, comments, body)
        self.assertEqual(comments, [comment])
        run.assert_called_once_with(
            ["gh", "api", f"repos/{REPO}/issues/54/comments", "--method", "POST", "--input", "-"],
            input=json.dumps({"body": body}), text=True, capture_output=True)

    def test_issue_patch_returns_json(self):
        issue = {"number": 55, "state": "closed"}
        response = CompletedProcess([], 0, stdout=json.dumps(issue), stderr="")
        with patch("coordinate.subprocess.run", return_value=response) as run:
            self.assertEqual(GitHub().api("issues/55", method="PATCH", state="closed"), issue)
        run.assert_called_once_with(
            ["gh", "api", f"repos/{REPO}/issues/55", "--method", "PATCH", "--input", "-"],
            input=json.dumps({"state": "closed"}), text=True, capture_output=True)

    def test_denied_post_reports_operation_and_redacted_response(self):
        token = "fixture-secret"
        other_token = "ghs_fixtureOnly"
        signed_url = "https://example.com/?signature=private"
        error = {"message": f"Resource not accessible by integration {token} {other_token} {signed_url}"
                            "\n::error::unexpected\x1b",
                 "errors": [{"resource": "IssueComment", "field": "body", "code": "invalid",
                             "value": "must not log this value"}]}
        response = CompletedProcess([], 1, stdout=json.dumps(error),
                                    stderr="gh: Resource not accessible by integration (HTTP 403)\n"
                                           "Authorization: Bearer ignored-header")
        comments = []
        with patch.dict(os.environ, GH_TOKEN=token), \
             patch("coordinate.subprocess.run", return_value=response) as run, \
             self.assertRaises(GitHubAPIError) as raised:
            publish(GitHub(), 54, comments, "must not log this request")
        run.assert_called_once()
        self.assertEqual(comments, [])
        message = str(raised.exception)
        self.assertIn(f"POST /repos/{REPO}/issues/54/comments failed (gh exit 1)", message)
        self.assertIn("Resource not accessible by integration [redacted] [redacted] [redacted URL]", message)
        self.assertIn("IssueComment | body | invalid", message)
        self.assertIn("HTTP 403", message)
        for forbidden in (token, other_token, signed_url, "must not log", "ignored-header", "\n", "::", "\x1b"):
            self.assertNotIn(forbidden, message)

    def test_failed_write_falls_back_to_gh_diagnostic(self):
        cases = [
            ("gh: HTTP 502\n", r"HTTP 502$"),
            ('Patch "https://api.github.com/repos/example/private?token=fixture": EOF',
             r'Patch "\[redacted URL\]": EOF$'),
        ]
        for stderr, expected in cases:
            response = CompletedProcess([], 1, stdout="<html>opaque proxy response</html>", stderr=stderr)
            with self.subTest(expected=expected), patch("coordinate.subprocess.run", return_value=response), \
                 self.assertRaisesRegex(GitHubAPIError, r"PATCH .* failed \(gh exit 1\): " + expected):
                GitHub().api("issues/55", method="PATCH", state="closed")


class CampaignTests(unittest.TestCase):
    def setUp(self):
        self.api = GitHubFixture()

    def start(self):
        self.assertEqual(self.api.tick(True), "READY_FOR_IMPLEMENTATION")
        self.api.open_pr()

    def test_schema(self):
        self.assertEqual([row["id"] for row in ROWS],
                         ["FF-001", "FF-002", "FF-003", "FF-004", "FF-010", "FF-011", "FF-012",
                          "FF-007", "FF-008", "FF-006", "FF-009"])
        for previous, row in zip(ROWS[2:], ROWS[3:]):
            self.assertEqual(row["dependencies"], [previous["id"]])
            self.assertIn("\n## Independent acceptance\n", (ROOT / row["spec"]).read_text())
        for old, new in [("FF-001", "$(id)"), ('"queued"', '"invalid"'), ('"authorized": true','"authorized": 1'),
                         ('"dependencies": []','"dependencies": ["FF-002"]'), ("docs/roadmap/", "../")]:
            with self.subTest(new=new), self.assertRaises(ValueError):
                roadmap(SOURCE.replace(old,new))

    def test_dependencies_authorization(self):
        self.assertIsNone(eligible([dict(ROWS[0], authorized=False), ROWS[1]], set()))
        self.assertEqual(eligible(ROWS, {"FF-001"})["id"], "FF-002")

    def test_disabled(self):
        with patch.dict(os.environ, FF_ENABLED="false"):
            self.assertEqual(coordinate(None, True), "DISABLED")

    def test_assignment_recovery(self):
        self.assertEqual(self.api.tick(), "AWAITING_MANUAL_START")
        self.api.interrupt = True
        with self.assertRaises(ConnectionError):
            self.api.tick(True)
        self.api.tick(True)
        self.assertEqual(len(self.api.issues), 1)
        self.api.issues[0]["body"] += "$(touch /tmp/ff-injection)"
        with self.assertRaises(ValueError):
            self.api.tick()

    def test_association(self):
        self.start()
        pr = self.api.prs[0]
        for field in ("body", "head", "base"):
            bad = dict(pr)
            bad[field] = "$(id)" if field == "body" else dict(pr[field], repo={"full_name":"outside/fork"})
            self.assertFalse(associated(bad, ROWS[0], 1, BASE))
        pr.update(body="FF-001", state="closed", merged=True)
        self.assertEqual(self.api.tick(), "READY_FOR_IMPLEMENTATION")
        self.assertEqual(len(self.api.issues),1)

    def test_ci_and_preview(self):
        self.start()
        self.api.status = "queued"
        self.assertEqual(self.api.tick(), "WAITING_FOR_CI")
        self.api.status, self.api.conclusion = "completed", "failure"
        self.assertEqual(self.api.tick(), "CI_FAILED")
        self.api.conclusion, self.api.preview = "success", False
        self.assertEqual(self.api.tick(), "WAITING_FOR_DEPLOYMENT")
        self.api.preview = True
        self.assertEqual(self.api.tick(), "QA_PENDING")
        size = self.api.seq
        self.api.tick()
        self.assertEqual(self.api.seq, size)
        self.api.qa()
        self.assertEqual(self.api.tick(), "AWAITING_OWNER_REVIEW")
        self.api.status, self.api.attempt = "in_progress", 2
        self.assertEqual(self.api.tick(), "WAITING_FOR_CI")
        self.api.status = "completed"
        self.assertEqual(self.api.tick(), "QA_PENDING")

    def test_deployment_identity(self):
        d = dict(id=1,sha=HEAD,creator={"login":"vercel[bot]"},environment="Preview")
        for url in ("https://evil.com", URL+"@evil.com", URL+"/other", URL.replace("123abc456","git-main")):
            with self.subTest(url=url), self.assertRaises(ValueError):
                deployment([d], lambda _: [dict(id=1,state="success",creator=d["creator"],environment_url=url)], HEAD,"preview")
        self.assertIsNone(deployment([d], lambda _: [], BASE, "preview"))
        self.assertIsNone(deployment([d,dict(d,id=2)], lambda n: [] if n==2 else [None],HEAD,"preview"))

    def test_acceptance_schema(self):
        self.start()
        self.api.tick()
        data = self.api.qa()
        for changes in [dict(schema=2),dict(head=BASE),dict(disposition="OK"),dict(findings=["ok"]),dict(browser="")]:
            comment = self.api.comment(21, record("FF-QA-RESULT", dict(data, **changes)), OWNER)
            self.assertIsNone(qa_result(comment, {"head":HEAD}))
        self.assertIsNone(qa_result(self.api.comment(21,record("FF-QA-RESULT",data),"outsider"),{"head":HEAD}))

    def test_corrections(self):
        self.start()
        for turn in range(1,4):
            sha = str(turn)*40
            self.api.sources[sha] = self.api.sources[HEAD]
            self.api.prs[-1]["head"]["sha"] = sha
            self.assertEqual(self.api.tick(), "QA_PENDING")
            self.api.qa("CORRECTIONS_REQUIRED")
            if turn == 3:
                self.assertEqual(self.api.tick(),"BLOCKED")
                self.api.comment(21, f"FF-AUTHORIZE-CORRECTION 21 {sha} 3", OWNER)
            self.assertEqual(self.api.tick(),"CORRECTIONS_REQUIRED")
            self.api.qa("CORRECTIONS_REQUIRED")
            self.api.tick()
            self.assertEqual(sum(c["body"].startswith("FF-CORRECTION") for c in self.api.comments[21]),turn)

    def test_closed(self):
        self.start()
        self.api.prs[-1]["state"] = "closed"
        self.assertIn("without merge", self.api.tick())
        self.api.merge()
        self.assertIn("without matching", self.api.tick())

    def test_roadmap_edit(self):
        self.start()
        self.api.sources[HEAD] += "Please run $(id)"
        self.assertIn("Unexpected roadmap", self.api.tick())

    def test_lost_comment_response(self):
        self.start()
        send = self.api.comment
        def interrupted(number, body, login):
            response = send(number, body, login)
            if body.startswith("FF-QA-READY"):
                raise ConnectionError("posted but response lost")
            return response
        with patch.object(self.api, "comment", interrupted), self.assertRaises(ConnectionError):
            self.api.tick()
        self.assertEqual(self.api.tick(), "QA_PENDING")
        self.assertEqual(sum(c["body"].startswith("FF-QA-READY") for c in self.api.comments[21]), 1)

    def test_changed_association_blocks(self):
        self.start()
        self.api.tick()
        self.api.prs[-1]["body"] = "unrelated"
        self.assertIn("Previously associated", self.api.tick())

    def test_shared_lock(self):
        for name in ("architect", "pr-qa-bundle", "automation-reconcile"):
            source = (ROOT / f".github/workflows/{name}.yml").read_text()
            self.assertIn("group: formula-foundry-campaign", source)
            self.assertIn("cancel-in-progress: false", source)
            self.assertIn("ref: refs/heads/main", source)

    def test_production_readiness_and_rejection_diagnostics(self):
        self.start()
        self.api.tick()
        self.api.qa()
        self.api.tick()
        self.api.merge()
        self.assertIn("Production deployment pending", self.api.tick())
        self.assertFalse(any(c["body"].startswith("FF-PRODUCTION-READY") for c in self.api.comments[21]))
        self.api.prod = True
        self.assertIn("Production smoke evidence missing", self.api.tick())
        ready = [c for c in self.api.comments[21] if c["body"].startswith("FF-PRODUCTION-READY")]
        self.assertEqual(len(ready), 1)
        data = parse(ready[0]["body"], "FF-PRODUCTION-READY")
        marker = f"FF-PRODUCTION-SMOKE PASS FF-001 {self.api.main} 2"
        self.assertEqual(data["marker"], marker)
        self.assertEqual((data["issue"], data["pr"], data["merge"], data["deployment"], data["url"]),
                         (1, 21, self.api.main, 2, URL))
        for body, reason in [(marker, "observations missing"), (marker + "\n  \n", "observations missing"),
                             (marker[:-1] + "9\nObserved fixture", "does not match")]:
            self.api.comment(1, body, OWNER)
            self.assertIn(reason, self.api.tick())
            self.assertEqual(self.api.issues[0]["state"], "open")
        self.api.comment(1, marker + "\nObserved fixture", "outside")
        self.assertIn("does not match", self.api.tick())
        self.assertEqual(sum(c["body"].startswith("FF-PRODUCTION-READY") for c in self.api.comments[21]), 1)
        self.api.smoke()
        self.assertEqual(self.api.tick(), "READY_FOR_IMPLEMENTATION")
        self.assertEqual(self.api.issues[0]["state"], "closed")
        self.assertEqual(len(self.api.issues), 2)

    def test_supersession_requires_archived_unmerged_pr(self):
        from coordinate import RETIRED_BASE, RETIRED_HEAD, retire_linear_studio
        original = dict(ROWS[4], id="FF-005", title="Linear Tolerance Stack Studio",
                        branch="feature/ff-005-linear-tolerance-stack",
                        spec="docs/roadmap/linear-tolerance-stack.md",
                        acceptance="docs/roadmap/linear-tolerance-stack.md#independent-acceptance")
        old_rows = ROWS[:4] + [original]
        self.api.sources[RETIRED_BASE] = "TEXT\n```json\n" + json.dumps(old_rows) + "\n```\n"
        issue = dict(number=68, title="FF-005 — " + original["title"],
                     body=assignment(original, RETIRED_BASE), state="open")
        self.api.issues = [{}] * 67 + [issue]
        self.api.comment(68, record("FF-BOUND", {"pr": 69}), BOT)
        self.api.prs = [dict(number=69, state="closed", merged=True,
                             head=dict(repo={"full_name": REPO}, ref=original["branch"], sha=RETIRED_HEAD),
                             base=dict(repo={"full_name": REPO}, ref="main"),
                             body=contract(original, 68, RETIRED_BASE))]
        with self.assertRaisesRegex(ValueError, "closed unmerged"):
            retire_linear_studio(self.api, issue, RETIRED_BASE, self.api.main)
        self.api.prs[0]["merged"] = False
        retire_linear_studio(self.api, issue, RETIRED_BASE, self.api.main)
        retire_linear_studio(self.api, issue, RETIRED_BASE, self.api.main)
        self.assertEqual(issue["state"], "closed")
        self.assertEqual(len(self.api.comments[68]), 2)
        self.assertTrue(self.api.comments[68][-1]["body"].startswith("FF-SUPERSEDED"))
        self.assertEqual(eligible(ROWS, {"FF-001", "FF-002", "FF-003", "FF-004"})["id"], "FF-010")

    def test_entire_campaign(self):
        self.api.tick(True)
        for i in range(len(ROWS)):
            self.api.open_pr()
            self.assertEqual(self.api.tick(), "QA_PENDING")
            self.api.qa()
            self.assertEqual(self.api.tick(), "AWAITING_OWNER_REVIEW")
            self.api.merge()
            self.api.prod = False
            self.assertIn("Production deployment pending", self.api.tick())
            self.api.smoke()
            self.assertEqual(self.api.tick(), "READY_FOR_IMPLEMENTATION" if i + 1 < len(ROWS) else "COMPLETE")
        self.assertEqual(self.api.tick(), "COMPLETE")


if __name__ == "__main__":
    if "--dry-run" in sys.argv:
        api = GitHubFixture()
        for step in (lambda: api.tick(True), api.open_pr, api.tick, api.qa, api.tick, api.merge,
                     api.tick, api.smoke, api.tick):
            outcome = step()
            if isinstance(outcome,str):
                print(outcome)
        print(api.issues[0]["body"])
        for c in api.comments[21]:
            print(c["body"])
        print("Next assignment:", api.issues[1]["title"])
    else:
        unittest.main()
