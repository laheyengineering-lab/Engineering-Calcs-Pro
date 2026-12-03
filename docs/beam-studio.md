# Beam Design Studio

## Engineering contract and implementation plan

1. Establish the physical schema, sign convention and independent reference cases. Implement and test the pure solver before connecting a drawing.
2. Bind a selectable SVG, numerical inspector, bounded history and project manager to the same SI model. Exercise placement, dragging and cancellation with real pointer events.
3. Register the workspace, export report snapshots, verify the worked examples and compare configurations. Review rendered desktop, tablet, mobile and printed output.

The centerline station x increases to the right from the left end. Positive external forces, distributed intensities and displacement point upward. Positive applied and reaction couples turn counterclockwise. Positive internal moment is sagging. The transverse coordinate c increases toward the top fiber (toward the right fiber of the section drawing for bending about its y axis). Tension is positive. A pin conventionally restrains axial and transverse translation, a roller restrains transverse translation, and a clamp also restrains rotation. The analysis solves only transverse equilibrium and bending. An uplift reaction requires restraint capable of supplying it.

A straight prismatic beam has one pin and one roller at distinct stations, or one clamp at either end. Both overhangs may carry loads. Up to 20 signed static point forces, piecewise uniform loads and couples may coincide, overlap or act at end stations. Only applied loads enter equilibrium. Mass is informational. The theory assumes uniform linear-elastic properties, small slopes and a slender beam with ideal supports. It excludes shear deformation, axial action, continuous spans, variable EI, stability (local and lateral-torsional buckling), fatigue, dynamics, connection design and support capacity. No code limits are assumed.

## Governing equations

For each uniform load on [a,b], use W = w(b−a) at (a+b)/2. With force resultants F and external couples C, equilibrium about support A gives R_B = −[ΣF(x−A)+ΣC]/(B−A) and R_A = −ΣF−R_B. At a clamp, R = −ΣF and C_R = −Σ[F(x−A)+C]. Residuals are reported about the left beam end.

Across a force V jumps by +F. Across a couple M jumps by −C. On an interval of length s and uniform signed intensity w,

- V(s) = V₀ + ws
- M(s) = M₀ + V₀s + ws²/2
- EI θ(s) = EI θ₀ + M₀s + V₀s²/2 + ws³/6
- EI v(s) = EI(v₀ + θ₀s) + M₀s²/2 + V₀s³/6 + ws⁴/24

Rotation and displacement are continuous. At a clamp θ = v = 0. For simple supports v(A) = v(B) = 0. Integrate a particular solution from A to B to determine the missing initial slope. Integrate out to free ends from the constrained stations. Evaluate interval boundaries, both limits at jumps, interior V = 0 for moment and θ = 0 for displacement. Isolate roots on normalized intervals by recursive derivative partition and bisection (width tolerance 10⁻¹², tangent-root residual 64 machine epsilons on normalized coefficients). Plot sampling serves presentation only. Nominal fiber stress is −Mc/I, using each signed fiber distance independently. Report yield strength divided by peak absolute stress only when both are available and demand is nonzero.

Engineering references include the bending and deflection chapters of R. C. Hibbeler’s *Mechanics of Materials* and chapter 8 of Young and Budynas, *Roark’s Formulas for Stress and Strain*, 7th ed. Roylance derives curvature integration and the center-load benchmark in [Beam Displacements](https://ocw.mit.edu/courses/3-11-mechanics-of-materials-fall-1999/13534abb67b86d2fb8ee11a1f4f2b8c4_MIT3_11F99_bdisp.pdf).

## Independent reference calculations

Both worked beams use b = 80 mm, h = 160 mm, E = 200 GPa, I = 2.7306666667 × 10⁻⁵ m⁴ and EI = 5.4613333333 MN·m².

- Mixed 4 m span. Taking moments about the pin gives (8 × 1.6 + 3 × 3.25)/4 = 5.6375 kN at the roller, leaving 5.3625 kN at the pin. Peak moment 8.58 kN·m at 1.6 m gives 25.13672 MPa. An independent check superposes the simply supported point-load Green function and integrates the source position over [2.5,4]. With b = L−a, the influence ordinate for x ≤ a is bx(L²−b²−x²)/(6LEI). Reflect x and a beyond the load. The slope vanishes at 1.9345099402 m, where v = −2.2201135150 mm. At the point load v = −2.1382415771 mm. End slopes are −0.00175534630 and +0.00167513466 rad.
- Left clamp, L = 2 m, tip force −3 kN and clockwise tip couple −1.2 kN·m. R = +3 kN, C_R = +7.2 kN·m. Internal moment runs from −7.2 to −1.2 kN·m. Root stress magnitude is 21.09375 MPa. Tip superposition v = −(PL³/3 + CL²/2)/EI gives −1.904296875 mm. Tip slope −(PL²/2 + CL)/EI is −0.00153808594 rad.

## Architecture decisions from the audit

Use the six existing section identifiers and centroidal properties, the shared material database and unit factors, Graphics 2.0 symbols, Studio shell, registry and schema-v1 reports. The four standalone beam cases supply regression oracles. The shaft point-load and displacement formulas assume two end supports and cannot represent distributed loads or applied couples. Share its normalized polynomial root isolation. Keep equilibrium, boundary integration, two-sided station evaluation and signed fiber assessment in the beam solver.

A versioned physical model belongs to exactly one active configuration. Model edits replace it atomically. Selection stores an object ID. Pointer capture and temporary geometry belong to the viewport. Display units and selection never alter SI inputs. Imported projects must validate before replacing the editor. Recompute saved solved states and take report snapshots by value. Retain the report's single chart, five-table and 250-point limits.


## Canonical inputs and public calculation entry points

The following is a complete zero-load SI beam. Application-generated model IDs include a UUID. Support and load IDs are unique within a model, including across both object lists. A configuration copy receives its own model ID and preserves the object IDs.

~~~json
{
  "id": "Beam-1",
  "version": 1,
  "length": 4,
  "section": { "type": "rectangular", "dimensions": { "width": 0.08, "height": 0.16 } },
  "axis": "x",
  "material": { "id": "", "youngsModulus": 200000000000, "yieldStrength": null, "density": null, "overrides": ["youngsModulus"] },
  "supports": [{ "id": "S1", "type": "pin", "x": 0 }, { "id": "S2", "type": "roller", "x": 4 }],
  "loads": []
}
~~~

For a point load or couple use type `point` or `moment`, `x` in m and signed `value` in N or N·m. A `uniform` load takes `start` and `end` in m and `value` in N/m. All loads have `id`, `name` and `notes`. A draft can lack E or a complete support pair. Each entered object must have valid geometry. Shortening the beam past a station is rejected. An end clamp must remain at an end, so remove and replace it to change a right-clamped beam's length. Support spacing must exceed 10⁻⁶ L to avoid ill-conditioned reaction calculations.

`BeamStudioModel.blank()` creates an unloaded, unsupported 4 m member with an 80 × 160 mm rectangle and manual material fields. `preset(id)` reads the shared SI reference data and withholds unverified properties. `setProperty(material,key,value)` records a manual override or restores its reference basis. Optional unavailable values persist as null. A caller can construct or import physical objects and call the solver directly.

~~~js
const model = BeamStudioModel.example("mixed");
const result = BeamStudioCore.solve(model);
const before = BeamStudioCore.at(result, 1.6, "left");
const after = BeamStudioCore.at(result, 1.6, "right");
~~~

| Module | Responsibility |
| --- | --- |
| `beam-studio-model.js` | Versioned model, example construction, admissible geometry and restraints, material provenance, section and fiber properties. |
| `beam-studio-core.js` | Direct equilibrium about the actual supports, interval free-body cuts, curvature integration from constrained stations, extrema and moving-load solves. Positive V equals the upward resultant to the left of a cut. Positive M compresses the top fiber about the section x axis and the right fiber about its y axis. |
| `polynomial-roots.js` | The shaft workflow’s normalized real-root isolation, shared by both solvers. |
| `beam-studio-project.js` | Owns SI models, history and solutions per active project, display unit factors, validated import and portable serialization. |
| `beam-studio-diagram.js` | View-only projection, support and signed-load graphics, hit regions, lane allocation, inverse SVG coordinates and static snapshot reconstruction. |
| `beam-studio-page.js`, `beam-studio-inspector.js` | Tool state, gestures, selection by ID, precise inputs, Studio Actions, storage and configuration switching. |
| `beam-studio-results.js`, `beam-studio-report.js` | Synchronized plotted station, extrema, comparisons, sensitivity, schema-v1 tables and snapshots. |

The #42 scene primitives supply force, reaction, moment, dimension and support symbols. The #43 numerical-substitution and KaTeX conventions apply to both examples. The #44 and #45 workflows established local save, versioned exchange, recalculation and report boundaries. The #46 metadata registry supplies discovery and contextual calculator links. The #47 shell and #48 brand assets supply navigation, search, actions and visual identity. Tool choice, placement and inspection follow common graphical beam-modeling conventions. The project uses original SVGs. [Interaction reference](https://skyciv.com/free-beam-calculator/)

## Interactions and history

Choose an add tool and click or tap the member, or use **Place by exact station** in Properties. Point, Uniform and Moment stay active after placement. Each completed object is selected for immediate editing. Uniform takes two distinct stations and clears the first endpoint after a successful placement. An invalid second endpoint keeps the first station available for retry. Press Escape or choose Select to exit. The support toolbar enables only the tools compatible with the current arrangement and explains when a support must be removed first. At 20 loads, placement pauses until a load is removed.

Graphical positions snap to L/1000 and the ends have an eight-view-unit placement target. Numerical entry retains the supplied precision. The editor normalizes equivalent end coordinates within 10⁻¹³ L after display-unit conversion. Changing the unit selector changes the entire configuration's presentation.

In Select mode, an SVG hit or object-list button selects the same ID. Drag a station or either distributed-load grip horizontally. The viewport uses pointer capture on its persistent container and the inverse screen CTM of the currently displayed SVG. Local scrolling and 100–200% zoom retain the station mapping. Pan controls move a zoomed view on touchscreens. Touch scrolling, an off-beam tap, Escape, capture loss or pointer cancellation leave the committed model intact. The inspector also supports keyboard-only construction. A numerical edit or drag suspends the visible result and report capture until completion or cancellation. Clicking the viewport commits a focused property edit before selecting or placing an object.

The editor owns immutable physical snapshots. A commit validates all inputs before replacing the active model and clearing its solution. Fifty committed edits are retained. Undo and redo restore the physical inputs and require a fresh solve. A new edit clears redo. Configuration switches, duplicate/delete, import, reload and loading an example reset the active edit history. Units, selection, zoom and station inspection are presentation operations. Native input undo and the Studio search shortcut retain their usual behavior.

## Persistence, comparisons and report compatibility

Save writes `formulaFoundry.beamStudioProject`. The version-1 envelope contains `workflowId: "beam-studio"`, `schemaVersion`, `modelVersion` and `project`. A project stores title, description, notes, active and baseline IDs and up to eight configurations. Each configuration carries ID, name, physical model, display system and draft/edited/solved status. Solved imports recalculate from validated inputs. Validation rejects unknown fields, incompatible versions, duplicate IDs, invalid support arrangements and positions, nonfinite values, mismatched reference properties and files above 256 KiB. Unsupported imports leave the entire previous project available. Storage failures leave the current session editable with JSON export available.

Baseline deltas use 100(value−baseline)/|baseline|. A zero or unavailable denominator has an undefined change. The position study solves 2–30 independently positioned copies of a selected point load over a chosen interval and leaves the current physical model intact. Mass, geometry and EI appear alongside per-configuration peak moment, stress, displacement and nominal yield ratio.

A solved configuration supplies schema-v1 inputs, outputs, equations, method, assumptions, application and engineering notes. The registry rebuilds the elevation from a bounded numerical projection with IDs, support definitions, signed loads and reactions. The report includes one bending-moment chart, support and load tables, governing fibers/stations, signed response samples and an optional configuration comparison. Samples retain both sides at discontinuities and all governing stations. Up to 20 regular subdivisions supplement the report data. The live workspace adds shear and vertically exaggerated displacement plots and exact station inspection. Subsequent model edits leave saved report entries intact.

## Numerical verification

The core tests exercise all four existing textbook cases through the standalone beam engine, on-beam and end couples, left and right clamps, partial and overlapping UDLs, superposition, load cancellation, loads at supports and both overhangs. A second mixed-overhang oracle integrates M times a virtual unit-force or unit-couple moment divided by EI, splitting the integral at real and virtual load stations. Its 5 m beam with supports at 1 and 3.8 m has reactions +1.53084375 and −5.23534375 kN. The free left end moves −0.8715096 mm and the interior upward peak is +0.5560922 mm at 2.3574061 m.

Tests check all six section geometries, both bending axes, unequal T-section fibers under both moment signs, stiffness and stress scaling, absent optional properties, bounds, invalid imports and consistent SI inputs reconstructed from US entries. SI reference checks generally use 2 × 10⁻¹⁰ relative tolerance with an absolute floor of 10⁻¹² in the tested SI quantity. Equilibrium checks allow roundoff after summation. The independent US reconstruction allows 3 × 10⁻⁷ relative difference for rounded shared ksi and lbf/ft conversion factors. The displacement-station tolerance belongs to the polynomial root search. None of these numerical tolerances represents a design allowance.

A local Node 24 timing check used one point force and 19 overlapping UDLs after five warm-up runs. Across 100 solves, median time was 0.66 ms and the 95th percentile was 1.64 ms. Across 20 complete 30-station studies, median time was 17.8 ms. These timings describe this machine.

The solver determines extrema before generating any plot. At a point force, upward reaction or couple, the station inspector exposes the left and right limits. The exterior limits of V and M are zero at the two beam ends. At zero stress the static yield ratio is undefined. Uplift is a signed reaction and requires an appropriate physical restraint.

## Browser acceptance

Run the normal suite with the shared KaTeX 0.16.11 distribution. The optional acceptance script uses Python Playwright with an installed Chromium binary, an ephemeral loopback HTTP server and the same pinned math assets. Both tools are development-only. The script accepts an output directory and captures its own PDF using Chromium’s A4 print path.

~~~sh
FORMULA_FOUNDRY_KATEX_DIR=/path/to/katex/dist npm test
FORMULA_FOUNDRY_KATEX_DIR=/path/to/katex/dist CHROMIUM=/usr/bin/chromium python tests/browser/beam-studio.py /tmp/beam-studio-review
~~~

| Journey | Verified through Chromium |
| --- | --- |
| Construct and edit | Place simple supports, point load, UDL and couple. Drag supports, forces, couples and both interval bounds. Check placement cancellation, incompatible support rejection, numerical entry, selection, deletion, transformed coordinates, undo/redo, Ctrl+K, solve and one-sided station results. |
| Compare | Reproduce the 4 m benchmark, duplicate independently, increase section height from 160 to 200 mm, observe 36% lower peak stress and 48.8% lower peak displacement, sweep load position and switch SI/US with the same solved inputs. |
| Save and report | Use Studio Actions, local save/reload, actual workflow download and file import. Reject an out-of-bounds import, capture an immutable report, export/reimport report JSON, render KaTeX, invoke the print action and generate an A4 PDF. |
| Responsive editing | Review 1440 px desktop, 1024 px tablet and 390 px touch layouts. Check additional 360, 768 and 1280 px widths for page overflow. Exercise touch selection, numeric entry, horizontal drag/undo, touch cancellation, vertical scrolling, the mobile drawer, visible keyboard focus and reduced-motion mode. |
| Repeat placement | Place three point forces, two UDLs and two couples without rearming each tool. Check selection, independent undo/redo, Escape, rejected support arrangements, exact entry, native touch taps, the 20-load limit and known-answer equilibrium. |

All 969 tests across 63 files passed in the full `npm test` run. Chromium 156.0.8078.79 passed the five journeys with desktop and emulated touch input. The printed calculation spans five A4 pages, including the elevation, response tables, moment plot, design comparison and assumptions. Existing Chromium acceptance scripts for the Fluid System and Shaft & Bearing workflows also passed at 1440 and 375 px. Firefox, WebKit and physical devices were unavailable in this environment. [Review screenshots and printed report](beam-studio-screenshots/)

The visual pass moved the example action and completeness status into the project header, separated dimension lines from support labels, retained full diagram text size on phones and reserved print-table space for unit symbols. The model covers statically determinate single-plane bending. Continuous spans, frame behavior, instability, automatic optimization and code-based design checks would require separate engineering models and validation.
