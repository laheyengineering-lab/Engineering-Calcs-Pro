# Fluid Power System Designer

[Open the actuator workspace](../workflows/fluid-power.html) · [Worked calculations](../workflows/fluid-power.html#worked-examples) · [Browser review and PDF](fluid-power-screenshots/)

Use this workspace to size one double-acting, single-rod actuator for repeated full strokes. For example, an indexing slide may have enough extension force while its return line is undersized during retraction. Enter the independent chamber pressures, resisting loads and travel specification to check both conditions. The first visit opens the solved hydraulic indexing example. **New project** starts an unsolved configuration with editable example inputs.

## Engineering basis and architecture

The positive axis points out of the rod end. The position runs from zero at the retracted stop to $L$ at the extended stop. The extension and retraction force tables each use positive force in the commanded direction. The drawing and signed-force profile use positive force to the right. An adverse pressure balance therefore reverses the pressure-force arrow. The separate load arrow depicts the specified external resistance.

| Existing engine or convention | Use in this workflow |
| --- | --- |
| Cylinder geometry and volumes | `computeCylinderAreas` supplies the piston, solid rod and cancellation-resistant annular areas. `computeCylinderVolumes` adds cap and rod swept volumes after validating stroke. The standalone area helper permits a zero rod. The workflow requires a strictly positive rod. |
| Standalone cylinder force | Its single gauge pressure acts against zero opposing gauge pressure. The workflow uses a separate four-pressure force balance and one explicit resisting-friction allowance. The standalone results remain the zero-opposition benchmark. |
| Cylinder cycle | `computeCylinderCycle` accepts directional flows or speeds and permits a single moving stroke. The workflow requires both strokes, supplies one basis, preserves specified times and adds two dwells. Both flows and speeds are magnitudes in the shared engine. |
| Pump power | `computePumpPower` also handles the density-dependent head conversion. The standalone engine and this workflow call `computePressureDuty` for their validated pressure-duty power product and efficiency calculation. The actuator calculation needs no assumed oil density. |
| Standalone pneumatic consumption | `computePneumaticConsumption` uses one working pressure for both directions and the reference pressure for ambient. A per-stroke ideal-gas calculation introduces independent working pressures and separates local atmosphere from reference pressure. |
| Column buckling and materials | `computeColumnBuckling` supplies the shared circular-section Euler calculation and ideal end factors. Library data supplies identified properties with condition and property basis. Unverified properties are unavailable. Custom properties can be entered explicitly. |
| Platform | Fluid/Shaft project serialization and Beam Studio's immutable edit boundaries inform the project model. Shared diagram primitives draw the live and saved section. The existing Study Chart draws sweeps and the printed cycle. The workflow registry serves the hub, catalog, command palette and five contextual calculator links. |

The design order was to establish the pressure references and directional equations, independently evaluate the reference cases, implement the DOM-free model, then bind the inspector, diagram, reports and acceptance journeys to it. The standalone field definitions and calculator diagrams in `expansion-models.js` and `expansion-diagrams.js` retain their original operating assumptions.

## Cylinder and directional force

For bore $D$, rod diameter $d$ and full stroke $L$, require $0<d<D$ and $L>0$. The chamber geometry is

$$
A_p=\pi D^2/4,\quad A_r=\pi d^2/4,\quad A_a=\pi(D-d)(D+d)/4,\qquad V_c=A_pL,\quad V_a=A_aL.
$$

The area ratio is $A_p/A_a$ and the full-cycle swept volume is $V_c+V_a$. Subscripts $c,r$ denote cap and rod ports. Subscripts $e,b$ denote extension and return travel. All four moving chamber pressures are specified **gauge** pressures against the same local atmosphere. The initial model supports nonnegative working and opposing chamber gauge pressures.

$$
F_e=p_{c,e}A_p-p_{r,e}A_a,\qquad F_b=p_{r,b}A_a-p_{c,b}A_p.
$$

For each stroke let $A_i,A_o$ be its inlet and outlet areas, $W$ the entered resisting external force and $F_f\ge0$ the resisting friction. Then $F_u=F-F_f$, margin $=F_u-W$, availability ratio $=F_u/W$ for $W>0$, and $p_{i,req}=(W+F_f+p_oA_o)/A_i$. A negative net force or margin keeps its sign. No second mechanical-efficiency correction is applied. These are steady force estimates at specified port pressures. The plotted trajectory remains a commanded trajectory even when a force or supply requirement fails.

### Inverse sizing and nominal alternatives

**Bore sizing** solves each inequality $F\ge W+F_f$ in piston area $A$. For a fixed rod area $R$, the two left sides are

$$
(p_{c,e}-p_{r,e})A+p_{r,e}R,\qquad (p_{r,b}-p_{c,b})A-p_{r,b}R,\quad A>R.
$$

For a fixed diameter ratio $k=d/D$ with $0<k<1$, replace $A_a$ by $(1-k^2)A$ in the forward equations and require $A>0$. Positive slopes set lower bounds, negative slopes set upper bounds, and a zero slope tests the constant force directly. Intersect both directions with the strict geometric domain before taking $D=2\sqrt{A/\pi}$. An empty intersection has no solution. A feasible open lower endpoint has an infimum without an attained minimum. Qualifying nominal candidates can still exist in that case.

The forward force calculation verifies the limiting bore and each listed candidate using both actual margins. A limiting diameter rounded just below its boundary is checked again within a few floating-point units above the root. An unverified minimum is reported as unavailable. The selected design stays independent until **Use candidate in design** applies the new diameter and, for fixed ratio, the matching rod. The default editable trial list is 32, 40, 50, 63, 80 and 100 mm, sizes found in the ISO 3320 metric bore series. The list conveys no manufacturer availability, ratings or fit.

## Four-stage cycle and hydraulic continuity

Each configuration selects one authoritative travel basis for both directions. Time and speed are available for both media. Hydraulic inlet-flow control additionally permits $v_i=Q_i/A_i$. Each direction has its own input. The other bases retain editable starting values for future use. Stroke durations and speeds must be positive. Either dwell can be zero.

| Stage ID | Motion | Signed velocity |
| --- | --- | --- |
| `extension` | $0\rightarrow L$ in $t_e$ | $+L/t_e$ |
| `extended-dwell` | hold $L$ for $t_{do}$ | 0 |
| `retraction` | $L\rightarrow0$ in $t_b$ | $-L/t_b$ |
| `retracted-dwell` | hold 0 for $t_{di}$ | 0 |

$T=t_e+t_{do}+t_b+t_{di}$, uninterrupted rate is $60/T$ cycles/min or $3600/T$ cycles/h, and the motion fraction is $(t_e+t_b)/T$. Stages span half-open time intervals. At a boundary the next nonempty stage supplies the state. The final endpoint is fully retracted and stationary. Position is continuous. Ideal velocity, moving pressures and flows can jump. Dwell pressures, holding force and pump power are unspecified.

During extension, $Q_{in}=A_pv_e$ and $Q_{out}=A_av_e$. During retraction, $Q_{in}=A_av_b$ and $Q_{out}=A_pv_b$, using speed magnitudes. Peak supply and peak return are evaluated separately. The average ideal liquid delivery is $(V_c+V_a)/T$. In the worked case the return path passes **44.1786 L/min** while the pump supplies **37.1101 L/min** during retraction.

## Hydraulic pressure, power and energy

Each moving-stage pump differential is $\Delta p=p_i+\Delta p_{line}-p_{inlet}$. The pressure loss is specified on the supply path. The signed pump inlet gauge pressure uses an explicitly stored atmospheric reference and must give a positive absolute inlet pressure. Each moving stage needs a nonnegative modeled pump rise. Opposing pressure already enters the cylinder balance. The supply assessment compares the required rise to the available pump differential.

| Quantity | Moving-stage calculation |
| --- | --- |
| Net cylinder pressure power | $p_iQ_{in}-p_oQ_{out}=Fv$ |
| Estimated usable mechanical power at specified speed | $(F-F_f)v$ |
| Pump hydraulic output | $P_h=\Delta p\,Q_{in}$ |
| Required pump shaft input | $P_s=P_h/\eta_p$ |
| Electrical input if motor efficiency is specified | $P_{el}=P_s/\eta_m$ |

Both efficiencies must be in $(0,1]$. The shaft work attributed to motion per cycle is $E_m=P_{s,e}t_e+P_{s,b}t_b$. Its average over the entire cycle is $E_m/T$. Operating-period estimates multiply this cycle average by the entered duration and prorate fractional cycles. They do not integrate a separately specified starting phase.

**The worked average of 2.9354256 kW covers moving-stage shaft work only.** Standby, unloading, relief bypass, leakage and holding power during dwell require additional system data. No commercial pump curve or complete machine energy balance is inferred.

## Pneumatic reference-air demand

Specify local atmospheric absolute pressure $p_{atm}$, reference absolute pressure $p_{ref}$ and absolute temperatures $T_w,T_{ref}$. The default example sets both absolute pressures to 101325 Pa and both temperatures to 293.15 K. They are independent inputs. Working absolute pressure for stroke $i$ is $p_{abs,i}=p_{atm}+p_{i,g}$. For the same number of moles at the two states,

$$
V_{ref,i}=V_i\frac{p_{abs,i}}{p_{ref}}\frac{T_{ref}}{T_w},\qquad
\bar Q_{ref,i}=\frac{V_{ref,i}}{t_i},\qquad
\bar Q_{ref}=\frac{V_{ref,e}+V_{ref,b}}{T}.
$$

The stage flow is averaged over specified travel time. The chamber-volume rate is $V_i/t_i$ at working conditions. The capacity check uses full-cycle average reference demand at the displayed reference state. An optional available gauge supply pressure is compared with the larger working pressure, neglecting upstream air-line loss. Exhaust backpressure acts in the force equations. The consumption model counts only newly charged swept volume. The operating-period estimate is cycle-average reference demand multiplied by the entered duration.

Dead space, tubing and valve volumes, initial pressurization, residual gas, leakage, choked flow, filling/exhaust dynamics, temperature transients and compressor power are outside the initial model. Pressure alone gives no validated travel speed. No instantaneous valve-flow peak is estimated.

## Rod assessment and requirements

The rod check requires an explicitly entered unsupported length $L_u$, a selected ideal end condition, Young's modulus $E$ and an independently specified axial load $N$. Positive $N$ is compression and negative $N$ is tension. Missing optional data leaves the fluid calculation available. The solid rod uses

$$
I=\pi d^4/64,\quad r_g=\sqrt{I/A_r},\quad L_e=K L_u,\quad
\lambda=L_e/r_g,\quad P_{cr}=\pi^2EI/L_e^2,\quad \sigma=N/A_r.
$$

The shared end factors are 2 for fixed–free, 1 for pinned–pinned, 0.699 for fixed–pinned and 0.5 for fixed–fixed. The ideal buckling ratio $P_{cr}/N$ requires compression. When yield strength $S_y$ and nonzero stress are available the nominal yield ratio is $S_y/|\sigma|$. The requested Euler ratio is assessed only when $P_{cr}/A_r<S_y$ and the load is compressive. Otherwise its requirement status is unavailable. Passing this elastic screen still assumes a straight, slender, concentrically loaded ideal column. Real imperfections, inelasticity, side loads, bearing/guide behavior, thread roots, mounting strength, rod-end hardware, fatigue and manufacturer buckling limits need separate checks.

Requirement margins use calculated minus minimum, or available maximum minus calculated demand. Both force requirements are assessed. Optional travel times, production target, pressure, volume-flow capacities, air and rod ratios are included when entered. Each row carries its status in text. **Not met** is a valid, reportable design result. Invalid geometry, operating conditions or malformed imports are rejected separately.

## Canonical model and public interface

The v1 physical model contains metres, square metres, cubic metres, seconds, hertz, kelvin, newtons, pascals, watts and dimensionless fractions. Null means an optional value is absent. Display conversions reuse the shared engineering unit library.

| Physical inputs | Fields |
| --- | --- |
| Identity and geometry | `version`, `mode`, `bore`, `rod`, `stroke`. Stable project and configuration IDs live in the enclosing project. |
| Forces | `extensionLoad`, `retractionLoad`, `friction` |
| Each medium | `extensionWorking`, `extensionOpposing`, `retractionWorking` and `retractionOpposing` gauge pressures |
| `hydraulic` | `loss`, `inlet`, `atmosphere`, `efficiency`, `motorEfficiency`, `pressureLimit`, `supplyLimit` and `returnLimit` |
| `pneumatic` | `atmosphere`, `reference`, `temperature`, `referenceTemperature`, `pressureLimit` and `supplyLimit` |
| `motion` and `targets` | `basis` selects `time`, `speed` or hydraulic `flow`. Direction-prefixed `Time`, `Speed` and `Flow` fields retain their SI inputs. `extendedDwell` and `retractedDwell` specify the stops. Targets contains optional `extensionTime`, `retractionTime` and `frequency`. Top-level `duration` is optional. |
| `sizing` | `constraint`, `ratio`, `candidates` in metres |
| `structure` | `enabled`, `material`, `modulus`, `yieldStrength`, `length`, `end`, `load`, `requiredRatio` |

For programmatic use, load `engineering-units.js`, `cylinder-geometry.js`, `fluid-thermal-calculations.js`, `column-buckling-calculation.js` and `fluid-power-model.js` in that order. The physics has no document, storage or animation dependency.

~~~js
const model = FluidPowerModel.example("hydraulic");
model.extensionLoad = 12000;
model.retractionLoad = 9000;
const result = FluidPowerModel.solve(model);
const sizing = result.sizing;
const state = FluidPowerModel.sample(result, 0.65);
~~~

`validate(model)` returns the valid model or throws a descriptive error. `solve(model)` returns geometry, both direction results, cycle, active supply duty, requirements, sizing and optional structure. `size(model)` performs the inverse assessment alone. `material(id)` supplies the canonical preset values. `sample(result, seconds)` returns the stage, time, position, fraction and signed velocity with the cursor bounded to the cycle. The report and page consume these same outputs.

## Graphical editing, alternatives and project exchange

- The stable component IDs are `cylinder`, `cap`, `rod`, `supply`, `valve`, `return` and `load`. SVG targets and keyboard-accessible buttons share a selection handler. A pointer records its object before a focus change can redraw the SVG. A completed tap commits the pending numerical input before changing selection. Native panning cancels a tap. Rejected edits restore the prior value and explain the error.
- Fluid ports A and B represent the cap and annular chambers. P connects to the working port and the opposing port connects to T or the exhaust. Only the active path is depicted. The sectional view bounds its proportions and exaggerates details to keep the piston and ports visible. The physical stroke fraction always bounds piston travel. Narrow viewports arrange pressure readouts below the assembly.
- The two sliders, selected stage, plotted cursor and schematic read one view time. Playback uses elapsed wall time and stops at the final station. Editing, selection, configuration replacement or hiding the page pauses playback. Reduced-motion mode steps through stages on request. Keyboard undo and redo act on a bounded 50-edit SI history outside native editing controls. A configuration switch clears the traversal history. Selection, playback, units and studies create no physical history entries.
- A mode change retains each medium's four pressures and supply conditions and invalidates its solution. Switching from hydraulic flow control to air explicitly selects the saved travel times. The prior hydraulic flow values remain available. Geometry, mechanical loads, targets and the structural data belong to the common actuator.
- Up to eight configurations own independent inputs and results. Duplicating starts an unsolved alternative. Pick another baseline before deleting the current baseline. The comparison uses separate hydraulic and air quantities and states each pneumatic reference basis.
- Each bore study runs full solves with either constant rod diameter or constant initial $d/D$. The pressure study varies extension working gauge pressure while retaining retraction and opposing pressures, geometry and motion inputs. The active motion basis and both dwell durations remain fixed in all studies. Every failed sample records its reason and creates a chart gap. Changing physical inputs or presentation units clears the displayed study.
- Local save uses `formulaFoundry.fluidPowerStudioProject`. The portable envelope contains `workflowId: "fluid-power-studio"`, `schemaVersion: 1`, `modelVersion: 1` and `project`. Project metadata includes title, description, notes, project ID, active and baseline IDs. Each configuration stores ID, name, display unit system, physical model and calculation status. Import checks exact fields, versions, finite inputs, domains, material provenance, IDs, configuration count and the 256 KiB UTF-8 limit before replacing the project. Solved records are recomputed. The format excludes results, selection, playback and history.
- A schema-v1 Project Report captures detached inputs, results, conditions, margins, equations, limitations, report-ready tables and comparisons. The registered static drawing uses mid-extension for a reproducible section. The single report chart shows position through the four-stage cycle. Related quantities are grouped to fit the existing five-table limit. Printed output uses the existing report print stylesheet. Later design changes invalidate capture eligibility and preserve all saved report entries.

## Independent reference cases

The independent [Python decimal worksheet](../tests/fixtures/fluid-power-reference.py) checks the published values to their displayed precision and works in mm, MPa, L and kW. Force uses the pressure difference on the full piston plus the signed correction for the rod area. Shaft work can be checked directly from the two swept volumes as $\sum_i \Delta p_i V_i/\eta_p$, independently of the time integration. For the gas calculation use a fixed mass at each stroke's working absolute state and express that mass at the reference density. The worked examples include Given, Find, numerical substitutions, Result and individual load actions. [Worked examples](../workflows/fluid-power.html#worked-examples)

| Quantity | Hydraulic example | Pneumatic example |
| --- | ---: | ---: |
| Bore / rod / stroke | 50 / 20 / 150 mm | 50 / 20 / 150 mm |
| Working / opposing gauge pressure, both strokes | 6 / 0.3 MPa | 600 / 50 kPa |
| Piston / annular area | 1963.495408 / 1649.336143 mm² | same |
| Cap / rod swept volume | 0.294524311 / 0.247400421 L | same |
| Directional forces, extension / retraction | 11.2861716 / 9.3069682 kN | 1095.630438 / 891.426915 N |
| Stage durations, including dwells | 0.5 / 0.3 / 0.4 / 0.3 s | same |
| Cycle / production | 1.5 s / 40 cycles per minute | same |
| Inlet flow, extension / retraction | 35.3429174 / 37.1100632 L/min | — |
| Return flow, extension / retraction | 29.6880506 / 44.1786467 L/min | — |
| Pressure rise, both strokes | 6.5 MPa | — |
| Shaft power, extension / retraction | 4.7860201 / 5.0253211 kW | — |
| Motion shaft energy / full-cycle motion average | 4.4031385 kJ / 2.9354256 kW | — |
| Working absolute pressure, both strokes | — | 701325 Pa |
| Reference air / cycle | — | 3.750953498 L |
| Reference demand, full-cycle average | — | 150.0381399 L/min |
| Stage-average reference demand, extension / retraction | — | 244.6274020 / 256.8587722 L/min |

The hydraulic case has 0.5 MPa supply loss, zero gauge pump inlet and 80% efficiency. The pneumatic case uses local atmosphere and reference pressure of 101325 Pa absolute and both temperatures of 293.15 K. Both cases have zero friction. The pneumatic moving-stage values are averages at that reference state.

A separate pinned–pinned, 20 mm solid rod with **1 m explicitly unsupported length**, $E=200$ GPa, $S_y=250$ MPa and 3000 N specified compression gives $I=7853.981634$ mm⁴, $r_g=5$ mm, $\lambda=200$, $\sigma=9.549297$ MPa and $P_{cr}=15503.13834$ N. Euler critical stress is 49.34802 MPa. The ideal critical-load and nominal yield ratios are 5.167713 and 26.17994. These example properties use the shared A36 reference. Product form and actual rod restraint matter.

Known-answer tests compare with rounded independent constants at $10^{-15}+2\times10^{-10}|x_{ref}|$ in the tested quantity. A separate reconstruction from US customary units allows $5\times10^{-8}$ relative difference for the shared rounded psi conversion. Browser assertions allow for displayed significant figures. These are numerical checks. Model idealization and actual component uncertainty are separate engineering considerations.

## Browser acceptance

Run from the repository root, using the existing development dependencies, the pinned KaTeX 0.16.11 distribution, Python Playwright and an installed Chromium binary. The browser script serves the static app on a temporary loopback port, exercises the actual workspace and exports a PDF. It uses local math assets for reproducibility.

~~~sh
FORMULA_FOUNDRY_KATEX_DIR=/path/to/katex/dist npm test
FORMULA_FOUNDRY_KATEX_DIR=/path/to/katex/dist CHROMIUM=/usr/bin/chromium \
  python tests/browser/fluid-power.py /tmp/fluid-power-review
~~~

| Journey | Observed behavior |
| --- | --- |
| Hydraulic | Select actual section objects and chart stages. Commit a pending diameter by selecting a chamber. Enter pressure, load, timing and pump inputs. Solve the benchmark with a negative extension margin, verify return flow, and play, pause, reset and scrub into dwell. |
| Pneumatic | Switch modes and check stale-result gating. Enter ambient and reference states, independent pressures and an undersized air supply. Verify the reference flows and loadable example. |
| Alternatives | Check a fixed-ratio bore candidate through the forward solve, hydraulic flow control and pneumatic time-only/speed control. Duplicate and rename a design, switch baselines, compare, run both studies, exercise history, switch units, and use the command palette. |
| Persistence and report | Save through Studio Actions, reload, download and import both JSON formats, reject invalid geometry without state replacement, change the active design and verify snapshot immutability. Check rendered equations and export a six-page A4 report. |
| Responsive | Use 1440 px desktop, 1024 px tablet and 390/320 px emulated touch layouts. Verify selection, editing, compact navigation, viewport overflow, native vertical touch scrolling, chart controls and reduced-motion stage stepping. |

Chromium 156.0.8078.79 ran all five journeys. The full suite passed 1,044 tests across 66 files. The existing Fluid System Designer, Shaft & Bearing System Designer and Beam Design Studio Chromium acceptance scripts also passed. Firefox and WebKit executables were unavailable. Touch tests used browser emulation. [Acceptance captures and printed output](fluid-power-screenshots/)

## Technical references

- Anthony Esposito, *Fluid Power with Applications*, 7th ed. Single-rod cylinder areas, pressure force, flow/velocity and hydraulic power. [Book record](https://search.worldcat.org/isbn/9780135136904)
- U.S. Department of Energy, *DOE Fundamentals Handbook, Thermodynamics, Heat Transfer, and Fluid Flow*, Vol. 3. Continuity and steady incompressible flow. [Handbook](https://www.energy.gov/ehss/articles/doe-hdbk-10123-92)
- OpenStax, *University Physics*, Vol. 2, “Molecular Model of an Ideal Gas.” Absolute pressure and temperature in the ideal-gas law. [Text](https://openstax.org/books/university-physics-volume-2/pages/2-1-molecular-model-of-an-ideal-gas)
- S. P. Timoshenko and J. M. Gere, *Theory of Elastic Stability*, 2nd ed. Elastic column stability and idealized end restraints.
- ISO 3320:2013, *Fluid power systems and components — Cylinder bores and piston rod diameters and area ratios — Metric series*. Dimensional reference for the example candidate list. [ISO catalog](https://www.iso.org/search.html?q=ISO%203320)
