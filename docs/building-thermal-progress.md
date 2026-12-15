# Building Thermal Studio development record

Feature branch `feature/building-thermal-studio` starts at merged PR #50, `d69b689`. Checkpoint commits can be located by their subjects in this branch's first-parent history.

The fifth checkpoint records the corrections from the December 14 independent UAT on PR #51. The record below links the engineering specification, numerical checks and browser evidence.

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

Checkpoint 3 is `e0e8c0f`. Checkpoint 4 is `822969f`. It completes the three loadable Given → Find → Solution → Result examples with numerical KaTeX derivations, source and model documentation, browser acceptance script and print evidence. The rational-arithmetic worksheet and the graphical workspace agree on 3409.985294 W for the workshop, 3008.531609 W for the 200 mm alternative and 3608.933544 W for the 85/15 wall.

Chromium 156 passed all five local building journeys and the four existing workflow browser suites. The final full npm suite passed 1,124 tests across 70 files with KaTeX available. Reviewed desktop and emulated-touch captures at 1440, 768, 390 and 320 CSS pixels and inspected the five-page A4 report. The review led to a shorter mobile toolbar, a visible placement outline, signed annotations, path-specific section labels and compact print columns. [Acceptance captures and PDF](building-thermal-screenshots/README.md)

Engineering and local acceptance work is complete. Reviewers can rerun the same building acceptance script against an authorized preview using `FORMULA_FOUNDRY_BASE_URL`. Firefox, WebKit, physical devices and an authenticated deployment were outside the available verification environment. The physical scope remains one rectangular steady-state sensible zone with prescribed thermal boundaries and one-dimensional parallel paths. Optional linear bridges and cost estimation are deferred. The next action is PR review. [Engineering specification, sources and reproduction commands](building-thermal-studio.md)

## Checkpoint 5 · Independent UAT corrections

PR #52 brought the master development history to `main` at `531ef74`. Merge commit `de9d498` integrates it into the existing PR #51 branch. The corrective commit is titled “Correct Building Thermal Studio findings from independent UAT”.

| Finding | Disposition |
| --- | --- |
| FF-01 | The comparison traces all six surfaces by stable IDs. It lists shared scope, assignment and construction changes, current effective R and U, and missing solutions. A three-column snapshot schedule carries the same changes through A4 printing. |
| FF-02 | Exact placement controls and feedback sit above the elevation. The drawing marks a conflicting opening or exceeded wall edge. Draft correction, graphical moves, exact edits, edge contact and atomic rejection were exercised through the browser. |
| FF-03 | The recovery inspector reports 0–100% in both display systems. Invalid entries restore the prior value. Recovery remains limited to the separate mechanical stream. |
| FF-04 | Display units and the current view persist under a separate browser-local key. Reload, navigation, unavailable storage and invalid preferences were verified independently of the physical project. |

The independent New Hampshire baseline is 20,754.83 BTU/h (6.083 kW). The shared R-25 walls yield 19,013.89 BTU/h, halved infiltration 17,787.75 BTU/h and a west-only R-20 wall 20,479.83 BTU/h. The parallel-path west wall yields U = 0.0875 BTU/(h·ft²·°F) and 1,443.75 BTU/h locally. The original metric examples also pass the same independent worksheet. [Engineering specification and numerical checks](building-thermal-studio.md#new-hampshire-workshop-uat)

The full suite passed 1,136 tests across 70 files with pinned KaTeX. Both Building Thermal Chromium runners and the four earlier workflow suites passed. The UAT exercised the 1348 × 926 CSS-pixel layout, expanded and collapsed navigation, emulated touch, portable version-1 workflow files, schema-v1 reports, and printing eight configurations with an inactive stale alternative. Deployed-preview graphical acceptance and product-owner approval are pending. [Corrected views and print evidence](building-thermal-uat/README.md)

Potential follow-up conveniences are a dedicated complete-assembly R-value entry and snapping opening sills to the floor line. Current models express complete assembly resistance with a direct layer and zero additional films. Set the sill to zero for floor contact.
