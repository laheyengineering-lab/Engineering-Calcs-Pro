"""Trusted-main GitHub adapter. Invoke from the repository root."""
import base64
import hashlib
from functools import cache
import json
import os
from pathlib import Path
import re
import subprocess

from campaign import (BOT, OWNER, REPO, SHA, WEB, assignment, associated, ci_state,
                      deployment, eligible, parse, qa_result, record, require, roadmap)


class GitHubAPIError(RuntimeError):
    """The GitHub operation failed and reconciliation must stop."""


def api_error_detail(stdout, stderr):
    # gh writes the REST body to stdout and its HTTP status diagnostic to stderr.
    diagnostic = next((line.removeprefix("gh: ") for line in stderr.splitlines()
                       if line.startswith("gh: ")), "")
    if not diagnostic:
        diagnostic = next((line for line in stderr.splitlines()
                           if re.match(r'^(Get|Post|Patch) "https?://', line)), "")
    try:
        error = json.loads(stdout)
    except json.JSONDecodeError:
        error = {}
    if isinstance(error, dict) and isinstance(error.get("message"), str):
        parts = [error["message"]]
        errors = error.get("errors")
        if isinstance(errors, list):
            for entry in errors[:3]:
                if isinstance(entry, dict):
                    parts.extend(entry[key] for key in ("resource", "field", "code", "message")
                                 if isinstance(entry.get(key), str))
        if status := re.search(r"\b(HTTP [1-5]\d{2})\)?$", diagnostic):
            parts.insert(0, status[1])
        diagnostic = " | ".join(parts)

    # Redact credentials or signed URLs echoed in the selected diagnostic.
    tokens = (os.environ.get(name, "") for name in
              ("GH_TOKEN", "GITHUB_TOKEN", "GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN"))
    for token in sorted(filter(None, tokens), key=len, reverse=True):
        diagnostic = diagnostic.replace(token, "[redacted]")
    diagnostic = re.sub(r"\b(?:github_pat_|gh[pousr]_)[\w]+", "[redacted]", diagnostic)
    diagnostic = re.sub(r'(?i)\bhttps?://[^\s"<>]+', "[redacted URL]", diagnostic)
    diagnostic = re.sub(r"(?i)\b(?:bearer|basic|authorization:\s*token)\s+[A-Za-z0-9+/_.=-]+",
                        "[redacted]", diagnostic)
    diagnostic = "".join(char if char.isprintable() else " " for char in diagnostic)
    diagnostic = " ".join(diagnostic.split()).replace("##[", "# #[").replace("::", ": :")
    return diagnostic[:600] or "no GitHub error message"


class GitHub:
    def api(self, path, *, pages=False, method=None, **fields):
        endpoint = f"repos/{REPO}/{path}"
        operation = f"{method or 'GET'} /{endpoint.partition('?')[0]}"
        args = ["gh", "api", endpoint]
        if pages:
            args += ["--paginate", "--slurp"]
        if method:
            args += ["--method", method, "--input", "-"]
        response = subprocess.run(args, input=json.dumps(fields) if method else None,
                                  text=True, capture_output=True)
        if response.returncode:
            detail = api_error_detail(response.stdout, response.stderr)
            raise GitHubAPIError(f"GitHub API {operation} failed (gh exit {response.returncode}): {detail}")
        try:
            data = json.loads(response.stdout)
        except json.JSONDecodeError:
            raise GitHubAPIError(f"GitHub API {operation} returned invalid JSON") from None
        return [v for page in data for v in page] if pages else data

    @cache
    def file(self, path, sha):
        require(re.fullmatch(SHA, sha), "Invalid revision")
        data = self.api(f"contents/{path}?ref={sha}")
        return base64.b64decode(data["content"]).decode()


def trusted(obj):
    return obj["user"]["login"] == BOT and obj["created_at"] == obj["updated_at"]


def publish(api, number, comments, body):
    if not any(trusted(c) and c["body"] == body for c in comments):
        comments.append(api.api(f"issues/{number}/comments", method="POST", body=body))


def evidence(api, pr, row, baseline):
    sha = pr["head"]["sha"]
    path = f"actions/workflows/ci.yml/runs?event=pull_request&head_sha={sha}&branch={row['branch']}&per_page=100"
    runs = api.api(path)
    require(runs["total_count"] <= 100, "Too many CI runs to reconcile")
    candidates = [r for r in runs["workflow_runs"] if r["head_sha"] == sha and
                  r["head_repository"]["full_name"] == REPO and r["head_branch"] == row["branch"]
                  and r["created_at"] >= pr["created_at"]
                  and all(p["number"] == pr["number"] for p in r["pull_requests"])]
    pending = [r for r in candidates if r["status"] != "completed"]
    run = max(pending or candidates, key=lambda r: (r["updated_at"], r["id"]), default=None)
    jobs = []
    if run and run["status"] == "completed":
        response = api.api(f"actions/runs/{run['id']}/attempts/{run['run_attempt']}/jobs")
        require(response["total_count"] == len(response["jobs"]), "Incomplete job list")
        jobs = response["jobs"]
    state = ci_state(run, jobs)
    if state != "PASSED":
        return state, {"run": run["id"], "attempt": run["run_attempt"]} if run else {}
    preview = exact_deployment(api, sha, "preview")
    if not preview:
        return "WAITING_FOR_DEPLOYMENT", {}
    return "READY_FOR_QA", dict(item=row["id"], pr=pr["number"], head=sha, revision=baseline,
                                acceptance=row["acceptance"], ci=run["html_url"], attempt=run["run_attempt"],
                                requiredCheck="CI / test passed", **preview)


def exact_deployment(api, sha, environment):
    deployments = api.api(f"deployments?sha={sha}&per_page=100", pages=True)
    return deployment(deployments, lambda n: api.api(f"deployments/{n}/statuses?per_page=100", pages=True),
                      sha, environment)


def production_smoke(comment, marker, merged_at):
    lines = comment["body"].splitlines()
    return (comment["user"]["login"] == OWNER and lines[:1] == [marker]
            and any(line.strip() for line in lines[1:])
            and comment["created_at"] >= merged_at)


def production_smoke_reason(journal, marker, merged_at):
    candidates = [c for c in journal if c["user"]["login"] == OWNER
                  and c["body"].startswith("FF-PRODUCTION-SMOKE")]
    if not candidates:
        return "Production smoke evidence missing"
    latest = candidates[-1]
    if latest["created_at"] < merged_at:
        return "Production smoke evidence predates merge"
    if latest["body"].splitlines()[:1] != [marker]:
        return "Production smoke marker does not match the current item, merge or deployment"
    return "Production smoke observations missing; add actual test observations below the marker"


def reconcile_pr(api, row, issue, baseline, main, rows):
    number = issue["number"]
    journal = api.api(f"issues/{number}/comments?per_page=100", pages=True)
    owner = REPO.split("/")[0]
    candidates = api.api(f"pulls?base=main&head={owner}:{row['branch']}&state=all&per_page=100", pages=True)
    matches = [p for p in candidates if associated(p, row, number, baseline)]
    bound = {r["pr"] for c in journal if trusted(c) and (r := parse(c["body"], "FF-BOUND"))}
    if not matches:
        require(not bound, "Previously associated PR no longer matches the assignment")
        return "READY_FOR_IMPLEMENTATION"
    require(len(matches) == 1, "Ambiguous assignment PRs")
    pr = api.api(f"pulls/{matches[0]['number']}")
    require(associated(pr, row, number, baseline), "PR changed during reconciliation")
    sha, n = pr["head"]["sha"], pr["number"]
    require(not bound or bound == {n}, "Previously associated with a different PR")
    publish(api, number, journal, record("FF-BOUND", dict(pr=n)))
    disclosures = {}
    for field in ("LIMITATIONS", "DELIVERABLES"):
        lines = re.findall(r"^FF-" + field + r" ([^\r\n]{1,1000})$", pr["body"].replace("\r\n", "\n"), re.M)
        require(len(lines) == 1 and lines[0].strip(), "Missing or ambiguous PR declaration: " + field)
        disclosures[field] = lines[0]
    if pr["state"] == "closed" and not pr["merged"]:
        raise ValueError("Assigned PR closed without merge")
    comments = api.api(f"issues/{n}/comments?per_page=100", pages=True)
    files = api.api(f"pulls/{n}/files?per_page=100", pages=True)
    require(len(files) == pr["changed_files"], "Incomplete PR file list")
    protected = ("docs/roadmap/", ".github/workflows/", "scripts/automation/")
    require(all(not f.get(key, "").startswith(protected) for f in files for key in ("filename", "previous_filename")),
            "Feature PR changes roadmap specifications or orchestration")
    original = roadmap(api.file("ROADMAP.md", baseline))
    expected = [dict(r, status="complete") if r["id"] == row["id"] else r for r in original]
    require(roadmap(api.file("ROADMAP.md", sha)) == expected, "PR must propose only the assigned completion")
    expected_source = api.file("ROADMAP.md", baseline)
    require(api.file("ROADMAP.md", sha) == expected_source.replace(json.dumps(original, indent=2),
            json.dumps(expected, indent=2)), "Unexpected roadmap text change")
    require(api.file(row["spec"], sha) == api.file(row["spec"], baseline)
            and api.file(row["spec"], main) == api.file(row["spec"], baseline), "Specification changed")
    require(api.file(".github/workflows/ci.yml", sha) == api.file(".github/workflows/ci.yml", main),
            "Engineering CI definition changed")
    require(api.api(f"compare/{baseline}...{sha}")["status"] in ("ahead", "identical"), "Wrong assignment baseline")
    state, bundle = evidence(api, pr, row, baseline)
    observation = record("FF-OBSERVATION", dict(pr=n, head=sha, gate=state, evidence=bundle))
    publish(api, number, journal, observation)
    def assert_current():
        fresh = api.api(f"pulls/{n}")
        require(fresh["head"]["sha"] == sha and associated(fresh, row, number, baseline)
                and fresh["state"] == pr["state"] and fresh["body"] == pr["body"], "PR moved; reconcile again")

    assert_current()
    if state != "READY_FOR_QA":
        if state == "CI_FAILED":
            publish(api, n, comments, record("FF-CI-BLOCKER", dict(head=sha, **bundle)))
        require(not pr["merged"], "Merged without current CI/preview evidence")
        return state
    bundle["declarationRevision"] = hashlib.sha256(json.dumps(disclosures, sort_keys=True).encode()).hexdigest()
    ready = record("FF-QA-READY", dict(**bundle, limitations=disclosures["LIMITATIONS"], deliverables=disclosures["DELIVERABLES"],
                                      actions="Perform the linked graphical and numerical acceptance assignment."))
    if not pr["merged"]:
        publish(api, n, comments, ready)
    # A result predating readiness cannot certify this operation.
    start = next((c for c in comments if trusted(c) and c["body"] == ready), None)
    results = [(c, qa_result(c, bundle)) for c in comments if start and c["id"] > start["id"]]
    valid = [(c, q) for c, q in results if q]
    if not valid:
        require(not pr["merged"], "Merged without matching independent acceptance")
        return "QA_PENDING"
    comment, qa = valid[-1]
    history = {r["head"] for c in comments if trusted(c) and
               (r := parse(c["body"], "FF-CORRECTION")).get("item") == row["id"]}
    if qa["disposition"] == "CORRECTIONS_REQUIRED" and not pr["merged"]:
        round_no = len(history | {sha})
        decision = f"FF-AUTHORIZE-CORRECTION {n} {sha} {round_no}"
        if round_no > 2 and not any(c["user"]["login"] == OWNER and c["body"] == decision for c in comments):
            publish(api, n, comments, "FF-OWNER-ASSESSMENT\nReview the outstanding findings. To authorize another round post:\n" + decision)
            return "BLOCKED"
        if sha not in history:
            publish(api, n, comments, record("FF-CORRECTION", dict(item=row["id"], head=sha, round=round_no,
                    evidence=comment["html_url"], assignment="Use SOL — Medium for localized fixes. Retrieve the linked findings, "
                    "resolve blocking reproductions, add regression coverage and push to this branch. Do not merge.")))
        return "CORRECTIONS_REQUIRED"
    if qa["disposition"] != "ACCEPTED":
        require(not pr["merged"], "Merged with outstanding QA blockers")
        return qa["disposition"]
    summary = record("FF-OWNER-REVIEW", dict(**bundle, pullRequest=pr["html_url"], qa=comment["html_url"],
                     benchmarks=qa["benchmarks"], limitations=qa["limitations"], corrections=sorted(history),
                     squashTitle=row["title"], nextItem=next((r["id"] for r in rows if row["id"] in r["dependencies"]), None)))
    if not pr["merged"]:
        assert_current()
        current_state, live = evidence(api, pr, row, baseline)
        require(current_state == "READY_FOR_QA" and all(bundle[k] == v for k, v in live.items()),
                "CI or deployment changed during release review")
        publish(api, n, comments, summary)
        return "AWAITING_OWNER_REVIEW"
    require(comment["updated_at"] <= pr["merged_at"] and any(trusted(c) and c["body"] == summary
            and c["created_at"] <= pr["merged_at"] for c in comments), "No matching pre-merge release review")
    merge = pr["merge_commit_sha"]
    require(pr["merged_by"]["login"] == OWNER and rows == expected and
            roadmap(api.file("ROADMAP.md", merge)) == expected, "Merge or completion mismatch")
    require(api.api(f"compare/{merge}...{main}")["status"] in ("identical", "ahead"), "Merge absent from main")
    prod = exact_deployment(api, merge, "production")
    require(prod, "Production deployment pending")
    smoke = f"FF-PRODUCTION-SMOKE PASS {row['id']} {merge} {prod['deployment']}"
    # Publish a durable PR wake only after the exact production operation is ready.
    # The Work subscription supports PR comments, not assignment Issue events.
    if not any(production_smoke(c, smoke, pr["merged_at"]) for c in journal):
        ready = record("FF-PRODUCTION-READY", dict(item=row["id"], issue=number, pr=n,
                       revision=baseline, acceptance=row["acceptance"], head=sha,
                       merge=merge, **prod, marker=smoke))
        publish(api, n, comments, ready)
        reason = production_smoke_reason(journal, smoke, pr["merged_at"])
        raise ValueError(f"{reason}. Run the production acceptance example at {prod['url']}, "
                         "then post observations on the Issue under " + smoke)
    publish(api, number, journal, record("FF-COMPLETE", dict(item=row["id"], pr=n, head=sha, merge=merge, **prod)))
    api.api(f"issues/{number}", method="PATCH", state="closed")
    return "COMPLETE"


# Owner-approved historical exception. An arbitrary closed PR never advances the queue.
RETIRED_BASE = "1700093af4a26f151ae2961649028af0c845102b"
RETIRED_HEAD = "c0bb0cfb6a2bb662bb611f1f1c106fbc62309488"


def retire_linear_studio(api, issue, baseline, main):
    require(issue["number"] == 68 and baseline == RETIRED_BASE, "Unexpected FF-005 assignment")
    original = next(r for r in roadmap(api.file("ROADMAP.md", baseline)) if r["id"] == "FF-005")
    require(issue["title"] == "FF-005 — " + original["title"] and
            issue["body"] == assignment(original, baseline), "Changed FF-005 assignment")
    comments = api.api("issues/68/comments?per_page=100", pages=True)
    receipt = record("FF-SUPERSEDED", dict(item="FF-005", pr=69, head=RETIRED_HEAD,
                                          replacements=["FF-007", "FF-008"]))
    require([parse(c["body"], "FF-BOUND") for c in comments if trusted(c)
             and c["body"].startswith("FF-BOUND")] == [{"pr": 69}], "Invalid FF-005 binding")
    require(not any(trusted(c) and c["body"].startswith("FF-COMPLETE") for c in comments),
            "Conflicting FF-005 release")
    pr = api.api("pulls/69")
    require(pr["number"] == 69 and pr["state"] == "closed" and pr["merged"] is False
            and pr["head"]["sha"] == RETIRED_HEAD and associated(pr, original, 68, baseline),
            "FF-005 must remain closed unmerged at the reviewed revision")
    if issue["state"] == "closed":
        require(any(trusted(c) and c["body"] == receipt for c in comments),
                "Missing FF-005 supersession receipt")
        return
    require(api.api("git/ref/heads/main")["object"]["sha"] == main, "Stale retirement")
    publish(api, 68, comments, receipt)
    api.api("issues/68", method="PATCH", state="closed", state_reason="not_planned")


def coordinate(api, start=False):
    if os.environ.get("FF_ENABLED") != "true":
        return "DISABLED"
    require(os.environ["GITHUB_REPOSITORY"] == REPO, "Wrong repository")
    main = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    require(main == api.api("git/ref/heads/main")["object"]["sha"], "Trusted checkout no longer current")
    probe = os.environ.get("FF_PROBE")
    if probe:
        require(os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch" and os.environ.get("GITHUB_ACTOR") == OWNER
                and re.fullmatch(r"[1-9][0-9]{0,8}", probe), "Invalid wake test")
        pr = api.api(f"pulls/{probe}")
        require(pr["merged"] and pr["base"]["repo"]["full_name"] == REPO and pr["base"]["ref"] == "main"
                and pr["head"]["repo"]["full_name"] == REPO and pr["head"]["ref"] == "infrastructure/development-automation"
                and pr["title"] == "Add human-supervised development automation infrastructure", "Invalid probe PR")
        comments = api.api(f"issues/{probe}/comments?per_page=100", pages=True)
        publish(api, int(probe), comments, "FF-QA-READY\nFF-WAKE-TEST " + pr["merge_commit_sha"])
        return "WAKE_TEST_PUBLISHED"
    rows = roadmap(Path("ROADMAP.md").read_text())
    require(all(r["id"] != "FF-005" for r in rows), "Reserved FF-005 ID")
    retired = None
    completed, existing = set(), []
    for issue in api.api("issues?state=all&creator=github-actions%5Bbot%5D&per_page=100", pages=True):
        if issue.get("pull_request") or issue["user"]["login"] != BOT:
            continue
        first = (issue["body"] or "").splitlines()[:1]
        if not first or not first[0].startswith("FF-ASSIGNMENT "):
            require(not re.match(r"FF-\d{3} — ", issue["title"]), "Assignment body missing")
            continue
        marker = re.fullmatch(r"FF-ASSIGNMENT (FF-\d{3}) (" + SHA + ")", first[0])
        require(marker, "Damaged assignment marker")
        key, baseline = marker.groups()
        if key == "FF-005":
            require(retired is None, "Duplicate FF-005")
            retired = (issue, baseline)
            continue
        row = next((r for r in rows if r["id"] == key), None)
        require(row and issue["title"] == key + " — " + row["title"] and row["authorized"] and issue["body"] == assignment(row, baseline), "Assignment changed")
        if issue["state"] == "closed":
            records = api.api(f"issues/{issue['number']}/comments?per_page=100", pages=True)
            require(any(trusted(c) and parse(c["body"], "FF-COMPLETE").get("item") == key for c in records)
                    and row["status"] == "complete" and key not in completed, "Unexpected assignment closure")
            completed.add(key)
        else:
            existing.append((row, issue, baseline))
    require(len(existing) <= 1, "Multiple active assignments")
    if retired:
        require("FF-004" in completed and (retired[0]["state"] == "closed" or not existing),
                "Unexpected active assignment during supersession")
        retire_linear_studio(api, *retired, main)
    if existing:
        row, issue, baseline = existing[0]
        approved_rows = roadmap(api.file("ROADMAP.md", baseline))
        require(api.api(f"compare/{baseline}...{main}")["status"] in ("identical", "ahead")
                and dict(row, status="queued") in approved_rows, "Assignment revision absent from approved main history")
        require(row["id"] not in completed and set(row["dependencies"]) <= completed, "Active assignment conflict")
        try:
            state = reconcile_pr(api, row, issue, baseline, main, rows)
        except ValueError as err:
            state = "BLOCKED: " + str(err)
        journal = api.api(f"issues/{issue['number']}/comments?per_page=100", pages=True)
        previous = [c for c in journal if trusted(c) and c["body"].startswith("FF-STATE ")]
        if not previous or previous[-1]["body"] != "FF-STATE " + state:
            api.api(f"issues/{issue['number']}/comments", method="POST", body="FF-STATE " + state)
        if state != "COMPLETE":
            return state
        completed.add(row["id"])
    if not completed and not start:
        return "AWAITING_MANUAL_START"
    require(all((r["status"] == "complete") == (r["id"] in completed) for r in rows), "Roadmap disagrees with journal")
    row = eligible(rows, completed)
    if not row:
        return "COMPLETE" if len(completed) == len(rows) else "AWAITING_AUTHORIZATION"
    api.api("issues", method="POST", title=row["id"] + " — " + row["title"], body=assignment(row, main))
    return "READY_FOR_IMPLEMENTATION"


if __name__ == "__main__":
    try:
        state = coordinate(GitHub(), start=os.environ.get("FF_START") == "true" and
                           os.environ.get("GITHUB_ACTOR") == OWNER and os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch")
        print(state)
        if summary_path := os.environ.get("GITHUB_STEP_SUMMARY"):
            with open(summary_path, "a", encoding="utf-8") as summary:
                summary.write("## Formula Foundry campaign state\n\n" + state.replace("\n", " ") + "\n")
    except GitHubAPIError as err:
        raise SystemExit(str(err)) from None
