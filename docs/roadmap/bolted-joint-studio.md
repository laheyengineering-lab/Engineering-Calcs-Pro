# Bolted Joint Design Studio

Build the sixth workflow around one representative preloaded axial joint. Reuse the Studio shell, shared conversions, named configurations and schema-1 report snapshots. Follow AGENTS.md and docs/studio.md, docs/reporting.md and docs/building-thermal-studio.md.

## Model and contracts

Accept positive effective bolt and member stiffnesses kb and km (N/mm), tensile area At (mm²), nonnegative preload Fi and tensile service load P (N), positive user proof/allowable stress (MPa). Make optional nut factor K and nominal diameter d (m) a pair of positive inputs for torque. Label empirical torque as an estimate. Record all units and assumptions. Model two linear elastic springs with a concentric load. Before separation C = kb/(kb+km), added bolt load = C P, Fb = Fi+C P, Fm = Fi−(1−C)P, Psep = Fi/(1−C), nominal stress = Fb/At, proof load = proof stress × At. At the boundary show zero compression and incipient separation. Above it stop the load/stress assessment. Estimated installation torque T = K Fi d. Exclude prying, multibolt distribution, fatigue, nonlinear contact, FEA and compliance certification. Assess thread engagement only if materials, geometry and load semantics match an existing check. Document compatibility and omitted checks.

## Implementation checkpoints

1. DOM-free validated solver and independent known answers. Reject nonfinite, negative, zero-denominator and incomplete inputs with field-level messages.
2. Select bolt or members in a live cross-section to open the contextual inspector. Support precise numerical editing and touch. Show preload, external force and compression with labeled direction and magnitudes.
3. Compare independent configurations and sweep service load through separation, marking out-of-domain points. Save versioned local projects, export/import validated JSON, capture inputs, assumptions, figure and results into an immutable project report. Invalidate results on physical edits.
4. Publish Given → Find → Solution → Result with numerical substitutions. Test units, round trip, stale results, browser selection, comparison and print.

## Independent acceptance

Enter d=10 mm, At=58 mm², kb=100000 and km=400000 N/mm, Fi=10000 N, P=5000 N, K=0.20, proof=600 MPa. Verify C=0.2, additional load 1000 N, bolt 11000 N, compression 6000 N, separation 12500 N, stress 189.655172 MPa, proof load 34800 N and torque 20 N·m to displayed precision. At zero service load both forces are 10000 N. At 12500 N bolt force equals external force and contact compression vanishes. Try loads one newton below and above it. Repeat with kN and equivalent area in other supported units. Try zero area, invalid stiffness, a missing optional pair. On desktop and mobile edit via the diagram, compare alternatives, reload, import and print. Release requires independent numerical agreement, physically bounded plots, understandable first use and preserved historical snapshots.
