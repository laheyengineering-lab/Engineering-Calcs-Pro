# Automated Testing in Formula Foundry

## Purpose

Automated tests provide a safety net for the existing calculator mathematics and shared engineering core so formula mistakes, unit-conversion regressions, and broken material data are caught early.

## Testing framework

The test suite uses **Vitest** with **jsdom**.

Why this setup:
- minimal Node-based tooling for a static HTML/CSS/JavaScript project
- fast test runs and built-in watch mode
- enough browser-like DOM support to execute the existing calculator scripts without a broad refactor

## Install dependencies

From the repository root:

```bash
npm ci
```

## Test structure

Tests live under `tests/`.

- `tests/core/` — shared engineering core conversions and material database tests
- `tests/calculators/` — calculator-specific engineering calculation tests
- `tests/smoke/` — lightweight page-load smoke checks
- `tests/helpers/` — shared helpers for loading calculator pages and reading results

## What is tested

The suite currently covers:
- calculator mathematics for all 36 active calculators
- shared unit conversions in `js/engineering-units.js`
- centralized material data lookups and representative engineering constants
- important invalid-input and divide-by-zero paths
- regression-sensitive conversion behavior, including GPa/MPa scaling
- shared material dropdown initialization for material-driven calculators
- material database schema, SI units, physical plausibility and provenance (`tests/core/materials-reference.test.js`), checked against specification values typed independently of the database
- material compatibility: legacy keys, missing optional properties, manual overrides and unchanged saved Design Study snapshots (`tests/calculators/material-compat.test.js`)

When a material value is corrected on purpose, update the affected expectation with a comment naming the correction and record it in `docs/material-reference.md`; do not loosen tolerances.

## Run all tests

```bash
npm test
```

## Worked-example checks

The suite checks the example structure for every active calculator and compares published cases with independently calculated reference values. CI downloads the two KaTeX scripts at the version pinned by the production loader and checks the rendered math and any remaining raw delimiters.

To include the rendering check locally, set `FORMULA_FOUNDRY_KATEX_DIR` to a directory containing `katex.min.js` and `contrib/auto-render.min.js` from the version in `js/katex-loader.js`. Run `npm test` with that environment variable set. Without it, the rendering check is skipped and the structural and numerical checks still run.

## Run one test file

```bash
npx vitest run tests/calculators/shaft-torsion.test.js
```

Replace the path with any other test file you want to run.

## Watch mode

```bash
npm run test:watch
```

Vitest will re-run affected tests when files change.

## How to interpret failures

A failing test usually means one of these happened:
- a calculator returned the wrong engineering result
- a unit conversion changed magnitude or units incorrectly
- a material property became missing, zero, or incorrect
- an invalid-input path started returning an unexpected result

Read the failing test name first, then compare the expected engineering example with the current calculator output shown in the assertion.

## How to add a test

1. Put the new test in the matching file under `tests/core/`, `tests/calculators/`, or `tests/smoke/`.
2. Reuse `tests/helpers/browser-test-utils.js` to load the real calculator HTML and scripts.
3. Prefer deterministic engineering examples with explicit expected values.
4. Use tolerances for floating-point results when exact equality is not appropriate.

Example pattern:

```js
const { document, window } = loadCalculatorPage(
    'calculators/moment.html',
    ['js/engineering-units.js', 'js/moment.js']
);

setInputValue(document, 'force', 100);
setInputValue(document, 'distance', 25);
setSelectValue(document, 'forceUnit', 'N');
setSelectValue(document, 'distanceUnit', 'mm');
setSelectValue(document, 'momentUnit', 'N·mm');

window.calculateMoment();
```

## Engineering test philosophy

Prefer known analytical solutions and deterministic examples over UI-only checks. The goal is to verify engineering behavior: given specific inputs, the calculator should produce the expected result in the selected units.

## Electrical Engineering

The electrical solver tests use independent hand-calculated results, conservation checks, engineering-prefix conversions, and explicit cases with undefined ideal-circuit quantities. The smoke tests exercise the actual forms and registry, including dynamic component editing, schematic labels, Design Study scenarios and sweeps, and Project Report JSON portability. [Electrical worked cases](electrical-calculators.md)

For a Chromium review, start a local HTTP server. Check the Electrical Engineering search and filter, switch Circuit Studio between series and parallel, add a resistor by keyboard, and confirm that the branch results and SVG update. At mobile width, make sure controls and labels remain legible and that any scrolling is confined to the figure or table. Change the selected time and frequency in the response calculators and check that the marker follows. Save a result, export the report, and re-import the JSON to verify the saved schematic.

## Beam Design Studio

The core suite checks beam equilibrium, station jumps, curvature integration, independently located extrema, fiber stresses, material provenance, SI and US units, project history and report portability. The Chromium review builds a beam through actual pointer and keyboard input, compares alternatives, reimports both file formats, prints an A4 report and exercises touch cancellation. [Verification procedure and acceptance captures](beam-studio.md#browser-acceptance)

## Fluid Power System Designer

Run the independent decimal worksheet with `python tests/fixtures/fluid-power-reference.py`. The Vitest cases verify force inequalities, coupled port flows, pressure references, cycle energy, air demand, rod applicability, units, history, alternatives and mixed schema-v1 reports. The Chromium acceptance script exercises the actual page and produces its own review PDF. [Procedure and browser results](fluid-power-studio.md#browser-acceptance)

## Building Thermal System Designer

The independent rational-arithmetic worksheet verifies the workshop, insulation upgrade and parallel framing cases. The local Chromium acceptance runner covers construction, touch placement, configuration isolation, both sensitivity studies, stale-result gating, portable workflow files, immutable report JSON and A4 printing. Set `FORMULA_FOUNDRY_BASE_URL` to exercise the same journeys at a supplied preview origin. The full npm suite includes the established math-rendering checks when `FORMULA_FOUNDRY_KATEX_DIR` points at the pinned distribution. [Engineering verification and browser procedures](building-thermal-studio.md#browser-verification)
