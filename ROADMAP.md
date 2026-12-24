# Formula Foundry development queue

Sean authorizes the ordered scope below. Starting the campaign requires manual Architect dispatch on main. Completion requires a verified merge and production smoke evidence in the assignment Issue.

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
    "id": "FF-005",
    "title": "Linear Tolerance Stack Studio",
    "spec": "docs/roadmap/linear-tolerance-stack.md",
    "dependencies": [
      "FF-004"
    ],
    "status": "complete",
    "authorized": true,
    "model": "SOL",
    "effort": "High",
    "branch": "feature/ff-005-linear-tolerance-stack",
    "acceptance": "docs/roadmap/linear-tolerance-stack.md#independent-acceptance"
  },
  {
    "id": "FF-006",
    "title": "Engineering Project Revision Comparison",
    "spec": "docs/roadmap/revision-comparison.md",
    "dependencies": [
      "FF-005"
    ],
    "status": "queued",
    "authorized": true,
    "model": "SOL",
    "effort": "High",
    "branch": "feature/ff-006-revision-comparison",
    "acceptance": "docs/roadmap/revision-comparison.md#independent-acceptance"
  }
]
```
