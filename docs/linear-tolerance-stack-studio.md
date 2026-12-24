# Linear Tolerance Stack Studio

Open **Calculators** and search for “axial clearance,” or open the studio from **Engineering Workflows**. The reference example loads on first use. Select a dimension with its button or by tapping its lane. Rows are ordered from the starting datum along one axis. The direction determines whether a length opens or closes the gap. Enter a nominal length and two signed deviations in the row’s input unit. The **Result units** selector changes the interval and computed contributions. Switching it preserves the authored dimensions and their units.

## Model and precision

For each rigid dimension, form the two physical lengths from the nominal length plus each deviation. The nominal and both physical lengths must be nonnegative. Each row has direction +1 or −1. The smallest signed endpoint contributes to the minimum gap and the largest contributes to the maximum. For a subtracting dimension, the upper physical endpoint controls the minimum gap. If the physical limits coincide, both endpoints control. The contribution width is the difference between the two signed endpoints.

The nominal gap is the sum of the signed nominal lengths. An interval strictly above or below zero is positive clearance or interference, respectively. An interval spanning both signs can change sign. If either interval endpoint is exactly zero, the result identifies the contact boundary. A zero-width interval at zero is exact contact throughout. When both deviations are on the same side of zero, the nominal gap can lie outside the interval.

Inputs are finite browser numbers. The solver uses their shortest round-trip decimal representations and the exact decimal scales (0.001 m/mm and 0.0254 m/in) from the shared length conversions. It aligns the converted decimals to a common meter scale and sums integer coefficients before classifying the interval. There is no contact epsilon. Results are converted for display and rounded to six significant digits. The solver rejects values that would overflow or underflow its numeric output. The chain draws nominal positions with a separate direction cue for each row. The gap interval uses its own scale and marks zero, both extremes, and nominal gap.

The study supports 1–12 independent dimensions per configuration in mm or inches, with one baseline and one optional alternative. It assumes that any combination of endpoints can occur. Statistical, thermal, GD&T, and correlated-dimension effects are outside its scope.

## Workflow JSON and reports

Copy the baseline to try an alternative. Either configuration can be edited without affecting the other. Save a project locally or export workflow JSON to move both configurations, their row order, and the display preference to another browser. The version 1 importer checks its schema and solves both supplied configurations before it replaces the current project. The workflow file contains inputs and presentation preferences. Reports have their own Project Report JSON format.

**Add to Project Report** captures the active configuration, input directions and units, signed deviations, gap diagram, bounds, controlling endpoints, and assumptions. Later changes to dimensions, display units, or configurations leave that entry intact. Print or save to PDF from Project Reports.

## Implementation verification

The solver tests derive all eight reference corners independently in hundredths of a millimeter. The checks cover the 0.55–1.45 mm baseline, the −0.45–0.45 mm alternative, exact contact with +25.4 mm and −1 in, both contact boundaries, a small nonzero clearance, and invalid inputs. The import and report tests exercise both JSON formats and validate the historical diagram.

Run from the repository root with the full site-pinned KaTeX distribution, Python Playwright, Chromium, and Poppler (`pdftotext` and `pdftoppm`). Set `CHROMIUM` if the executable is installed under a different name.

```sh
export FORMULA_FOUNDRY_KATEX_DIR=/path/to/katex-0.16.11/dist
npm test
env -u FORMULA_FOUNDRY_BASE_URL PYTHONDONTWRITEBYTECODE=1 \
    python tests/browser/linear-tolerance-stack.py /path/to/evidence-directory
```

The browser test starts at the catalog on loopback. It checks rendered substitutions, direction arrows, touch editing at 320, 390, and 430 CSS pixels, and desktop configuration comparison, result unit switching, validation, local save, and portable JSON. It prints the baseline before and after live edits and compares the extracted PDF text, rasterized pages and exported report JSON. The output directory contains synthetic data and captures. The independent preview and production checks use their separate release process.
