# Formula Foundry development automation

Sean controls activation and squash merges. GitHub maintains the queue and evidence; Doug dispatches implementation when available, and the QA Coordinator performs independent preview QA and production smoke testing. The static application, CI test job and Vercel integration retain their existing roles.

```mermaid
flowchart LR
  Owner -->|dispatch Architect| Issue[Assignment Issue]
  Issue -->|Sean launches Codex| PR[Implementation PR]
  PR --> CI
  PR --> Vercel
  CI --> Coordinator
  Vercel --> Coordinator
  Coordinator -->|FF-QA-READY| Work
  Work -->|graphical QA result| PR
  Coordinator -->|correction or release review| Owner
  Owner -->|squash merge and production smoke| Coordinator
  Coordinator -->|verified completion| Issue
```

## Pilot evidence and limits

The owner’s closed, unmerged [pilot PR](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/53) demonstrated Codex branch/draft creation, PR-event Work execution, waiting for CI, exact-SHA Vercel discovery, graphical operation and PR reporting under the owner's login. Work solved the workshop at both physical revisions without a manual sign-in. The results were transmission 2254.24 W, infiltration 1005 W, mechanical ventilation 150.75 W, total outdoor-air load 1155.75 W, sensible heating 3409.985294 W and 24-hour energy 81.8396 kWh. [Original QA](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/53#issuecomment-7753106136) · [Revised QA](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/53#issuecomment-7754391422)

Marking the draft ready triggered automatic Codex review. Repeated implementation mentions did not produce a corrective commit. Sean's instruction in the original Codex conversation did. Work detected the update and retested after a human wake comment. CI and deployment completion alone did not wake Work. A later CI rerun used the same revised head. [Review](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/53#issuecomment-7753583120) · [Human wake](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/53#issuecomment-7754360077)

## Activation and wake test

1. After reviewing and squash-merging this infrastructure, set repository **Settings → Secrets and variables → Actions → Variables → FF_AUTOMATION_ENABLED** to the literal string `true`. Missing, `false` or any other value disables the jobs. Enabling alone leaves the queue awaiting manual start.
2. Update the existing Work task using [the replacement instructions](work-qa-coordinator.md). Confirm GitHub comment access and cloud browser availability.
3. Run **Formula Foundry reconciliation → Run workflow**, branch **main**, with `probe_pr` set to the actual merged infrastructure PR number. This posts one clearly marked wake test on that merged PR. Check both the bot comment and Work’s execution history for the same comment URL and author. A workflow success alone proves only publication. Leave the task time to receive the event. Reconciliation of the same probe is idempotent.
4. If no bot event arrives, copy the two-line comment verbatim as Sean on that PR and inspect Work history again. Record the actor, event time, execution and result on the PR. For an active implementation PR, post a human FF-QA-READY wake referencing the canonical bot bundle. Other fallbacks are a manual Work acceptance request with the PR URL or a **separately owner-authorized** scheduled Work reconciliation task: at an owner-selected interval check the single active Issue and PR, follow the same prompt and skip accepted revisions. Review service usage before enabling a schedule. No schedule ships enabled.
5. Run **Formula Foundry Architect → Run workflow → main** as laheyengineering-lab. This is the explicit initial assignment authorization. Find the open FF-001 assignment Issue. To stop, set the variable to `false` and cancel any already-running coordinator. Disable or pause the Work task separately if desired. Reactivate and manually reconcile to resume. Do not delete records to reset the campaign.

## Queue, trust and assignment

ROADMAP.md contains one fenced JSON array in priority order. IDs and branches are stable. Each dependency must appear earlier. Eligibility requires authorization on trusted main, queued status, all dependency completion records, and no active Issue. Adopt scope or authorization changes by reviewed main changes. Feature PRs change exactly the assigned status from queued to complete and preserve the rest of ROADMAP.md byte-for-byte. Completion on main takes effect only after the merge and production verification journal agree. The coordinator halts on inconsistent records.

An assignment pins its starting SHA, specification and acceptance anchor, model, effort and branch. The Issue includes the exact PR declaration format. Sean launches Codex with “Implement the current approved Formula Foundry development assignment in GitHub Issue #NUMBER. Follow its specification and AGENTS.md. Open the corresponding PR. Do not merge.” Codex creates the branch and PR, includes the exact association line and declares implementation/documentation evidence and limitations. Use a plain Issue reference; avoid automatic Issue-closing keywords.

Only the same repository, expected branch and main base qualify. A previously bound PR cannot be replaced silently. Labels and titles alone carry no authority. Fork code, artifacts, checkout refs from events and arbitrary comment commands are never executed by the coordinator. The read-only PR/deployment activity job only signals a reconciliation. Privileged jobs check out main, verify its SHA against GitHub, pass data through JSON and invoke gh using argument arrays. The Architect, QA bundle and reconciliation `coordinate` jobs grant their built-in `GITHUB_TOKEN` read access to contents, Actions and deployments, `issues: write` for assignment and journal updates, and `pull-requests: write` for publishing PR conversation comments. The automation workflows default to `permissions: {}`, and Sean retains the human merge decision. The owner must review privileged code on main and restrict who can modify it. Other trusted workflows using the Actions bot share that identity. Never put secrets in public records.

## Event and state contracts

|Workflow|Events and responsibility|
|---|---|
|Architect|Owner workflow_dispatch on main. Create the first assignment or reconcile the active one.|
|Formula Foundry activity|pull_request opened, edited, synchronize, reopened, closed, ready_for_review; deployment_status. No checkout, token permissions or event data execution. GitHub suppresses some events, including inactive deployment status.|
|QA bundle|Default-branch workflow_run requested/in_progress/completed for CI or activity, owner issue_comment created/edited/deleted, push to main. Every event rereads live state. No artifact or source from the triggering run is used.|
|Reconciliation|Manual workflow_dispatch on main. Same policy; optional wake probe. Useful after missed or coalesced events. No periodic GitHub runner usage.|

GitHub serializes all writers under one concurrency group. Pending runs can be replaced. Rerun the manual Architect if its initial dispatch was coalesced. Each reconciliation inspects GitHub before writing. The bot Issue, FF-BOUND and FF-OBSERVATION records bind the PR and capture observed gates. FF-STATE records transitions. PR comments carry QA, corrections and release evidence. Repeated ordinary reconciliation makes no writes when evidence is unchanged. A lost API response is recoverable by reading the actual Issue/comments on the next run. API errors fail the Action; investigate its log then reconcile. Never delete duplicates to guess which assignment is authoritative.

Before start the state is DISABLED or AWAITING_MANUAL_START. READY_FOR_IMPLEMENTATION awaits Codex. An associated PR may be BLOCKED by an incomplete implementation declaration or roadmap delta. WAITING_FOR_CI, CI_FAILED and WAITING_FOR_DEPLOYMENT describe the engineering gates. READY_FOR_QA is captured as an observation. QA_PENDING follows publication. Independent QA moves the campaign to CORRECTIONS_REQUIRED, DEFERRED, BLOCKED or AWAITING_OWNER_REVIEW. A verified production smoke closes the Issue as COMPLETE and creates the next eligible Issue. The last completion ends the queue.

### CI and deployment identity

Query ci.yml pull_request runs by full source SHA and branch. Validate head repository, PR creation time and any supplied PR associations. The pilot's association array was empty. Use the newest applicable run and current attempt's jobs endpoint. CI must have concluded successfully and contain one completed successful **test** job. CI itself runs checkout on GitHub's synthetic merge ref for pull requests. The run's head_sha identifies the source commit, while run/attempt identifies the tested integration run. Never substitute the synthetic commit, a push run or an old green attempt for that evidence.

Read repository deployments filtered by exact SHA. Select the newest Vercel bot deployment in Preview (Production after merge), then its newest status. Only a successful Vercel bot status and the observed project/team immutable URL shape qualify. The pilot revised deployment was GitHub ID 8584984686; its URL was engineering-calcs-fjhcrnver-lahey-engineering.vercel.app. The Vercel PR comment also included a branch alias. This implementation consumes GitHub deployment data. Missing deployments wait; failed, inactive or unrecognized URL metadata require inspection. If Vercel changes naming or stops emitting deployment records, validate new trusted metadata and review an adapter change. Do not guess URLs or relax protection.

### Acceptance and corrections

FF-QA-READY contains the full operation identity, disclosures and actions. [Work instructions](work-qa-coordinator.md) define the exact FF-QA-RESULT schema. A result must follow publication and bind to all evidence including attempt and a digest of the PR declarations. A new deployment, head or changed declaration needs current evidence. Repeated events for the same bundle are deduplicated. Use the latest valid result for this operation; an owner-account comment is an auditable assertion and cannot establish Work authorship by itself. Sean verifies the Work execution and its evidence. Ignore superseded release summaries; reconcile before review.

FF-CORRECTION links the original result with its exact reproduction steps and priorities. Sean tells the existing Codex conversation “Retrieve the latest independent QA correction assignment from the current PR. Resolve the required findings, add regression coverage and push changes to this existing branch. Do not merge.” Prefer SOL — Medium for localized fixes. Count distinct tested physical heads requiring corrections. At round three, assess scope and risks and follow the exact FF-AUTHORIZE-CORRECTION instruction if proceeding. This guards automated handoffs. Manual Codex launches remain Sean's responsibility.

### Release and progression

Review FF-OWNER-REVIEW, verify its head, disclosures, CI, immutable preview, independent result, benchmark summary, correction history and limitations against the live PR. Check implementation and documentation acceptance and any current code review findings. Automated Codex review is supplemental. Sean alone changes draft status or squash-merges. Refresh if CI is rerunning. After merge, verify the actual associated PR, owner, pre-merge accepted summary, resulting commit on main, exact roadmap change and successful production deployment. If any check fails the Issue records a blocker. An unrelated merge or unmerged closure cannot advance the queue.

Once the exact production deployment is ready, reconciliation publishes one trusted FF-PRODUCTION-READY JSON record on the merged PR. The existing QA Coordinator consumes this as a wake signal and independently checks the live identity. Its production smoke visits the homepage, completes the independent baseline, checks report capture and posts the exact FF-PRODUCTION-SMOKE PASS marker as the first line on the assignment Issue, followed by actual nonblank observed values, URL, date and coverage. An incomplete or mismatched comment is rejected with a specific reason in FF-STATE and the GitHub Actions job summary. A failure should be reported as a blocker without a PASS line. An owner or an authorized QA agent may perform the same procedure as a fallback; do not weaken the evidence requirement. Run reconciliation if the comment does not cause one. Verify FF-COMPLETE and Issue closure; the next Issue is the dispatcher signal. No auto-revert, redeploy or merge occurs.

Use one existing QA task, with bot-authored PR comments and commit updates explicitly enabled in the GitHub subscription. The PR-open and merge events can precede deployment readiness; the task checks current state, may perform bounded short rechecks and otherwise waits for a qualifying readiness comment. Bot delivery still requires a live test; if missed, Doug should alert or wake the existing QA task once (if capable), not perform overlapping preview acceptance or create a second recurring QA task. Doug owns dispatch and correction handoffs, not routine production testing. He should reconcile the open assignment and search for existing Codex work before starting anything; if dispatch capability is unavailable, notify Sean rather than claiming a launch.

An action can succeed while the campaign is blocked. Read the job summary for campaign state and the assignment journal for the evidence. A machine success is not release acceptance. The existing FF-004 mobile/print evidence assignment remains the next roadmap item; use its verifiable artifacts to reduce capability-related help requests without substituting developer tests for independent engineering acceptance. No new scheduled runner, paid API, backend, credentials or workflow permission changes are introduced.

## Verification and diagnosis

Run `python3 -B tests/automation/test_campaign.py -v`, `python3 -B tests/automation/test_campaign.py --dry-run`, `actionlint` and the full `npm test` with the CI-pinned KaTeX scripts per docs/testing.md. The dry run uses only in-memory GitHub responses. It prints a sample assignment, QA-ready bundle, structured result, release evidence, production blocker and FF-002 selection. The full regression command includes the offline coordinator suite. Try malformed markers, obsolete heads and pending reruns in the fixtures.

If no Issue appears, verify the variable, owner dispatch on main, queue authorization, dependencies and Actions log. If readiness stalls, inspect the latest attempt and deployment/status details, PR declarations and roadmap diff. If a comment is missing check existing bot records before retrying manually. If acceptance is ignored, check exact JSON types and evidence against the latest bot bundle, comment ordering, current SHA and owner identity. A production redeploy, scope change, closed Issue or damaged journal can require owner investigation. Preserve evidence and correct the source discrepancy. If GitHub denies a write, leave the operation disabled while Sean reviews the reported permission. The fixture tests and read-only pilot queries do not establish live Actions write permissions, bot-to-Work delivery, production smoke handoff or automatic next-Issue creation. Verify those in the controlled activation and first supervised campaign.

[Run 49995565055](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/actions/runs/49995565055/job/154109262246) reached the comment POST on merged PR #54 with `issues: write`. A local HTTP capture confirmed that `gh api --input -` sends the JSON body and content type. The original log reported only the subprocess exit code, so the live rejection reason is unknown. The adapter now reports the failed operation and sanitized GitHub diagnostic.

With the diagnostic hotfix on `main`, the reconciliation job reached `POST /repos/laheyengineering-lab/Engineering-Calcs-Pro/issues/54/comments` and logged HTTP 403 (`Resource not accessible by integration`). Its token had `issues: write` and `pull-requests: read`. [Run 50162423352](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/actions/runs/50162423352/job/154688691338)

Once the permission hotfix is on `main`, Sean can dispatch a new **Formula Foundry reconciliation** run on `main` with `probe_pr` set to `54`. Confirm that the job setup shows `PullRequests: write` and `Issues: write`, the run reports `WAKE_TEST_PUBLISHED`, and PR #54 has exactly one matching `github-actions[bot]` comment. Check Work history separately for delivery of that comment. If the POST still fails, use the sanitized HTTP status and message in the new run to investigate before changing permissions. The wake test uses reconciliation only and requires no Architect dispatch.

## Synthetic browser evidence

The existing CI / test job still runs the engineering test suite. On same-repository feature/ff-* pull requests containing the FF-004 evidence runner it also checks out the exact PR head separately, installs pinned Playwright/Chromium, Poppler and KaTeX, and generates local synthetic evidence. The runner performs an initial clean run, all three isolated controls (each must fail for the expected reason), and a clean rerun. It records the exact commit, clean checkout, browser, test cases and run identity. CI fails if a required command, expected control failure or required case fails.

The seven-day artifact ff-browser-evidence-HEAD-ATTEMPT contains only the run and case indexes, PNG screenshots/renders and PDFs, including failure evidence when available. No project data, secrets, credentials or production preview tokens may be uploaded. The workflow uses read-only repository permissions, no persisted checkout credentials and no fork browser execution. The QA Coordinator independently inspects the artifact and independently tests the verified deployed preview; local automation does not substitute for live preview testing or grant acceptance. A passed-with-findings run is evidence for review, not automatic approval. No release gates, pinned specifications or campaign state are changed.

