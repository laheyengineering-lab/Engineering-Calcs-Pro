# Linear Tolerance Stack Studio

Build a deterministic browser-local axial clearance study for an assembly of rigid parts. First check the live catalog for overlap and extend a compatible implementation if present. Reuse shared units, solver conventions, graphics, examples and historical reports. Exclude statistical claims, thermal effects, geometric tolerancing and correlated dimensions.

## Implementation checkpoints

1. Define a bounded ordered list of independent dimensions with names, direction s = +1 or -1, nominal length x and signed lower and upper deviations l ≤ u. Validate finite values and nonnegative physical lengths at both limits. Reject missing dimensions and ambiguous signs. Convert to canonical length before arithmetic.
2. Compute nominal gap Σ(s x). For each row add min(s(x+l), s(x+u)) to the lower bound and the corresponding maximum to the upper bound. Classify positive clearance, interference, possible sign change and exact contact boundaries from unrounded values with documented numerical precision. Show controlling endpoints and contribution widths. Explain the independent worst-case assumption.
3. Draw a responsive dimension chain and gap interval with an explicit zero reference. Link row selection to the graphic. Support one alternative, portable validated JSON and a report snapshot containing directions, tolerances, units, bounds and assumptions. Preserve past reports after edits. Include catalog/search, accessible controls, worked substitutions, solver, browser and import tests and npm test.

## Independent acceptance

In mm use +10 [−0.10,+0.20], +5 [−0.05,+0.05], −14 [−0.20,+0.30]. Check nominal 1.00, minimum 9.90 + 4.95 − 14.30 = 0.55 and maximum 10.20 + 5.05 − 13.80 = 1.45. Enumerate all eight corners independently. Change 14 to 15 for [−0.45,+0.45]. Check exact contact with fixed +25.4 mm and −1 in. Reject inverted limits. Verify mobile editing, direction arrows, unit switching, JSON round trip and unchanged printed baseline after edits.
