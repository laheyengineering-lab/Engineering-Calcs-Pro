# Limits and Fits Calculator

[Open the calculator](../calculators/limits-and-fits.html) from the Manufacturing catalog or by searching for “tolerance zone.” The calculator opens with a 10.000 mm hole and a 9.980 mm shaft. **Load worked example** also sets the inclusive 0.010–0.050 mm target used in the published example.

## Inputs and results

- Enter the hole and shaft independently in mm or in, using nominal ± tolerance, signed deviations, or explicit minimum and maximum diameters. Explicit limits support an optional nominal. The unit selectors apply to the numbers entered in each feature. Edits update the dimensioned sections and results.
- Switching entry modes preserves valid physical limits. A symmetric tolerance needs a midpoint nominal. When the previous nominal cannot serve as that midpoint, the calculator shows the new midpoint and explains the change. With explicit limits and an omitted nominal, switching to a deviation mode also uses the midpoint. Nominal clearance requires both nominal sizes.
- The minimum signed diametral clearance is hole minimum minus shaft maximum. The maximum is hole maximum minus shaft minimum. Positive values are clearance, negative values are interference, and exact zero is contact. Interference magnitude uses positive sizes of overlap. Signed radial clearance assumes coaxial circles.
- The sizing plot uses a common millimeter scale. The hole and shaft zones each subtract the minimum shaft diameter. The signed clearance row uses that same scale, with zero denoting contact. The section view uses illustrative widths and gaps. Long diagram labels can use approximate notation marked with ≈. The numerical results and report tables retain the exact decimal output.
- Compare a signed clearance interval or a minimum. Equality meets the target. If even one reachable clearance is outside, the result lists the violating endpoint. In reverse sizing the entire chosen shaft tolerance zone must fall within the allowed bounds. A minimum clearance imposes an upper shaft size. A maximum clearance adds a lower shaft size. A single positive shaft size is feasible when the two bounds coincide.

## Transfer and reports

For an interference endpoint, choose the transfer action next to the results. This prefills the positive diametral interference in the [Press Fit Calculator](../calculators/press-fit.html) within the same tab. Supply the matching interface, shaft and hub diameters and engagement length, and confirm materials and friction before running the mechanical calculation. The transfer carries one geometric endpoint. Pressure, stress, force, and assembly viability depend on the receiving calculation's own inputs.

**Add to Project Report** captures authored mode, dimensions and units, target, calculated size and clearance limits, controlling endpoints, reverse bounds, and both diagrams. Each entry is frozen when added. The existing Project Reports workspace supports JSON export and import and browser printing.

## Engineering scope and numerical convention

The shared DOM-free solver is [limits-and-fits-core.js](../js/limits-and-fits-core.js). It interprets finite decimal input, including scientific notation, against the shared mm and in conversion factors. It aligns decimal exponents and compares integer coefficients before formatting. Thus Ø25.4 mm and Ø1 in are exactly equal, and a representable positive gap stays positive even when it is smaller than the binary floating-point spacing near those diameters. It rejects the wrong unit or mode, invalid or non-finite values, inverted bounds, nonpositive physical sizes, and magnitudes outside the supported finite length range. Diagrams use numeric mark positions for rendering.

This is a worst-case size calculation using user-supplied limits. Statistical tolerance, GD&T, thermal and assembly behavior, standards designations, and Design Studies sweeps are outside this calculator. The purpose of the shared solver is to make these size comparisons reusable in later assignments.

## Verification

The [solver tests](../tests/core/limits-and-fits.test.js) cover the pinned example, equivalent input modes, the 25.4 mm to 1 in equality, decimal near-contact, both contact boundaries, signed interference and transition, inclusive and impossible targets, and invalid or unsupported inputs. The [worked-example test](../tests/smoke/worked-examples.test.js) checks the displayed substitutions against the production solver.

Run `npm test` for the repository suite. The [Chromium evidence runner](../tests/browser/limits-and-fits-evidence.py) starts a local static server, opens the calculator from the real catalog, edits it at 320, 390, 430 and 1440 CSS px, tests the transfer and saved entry, and prints A4 and Letter both before and after editing. It checks extracted PDF rows, the actual page dimensions and text bounds, confirms the frozen text is unchanged, and renders each PDF page as a PNG. The synthetic CI evidence bundle includes the `ff-007-limits-and-fits` folders under its initial run and rerun. Chromium emulation and headless PDF output are development evidence. Independent acceptance also covers review on the release candidate.
