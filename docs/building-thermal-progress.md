# Building Thermal Studio development record

Feature branch `feature/building-thermal-studio` starts at merged PR #50, `d69b689`. Checkpoint commits can be located by their subjects in this branch's first-parent history.

All four checkpoints are complete. The final record below links the engineering specification, verification results and browser evidence.

## Engineering contract before implementation

One rectangular conditioned zone. South/north span length, east/west span width. Wall opening coordinates start at the lower left as seen from outdoors. Subtract openings once from the host. One flat upper boundary and one floor each use footprint area. Positive watts leave the zone. Each component uses its own boundary and H = UA. An adiabatic boundary has zero active H and heat rate.

Store metres, kelvin, m³/s, s, W, J and area-normalized SI thermal properties. Store operating air changes as a frequency in s⁻¹. Assemblies define interior film, ordered continuous interior layers, area-weighted parallel path layers, ordered continuous exterior layers and exterior film. Reuse computeInsulation for each complete path and computeWallHeatTransfer for each active component. Sum transmittances weighted by area fraction. Infiltration and mechanical outdoor air are independent only in separate-stream mode. Total outdoor-air mode replaces both with one unrecovered stream.

Primary interaction uses shared SVG drawing primitives and wall elevations backed by the same SI model as the inspector. One validated edit per history transaction. Store physical inputs separately from display and drafts. Snapshot solved configurations in the existing schema-v1 report system.

An independent rational-arithmetic worksheet checks the workshop, 200 mm upgrade and parallel framing examples before workspace development. The user-specified wall properties are illustrative. Reference presets use identified records in EnergyPlus v24.2.0. The repository's structural metadata and standalone equations stay intact.

**Scope.** Steady sensible loads at specified temperatures. Ground coupling, latent loads, solar gains, detailed thermal bridges, pressure-network effects and annual energy are outside the model.

## Checkpoint 1 · Engineering foundation

Completed the versioned solver, two layer bases, parallel paths, opening geometry, thermal boundaries, signed loads, air accounting, delivered/purchased energy, design criteria and SI/US adapters. All 57 focused tests and the independent Python worksheet pass. Public entry points are BuildingThermalModel.solve(model), validate(model), solveAssembly(assembly, insideK, boundaryK) and example(kind). Commit subject: “Implement and verify the single-zone thermal model”.

Next implement the schematic, elevation placement, contextual inspector, section editor and bounded history. Full-suite, integration and browser verification remain outstanding.

## Checkpoint 2 · Graphical modeling and interaction

Checkpoint 1 is `8f5d04e`. The model and inspector now share an SI edit transaction with 50-step undo/redo. All six boundaries have selectable views. Exterior elevations accept repeated window/door placement, exact coordinates and confirmed graphical repositioning. The section editor supports shared or independently copied assemblies, continuous layers, parallel paths, material overrides and path-specific temperatures. The property sheet identifies the affected surfaces.

The 57 numerical tests and three DOM interaction journeys pass. Chromium 156 selected the roof directly from the drawing, synchronized the inspector and returned to the south wall. Initial screenshot inspected. Commit subject: “Add graphical building and thermal assembly editing”.

Next add portable projects, independent configurations, requirements, sensitivity, report snapshots and registry discovery. Full browser journeys, published examples, final visual review and the full test suite remain outstanding.

## Checkpoint 3 · Integrated workspace

Checkpoint 2 is `a9e3f8b`. Added complete result schedules, signed/gross balances, project criteria, constant-condition energy and optional entered efficiency/COP, independent alternatives, two solver-backed sweeps, workflow discovery, validated portable JSON and local save. Schema-v1 reports store detached results, individual openings, continuous and path layers, material bases, per-path films/fractions, comparisons, a reconstructible envelope and a path temperature section.

Nine additional project, sensitivity and report tests pass, including restoration alongside legacy schema-v1 entries. Registry and contextual discovery tests pass. The fourth checkpoint will publish the three numerical examples, exercise actual browser journeys, inspect desktop/mobile captures and printed pages, run regressions and submit one PR.

Chromium verified that a duplicated 200 mm alternative solves to 3008.531609 W, generates the study chart, survives local save/reload and appends to Project Reports. Commit subject: “Integrate thermal studies, alternatives, persistence and Project Reports”.

## Checkpoint 4 · Engineering and browser verification

Checkpoint 3 is `e0e8c0f`. The final commit is titled “Verify thermal design examples, browser journeys and engineering reports”. It completes the three loadable Given → Find → Solution → Result examples with numerical KaTeX derivations, source and model documentation, browser acceptance script and print evidence. The rational-arithmetic worksheet and the graphical workspace agree on 3409.985294 W for the workshop, 3008.531609 W for the 200 mm alternative and 3608.933544 W for the 85/15 wall.

Chromium 156 passed all five local building journeys and the four existing workflow browser suites. The final full npm suite passed 1,124 tests across 70 files with KaTeX available. Reviewed desktop and emulated-touch captures at 1440, 768, 390 and 320 CSS pixels and inspected the five-page A4 report. The review led to a shorter mobile toolbar, a visible placement outline, signed annotations, path-specific section labels and compact print columns. [Acceptance captures and PDF](building-thermal-screenshots/README.md)

Engineering and local acceptance work is complete. Reviewers can rerun the same building acceptance script against an authorized preview using `FORMULA_FOUNDRY_BASE_URL`. Firefox, WebKit, physical devices and an authenticated deployment were outside the available verification environment. The physical scope remains one rectangular steady-state sensible zone with prescribed thermal boundaries and one-dimensional parallel paths. Optional linear bridges and cost estimation are deferred. The next action is PR review. [Engineering specification, sources and reproduction commands](building-thermal-studio.md)
