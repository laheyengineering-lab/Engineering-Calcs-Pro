# Formula Foundry — Master Development History & AI Agent Handover

**Historical baseline:** December 14, 2026  
**Document version:** 1.0 (reconstructed handover)  
**Project owner:** Sean, mechanical engineer  
**Former public name:** Engineering Calcs Pro  
**Repository:** [laheyengineering-lab/Engineering-Calcs-Pro](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro)  
**Production:** [engineering-calcs-pro.vercel.app](https://engineering-calcs-pro.vercel.app)  
**Suggested repository location:** `docs/master-development-history.md`

> **Purpose.** Preserve the engineering intent, learning journey, product decisions, implementation history and current handoff state from the long-running ChatGPT Project conversation “AI Web Coding.” A new AI assistant should be able to read this, connect to the repository and continue the project without treating every new conversation as a greenfield design exercise.
>
> **Evidence and limitations.** This is a reconstructed history, not a verbatim export of the original conversation. It combines recoverable project chat context (including related chats), live GitHub repository metadata, early commit history, all 51 numbered PRs, current documentation and the recovered December 14 independent UAT findings. Exact historical model selections, every intermediate prompt, discarded designs and undocumented decisions were not fully recoverable. These gaps are explicitly distinguished from verified repository history. No repository changes or fresh test runs were performed in preparing this document. Test counts are historical PR-reported results, not a new certification. Recheck live code and PRs before acting on time-sensitive details.

## Contents

1. [Start here: agent handoff](#1-start-here-agent-handoff)
2. [Project purpose and long-term vision](#2-project-purpose-and-long-term-vision)
3. [Chronological development narrative](#3-chronological-development-narrative)
4. [Development tools, AI models and working relationship](#4-development-tools-ai-models-and-working-relationship)
5. [Engineering and software design philosophy](#5-engineering-and-software-design-philosophy)
6. [Current architecture and feature contracts](#6-current-architecture-and-feature-contracts)
7. [Visual design, brand and graphical interaction](#7-visual-design-brand-and-graphical-interaction)
8. [Calculator and workflow inventory](#8-calculator-and-workflow-inventory)
9. [Pull request ledger](#9-pull-request-ledger)
10. [Current handoff: Building Thermal System Designer](#10-current-handoff-building-thermal-system-designer)
11. [Roadmap, priorities and guardrails](#11-roadmap-priorities-and-guardrails)
12. [How to work with Sean and prepare PRs](#12-how-to-work-with-sean-and-prepare-prs)
13. [Reusable prompts and continuity process](#13-reusable-prompts-and-continuity-process)
14. [Evidence, limitations and maintenance](#14-evidence-limitations-and-maintenance)

## 1. Start here: agent handoff

Formula Foundry is **not just a calculator directory** and should not be rewritten as one. It is a progressively developed browser-based engineering workspace that enables a user to calculate, explore, compare and explain real engineering decisions. The product is transitioning from individual equation solvers into graphical, linked engineering system designers and reproducible reporting. AI-assisted coding built the product; a user-facing AI engineering assistant is a future capability, not a currently shipped service.

| Item | Baseline as of Dec 14, 2026 |
| --- | --- |
| Main branch | `main` at `d69b689b0694fa1ab19472e130e0cf7aec9c1229` |
| Last merged PR | [#50 — Fluid Power System Designer](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/50), Dec 8 |
| Open feature PR | [#51 — Building Thermal System Designer](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/51), opened Dec 12; not merged |
| Feature branch/head | `feature/building-thermal-studio`, `822969fc962bcab6fb34d5bb5393c6207b9c8c54` |
| Active calculators | 36, plus 3 Coming Soon entries (README) |
| Design Studies | All 36 active calculators integrated |
| Released workflows | Fluid System Designer; Shaft & Bearing System Designer; Beam Design Studio; Fluid Power System Designer |
| Preview workflow | Building Thermal System Designer (fifth workflow) |
| Runtime | Static HTML/CSS/JavaScript, browser calculations and local storage; no application backend or production build |
| Testing | Node/npm, Vitest and jsdom; feature-specific browser journeys and independent reference worksheets |
| Reporting | Browser-local snapshot-based Project Report, schema-v1 JSON export/import, print or browser Save as PDF |
| Public brand | Formula Foundry; tagline “Where calculations become engineering.” |

**First action for a new agent:** inspect the current `main`, open PRs, relevant working branch, root `AGENTS.md`, README and relevant feature documentation. Verify what has changed since this baseline. Do not blindly implement the historical roadmap or reopen settled work. This document provides context, not authorization to merge, deploy or introduce new architecture.

### Source hierarchy

- Current user instructions and explicitly approved task scope.
- Live repository and actual behavior on the relevant branch/deployment; `AGENTS.md` for engineering and contribution rules.
- Applicable engineering references, independently checked math and reproducible evidence; feature-specific documentation for intended behavior.
- This handover for historical rationale, preferences and unresolved directions.
- Inferred recollection only when clearly identified as such.

When documentation and behavior disagree, flag the discrepancy. Never use history to silently overwrite current facts. A chat claim that a PR is ready is not proof of merge or production deployment.

## 2. Project purpose and long-term vision

### Original motivation

Sean is a practicing mechanical engineer, with an extensive personal collection of Excel engineering calculation tools. In July 2026 he wanted to use AI-assisted web development to make practical engineering tools accessible in a browser, while learning enough about web development and software delivery to direct the project competently. He did not set out to become a full-time software engineer. The approach was to start small, understand the moving parts, and let coding agents accelerate implementation without surrendering engineering judgment.

The original idea had two independent benefits: an educational project (learn HTML, CSS, JS, Git, GitHub, Vercel, agent workflows) and a possible side business. Initial costs were to be minimal. Build something usable first, prove deployment, then scale. AI, accounts, cloud databases, subscriptions and advertising were explicitly excluded from the first phase.

### Why a calculator library is not enough

In August, a friend pointed out that engineering calculator databases already exist in abundance. That feedback captured the key strategic problem: a site full of isolated formulas is useful but not inherently differentiated. Formula Foundry's value should come from connecting engineering relationships into a practical decision-making workflow and eliminating the friction of creating a calculation package.

The original end-to-end vision was:

```text
Define the engineering problem / discover relevant tools
    → calculate with verified deterministic engineering models
    → connect related calculations and shared input data
    → explore design alternatives, constraints and sensitivity
    → select plausible components / link to supplier resources (future)
    → produce a traceable, editable calculation report
    → preserve and revise the engineering record (local today; richer persistence future)
```

Long-term commercial ideas included professional reporting/documentation, possible subscription or advertising revenue, and links to suppliers such as McMaster-Carr, Grainger and Hardinge. These are historical aspirations, not commercial arrangements or implemented features. The intended customer benefit is less manual work moving between spreadsheets, formulas, vendor sites and report documents; clear assumptions and math should remain visible.

### AI-assisted engineering vision

The August 21 strategy conversation proposed a rotating shaft supported by two bearings as a first connected use case. Illustrative inputs: 4140 steel, 12-inch shaft, bearings at 1.5 and 10.5 inches, pulley at 6 inches, 400 lbf radial load, 150 lbf·in torque, 1,800 rpm, target factor of safety 2. The conceptual sequence was reactions → bending/torsion → deflection → fatigue → bearing life/selection → report. Not all those capabilities exist in the current Shaft & Bearing System Designer: fatigue and actual catalog bearing selection must not be implied merely because they appeared in the vision.

The proposed future AI architecture was a structured Engineering Model/data graph with an LLM acting as an interpreter and tool orchestrator. A model would extract a natural-language problem into a validated typed model, identify missing information and ask for it, call existing solvers, explain results and prepare a report. The solver—not the LLM—would own numerical truth. The conceptual implementation was a server-side API, not embedding an LLM inside a browser. API/provider choice, authentication, costs, privacy, schema and deployment are still decisions requiring approval.

```text
Natural-language problem (future)
  → structured intent + missing-input resolution (LLM)
  → validated engineering model (typed, units explicit)
  → deterministic solvers / engineering data
  → signed results + constraints + evidence
  → explanation + human review + report snapshot
```

The important achievement of the current platform is that much of the deterministic, interactive substrate now exists. Do not rush into AI integration before engineering model interfaces and user journeys are mature. The architecture should allow manual operation with no LLM, and the eventual AI must operate against the same validated models and tools.

### Competitor and business context

On November 10 Sean raised [CalcTree](https://www.calctree.com/blog/engineering-calculation-platform) as a competitor already addressing AI-assisted engineering calculations and expressed concern about the resources required to catch up. Other naming inspirations included Practical Machinist, Engineers Edge and The Engineering Toolbox. The strategic response is not to replicate a competitor indiscriminately: build a focused, credible engineering workspace in a tractable sequence; validate real workflows; use the owner's engineering domain knowledge as an advantage. No competitor capability audit, revenue forecast or subscription cost estimate is asserted in this handover.

## 3. Chronological development narrative

### July 14–18: Phase -1, learn the complete delivery pipeline

The “AI Web Coding” discussion began July 14. Sean accepted a deliberately tiny first project on July 15: a Moment Calculator implementing `M = F × d` (perpendicular moment arm). The objective was to learn the full lifecycle, not make an ambitious application immediately. The first committed project structure and Moment Calculator are recorded at commit [`93600539`](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/commit/93600539), July 18.

The working pipeline was VS Code → HTML/CSS/JavaScript → local Git repository → Git commit/push → GitHub → Vercel deployment → browser/mobile testing. The public URL worked and a friend tested it. The first homepage introduced a searchable calculator table of contents and categorized cards (`05bdcd1d`, July 18). The initial README followed July 21 (`ff88b814`). Sean learned basic Git commands and remote setup in PowerShell and experimented with browser-based GitHub editing when away from his laptop. This phase demonstrated that a single mechanical engineer with AI assistance could publish a functioning engineering application without maintaining a server.

### July 25–27: turn one calculator into a repeatable template

The homepage and Moment scripts were separated (`636acd06`); catalog metadata moved into `js/calculator-data.js`. During this transition, missing script references produced a 404 and an undefined `calculators` error. The script was restored (`655cd16c`) and cards/categories cleaned up (`b5b87c06`, `a7c90f2c`). This small failure established a durable lesson: script loading, registry integration and direct-route browser tests matter even on a static site.

The Moment Calculator served as the design and code template. July 26–27 commits record repeated changes to input/output layout, unit conversion, result panels, card padding, headings, SVG scale and arrow placement. The version-style commit sequence went from V0.6 to V0.9, V1.x graphics and finally a V2.0 side-by-side calculation/theory layout (`4459f5c5`). There were formatting fixes, duplicated content repairs and a clearer variables/notes hierarchy. Sean cared that a visitor could understand what the tool calculates, see a useful graphic and governing equation, enter values and understand the result—not just receive an unexplained number.

Bolt Torque was the second major template test. The page structure and metadata appeared July 27 (`3c3905e5`, `d8514630`), followed by working torque code, a dedicated metric/imperial fastener database and integration (`72824e85`, `5de52be3`). Early AI-generated diagrams were not satisfactory: the commits show a wrench/bolt drawing followed by a side view of a clamped joint with threads, plates, torque and axial force (`0cfaa4d`, `d794368c`). This is the beginning of a recurring theme: engineering illustrations must communicate the physical model accurately, not merely look decorative. Search performance was improved August 9 (`eaf76219`).

### August 21–24: six calculators, shared engineering core, formal PR workflow

On August 21 the repository expanded with Stress & Strain, Shaft Torsion, Thermal Expansion and Beam Deflection. Together with Moment and Bolt Torque these formed the original six active calculators. The first material database was introduced (`136f6700`); unit and material logic was centralized in `engineering-units.js`, and a modulus conversion bug in shaft torsion was corrected (`ba960aea`). The linked-workflow discussion took place that day, setting the future direction described above.

PR #1 (Aug 22) consolidated units/materials and deleted duplicate legacy sources. PR #2 documented the core. PR #3 (Aug 24) expanded six to ten tools with Column Buckling, Beam Bending Stress, Bearing Life and Factor of Safety. PR #4 repaired missing worked examples and other standard sections in those new pages. This showed why a code template alone was insufficient: the product also needed a repeatable documentation and validation standard.

An important naming wrinkle: in chat, the five-step development initiative was described as PR #1 (four new calculators), PR #2 (tests), PR #3 (architecture), PR #4 (audit), PR #5 (metadata). GitHub numbers for those actual steps are #3, #7, #8, #9, #10. Do not confuse the historical planning labels with repository PR numbers.

### September: engineering content and tests become first-class

PR #5 standardized theory and KaTeX equation rendering; #6 standardized worked-example order and fixed LaTeX multiplication-dot syntax. On September 17, #7 added the automated Vitest regression foundation, #8 formalized architecture and the calculator development guide, and #9 audited/refactored all ten tools against the architecture. The key decision was not to rewrite the entire codebase into a framework: codify the patterns that worked, repair meaningful inconsistencies and retain calculator-specific differences where justified.

### October 8–13: metadata, product expansion, mobile design and rebranding

PR #10 standardized the catalog schema, identifiers and related links. #11 added Press Fit and Fillet Weld; #12 added Helical Spring and Thread Strength, bringing the active count to 14. The duplicate WIP spring PR #13 was closed without merge. The owner's Excel workbook “Paul G's Eng Calcs-copy.xlsx” (42 sheets, discussed in the project) was analyzed as a source of candidate tools. Strong candidates included Hertzian contact, differential expansion, hydraulic/pneumatic cylinder force and thick-cylinder analysis; overlapping existing tools were not to be recreated. The workbook was not in the repository, and #24 explicitly says its equations were not workbook-derived. Do not upload proprietary/source workbook contents to the public repository merely because they informed ideation.

October 10 was a major visual and product milestone. #14 introduced shared premium design tokens; #15 redesigned homepage discovery; #16 prioritized inputs/results on phones; #17 added About, Engineering References and Methodology & Limitations; #18 restored compact theory context on phones. Sean discussed names, including Formula Foundry, Engineering Fieldbook, Calculated Control and Practical Problem Solving; he disliked Forgepoint and found Engineering Bench less compelling. Formula Foundry was selected and rebranded with a supplied brand kit in #19. The repository/deployment names were intentionally preserved. #20 extended branding to calculator pages; #21 made the mobile governing equation and input summary complete and rendered; #22 constrained theory width and equation/table overflow.

#23 added calculator-level reports; #24 made reports multi-calculation and expanded to 18 tools: Hertzian Contact Stress, Differential Thermal Expansion, Cylinder Force and Thick-Walled Cylinder. #25 repaired printing pagination/contact graphics and added shared beam section geometry. This was the first substantial realization of the original commercial vision: a user could compile calculations from multiple tools into one engineering report instead of using a collection of screenshots or spreadsheets.

### October 26–November 8: design exploration and graphics infrastructure

#26 introduced Design Studies for Cylinder Force and Differential Thermal Expansion, explicitly deferring beam tools until their engines could be separated cleanly from DOM access. It implemented versioned scenarios, baseline comparisons, bounded sweeps, explicit stale-result behavior and report snapshots. #27 built reusable SVG primitives and piloted beam controls. #28 expanded studies to seven tools including press fit, Hertzian contact, shaft torsion and both beams. #29/#30 refreshed documentation to distinguish shipped capabilities from aspiration. #31 added theory, assumptions and diagrams to studies, and #32 overhauled graphics across all 18 calculator pages using a shared renderer system. #33 extended Design Studies to all 18 calculators, reusing engines rather than copying formulas. #34 audited and expanded the material database, and #35 fixed intermittent KaTeX loading/rendering.

This period was expensive in agent usage: SVG revisions and broad study integration consumed substantial Copilot allowance, and Sean became concerned about the remaining effort needed to build a true engineering workspace. The limits were a real development constraint, not proof the technical concept was infeasible.

### November 9–22: shift to Codex and accelerate through disciplined foundations

Sean purchased ChatGPT Plus on November 9 and explored replacing overlapping AI subscriptions. The CalcTree competitor discussion occurred November 10. A separate “Codex Setup Guide” conversation in this project covered connecting GitHub and moving coding work to Codex. He favored a paid general-purpose reasoning/coding subscription over adding several redundant subscriptions. This transition did not require changing the application stack.

#36 added GitHub Actions CI; #37 added persistent root `AGENTS.md`. Both reported 466 tests/37 files. These changes reduced reliance on chat context and strengthened repeatability. #38 converted Shaft Torsion report output to structured numeric data, and #39 implemented validated portable Project Report JSON. Sean reported that the #39 workflow worked great. #40 added eight practical fluid, thermal and mounting tools (26 total); #41 added ten electrical tools (36 total), including Circuit Studio. #42 modernized 26 of the 36 graphics and preserved the electrical diagrams and existing sampled Lamé plot. #43 corrected prose-only worked examples in the new expansion: all 36 audited, 18 replaced with fully derived numerical examples. This correction is especially important: tests and plausible final numbers alone do not satisfy the educational/documentation standard.

#44 introduced Fluid System Designer on November 22, the first integrated Engineering Workflow. It joined standalone pipe-flow, pressure-drop and pump-power relationships into a configurable physical system. This changed the platform from comparing individual formulas to analyzing a linked system and its alternatives.

### November 28–December 14: engineering workspaces become Studio

#45 added the Shaft & Bearing System Designer, realizing much of the August vertical-slice idea (within clearly defined preliminary shaft/bearing model limits). #46 improved platform discovery and navigation, replacing a workflow link that took users straight to the fluid workspace with a true hub, and separating calculator and workflow counts/search. #47 introduced Formula Foundry Studio: all 45 then-existing pages used a persistent toolbar, navigation/sidebar and keyboard command palette. #48 restored brand warmth and drafting-grid treatment within the new shell. This was not a rewrite of the numerical platform; it was a coherent application experience layered on the existing static architecture.

#49 added Beam Design Studio, shifting from a schematic attached to form values to a directly editable engineering canvas with supports, signed loads, exact inspection and solved plots. #50 extended the graphical model/inspector approach to fluid power systems with a sectional actuator and cycle timeline. #51 applies the same principles to preliminary building heat-loss design, with graphical face and opening editing, layered and parallel thermal assemblies, independent alternatives and report output. As of Dec 14, it remains an unmerged feature preview undergoing review. See Section 10.

## 4. Development tools, AI models and working relationship

| Tool / role | What it has meant for this project |
| --- | --- |
| ChatGPT project / AI Web Coding | Long-running development partner: engineering reasoning, product strategy, scope, PR prompts, reviewing test evidence and UX, explaining software concepts. The chat reached its length limit on Dec 14. |
| VS Code | Local source editing and understanding project files; early PowerShell terminal workflow. |
| GitHub.dev / browser editor | Convenient editing away from laptop; early work also included direct commits before the PR discipline matured. |
| Git & GitHub | Version control, PRs, diffs, history, review, engineering and software evidence. Repository name remains Engineering Calcs Pro. |
| GitHub Copilot | Main earlier coding agent, approximately $10/month Copilot Pro subscription in the historical setup. Most #1–#35 branches reflect Copilot or earlier workflows; exact per-PR model not known. Used both to generate code and implement detailed PR prompts. |
| ChatGPT Plus / Codex | Later coding agent workflow. Setup and repo connection discussed November; persistent `AGENTS.md` and CI established before accelerating larger changes. |
| Vercel | Automatic static deployments and per-branch previews linked to GitHub; used for mobile and independent graphical acceptance. Preview authentication may require human sign-in. |
| Vitest / jsdom / browser testing | Automated math and integration regression, complemented by Chromium journeys, screenshots, report/print review and independent known-answer references. |

Historical subscription decision: start free/minimal cost; use Copilot for coding; when ChatGPT limits and Copilot quota became frustrating, use Plus as the primary reasoning/coding subscription. Sean explored Codex vs Cursor/Claude/Gemini and did not want to add Cursor by default. A later Copilot cancellation was attempted; current billing status is not verified and is not relevant to software implementation.

### Model and effort history

The recoverable Codex setup discussion refers to GPT-6.2 / Sol labeling and different reasoning-effort choices. Sean initially used High and moved to Medium during the #38/#39 sequence. He reported that #38 left the dashboard with 88% of the five-hour allowance and 97% of the weekly allowance from a 100% baseline; after #39 the five-hour display was back to 100%, with weekly still 97%. These are historical observed dashboard readings, not a model cost or quota guarantee. Do not infer precise token counts or refresh mechanics from them. Exact Copilot model choices, all historical ChatGPT model variants and per-task Codex model settings could not be recovered; avoid invented chronology. Product labels and availability change—check current tooling if needed.

### Roles for a mature workflow

Sean is product owner and engineering authority, not a passive recipient of generated code. A planning/review assistant clarifies the engineering problem, scopes the change, challenges assumptions, prepares an actionable PR brief and reviews results. A coding agent implements in a dedicated branch, tests and documents. An independent reviewer checks the math, observable UX and regression evidence rather than assuming the coding agent's assertions are correct. Sean decides when to merge or authorize deployment. These roles can be filled by the same assistant at different stages, but evidence must remain independent where practical.

The evolution is from conversational trial-and-error to repository-based, reviewable engineering development. Large features benefit from checkpoints, explicit requirements, testable acceptance criteria and screenshots of real browser behavior. Small fixes should not require exhaustive context loading or a high-effort model by default. Use effort proportional to risk and complexity; exact model selection is a user choice, not a permanent repo requirement.

## 5. Engineering and software design philosophy

The current authoritative implementation rules are [AGENTS.md](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/AGENTS.md), [calculator architecture](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/calculator-architecture.md) and [development guide](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/calculator-development-guide.md). The following captures their rationale and the historical product intent.

### Engineering correctness before feature count

1. Define the physical problem and model domain, governing equations, assumptions, inputs, outputs, sign conventions and valid units before coding.
2. Separate numerical correctness from display correctness. Normalize values into consistent internal units (SI in modern reusable engines); convert at explicit boundaries. Test mixed units and exact conversions. Absolute temperature and temperature differences are not interchangeable; neither are gauge and absolute pressure.
3. Treat dimensions, sign, zero, negative values and limits according to physical meaning, not generic input rules. Distinguish invalid inputs from a valid design that fails a design criterion.
4. Independently derive known answers. Do not use production implementation output as the sole source of expected values. Include analytic cases, alternate methods and independent worksheets where appropriate.
5. Never loosen tolerance just to make a test pass. If a material data or engineering-model correction changes expected outputs, explain the reason, document it and protect existing snapshots.
6. Show model limitations and provenance at the point of use. Do not present preliminary elastic, steady-state or nominal screening models as code compliance, certified designs or equipment sizing beyond their supported scope.
7. Missing material properties are not zero. Unverified values are not design allowables. Distinguish typical reference values from specified minimums and defined grades/conditions. Manual overrides must remain explicit.
8. Worked examples must show Given → Find → Solution → Result, with rendered equations, numerical substitutions, intermediate steps and result units; cross-check the loadable or entered example independently.
9. Preserve precision internally. Round for presentation only. Saved snapshots should not depend on subsequently changed material data or formatted DOM strings where structured results are possible.
10. A diagram is a view/editor of a physical model—not an alternative implementation of the solver. Show physically meaningful axes, supports, forces, dimensions, directions, states and legend.

### Code architecture: simple but reusable

- Keep the static browser application. No runtime framework, bundler, backend or production build exists or is authorized by this history. Node and npm are test/dev tooling only.
- Prefer direct, understandable code that a mechanical engineer can read. Extract reusable pure computation when it enables independent testing, studies, workflows and reports; avoid needless abstraction in small calculators.
- Maintain shared units/materials and registry ownership. Do not create local copies of existing unit conversion constants, material databases, or parallel formula implementations.
- Use stable IDs and versioned data contracts. Preserve published routes and old report data. Introduce new schema versions/migrations only for a justified, reviewed reason.
- Modern workflows own a canonical physical model; the SVG canvas, exact inspector, numerical output, sensitivity and reports consume the same model/solver. Display preferences and selection do not change the physics.
- Make the smallest change that fulfills the scope; no unrelated rewrites or dependency upgrades. Validate affected integrations, not just the new page in isolation.
- Prefer evidence to claims. Documentation should say what is implemented, what is planned, and what remains technically limited.

### Validated areas are not perpetual repair tasks

Historically Sean explicitly said the completed Press Fit and Fillet Weld calculators should not be reopened for validation without new evidence. Helical Spring and Thread Strength already exist and should not be proposed as new additions. This does not prohibit regression checks or targeted corrections if a reproducible issue or new engineering evidence emerges. It prevents redundant work and arbitrary revalidation loops. The same mindset applies to existing validated workflows.

## 6. Current architecture and feature contracts

### Repository map

```text
AGENTS.md                          Persistent agent contribution rules
README.md                          Product overview and implementation status
index.html                         Searchable tool catalog / homepage
about.html, references.html,
methodology.html                   Purpose, references and model limitations
calculators/*.html                 Standalone calculator pages
workflows/index.html               Engineering Workflows discovery hub
workflows/*.html                   Integrated system designers
css/style.css                      Shared visual tokens and calculator layout
css/studio.css                     Studio application shell
css/studies.css, study-chart.css,
report.css, electrical.css         Specialized layouts
js/calculator-data.js              Canonical calculator registry
js/homepage.js                     Homepage rendering and search
js/workflow-data.js                Workflow registry and related tools
js/workflow-cards.js               Workflow discovery rendering
js/studio-shell.js                 Shared navigation, toolbar, command palette
js/engineering-units.js            Unit conversions and material database
js/bolt-database.js                Dedicated fastener-specific information
js/calculator-utils.js             Material selectors, common helpers
js/calculator-context.js           Calculator context and related links
js/beam-section-properties.js      Shared cross-section geometry
js/katex-loader.js                 Shared equation rendering lifecycle
js/engineering-diagram.js          SVG primitives, pointer/keyboard support
js/calculator-diagrams.js          Calculator diagram renderer registry
js/design-study-core.js            DOM-free scenario / comparison / sweep model
js/design-study-adapters.js        Calculator engine adapters
js/design-studies.js               Study workspace UI
js/study-chart.js                  Shared SVG study charts
js/report-builder.js               Capture, validation, storage, report badge
js/report-page.js                  Report editing and rendering
assets/brand/, assets/studio-icons.svg
                                   Approved identity and icons
design-studies.html, report.html    Study and report workspaces
docs/                              Architecture, references, verification artifacts
tests/                             Vitest, jsdom, browser tests and reference fixtures
.github/workflows/ci.yml           GitHub Actions regression
```

This is a functional map, not an exhaustive file list. Prefer live directory inspection for individual workflow modules. The main branch does not yet include #51's files at this baseline.

### Standalone calculator contract

New calculators usually include `calculators/<id>.html`, `js/<id>.js`, tests and registry metadata. Preserve the common page structure: title/description, theory column and formula boxes, variables/assumptions, inputs with labeled unit selectors, result panel, worked example, applications, references and related calculators. Modern mobile layouts add compact context before the input controls and move full theory below results. A clear explanatory diagram should correspond to the active mode and signed quantities.

Metadata fields: `id` (stable kebab-case), `name`, `shortDescription`, `description`, `category`, `path`, `related` IDs and curated `keywords`; optional `status: "coming-soon"`. Coming Soon placeholders must not point users to nonexistent pages or inflate the active count. Do not force reciprocal related links. The registry is the source of truth; validate it and search behavior.

### Unit and material system

`engineering-units.js` is the shared core, established in #1. `getMaterialProperty(...)`, basis/source metadata and grouped selectors support reuse. A material's condition and source are part of its meaning. #34 audited ten legacy entries, preserved their keys, corrected significant property errors and added eight entries (18 total at that PR). Examples: A36 specified minimum yield corrected 170 → 250 MPa and UTS 250 → 400 MPa; A514 Grade B yield corrected 1170 → 690 MPa and UTS 1380 → 760 MPa; 304 expansion corrected 15.9 → 17.2 µm/(m·K). Gray iron yield was removed rather than invented. New presets included 6061-O, 2024-T3, 7075-T6, annealed 316, 17-4 PH H900, cold-drawn 1018, annealed 4140 and annealed Ti-6Al-4V. These are historical corrections, not standalone material specifications; consult [material-reference.md](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/material-reference.md) and the cited sources for grades, conditions and values. Some secondary sources and brass/mild-steel properties remained flagged/unverified.

### Calculation engines and linked workflows

Fluid/thermal/practical expansion uses `fluid-thermal-calculations.js`, `cylinder-geometry.js` and `expansion-models.js`. Electrical engines are split across `electrical-dc-calculations.js`, `electrical-transient-ac-calculations.js` and `electrical-practical-calculations.js`, with shared model definitions in `electrical-models.js`. Individual calculator pages, adapters and workflow engines should reuse physical relations rather than copy formulas.

The existing standalone connected-fluid handoff explicitly transfers validated results between Pipe Flow, Pipe Pressure Drop and Pump Hydraulic Power. It is tab-local, limited to supported routes, editable downstream and traceable in reports. It is not a universal automatically wired solver graph. Engineering Workflows go further by owning a multi-relation physical model, project configurations and linked results. Each workspace must retain model-specific assumptions and limits.

### Design Studies

The Design Studies page (`design-studies.html`) allows users to save multiple scenarios for one calculator, designate a baseline, compare results and sweep a continuous variable across a bounded range. The adapter contract supplies inputs, outputs, unit groups, equations, assumptions, calculator version and comparison compatibility. Sweeps call the actual solver; failure points are visible, not interpolated away. The original core capped sweeps at 200 samples; verify current limits and individual adapters before altering them.

Comparisons use stored valid snapshots and reject incompatible calculator versions/models, stale results and invalid/mismatched quantities. Unit normalization is essential. A zero or missing baseline has no meaningful percentage delta; offset temperatures have special rules. A changed value is not inherently better or worse. Saved scenarios and reports are separate: modifying a scenario does not silently rewrite a prior report. Browser storage key: `formulaFoundry.designStudies`.

### Project Reports

A user explicitly adds a solved calculator/study/workflow to a shared report. Report entries preserve inputs, outputs, equations, units, assumptions, warnings, method, title and notes; modern structured entries can include validated diagram models, tables, charts and study/workflow data. Entries are detached snapshots, not live links. Stale/invalid/incomplete results cannot be added as if current. Older calculators may still capture visible DOM data; improve structured capture only with scoped justification, as #38 did for shaft torsion.

`report.html` supports project metadata, notes, entry order, renaming, deletion and browser print/Save as PDF. Portable schema-v1 JSON export/import was added in #39. The current guide specifies imports up to 32 MiB, validation before replacement confirmation and no destructive change on invalid or canceled import. Data is stored locally under `formulaFoundry.projectReport`; it is not cloud-synced. If storage is unavailable, page-memory fallback is transient and may not transfer entries between pages. Reports should remain reconstructible and old snapshots importable; no forced page-break-per-calculation approach. No native/server PDF generator exists.

### Local persistence and privacy

Engineering Workflows retain a browser-local project with named independent configurations under each workflow's storage key and support validated portable JSON. Exact keys and limits are feature-specific. Display unit changes should not alter canonical inputs; physical edits invalidate affected solved outputs; imports should validate before replacement and re-solve from physical inputs when appropriate. Do not assume cross-browser sync, authentication, user accounts or remote database. Do not store secrets in client code, repository, prompts or public fixtures. KaTeX is loaded from a CDN; equation rendering is an external asset dependency, not a calculation service.

### Testing and running the project

```bash
# From the repository root; run a local static HTTP server
python3 -m http.server 8000
# open http://localhost:8000 in a graphical browser

# Locked development dependencies and full automated suite
npm ci
npm test
npm run test:watch
```

There is no build command or production build step. Direct `file://` browsing can break relative loading. GitHub Actions (#36) runs Vitest on PRs to `main` and pushes to `main`. Targeted tests are useful while coding, but run the full suite before PR handoff; additionally run relevant graphical browser acceptance, review mobile and print captures and report what could not be tested. See [testing.md](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/testing.md) and the feature-specific guides. Test count progression (PR-reported) includes #33: 424, #34: 446/36 files, #36/#37: 466/37, #44: 767/52, #49: 969/63, #50 baseline: 1,044/66, #51: 1,124/70. More tests alone are not sufficient evidence of correctness.

## 7. Visual design, brand and graphical interaction

The design evolved from basic forms to a premium engineering tool with approachable documentation and graphical editing. Preserve the visual identity and clarity rather than replacing them with generic SaaS patterns.

| Brand element | Approved direction |
| --- | --- |
| Name | Formula Foundry (public); Engineering Calcs Pro (legacy repo/internal name) |
| Tagline | Where calculations become engineering. |
| Product line | Calculate it. Explore it. Compare it. Explain it. |
| Graphite | `#26282B` — header/hero/text |
| Warm white | `#FAF7F2` — canvas/background |
| Copper | `#C05621` — restrained interactive accent; hover `#9C4519` |
| Muted gray | kit `#6F7378`, darker body muted `#5C6066` for contrast |
| Type | Archivo specified; Segoe UI/system fallback. Logo text is outlined. |
| Assets | `assets/brand/` logo variants, icons, patterns, references; do not stretch/recolor/recreate logo |

Early layout decisions: categorized searchable homepage, consistent card/heading hierarchy, desktop theory alongside calculation, readable equation boxes, standard bottom information cards. Mobile discovery and calculation should not require scrolling through long theory before reaching inputs. Keep short context/governing equation at the top, inputs/results readily available and full theory below. #22 standardized theory reading width to 70ch and contained wide equations/tables rather than creating page-wide horizontal scroll.

Graphics were a repeated source of iteration from July to November. The early wrench and moment-arrow revisions exposed how poor AI drawings could be physically misleading. #27 shared SVG foundation, #32 unified renderer approach and #42 Graphics 2.0 were investments in consistent technical diagrams rather than isolated one-off illustrations. Retain axis/sign conventions, labels, physical quantities, and mode-specific behavior. Avoid a visually impressive but incorrect drawing. Responsive layouts must keep labels legible and control targets usable.

Studio (#47/#48) established persistent app navigation, a sidebar/rail and Ctrl/Cmd+K tool finder, an accessible fallback link structure, graphite drafting hero on the homepage, warm canvas and copper accents. At narrow widths navigation becomes a modal drawer; keyboard focus, Escape and reduced motion need attention. Read [studio.md](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/studio.md) and [branding.md](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/branding.md) for exact integration and brand rules.

The newer graphical design studios (#49 onward) are more than diagrams: interaction directly edits the engineering model. Select and drag objects when natural, provide exact numeric alternatives, synchronize selection with inspectors/results, maintain bounded undo/redo, keep a clear distinction between graphical preview and committed physical edit, and invalidate calculations on physical—not merely presentation—changes. Use real browser journeys to judge discoverability and spatial layout; HTML inspection or screenshots alone cannot prove usability.

## 8. Calculator and workflow inventory

### 36 active standalone calculators (main)

Grouped here by historical addition batch rather than live UI categories. Route stems are verified from the repository directory. Every route is under `calculators/` with `.html` appended.

| Batch | Active tools / route stems |
| --- | --- |
| Original six, July–Aug | Moment (`moment`); Bolt Torque (`bolt-torque`); Stress & Strain (`stress-strain`); Shaft Torsion (`shaft-torsion`); Thermal Expansion (`thermal-expansion`); Beam Deflection (`beam-deflection`) |
| Four expansion, #3 | Column Buckling (`column-buckling`); Beam Bending Stress (`beam-bending-stress`); Bearing Life (`bearing-life`); Factor of Safety (`factor-of-safety`) |
| #11–12 | Press Fit (`press-fit`); Fillet Weld (`fillet-weld`); Helical Spring (`spring-calculations`); Thread Strength (`thread-strength`) |
| #24 | Hertzian Contact (`hertzian-contact`); Differential Thermal Expansion (`differential-thermal-expansion`); Cylinder Force (`cylinder-force`); Thick-Walled Cylinder (`thick-walled-cylinder`) |
| Fluid/thermal/practical, #40 | Pipe Flow & Reynolds Number (`pipe-flow`); Pipe Pressure Drop & Fittings (`pipe-pressure-drop`); Pump Hydraulic Power (`pump-hydraulic-power`); Hydraulic Cylinder Speed & Cycle Time (`hydraulic-cylinder-speed`); Pneumatic Air Consumption (`pneumatic-air-consumption`); Multilayer Insulation (`multilayer-insulation`); Wall Heat Loss (`wall-heat-loss`); Wall Mounting & Anchor Load (`wall-mounting`) |
| Electrical, #41 | Ohm's Law (`ohms-law`); Circuit Studio (`circuit-studio`); Kirchhoff Circuit (`kirchhoff-circuit`); DC Wire Voltage Drop (`dc-wire-voltage-drop`); Electrical Divider (`electrical-divider`); RC Transients (`rc-transients`); RL Transients (`rl-transients`); RLC Impedance (`rlc-impedance`); AC Power Factor (`ac-power-factor`); Speaker Impedance (`speaker-impedance`) |

The README records three Coming Soon placeholders; do not infer their identities without checking the current registry. All 36 active calculators are integrated in Design Studies. Unit conversions are shared infrastructure; a separate general-purpose unit-conversion page is not evidenced by the current calculator directory.

### Engineering Workflows: four merged, one preview

| Workflow | Scope and key limitations |
| --- | --- |
| [Fluid System Designer](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/fluid-system-workflow.md) (`workflows/fluid-system.html`, #44) | 1–8 serial segments; prescribed flow, Darcy–Weisbach/fittings/Colebrook, open reservoir transfer or recirculating loop, head/pump duty, comparison and sensitivity. Open boundary assumes equal surface pressures/negligible surface velocity. Does not solve pump curves, NPSH, branching or transients. Benchmark 24 L/min with +3.5 m lift: 4.95343 m head, 29.8335 W shaft power. |
| [Shaft & Bearing System Designer](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/shaft-bearing-workflow.md) (`workflows/shaft-bearing.html`, #45) | Uniform circular solid/hollow shaft between simple radial bearings, up to eight signed two-plane point loads and balanced torque pair, reactions, bending/torsion/von Mises, deflection, twist, mass, individual basic L10 ratings. Nominal elastic model; not fatigue design or comprehensive bearing selection. Reference 40 mm shaft: 1,200/800 N reactions, 48.279 MPa equivalent stress, 0.33128 mm peak displacement. |
| [Beam Design Studio](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/beam-studio.md) (`workflows/beam-studio.html`, #49) | Graphically editable prismatic Euler–Bernoulli beam, up to 20 point loads, uniform interval loads and couples; pin/roller including overhangs, or single end clamp. Piecewise shear/moment/curvature, one-sided station values, extrema and stress. No general FEA. 4 m worked case reactions 5.3625/5.6375 kN, peak moment 8.580 kN·m, peak displacement 2.22011 mm downward. |
| [Fluid Power System Designer](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/fluid-power-studio.md) (`workflows/fluid-power.html`, #50) | Double-acting hydraulic/pneumatic actuator forward/inverse sizing, distinct working/opposing pressures, optional resisting friction, motion-cycle timeline, flow and power/air demand, optional rod buckling screening. Distinguishes hydraulic gauge-pressure forces and pneumatic absolute-state air demand. 50 mm bore, 20 mm rod benchmark: 11.28617 kN extending and 9.30697 kN retracting in hydraulic case. Not a comprehensive transient circuit simulator. |
| [Building Thermal System Designer](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/51) (`workflows/building-thermal.html`, #51) | Preview only. One rectangular conditioned zone, assemblies/openings/air exchange, preliminary steady-state sensible heating, graphical envelope and layer editor, alternatives and sensitivity, reports. See Section 10. |

## 9. Pull request ledger

This ledger records **all 51 numbered PRs** returned by GitHub on Dec 14. Dates are UTC merge dates; open/closed-unmerged entries are labeled. The linked PR is the authoritative detailed record. Planning PR numbers used in old chat sometimes differ from actual GitHub numbers. All rows other than #13 and #51 were merged at the captured baseline.

| PR | Merge / status | Change and historical significance |
| --- | --- | --- |
| [#1](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/1) | Aug 22 | Centralized `engineering-units.js`; removed duplicate legacy unit/material sources, kept bolt-specific database. |
| [#2](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/2) | Aug 24 | README overhaul and dedicated shared engineering-units reference. |
| [#3](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/3) | Aug 24 | Six → ten calculators: buckling, bending, bearing life, factor of safety. |
| [#4](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/4) | Aug 24 | Restored standard content sections on four new calculators. |
| [#5](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/5) | Sep 13 | Standardized theory, content structure and shared KaTeX rendering. |
| [#6](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/6) | Sep 17 | Corrected KaTeX multiplication dots and standardized example ordering. |
| [#7](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/7) | Sep 17 | Vitest-based engineering and shared core regression foundation. |
| [#8](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/8) | Sep 17 | Formal architecture and calculator development guide. |
| [#9](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/9) | Sep 17 | Audited/refactored all ten calculators against formal architecture. |
| [#10](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/10) | Oct 8 | Standard metadata IDs, descriptions, keywords, relationships and planned status. |
| [#11](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/11) | Oct 8 | Press Fit (Lamé dissimilar-material model, diametral interference) and Fillet Weld (AISC J2 direct loading). |
| [#12](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/12) | Oct 10 | Helical spring and thread strength; 14 active tools. |
| [#13](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/13) | Closed, unmerged | Duplicate WIP spring PR; do not count as a second implementation. |
| [#14](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/14) | Oct 10 | Premium shared design system foundation. |
| [#15](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/15) | Oct 10 | Hero search, responsive catalog card grid and improved discovery. |
| [#16](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/16) | Oct 10 | Mobile input/result priority before full theory. |
| [#17](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/17) | Oct 10 | About, Engineering References, Methodology & Limitations pages. |
| [#18](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/18) | Oct 10 | Compact mobile calculation context before inputs. |
| [#19](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/19) | Oct 10 | Rebrand as Formula Foundry using approved brand kit. |
| [#20](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/20) | Oct 10 | Shared brand/header/navigation on calculator pages. |
| [#21](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/21) | Oct 10 | Rendered governing equation and complete mobile input summary. |
| [#22](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/22) | Oct 12 | 70ch theory width and equation/table overflow containment. |
| [#23](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/23) | Oct 12 | Initial calculation report generation across active tools. |
| [#24](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/24) | Oct 12 | Multi-calculation Project Report plus Hertz, differential expansion, cylinder force, thick cylinder; 18 tools. |
| [#25](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/25) | Oct 13 | Report pagination, contact diagrams and six shared beam sections. |
| [#26](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/26) | Oct 26 | Design Studies foundation: two pure-engine adapters, saved scenarios, comparisons, sweeps, report snapshots. |
| [#27](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/27) | Oct 27 | Reusable interactive SVG foundation and beam deflection controls. |
| [#28](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/28) | Oct 29 | Design Studies grows from two to seven calculators. |
| [#29](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/29) | Nov 3 | Documentation refresh: implemented features, static/local-storage boundaries. |
| [#30](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/30) | Nov 3 | Workspace philosophy and purpose-first product direction. |
| [#31](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/31) | Nov 4 | Engineering theory, equations, assumptions and diagrams for studies. |
| [#32](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/32) | Nov 5 | Shared SVG registry and all 18 calculator graphics. |
| [#33](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/33) | Nov 6 | All 18 Design Study integrations, shared engines and comparison compatibility. |
| [#34](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/34) | Nov 6 | Material property traceability, corrections, expansion to 18 presets and source metadata. |
| [#35](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/35) | Nov 8 | Fixed intermittent KaTeX rendering/script-readiness behavior. |
| [#36](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/36) | Nov 21 | GitHub Actions CI, full Vitest suite on PR/push to main. |
| [#37](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/37) | Nov 21 | Root `AGENTS.md`: persistent, concise coding-agent rules. |
| [#38](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/38) | Nov 21 | Structured Shaft Torsion report data including signed stress/twist and numeric outputs. |
| [#39](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/39) | Nov 21 | Portable Project Report schema-v1 JSON export/import with non-destructive validation. |
| [#40](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/40) | Nov 22 | Eight fluid, thermal, power and mounting tools: 26 total; shared SI engines and connected fluid handoffs. |
| [#41](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/41) | Nov 22 | Ten electrical tools: 36 total, including interactive Circuit Studio and shared study/report engines. |
| [#42](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/42) | Nov 22 | Engineering Graphics 2.0, all 36 accounted for. |
| [#43](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/43) | Nov 22 | Audit all 36 worked examples, replace 18 prose-only examples with verified numerical derivations. |
| [#44](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/44) | Nov 22 | Fluid System Designer, first integrated workflow. |
| [#45](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/45) | Nov 29 | Shaft & Bearing System Designer, second workflow. |
| [#46](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/46) | Nov 29 | Platform Experience 1.0: workflow hub, counts, discovery, navigation and usability audit. |
| [#47](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/47) | Nov 30 | Formula Foundry Studio shell across 45 then-existing pages. |
| [#48](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/48) | Nov 30 | Restored Formula Foundry brand identity in Studio. |
| [#49](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/49) | Dec 3 | Beam Design Studio, third workflow, directly editable physical model. |
| [#50](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/50) | Dec 8 | Fluid Power System Designer, fourth workflow, actuator and cycle designer. |
| [#51](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/pull/51) | Open, Dec 12 | Building Thermal System Designer, fifth workflow in preview; independent UAT Dec 14. |

## 10. Current handoff: Building Thermal System Designer

**This section describes an open branch, not released main-branch functionality.** Verify PR status before any work. [Feature preview](https://engineering-calcs-pro-git-feature-buil-9c7887-lahey-engineering.vercel.app/workflows/building-thermal.html) may require authorized Vercel authentication. Do not change preview protection merely to make testing easier.

### Feature scope and engineering architecture

A rectangular single-zone building editor supports four wall faces, roof/ceiling, floor, and individual windows/doors. Openings deduct their area once from the parent wall, inherit its boundary and use whole-product U. Outdoor, adjacent-space and adiabatic boundaries are supported. The graphical workspace includes axonometric and elevation views, face/opening selection and exact placement, shared or independent assemblies, layered series paths and parallel area paths. Resizing protects existing openings. Eight independent alternatives, bounded edit history, thickness/infiltration sweeps, criteria, local and portable projects, and schema-v1 Project Reports are included.

Core entry points from PR #51: `BuildingThermalModel.validate`, `solveAssembly`, and `solve`. Canonical SI model and existing `computeInsulation()` and `computeWallHeatTransfer()` are reused. Physical inputs drive the solver; all diagrams and reports derive from that model. Physical changes invalidate solved results and report eligibility. Unit changes should preserve physics. Failed design requirements may still be valid reportable results.

Engineering equations in plain notation:

- Series path resistance: `R_p = R_si + sum(R_j) + R_se`, where a layer uses `t/k` or entered area resistance.
- Parallel paths: `U_eff = sum(f_p / R_p)`; `R_eff = 1/U_eff`.
- Transmission: `Q_i = U_i A_i (T_in - T_boundary)`; heat leaving the zone is positive; distinguish gross losses, gains and signed net demand.
- Operating infiltration with ACH: `Vdot = n V / 3600` (m³/s); entered volumetric flow is an alternative.
- Separate mechanical outdoor air: `rho cp Vdot_oa (1 - effectiveness) (T_in - T_out)`; total-outdoor-air mode replaces separate streams and does not receive recovery credit.
- Period energy is delivered sensible load at the stated conditions for the user-entered duration; optional efficiency/COP is a user input, not equipment selection.

Reference material presets in the branch: EnergyPlus v24.2.0 GP01 gypsum, PW03 plywood and IN02 cavity insulation; workshop examples use illustrative values. No detailed ground coupling, 2D thermal bridges, latent or solar loads, seasonal consumption prediction, code compliance or equipment sizing. Costs and linear thermal bridges were deferred. Keep the boundary explicit in UI/reporting.

### Implementation checkpoints and verification

| Checkpoint | Commit | Contents |
| --- | --- | --- |
| Engineering foundation | `8f5d04e` | SI model, geometry, assemblies, air exchange, independent benchmarks |
| Graphical modeling | `a9e3f8b` | Views, selection/placement, inspector, shared and local constructions, bounded history |
| Integrated workspace | `e0e8c0f` | Results, alternatives, sweeps, discovery, persistence, report integration |
| Verification | `822969f` | Three reproducible examples, touch/desktop journeys, print review, docs and visual refinement |

PR-reported verification: 1,124 tests passing across 70 files (compared with 1,044 across 66 at #50); independent rational-arithmetic worksheet; five local Chromium journeys including desktop, mobile emulation down to 320 CSS px, keyboard, comparisons, sensitivity, JSON round-trips; regression journeys for all four earlier workflows. CI/Vercel check reported passed. The coding environment could not directly interact with the protected preview due to a proxy 403, so local browser tests were not the same as deployed preview UAT. Firefox, WebKit and real touch devices were not tested by that PR.

PR worked-example benchmarks (distinct from the independent UAT case below):

| Example | Wall effective R (m²·K/W) | U (W/m²·K) | Opaque wall load (W) | Heating (W) |
| --- | ---: | ---: | ---: | ---: |
| 100 mm insulated wall | 2.720000 | 0.367647059 | 838.235294 | 3409.985294 |
| 200 mm insulated wall | 5.220000 | 0.191570881 | 436.781609 | 3008.531609 |
| 85% cavity / 15% timber | 2.198260870 | 0.454905063 | 1037.183544 | 3608.933544 |

Reference base transmission 2254.235294 W, infiltration 1005 W and mechanical ventilation 150.75 W after 75% recovery. Total 11,635.35 BTU/h. Do not mix these values with the separate New Hampshire workshop acceptance-test inputs.

### Independent exploratory UAT — December 14, 2026

Sean requested an independent, first-time-user evaluation of the actual graphical Vercel preview. Instructions were to avoid initially inspecting GitHub, source or automated tests, use visible controls/help and ordinary browser behavior, document difficulties even if eventually resolved, and avoid code changes or deployment modifications. Authorized browser sign-in was used to permit access. The recovered report is `Formula_Foundry_Independent_UAT.pdf`, a separate project artifact. This handover uses its retrieved findings, not a new execution or full transcript of that UAT; consult the original report for complete test inputs, screenshots and exact reproduction steps.

Recovered findings for a hypothetical detached New Hampshire automotive workshop:

- Baseline heating requirement **20,754.83 BTU/h (6.083 kW)**. Independent benchmark agreed to displayed precision.
- Dominant contributions: infiltration 28.6%, doors 21.0%, opaque walls 21.0%.
- Infiltration alternative saved 14.30%; shared-wall R upgrade saved 8.39%.
- Shared assemblies could affect four named walls; duplicating a surface enabled local assembly changes. Layered paths could be reordered/removed. An independent parallel-path case (75% R-20, 25% R-5) yielded U = 0.0875, effective R = 11.4286, and 1,443.75 BTU/h (in the case's US customary units).
- Core geometry, envelope/opening editing, air exchange, solving, alternatives, web report, local save/reload, navigation and notes persistence worked in the tested journey.
- Release recommendation in the recovered UAT: approve as a preview for preliminary single-zone heating studies, with improvements to configuration traceability and opening validation. This is not Sean's explicit merge authorization or proof of comprehensive release readiness.

| Finding | Recovered issue | Proposed next step (not yet implemented) |
| --- | --- | --- |
| FF-01 | Comparison omits individual non-south-wall changes. | Confirm exact reproduction and ensure every affected face/assembly change is visible, including shared/local assembly changes. Add regression. |
| FF-02 | Cramped opening controls; relevant validation separated from controls. | Inspect at affected viewport; make exact editing and validation discoverable and colocated without sacrificing graphical placement. |
| FF-03 | Recovery message incorrectly says zero-to-one. | Align validation message with actual user-facing percent/fraction control and accepted domain; test endpoints and unit/display behavior. |
| FF-04 | Reload resets display units and elevation view. | Decide which preferences belong in persisted UI/project state; preserve valid local preferences without modifying canonical physical model or report data. |

Independent UAT did **not** cover print/PDF, portable JSON, mobile, accessibility, parametric studies, broader model limits and several report scenarios. Some of those were covered by the coding agent's local tests; that is valuable but does not erase the independent preview coverage gap. Verify findings against the exact preview/head before opening a fix. No source changes or PR status changes were made by this handover.

**Recommended immediate resume point:** review #51 and the original UAT report with Sean; decide whether to fix the four items on the existing feature branch before merge or accept them explicitly as follow-up issues. Prioritize FF-01/FF-02 because they affect the user's ability to understand changes and operate the editor. Perform targeted regressions, full test suite and deployed browser recheck before requesting explicit approval. If #51 has already merged by the time this document is read, reassess status and do not modify an obsolete branch blindly.

Feature evidence: [engineering spec](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/822969fc962bcab6fb34d5bb5393c6207b9c8c54/docs/building-thermal-studio.md), [checkpoint record](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/822969fc962bcab6fb34d5bb5393c6207b9c8c54/docs/building-thermal-progress.md), [reference worksheet](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/822969fc962bcab6fb34d5bb5393c6207b9c8c54/tests/fixtures/building-thermal-reference.py), [browser runner](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/822969fc962bcab6fb34d5bb5393c6207b9c8c54/tests/browser/building-thermal.py), [screenshot gallery](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/822969fc962bcab6fb34d5bb5393c6207b9c8c54/docs/building-thermal-screenshots/README.md), [CI run](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/actions/runs/48934452063).

## 11. Roadmap, priorities and guardrails

This is a synthesis of established direction and recommended sequencing, **not a newly approved feature backlog**. The README's development priorities are ongoing improvements rather than release promises.

| Horizon | Direction | Decision gate |
| --- | --- | --- |
| Immediate | Review and close #51 appropriately; address UAT findings and preserve engineering/reporting behavior. | User-approved disposition of findings and merge. |
| Near term | Strengthen existing Studio workflows and consistency; audit real user journeys and calculation report quality. | Evidence of actual UX gap, engineering issue or user value. |
| Next product layer | Expand connected engineering workflows where the problem justifies multi-relation analysis; reuse common physical model, selection/inspector, sensitivity, persistence and snapshot contracts. | Define scope, equations, references, limitations, independent benchmarks and interaction journey before coding. |
| Cross-workflow coherence | Explore shared typed model contracts and explicit value transfer, saved/revisable projects and richer report provenance. | Establish requirements and migration/backward-compatibility plan; avoid speculative generic architecture. |
| AI pilot | Natural-language intake → validated structured input model for one existing workflow; require confirmations and deterministic tool results. | Approved API/backend/privacy/security/cost architecture, schema, validation tests and a manual fallback. |
| Commercial exploration | Professional report/export features, useful component selection/procurement links, possible accounts/sync and monetization. | Real user value, licensing/data provenance, actual business terms, operating costs and security review. |

### Candidate selection

The Excel backlog remains a useful ideation source, not an automatic queue. Compare every candidate against the current 36 calculators and four/five workflows. Avoid duplicates such as reintroducing springs, thread strength, press fit, fillet weld or already covered Hertz/thermal/beam tools. Consider whether a genuinely new calculator, an extension of an existing model, a Design Study or a connected workflow solves the user need best. The shaft fatigue/real bearing selection ideas from August are possible gaps, but are not approved feature commitments. The specific next major workflow after #51 has not been recovered/confirmed.

### Business, technical and engineering boundaries

Do not assume the project has users, revenue, vendor partnerships, domain ownership, license rights, commercial pricing, or a deployed AI service. The live README says the project is unlicensed; `package.json` historically says ISC. Resolve this discrepancy explicitly with the owner before licensing/distribution decisions. A public repository is not automatically an open-source license grant. Do not publish employer data, proprietary workbook material, customer information, API keys or unrelated personal context. If expanding into real engineering procurement, model supplier provenance and availability distinctly from calculation validity. For future user-facing AI, keep credentials server-side, require explicit consent for external actions and make uncertainty/assumptions visible. No silent automated engineering decision making.

## 12. How to work with Sean and prepare PRs

Sean understands engineering and expects technically substantive reasoning. Explain unfamiliar software concepts in plain language, but do not oversimplify mechanics or math. He values direct, structured and practical discussion, including pushback when a calculation or design choice is unsound. He wants to understand what was implemented, what the trade-offs are and what the coding agent will do, not merely receive generic advice. The purpose of the project is both building a real platform and learning to use AI development workflows efficiently.

### PR workflow checklist

1. Confirm task, current branch/PR context, and whether this is planning, implementation, review or merge. Read `AGENTS.md` and only relevant docs; inspect actual code and tests rather than relying solely on this history.
2. State the engineering objective, supported physical cases, equations, reference sources, input domains, assumptions and exclusions. For UX work, specify a real user journey and expected interactions.
3. Identify shared components and affected integrations. Avoid unintended changes to existing validated calculators, registry counts/routes, reports, studies and snapshots. Write a tight scope including explicit non-goals.
4. Use a dedicated branch. For larger work, divide into logical checkpoints: engineering foundation/known answers; interface and diagram; integrated persistence/discovery/report; final verification. This pattern worked in #49–#51. Do not fragment tiny work into unnecessary PRs.
5. Implement, run targeted and full tests, and collect independent benchmarks and browser evidence. Test negative/zero/boundary cases as appropriate, unit conversions, responsive layout, keyboard/touch where relevant, print/JSON/persistence where affected. Never claim untested browsers/devices passed.
6. Include concise docs and reproducible examples. Use screenshots to demonstrate engineering interactions; inspect actual print pages for report changes. Document failures and limitations, including preview access restrictions.
7. Open/update a focused PR. Report changed files, test counts/commands, benchmarks, engineering assumptions, evidence, remaining risks, branch/commit and PR link. Review diff and CI/Vercel status before requesting approval. Do not push directly to `main`, merge or deploy without explicit authorization.
8. After merge, verify final state and update continuity notes with the decision, not an entire transcript. If a proposed PR is superseded, say so rather than rewriting history.

### Review standard

A green CI run is necessary but not sufficient. Ask whether the equations and assumptions match the intended physical problem; whether expected values are independently derived; whether the UI exposes those assumptions; whether the same physical model drives graphics, calculations and report; whether invalid/stale values can sneak into saved reports; whether units, precision, local save, import/export and older data remain correct; whether the graphical workflow can be learned by a first-time user without reading source; and whether any scope was silently added or deferred. A PR description is a claim to examine, not independent proof. Prefer reproducible issues and targeted fixes over indiscriminate redesigns.

## 13. Reusable prompts and continuity process

### Prompt A — start a fresh planning or review chat

```text
You are my technical development partner for Formula Foundry (formerly Engineering
Calcs Pro), a static browser engineering workspace. Read the Project source
FORMULA_FOUNDRY_MASTER_HISTORY.md and connect to
https://github.com/laheyengineering-lab/Engineering-Calcs-Pro. Read the current
AGENTS.md, README and the relevant architecture/feature docs. Verify current main,
open PRs and the branch in question; distinguish history from current facts.

I am a mechanical engineer learning AI-assisted software development and acting
as product owner. Preserve the established engineering-correctness, verified
worked-example, shared deterministic solver, Studio UX and report principles.
Do not restart architecture discussions or propose duplicates of shipped tools.
Do not add an LLM provider, backend, dependency or major architecture change
without explicit approval. Keep changes reviewable and scope appropriate.

First give me a concise state-of-project recap: what is shipped, what is open,
what has changed since the handover, any outstanding findings and the most
logical next decision. Then work on my actual task. Clearly distinguish facts,
assumptions and recommendations; give me an actionable plan or coding-agent
prompt when requested. Do not merge, deploy or modify code unless I authorize it.
```

### Prompt B — coding-agent PR brief template

```text
Task: [specific engineering or UX problem]
Base / branch: [verify current main or existing approved feature branch]
Read AGENTS.md and relevant docs/tests; consult master-development-history.md for
historical context, not as a substitute for current code.

Engineering scope: [governing models/equations, inputs, outputs, units, sign,
references, supported cases, limitations, independent known answers]
User journey: [how a first-time user discovers, edits, solves, compares, saves
and reports where relevant; exact and graphical controls]
Reuse: [existing shared core, engines, registry, SVG, study/report integration]
Non-goals: [do not change unrelated formulas, routes, schemas, branding, deps]
Acceptance: [targeted known-answer/edge tests, full npm test, graphical browser
journeys, responsive/keyboard checks, print and JSON if affected, documentation]

Use a dedicated branch or update the specified PR. Keep changes scoped and
reviewable; preserve existing behavior and backwards compatibility. Report
actual results, screenshots/evidence, engineering assumptions and unresolved
risks; include PR link. No direct push to main, merge, or unauthorized deploy.
```

### Prompt C — independent graphical acceptance

```text
Act as an independent software QA engineer and technically knowledgeable
first-time user. Use the actual authorized graphical browser and feature
preview, not merely fetched HTML. Initially do not inspect the repository,
automated tests or internal functions. Work from the visible UI and public help.
Document problems as encountered even if you eventually find a workaround.

Use an independently specified engineering problem and compute expected results
without relying on the implementation. Exercise model creation, editing,
validation, results, alternatives, report, save/reload and selected portability
and accessibility paths appropriate to the task. Record environment, exact input
case, reproducible findings, expected versus actual behavior and coverage gaps.
Do not change source, deployment settings or PRs. If access requires sign-in,
request authorized user assistance. Deliver a release recommendation distinct
from authorization to merge.
```

### Prompt D — deepen this historical archive in ChatGPT Work

```text
I have reached the length limit of the original ChatGPT Project conversation
“AI Web Coding.” I need to recover as much of the historical transcript as is
available and reconcile it with the repository and the existing source file
FORMULA_FOUNDRY_MASTER_HISTORY.md. Use the current document as the baseline.
Read only project-related chats/files and authorized repository resources. If
full conversation history is inaccessible, report that limitation rather than
inventing history. If I supply an exported transcript, use it as the primary
historical source. Recover missing exact dates, early decisions, model/tool
choices, original requirements and abandoned plans. Append or correct the
master document with traceable evidence and an explicit change log. Preserve
all verified PR history and distinguish open vs released code. Produce a single
updated Markdown document suitable for ChatGPT Project Sources and GitHub.
Exclude unrelated personal data, secrets, proprietary workbook contents and
credentials. Do not upload to GitHub or alter code unless I ask separately.
```

### Keeping continuity after the original conversation reaches its limit

Use the ChatGPT Project source and optionally commit the same Markdown to `docs/master-development-history.md` in GitHub via a documentation-only PR. Keep `AGENTS.md` concise and current rather than stuffing it with historical narrative. A short link to this document can be added later if approved. The history should be reference material, not mandatory reading for every trivial coding task. In a new planning chat, supply Prompt A; in a coding task, use the relevant parts of Prompt B and live docs. Maintain a short update at significant merges, strategy shifts or unresolved engineering findings. Do not attempt to reconstruct every small interaction each time.

Suggested update format:

```text
Date (UTC/local noted):
PR / branch / commit:
Decision and rationale:
What changed (engineering and UX):
Verification and independent known answers:
Outstanding risks / next owner decision:
Sources:
```

## 14. Evidence, limitations and maintenance

### Verified repository sources

Repository read-only inspection on Dec 14 included metadata, main and feature branch SHAs, PR list (all 51 entries), root and docs/workflows/calculator directories, early pre-PR commits, README, AGENTS, package metadata, calculator architecture/development guide, branding, Design Studies, reporting and Studio docs. Detailed selected PR bodies included #26, #34, #44, #45, #49, #50 and #51. Repository URLs and PR links are embedded throughout. The earlier commits were retrieved from the GitHub commit collection through Aug 22. No modifications were made. Main baseline is pinned at [`d69b689`](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/tree/d69b689b0694fa1ab19472e130e0cf7aec9c1229); feature baseline [`822969f`](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/tree/822969fc962bcab6fb34d5bb5393c6207b9c8c54).

Other key repository guides: [Design Studies](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/design-studies.md), [reporting](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/reporting.md), [interactive diagrams](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/interactive-diagrams.md), [engineering units](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/engineering-units.md), [worked-example audit](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/worked-example-audit.md), [Graphics 2.0 audit](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/engineering-graphics-2-audit.md), [fluid/thermal calculator reference](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/fluid-thermal-practical-calculators.md), [electrical calculators](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/main/docs/electrical-calculators.md).

### Recovered project context

- “AI Web Coding” (begun July 14, 2026; reached conversation length limit Dec 14): original motivation, Phase -1, initial deployment, early UI and workflow vision, Excel analysis and constraints. Partial recovered context only, not complete raw transcript.
- “Engineering Workflow Platform” (Aug 21): shaft/bearing vertical slice, centralized Engineering Model concept, future LLM interpreter/tool architecture.
- “Analyze Calculator Additions” (Oct 8): existing calculator review and formal development guide.
- “Engineering Name Ideas” (Oct 10): naming criteria, candidate names, long-term engineering report/micro-SaaS identity.
- “Assess Formula Foundry Strategy” (Nov 10): CalcTree competitor, AI integration ambition, coding quota and cost concerns.
- “Codex Setup Guide” (Nov 17 onward): agent setup, #38/#39 review, model effort and allowance observations.
- “Test heating load” (Dec 14): independent graphical preview UAT; recovered `Formula_Foundry_Independent_UAT.pdf` findings. Keep the original evidence artifact alongside this document if available and appropriate.

### Known gaps and decisions made in preparing this handover

- A complete chronological message-by-message transcript, all exact historical model names, early rejected designs and private reasoning were not available from the recovered context. No fabricated history fills those gaps. An exported transcript or authorized Work session with actual access can improve the archive; Work itself does not guarantee access to a saturated chat.
- Repository inspection was broad but not a line-by-line code or engineering validation of all 36 calculators. The handover records PR claims and current documented behavior; it did not run the code or independently verify all equations.
- The original UAT PDF was available as retrieved findings, not fully re-reviewed for this handover. Exact issue severity labels and complete reproduction steps should be taken from that PDF, not invented.
- The December 14 repo snapshot will age. Update current-state facts after checking the live branch. Historic merge dates and design rationales should remain stable unless evidence corrects them.
- The choice of one Markdown file, the suggested repository path, prioritization of #51 findings and the future roadmap sequencing are editorial/recommendation decisions, not new user-approved product requirements. No GitHub upload, PR creation, merge or deployment occurred.
- The document is intentionally scoped to project history. It excludes unrelated personal facts, sensitive employer details, credentials and workbook contents, so it is suitable for review before adding to the public repository. Review prior to public publication; keep private sources separate.

### Document change log

| Version | Date | Update |
| --- | --- | --- |
| 1.0 | Dec 14, 2026 | Initial reconstruction from project context, repository history through PR #51, architecture docs and recovered independent UAT; establishes handoff and continuity prompts. |

**End of baseline.** Future agents: verify, build on what exists, preserve engineering trust, and move Formula Foundry toward an integrated engineering workspace rather than a larger collection of disconnected formulas.

### Development automation pilot and infrastructure

Disposable PR #53 demonstrated subscription-backed Codex implementation, automatic review, two commit-specific Work graphical acceptance runs and a manual corrective handoff. CI completion, Vercel completion and implementation mentions did not establish an automatic correction loop. The infrastructure based on main 3fc7045 introduces an initially disabled, owner-started roadmap and deterministic GitHub Actions coordination. Sean launches Codex and controls merges. Work tests exact previews. Live bot-comment delivery and production progression require supervised verification. [Pilot evidence and operating guide](development-automation.md)
