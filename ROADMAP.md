# Formula Foundry development queue

Sean authorizes the ordered scope below. Starting the campaign requires manual Architect dispatch on main. Completion requires a verified merge and production smoke evidence in the assignment Issue.

FF-005 was superseded by FF-007 and FF-008 at owner review. PR #69 closed unmerged. Its ID is reserved and conveys no release credit. Follow dependencies in the order below.

```json
[
  {
    "id": "FF-001",
    "title": "Bolted Joint Design Studio",
    "spec": "docs/roadmap/bolted-joint-studio.md",
    "dependencies": [],
    "status": "complete",
    "authorized": true,
    "model": "SOL",
    "effort": "High",
    "branch": "feature/ff-001-bolted-joint-studio",
    "acceptance": "docs/roadmap/bolted-joint-studio.md#independent-acceptance"
  },
  {
    "id": "FF-002",
    "title": "Connected Engineering Projects",
    "spec": "docs/roadmap/platform-integration.md",
    "dependencies": [
      "FF-001"
    ],
    "status": "complete",
    "authorized": true,
    "model": "Astra",
    "effort": "High",
    "branch": "feature/ff-002-platform-integration",
    "acceptance": "docs/roadmap/platform-integration.md#independent-acceptance"
  },
  {
    "id": "FF-003",
    "title": "Engineering AI Readiness",
    "spec": "docs/roadmap/ai-readiness.md",
    "dependencies": [
      "FF-002"
    ],
    "status": "complete",
    "authorized": true,
    "model": "Astra",
    "effort": "High",
    "branch": "feature/ff-003-ai-readiness",
    "acceptance": "docs/roadmap/ai-readiness.md#independent-acceptance"
  },
  {
    "id": "FF-004",
    "title": "Mobile and Print QA Evidence",
    "spec": "docs/roadmap/mobile-print-evidence.md",
    "dependencies": [
      "FF-003"
    ],
    "status": "complete",
    "authorized": true,
    "model": "SOL",
    "effort": "High",
    "branch": "feature/ff-004-mobile-print-evidence",
    "acceptance": "docs/roadmap/mobile-print-evidence.md#independent-acceptance"
  },
  {
    "id": "FF-010",
    "title": "Calculator Trust and Verification",
    "spec": "docs/roadmap/calculator-trust-and-verification.md",
    "dependencies": [
      "FF-004"
    ],
    "status": "complete",
    "authorized": true,
    "model": "SOL",
    "effort": "Medium",
    "branch": "feature/ff-010-calculator-trust-and-verification",
    "acceptance": "docs/roadmap/calculator-trust-and-verification.md#independent-acceptance"
  },
  {
    "id": "FF-011",
    "title": "Workbench Usability and Guided Project",
    "spec": "docs/roadmap/workbench-usability.md",
    "dependencies": [
      "FF-010"
    ],
    "status": "complete",
    "authorized": true,
    "model": "SOL",
    "effort": "Medium",
    "branch": "feature/ff-011-workbench-usability",
    "acceptance": "docs/roadmap/workbench-usability.md#independent-acceptance"
  },
  {
    "id": "FF-012",
    "title": "Engineering Decision Checks",
    "spec": "docs/roadmap/engineering-decision-checks.md",
    "dependencies": [
      "FF-011"
    ],
    "status": "complete",
    "authorized": true,
    "model": "SOL",
    "effort": "Medium",
    "branch": "feature/ff-012-engineering-decision-checks",
    "acceptance": "docs/roadmap/engineering-decision-checks.md#independent-acceptance"
  },
  {
    "id": "FF-007",
    "title": "Limits and Fits Calculator",
    "spec": "docs/roadmap/limits-and-fits.md",
    "dependencies": [
      "FF-012"
    ],
    "status": "complete",
    "authorized": true,
    "model": "SOL",
    "effort": "High",
    "branch": "feature/ff-007-limits-and-fits",
    "acceptance": "docs/roadmap/limits-and-fits.md#independent-acceptance"
  },
  {
    "id": "FF-008",
    "title": "Assembly Fit and Tolerance Studio",
    "spec": "docs/roadmap/assembly-fit-studio.md",
    "dependencies": [
      "FF-007"
    ],
    "status": "complete",
    "authorized": true,
    "model": "Astra",
    "effort": "High",
    "branch": "feature/ff-008-assembly-fit-studio",
    "acceptance": "docs/roadmap/assembly-fit-studio.md#independent-acceptance"
  },
  {
    "id": "FF-006",
    "title": "Engineering Project Revision Comparison",
    "spec": "docs/roadmap/revision-comparison.md",
    "dependencies": [
      "FF-008"
    ],
    "status": "complete",
    "authorized": true,
    "model": "SOL",
    "effort": "High",
    "branch": "feature/ff-006-revision-comparison",
    "acceptance": "docs/roadmap/revision-comparison.md#independent-acceptance"
  },
  {
    "id": "FF-009",
    "title": "ISO and ASME Fit Reference",
    "spec": "docs/roadmap/standards-fit-reference.md",
    "dependencies": [
      "FF-006"
    ],
    "status": "queued",
    "authorized": true,
    "model": "Astra",
    "effort": "High",
    "branch": "feature/ff-009-standards-fit-reference",
    "acceptance": "docs/roadmap/standards-fit-reference.md#independent-acceptance"
  }
]
```
