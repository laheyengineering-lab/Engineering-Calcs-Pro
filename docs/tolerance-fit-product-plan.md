# Geometry-first fits and tolerance development proposal

December 24, 2026 — Sean's product review of FF-005 PR #69 found the default signed-opening/gap workflow unintuitive despite technical QA acceptance. The generic exact-decimal 1D engine is valuable for a shoulder, spacer or axial dimension chain; distinguish that model from cylindrical size fit, bore alignment and insertion. Preserve its existing route, saves and reports, but make physical assembly selection the normal entry point.

## Competitive research

- [Machining Doctor](https://www.machiningdoctor.com/calculators/tolerances/) and [AmesWeb](https://amesweb.info/fits-tolerances/iso-preferred-fits-tolerances-calculator.aspx): code selection, actual limits and fit classifications; fast lookup.
- [ME Virtuoso](https://mevirtuoso.com/fit-calculator/): forward and reverse fit design with explicit goals.
- [Sigmetrix EZtol](https://www.sigmetrix.com/software/EZtol): graphical assembly-level tolerance analysis and critical contributors; flags the limitations of a one-dimensional model.
- [Davantech](https://www.davantech.com/tolerance-stack-calculator/): useful conventional signed one-axis chain; resembles the abstract FF-005 approach and illustrates why we need a geometry-first default.

Research is feature-level benchmarking from public descriptions, not a recreation of their interfaces, calculators or data. Formula Foundry's distinctive product is a practical workflow that links dimensioned physical geometry, exact worst-case functional checks, alternatives and traceable reports. Existing Press Fit Calculator retains elastic stress, pressure and force analysis; no overlap with dimensional size-fit lookup.

## Delivery

FF-010 (trust defects and verification), FF-011 (usability and guided project), and FF-012 (decision checks) precede fit expansion. See the audit ledger for traceability. FF-007 and FF-008 replace FF-005 and share one deterministic fit engine. FF-006 revision comparison and FF-009 standards lookup follow.

## Supersession

The owner declined release of FF-005. PR #69 is closed unmerged, with the source and QA history available for selective reuse. On approval of PR #70, the coordinator validates that historical assignment and closed PR, records the supersession on Issue #68 and closes it as not planned, then creates FF-010. Active assignments retain the normal CI, QA, owner approval and production verification gates.
