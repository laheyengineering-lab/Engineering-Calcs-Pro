# Assembly Fit and Tolerance Studio

Search the catalog for **pin/hole alignment**, **shaft fit**, **stepped bore** or **tolerance stack**, then [open the studio](../workflows/assembly-fit.html). Choose an assembly, select a feature in the section or with the labeled buttons, and edit its lower and upper sizes. **Fix at minimum** copies the lower limit into the upper field. A unit selector applies to the values entered for that feature. Switching it reinterprets the numbers. Use mm or inches for each input. Physical templates report in mm.

The section shows the adverse endpoints. Diameters share a radial scale. Tiny differences may be invisible. The two-plate end view rotates the displacement direction horizontally and the center view independently magnifies the feasible regions. The offset line and shaded intersection show the displacement and common region. A dot marks a possible axis only when placement is feasible. Stepped axial lengths are schematic. Read the signed values for contact or obstruction. Diagram labels round to six significant digits.

## What the checks mean

- **Single pin in bore** uses the [Limits and Fits engine](limits-and-fits-calculator.md). A positive diameter difference is clearance, zero is contact and negative is interference. Radial clearance assumes coaxial circles. Targets are inclusive. Enter nominal diameters only if known. Size limits alone cannot establish insertion. Use the [Press Fit Calculator](../calculators/press-fit.html) for separate mechanical analysis.
- **Pin through two plates** uses one rigid straight pin parallel to both ideal axes. Enter the measured or bounded relative center displacement, with no GD&T interpretation. The permissible center discs have radii \(r_i=(H_i-P)/2\). A negative radius means a local interference regardless of the other hole. The free signed margin is \(\min(r_1,r_2,r_1+r_2-d)\). On the first center it is \(\min(r_1,r_2-d)\). External tangency is contact. Internal tangency can still leave a region with positive area. Coincident or contained discs include the entire smaller disc.
- **Stepped pin in stepped bore** checks a straight, tip-first approach from the open large end to the shoulder datum. The tip crosses the entrance before reaching its pilot. The land enters only the entrance. The rear is unconstrained, so land protrusion is allowed. Both finite segment lengths are entered for the section. Require the smallest entrance to exceed the largest pilot, and the smallest land to exceed both the largest tip and largest pilot. This keeps the two steps and annular shoulder seat distinct at every corner. Other topologies, ambiguous seats, reversed steps and other directions are unsupported. Check all three diameter differences for nonnegative clearance. Face contact is intended at the seat. Blind depth minus tip projection, both measured from the seat, must be strictly positive even at a requested minimum of zero. A negative difference means bottom-out before seating. Profiles drawn in the requested final position can overlap when that position is impossible.
- **Advanced axial chain** starts with shaft span plus shoulder offset minus spacer. Edit, add, remove or reorder 1–12 independent collinear dimensions. Each has a direction, nonnegative nominal length and two signed deviations yielding nonnegative endpoints. A subtracting dimension's upper limit controls the lowest gap. The chain uses nominal positions. The separate interval marks zero, both bounds and nominal. The requirement is nonnegative signed gap, including contact. The legacy solver sums shortest round-trip decimal representations of finite browser numbers using integer coefficients, then rounds displayed results to 12 significant digits.

For independent limits, reducing either bore or increasing the shared pin or offset cannot improve accommodation. Use both smallest holes, largest pin and greatest offset for the worst margin, and reverse all limits for best. Likewise use shallowest depth and longest projection for the smallest bottom gap. Physical templates use FF-007 decimal alignment and shared unit factors before comparison. No contact epsilon is applied. For a positive required margin the check includes equality. Guaranteed means every modeled combination qualifies, conditional means only some qualify, and impossible means none do. A zero geometric margin gives no positive running clearance.

These checks exclude tilt, angular misalignment, friction, interference insertion, deformation, bore form, chamfers, threads, thermal effects, statistical assumptions and positional correlations. They give no real-world assembly, force, stress or standards assurance.

## Worked checks

| Given (mm) | Find | Solution (mm) | Result |
| --- | --- | --- | --- |
| Bore 10.000–10.020, pin 9.970–9.990 | Diametral clearance | 10.000 − 9.990 = 0.010 and 10.020 − 9.970 = 0.050 | Meets 0.010–0.050 inclusively |
| Holes 10.20 and 10.10, pin 10, offset 0.12 | Placement margin | (10.20 − 10)/2 = 0.10 and (10.10 − 10)/2 = 0.05. Free limit 0.10 + 0.05 − 0.12 = 0.03. Constrained limit 0.05 − 0.12 = −0.07 | Free feasible, first center impossible |
| Depth 12 ±0.10, projection 11.80 ±0.05 | Bottom gap at shoulder | 11.90 − 11.85 = 0.05 and 12.10 − 11.75 = 0.35 | Positive throughout |
| Shaft 9.90–10.20, offset 4.95–5.05, spacer 13.80–14.30 | Axial gap | 9.90 + 4.95 − 14.30 = 0.55 and 10.20 + 5.05 − 13.80 = 1.45 | Positive throughout |

## Saving and compatibility

**Copy to alternative** creates a separate editable configuration. Give it a name and compare its limits and results against the baseline. Both are editable by explicit selection. **Save locally** stores one workflow in this browser. Export workflow JSON to keep a portable copy. **Add to Project Report** freezes the active configuration only. Print, export or import report history in [Project Reports](../report.html).

Workflow JSON uses `assembly-fit-studio` schema 2 with one template per project and stable feature keys or axial row IDs. Files are limited to 64 KiB. Invalid inputs disable capture. Both configurations must validate before import replaces the live project. The [preview route](../workflows/linear-tolerance-stack.html) enters advanced mode. The strict `linear-tolerance-stack` version-1 reader preserves the active configuration, order, directions, units and deviations. It assigns row IDs on import. New saves use the new key and schema. Historical report entries retain their original path and signed interval diagram.

## Verification

The signed chain, version-1 parser, interval renderer and core tests were selectively recovered from FF-005 at `c0bb0cfb6a2bb662bb611f1f1c106fbc62309488`. The axial workflow and report fixtures in `tests/fixtures` were exported from that revision's example with its original serializer and report builder. [Solver and portability tests](../tests/core/assembly-fit.test.js) independently enumerate both 16-corner shared-pin sweeps. [Browser evidence](../tests/browser/assembly-fit-evidence.py) uses the public catalog, Chromium touch emulation at 320, 390 and 430 CSS px and a 1440 px desktop. It checks before/after report JSON, A4 and Letter page bounds, extracted text and raster equality.

Run on a clean checkout with Python Playwright, Chromium, Poppler and the pinned KaTeX 0.16.11 distribution. Use a fresh directory outside the checkout.

```sh
export FORMULA_FOUNDRY_KATEX_DIR=/path/to/katex/dist
export CHROMIUM=/path/to/chromium
npm test
PYTHONDONTWRITEBYTECODE=1 python3 tests/browser/assembly-fit-evidence.py ../assembly-evidence
```

The existing same-head CI handoff records `ff-008-assembly-fit` beneath both initial and rerun directories. These synthetic captures are for review. Independent QA and release decisions remain separate.
