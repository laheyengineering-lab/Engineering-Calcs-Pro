# Engineering Project Revision Comparison

Help an engineer explain what changed between two saved FF-002 analysis revisions. Start with the existing shaft-to-bearing and fluid-to-pump examples. Reuse existing immutable records and schema-1 report capture. Keep the comparison read-only and local. No new persistence architecture, automatic propagation or engineering recommendations.

## Implementation checkpoints

1. Select two revisions of the same analysis by stable identity. Display order, source revision, assumptions, transfer freshness and unit context. Match fields by stable semantic ID and compatible meaning. Clearly identify additions, removals, missing provenance and incompatible solver versions. Never infer identity from display labels or treat missing data as zero.
2. Compare unrounded canonical values in a common display unit. Show before, after and signed difference. For positive baselines show 100 × (after − before) / before. Suppress percentages for zero or negative baselines, incompatible quantities and invalid results. Distinguish unit-only changes from physical edits and highlight changed assumptions.
3. Provide a compact mobile comparison, accessible change indicators and printable frozen comparison with revision references. Preserve old files and snapshots. Test cancel, import, stale transfers, duplicate labels and invalid data. Include a worked example, targeted regression tests and npm test.

## Independent acceptance

At fixed 2 L/s change pressure rise from 100 to 150 kPa. Hydraulic power goes from 200 to 300 W (+100 W, +50%). Reverse the comparison for −100 W and approximately −33.33%. Re-express 100 kPa as 1 bar for zero physical change. At fixed radial ball bearing rating 10 kN, compare equivalent loads 1 and 2 kN for L10 of 1000 and 125 million revolutions (−87.5%). Check a zero baseline without division, missing fields and an incompatible pair. Inspect desktop, phone and print after a third revision. Verify comparison never mutates accepted transfers or earlier reports.
