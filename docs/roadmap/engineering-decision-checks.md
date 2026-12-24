# Engineering Decision Checks

Add explicit engineering checks to existing calculators and use the accepted audit ledger to track coverage. Retain preliminary engineering scope and validate regime and assumptions with traceable sources before shipping any verdict.

## Implementation

- Beam Deflection gets user-selected or custom serviceability limits (including L/360) and deflection comparison. Column Buckling gets effective length, slenderness and elastic/yield validity with authoritative method and limits. Hertzian Contact gets user-supplied allowable and a supported subsurface yield check only within verified contact, material and stress assumptions.
- Bearing Life gets required-life comparison, reliability corrections and lubrication/contamination context within documented model and data coverage. Bolt Torque gets grade or entered proof strength, target preload/proof margin and transparent tightening scatter and embedment assumptions. DC Wire Voltage Drop gains ampacity context and compatible data where permitted and verified, with conditions such as conductor material, insulation, installation and ambient temperature. Missing governing data must yield an explicit unevaluated check rather than a compliance claim.
- Review Factor of Safety, Shaft Torsion, Fillet Weld and Wall Heat Loss for entered limits, load/geometry assumptions, governing modes and meaningful outcomes. Introduce shared decision output for inputs, applicable range, units, requirement, measured result, margin, reason and limits. Keep optional checks usable even with missing allowable. Retain in reports/export and preserve snapshots.
- Verify formulas, coefficients and reference editions with independent authoritative calculations before implementation signoff. Exercise correct, invalid, inapplicable, missing-data and boundary cases, including uncertainty and both systems of units. Keep existing catalog coverage and prior QA passing.

## Independent acceptance

For every listed decision check verify above, below, equality and unsupported cases with independent benchmarks and supported references, including a beam deflection exactly at L/360, invalid Euler regime, missing Hertz allowable, multiple bearing reliability cases, preload scatter and unavailable wire ampacity data. Verify actual context and outcomes on phone and in a frozen exported report, plus whole-catalog regression coverage. For unsupported standards data document the exact source or rights gap, retain only validated results, and obtain explicit owner disposition before closing the finding. Run npm test.
