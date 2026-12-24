# Geometry-first fits and tolerance development proposal

December 24, 2026 — Sean's product review of FF-005 PR #69 found the default signed-opening/gap workflow unintuitive despite technical QA acceptance. The generic exact-decimal 1D engine is valuable for a shoulder, spacer or axial dimension chain; distinguish that model from cylindrical size fit, bore alignment and insertion. Preserve its existing route, saves and reports, but make physical assembly selection the normal entry point.

## Competitive research

- [Machining Doctor](https://www.machiningdoctor.com/calculators/tolerances/) and [AmesWeb](https://amesweb.info/fits-tolerances/iso-preferred-fits-tolerances-calculator.aspx): code selection, actual limits and fit classifications; fast lookup.
- [ME Virtuoso](https://mevirtuoso.com/fit-calculator/): forward and reverse fit design with explicit goals.
- [Sigmetrix EZtol](https://www.sigmetrix.com/software/EZtol): graphical assembly-level tolerance analysis and critical contributors; flags the limitations of a one-dimensional model.
- [Davantech](https://www.davantech.com/tolerance-stack-calculator/): useful conventional signed one-axis chain; resembles the abstract FF-005 approach and illustrates why we need a geometry-first default.

Research is feature-level benchmarking from public descriptions, not a recreation of their interfaces, calculators or data. Formula Foundry's distinctive product is a practical workflow that links dimensioned physical geometry, exact worst-case functional checks, alternatives and traceable reports. Existing Press Fit Calculator retains elastic stress, pressure and force analysis; no overlap with dimensional size-fit lookup.

## Delivery

1. FF-007: standalone manual Limits and Fits Calculator and shared fit engine with reverse sizing and target intervals.
2. FF-008: geometry-first Assembly Fit and Tolerance Studio: single bore, two parallel holes with explicit center offset and constraint, stepped pin/bore with passage and shoulder-depth checks, plus advanced axial chain.
3. FF-009: verified standards-based lookup for bounded ISO 286 and ASME B4.1 data. Data provenance and authorization are hard gates. No purchase, scraping or unsupported standards claims. If unavailable, request authorized source data rather than invent values.
4. Later, separately approved: GD&T-based position/virtual condition (including datum/material-condition rules), two-pin patterns and rotational freedom, nonparallel or 3D assemblies, statistical/RSS/Monte Carlo with explicit distributions/correlation, thermal and elastic effects. None belongs in the initial deterministic template release.

## Campaign safety and approval

The approved FF-005 revision is pinned, has passed independent acceptance, and is awaiting owner review. The product revision is not a defect in its numerical specification. This draft extends the roadmap only; do not merge while either FF-005 or FF-006 is open or before production verification closes both issues. The current coordinator compares each assigned completion against its exact pinned roadmap, so modifying main prematurely can block acceptance/progression. If Sean elects to accept FF-005 as a foundation, the original campaign completes in order. Then synchronize this draft with main preserving all six completed statuses, rerun the campaign test, review and approve the extension. If Sean elects not to release FF-005, pause the current campaign and agree on an explicit supersession plan before changing pinned specifications. Never merge or close an assignment on his behalf. Do not start new tasks until the new roadmap is merged and the corresponding authorized Issue exists.

All proposed assignments use the existing permitted High effort settings, with Astra for complex assembly/standards integration. The current schema does not support Medium for newly dispatched assignments. No change to orchestration, credentials, QA release gates or architecture.
