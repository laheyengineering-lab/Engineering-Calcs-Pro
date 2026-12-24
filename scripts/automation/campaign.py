"""Formula Foundry campaign policy. Inputs are data, including all GitHub text."""
import json
import re
from datetime import datetime

REPO = "laheyengineering-lab/Engineering-Calcs-Pro"
WEB = "https://github.com/" + REPO
SHA = r"[a-f0-9]{40}"
PREVIEW = r"https://engineering-calcs-[a-z0-9]{9}-lahey-engineering\.vercel\.app/?"
BOT = "github-actions[bot]"
OWNER = "laheyengineering-lab"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def roadmap(source):
    blocks = re.findall(r"^```json\n(.*?)\n```$", source, re.M | re.S)
    require(len(blocks) == 1, "Expected one roadmap JSON block")
    rows = json.loads(blocks[0])
    seen = set()
    require(isinstance(rows, list) and rows, "Empty roadmap")
    for row in rows:
        key = row["id"]
        require(re.fullmatch(r"FF-\d{3}", key) and key not in seen, "Invalid ID")
        require(isinstance(row["dependencies"], list) and set(row["dependencies"]) <= seen, "Dependencies must precede item")
        require(re.fullmatch(r"docs/roadmap/[a-z0-9-]+\.md", row["spec"]) and
                row["acceptance"] == row["spec"] + "#independent-acceptance", "Invalid specification")
        require(re.fullmatch("feature/" + key.lower() + r"-[a-z0-9-]+", row["branch"]), "Invalid branch")
        require(type(row["authorized"]) is bool and row["status"] in ("queued", "complete"), "Invalid state")
        require(re.fullmatch(r"[A-Za-z0-9 -]+", row["title"]) and row["model"] in ("Astra", "SOL")
                and row["effort"] in ("Medium", "High"), "Invalid assignment")
        seen.add(key)
    return rows


def eligible(rows, completed):
    return next((r for r in rows if r["authorized"] and r["status"] == "queued"
                 and r["id"] not in completed and set(r["dependencies"]) <= completed), None)


def contract(row, issue, baseline):
    return f"FF-IMPLEMENTATION {row['id']} #{issue} {baseline} {row['branch']} implemented {row['acceptance']}"


def assignment(row, baseline):
    return (f"FF-ASSIGNMENT {row['id']} {baseline}\n\n{row['model']} — {row['effort']}. "
            f"Start from {baseline} on `{row['branch']}`.\n\n"
            f"Specification and acceptance: {WEB}/blob/{baseline}/{row['acceptance']}\n\n"
            f"Implement the current approved development assignment in this Issue. Follow AGENTS.md. "
            f"Open a PR to main. Do not merge. Add the following exact line to its body, replacing ISSUE "
            f"with this Issue number after completing implementation and documentation. Change only this "
            f"roadmap item's status to complete in ROADMAP.md. Also include separate lines beginning "
            f"FF-LIMITATIONS and FF-DELIVERABLES, each followed by a space and a concise description of known gaps "
            f"and completed implementation, documentation and tests respectively.\n\n{contract(row, 'ISSUE', baseline)}")


def associated(pr, row, issue, baseline):
    return (pr["base"]["repo"]["full_name"] == REPO and pr["base"]["ref"] == "main"
            and (pr["head"].get("repo") or {}).get("full_name") == REPO
            and pr["head"]["ref"] == row["branch"] and re.fullmatch(SHA, pr["head"]["sha"])
            and contract(row, issue, baseline) in (pr["body"] or "").splitlines())


def ci_state(run, jobs):
    if not run or run["status"] != "completed":
        return "WAITING_FOR_CI"
    test = [j for j in jobs if j["name"] == "test"]
    return ("PASSED" if run["conclusion"] == "success" and len(test) == 1
            and test[0]["conclusion"] == "success" and test[0]["status"] == "completed" else "CI_FAILED")


def deployment(records, statuses, sha, environment):
    candidates = [d for d in records if d["sha"] == sha and d["creator"]["login"] == "vercel[bot]"
                  and d["environment"].lower() == environment]
    if not candidates:
        return None
    latest = max(candidates, key=lambda d: d["id"])
    updates = statuses(latest["id"])
    status = max(updates, key=lambda s: s["id"], default={})
    if status.get("state") in ("failure", "error", "inactive"):
        raise ValueError("Latest deployment failed or is inactive")
    if status.get("state") != "success":
        return None
    url = status.get("environment_url", "")
    require(status["creator"]["login"] == "vercel[bot]" and re.fullmatch(PREVIEW, url),
            "Unverified immutable deployment URL or publisher")
    return {"deployment": latest["id"], "url": url.rstrip("/")}


def record(marker, data):
    return marker + "\n```json\n" + json.dumps(data, indent=2) + "\n```"


def parse(body, marker):
    match = re.fullmatch(re.escape(marker) + r"\n```json\n(.+)\n```", body.strip(), re.S)
    try:
        value = json.loads(match[1]) if match else None
        return value if isinstance(value, dict) else {}
    except (ValueError, RecursionError):
        return {}


def qa_result(comment, evidence):
    if comment["user"]["login"] != OWNER:
        return None
    qa = parse(comment["body"], "FF-QA-RESULT")
    if type(qa.get("schema")) is not int or qa["schema"] != 1:
        return None
    if not all(type(qa.get(k)) is type(v) and qa[k] == v for k, v in evidence.items()):
        return None
    disposition = qa.get("disposition")
    if disposition not in ("ACCEPTED", "CORRECTIONS_REQUIRED", "DEFERRED", "BLOCKED"):
        return None
    if not all(isinstance(qa.get(k), str) and qa[k].strip() for k in
               ("date", "browser", "benchmarks", "coverage", "graphics", "limitations", "retest")):
        return None
    try:
        datetime.fromisoformat(qa["date"])
    except ValueError:
        return None
    findings = qa.get("findings")
    if not isinstance(findings, list) or not all(isinstance(f, dict) and
            f.get("priority") in ("blocking", "optional") and all(isinstance(f.get(k), str) and f[k].strip()
            for k in ("severity", "reproduction")) for f in findings):
        return None
    blocking = any(f["priority"] == "blocking" for f in findings)
    if disposition == "ACCEPTED" and blocking or disposition == "CORRECTIONS_REQUIRED" and not blocking:
        return None
    return qa
