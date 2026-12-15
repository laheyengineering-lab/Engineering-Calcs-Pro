# Building Thermal System Designer

Assess a workshop, garage or other rectangular conditioned space at specified steady design conditions. Select a wall to inspect its construction, place openings in its elevation, or inspect the thermal paths through the assembly. The first visit opens the solved 10 m × 8 m workshop. A new project starts with reference wall, upper-boundary and floor assemblies assigned, an empty opening schedule, zero outdoor-air flows and an unspecified operating period. [Open the workspace](../workflows/building-thermal.html) · [Worked calculations](../workflows/building-thermal.html#worked-examples) · [Browser captures and printed report](building-thermal-screenshots/)

## Engineering model

The zone has one uniform indoor air temperature. Length runs along the south and north walls, width along the east and west walls. Dimensions describe a single set of thermal-boundary planes. A flat upper boundary represents either the ceiling or the roof enclosing the conditioned volume. The floor and upper boundary each use the footprint.

$$
A_f=LW,\qquad V=LWh,\qquad A_{w,g}=2(L+W)h,\qquad
A_{w,n}=A_{w,g}-\sum_o w_o h_o .
$$

Each window or door has a host wall, horizontal offset measured from the left **as seen from outside**, and sill height above the floor. Its rectangle must lie on that wall. Touching edges are permitted. Edge comparisons treat differences within four relative machine epsilons as coincident after unit conversion. Positive overlap rejects the edit and identifies the conflicting opening. Reducing a dimension past an existing opening rejects the resize and preserves the prior geometry.

An opening inherits its host's temperature boundary. Its U is a whole-product value including frame effects. Enter manufacturer data for the applicable product and size. The solver subtracts the opening from its opaque host once and solves its own area independently. Geometric envelope area includes every face. Active transmission area excludes adiabatic faces and their openings. The inspector reports both.

### Construction, material data and path temperatures

For each complete path, start at indoor air, cross the interior film, continuous interior layers, the layers specific to that path, continuous exterior layers and the exterior film. A homogeneous material uses thickness and conductivity. A direct layer has one positive area resistance. Effective cavity or air-gap resistances can be entered directly with their source, orientation and service conditions. When entering a complete assembly R that already includes films, set both additional films to zero.

$$
R_j=t_j/k_j,\qquad R_p=R_{si}+\sum_j R_j+R_{se},\qquad
U_{eff}=\sum_p f_p/R_p,\qquad R_{eff}=1/U_{eff}.
$$

Each path has a nonnegative fraction. Their sum must be within $10^{-9}$ of one. A continuous layer contributes to every path crossing it. Parallel paths partition the same opaque area. For path $p$, signed heat flux is $q_p=(T_i-T_b)/R_p$. The temperature after any interface is $T_i-q_p R_{cumulative}$. The section identifies the path, its area fraction, layer resistance, thickness or direct basis, and boundary-side interface temperature. The inspector also reports the share of that path's total resistance contributed by a selected layer.

Area resistance has units m²·K/W. For a transmitting component of area $A$, its overall resistance is $1/(UA)$ in K/W. The shared conversion library uses the International Table BTU (1055.05585262 J), the international foot (0.3048 m) and a temperature difference of 5/9 K per °F. Thus 1 h·ft²·°F/BTU ≈ 0.17611018 m²·K/W and 1 BTU/(h·ft²·°F) ≈ 5.67826334 W/(m²·K). Absolute Fahrenheit uses the separate offset conversion. [Engineering units](engineering-units.md)

The existing material database describes predominantly metals for structural calculations. The standalone insulation calculator accepts manual thermal layer properties. The three building presets below reproduce identified simulation inputs from *EnergyPlus v24.2.0*, test file *5ZoneAirCooled.idf*. The conductivity and source are copied into the model when a preset is assigned. Thickness stays under the designer's control. [Pinned technical source](https://github.com/NatLabRockies/EnergyPlus/blob/v24.2.0/testfiles/5ZoneAirCooled.idf) · [Structural material reference](material-reference.md)

| Reference layer | EnergyPlus record | Source density (kg/m³) | Conductivity (W/(m·K)) |
| --- | --- | ---: | ---: |
| Gypsum board | GP01 | 801 | 0.160 |
| Plywood sheathing | PW03 | 545 | 0.115 |
| Cavity insulation | IN02 | 10 | 0.043 |

These values represent those example materials at their stated densities. Density, moisture, temperature, installation and product formulation affect service performance. Use declared design properties for a specified product. A manual conductivity or resistance override updates the basis to user-entered and permits a source and notes. The workshop's 0.25, 0.040 and 0.12 W/(m·K) values are separately specified numerical examples. Its roof and floor use whole-assembly direct R-values.

### Boundary heat transfer and sign

Outdoor components track outdoor design temperature. Adjacent conditioned, adjacent unconditioned and specified-temperature boundaries use independent entered temperatures. An adiabatic component has zero active conductance and heat transfer. A specified floor temperature can model an adjacent space. A ground-coupled slab or basement needs a different physical model.

$$
H_i=U_iA_i,\qquad Q_i=H_i(T_{in}-T_{b,i}),\qquad Q_{tr}=\sum_iQ_i.
$$

Positive watts leave the zone. Negative watts enter. The solver keeps individual signed terms, gross outward losses, gross inward gains and their signed balance. Each outward share uses gross outward watts as denominator and is unavailable when that denominator is zero. The component schedule retains different boundary temperatures. A single outdoor-temperature-normalized building UA would conflate the floor and outdoor conditions in the workshop.

### Outdoor air

In separate-stream mode, specify operating infiltration as ACH or volumetric flow and the mechanical stream as **outdoor** volumetric flow. The two entries explicitly describe independent contributions. In total-air mode one estimate includes both contributions. Switching to total combines their volumes, clears the separate mechanical flow and applies zero recovery to the combined estimate. Switching back assigns the total to infiltration with zero initial mechanical flow. Undo restores the previous separate inputs.

$$
\dot V_{inf}=n_{ACH}V/3600,\quad
Q_{inf}=\rho c_p\dot V_{inf}(T_{in}-T_{out}),\quad
Q_{vent}=\rho c_p\dot V_{oa}(1-\epsilon_s)(T_{in}-T_{out}).
$$

Sensible recovery effectiveness ranges from zero to one and acts only on mechanical outdoor air. In total mode $Q_{air}=\rho c_p\dot V_{total}(T_{in}-T_{out})$. Recirculated air is excluded. The editable default $\rho=1.2$ kg/m³ and $c_p=1005$ J/(kg·K) are rounded dry-air assumptions near room temperature and atmospheric pressure. For scale, the ideal-gas estimate at 101325 Pa and 293.15 K is $101325/(287.05\times293.15)\approx1.20$ kg/m³. Operating infiltration is an input assumption. ACH50 is a blower-door result at a specified pressure differential and has no conversion in this workflow.

### Load, energy and design requirements

$$
Q_{net}=Q_{tr}+Q_{air},\quad Q_{heat}=\max(0,Q_{net}),\quad
Q_{gain}=\max(0,-Q_{net}),\quad I_{heat}=Q_{heat}/(LW).
$$

Preliminary heating is displayed in kW on the SI model summary and W in the schedule, or BTU/h in US customary. Over optional constant duration $t$, signed energy is $Q_{net}t$ and delivered heating energy is $Q_{heat}t$. Entering one system performance permits purchased-energy estimation. Divide delivered heating energy by the entered efficiency ($0<\eta\le1$) or COP ($\mathrm{COP}>0$). Setting one basis replaces the other. Zero duration gives zero energy. An unspecified duration leaves period energy unavailable.

Optional project criteria check whole-building heating, heating intensity, active wall U/R, upper-boundary U, outward air demand and delivered energy. Maximum criteria use limit minus actual. Minimum R uses actual minus limit. A difference within four relative machine epsilons is reported as zero margin to accommodate floating-point rounding. Wall checks use the least favorable active opaque wall. An unavailable basis gives an unavailable check. Unmet criteria leave the model solvable and reportable. These are design criteria supplied by the user.

### Applicability

The tool evaluates single-zone steady-state **sensible** transmission and outdoor-air demand. Detailed junctions, steel framing heat spreading, ground coupling, pressure-driven airflow networks, transient thermal mass, solar and latent loads, moisture and condensation, heat-recovery frost control, annual weather, seasonal equipment efficiency, cost and linear thermal bridges are outside this release. Equipment selection, HVAC design certification and jurisdictional compliance require separate work. For the governing physical principles see Bergman, Lavine, Incropera and DeWitt, *Fundamentals of Heat and Mass Transfer*, 7th ed., ch. 3 (one-dimensional conduction and thermal circuits), and the steady-flow sensible enthalpy balance $\dot m c_p\Delta T$.

## Canonical data and public entry points

Load `engineering-units.js`, `fluid-thermal-calculations.js`, `building-thermal-model.js` and `building-thermal-units.js` as classic scripts. The engine is independent of the DOM, storage and display system. Existing `computeInsulation` resolves each complete path, including films and layer contributions. Existing `computeWallHeatTransfer` supplies signed rates for positive active areas. Zero active area is a separate zero-conductance case. [Standalone thermal calculations](fluid-thermal-practical-calculators.md)

| v1 field | Meaning |
| --- | --- |
| `version, id, geometry, indoor, outdoor` | Stable zone ID, length/width/height in m, absolute temperatures in K |
| `surfaces[]` | Six stable IDs, names, reusable assembly IDs, boundary types and nullable independent temperatures |
| `assemblies[]` | IDs/names, two film resistances, `insideLayers`, `paths` and `outsideLayers` |
| `paths[]` | ID, name, dimensionless area fraction and ordered layers |
| Layer | ID, name, source, notes, and either thickness (m) plus conductivity or direct area resistance |
| `openings[]` | ID, name, kind, wall ID, left offset, sill, width, height (m), whole-product U, source and notes |
| `air` | Mode, basis, rate, mechanical flow (m³/s), recovery fraction, density and specific heat. Canonical ACH-basis rate is s⁻¹. |
| `period` | Nullable duration (s), delivered/efficiency/COP basis, nullable performance |
| `requirements` | Optional SI limits. An absent value is JSON null. |

~~~js
const model = BuildingThermalModel.example("workshop");
model.assemblies[0].paths[0].layers[0].thickness = 0.2;
BuildingThermalModel.validate(model);
const result = BuildingThermalModel.solve(model);
const south = result.components.find(component => component.id === "south");
const section = BuildingThermalModel.solveAssembly(model.assemblies[0], model.indoor, model.outdoor);
// result.heating ≈ 3008.531609 W; south.area = 17 m²; section.r = 5.22 m²·K/W
~~~

`validate(model)` checks structure, references, domains, path fractions and geometry. `solve(model)` also checks derived quantities and returns geometry, per-surface path responses, components, air streams, grouped and signed rates, heating/gain, energy and requirements. `solveAssembly(assembly, insideK, boundaryK)` returns complete path resistances, fluxes and individual temperature profiles. Invalid inputs throw descriptive errors. IDs are unique within their enclosing model. Model and results contain SI quantities throughout.

## Graphical editing and history

The original SVG uses the shared engineering scene, dimension and arrow primitives. The southeast projection shows two walls and the upper face. Select an obscured wall from the object list to open its exterior elevation, or choose the floor or upper plan. The object list, SVG, inspector and selectable results use the same IDs. The heat view annotates signed component watts and the selected component's contribution to gross outward loss. It depicts component-level heat transfer.

Choose **+ Window** or **+ Door** on a wall, click its lower-left corner on the elevation, then confirm the location, dimensions and whole-product U. Exact inputs and confirmation sit above the dashed preview. Long unit labels sit below the numerical entry. An invalid draft remains editable. The message names the overlapping opening or exceeded wall edge, and the drawing highlights the conflict when visible. Touching edges are permitted. **Reposition on wall** uses the same controls. Inspector messages explain rejected exact edits and name openings that prevent a resize. Screen points are converted through the inverse SVG transform. Enter, Tab or a selection change commits the active field. Escape cancels placement and returns focus to its initiating control.

The mechanical sensible recovery field accepts 0–100% in both display systems. The solver stores a fraction from zero to one. Rejected entries restore the previous percentage and explain the valid range beside the Air exchange fields.

In the section editor, select a layer graphically or from its ordered region. Each complete path has its own row and temperature profile. Widths are bounded for legibility. Longer stacks scroll locally. Move Up/Down reorders the selected region. Continuous layer identities span all applicable paths. A new parallel path starts as an independent copy with 15% of the selected path's former area. Fraction edits identify the path that balances the change. The affected surface list appears above every assembly. **Duplicate for this surface** copies the assembly, paths and layer IDs and reassigns only the selected surface.

The reusable interaction pattern is to resolve a stable selection into the current model, copy on a committed physical operation, validate that copy, and redraw from the accepted state. The page keeps view, display units and uncommitted placement separately. A physical edit invalidates the stored solution and report eligibility. The history holds up to 50 prior model states. Undo/redo outside editing controls changes one physical transaction. Native input undo is preserved. Edits that fail validation leave the prior model, results and history intact. Selecting a different configuration, loading an example or replacing the project clears traversal history.

## Alternatives and sensitivity

Duplicate up to eight independent named configurations, select a baseline and solve each design. The comparison shows each wall, the upper boundary and the floor individually. Each construction row names the assembly, identifies all surfaces sharing it and shows effective R and U from the current solver result. Stable surface and assembly IDs trace reassignments even when two assemblies share a label. Rename notices are distinct from changed construction inputs. A draft or edited column shows its current assembly assignments and marks its R, U and load results as pending. Heating and energy deltas require current results on both sides. Relative changes are omitted at a zero baseline. The conditions row flags differences in design temperatures, boundary assignments, operating period, performance basis or air properties.

`BuildingThermalAnalysis.study(model, spec)` runs 2–41 full solves on detached copies. For a thickness sweep, supply `kind: "thickness"`, `surfaceId`, `layerId`, SI `start`, `end` and integer `count`. The assembly assignment list identifies every affected surface. Each row records selected-surface watts, assembly R/U and building heating. For `kind: "infiltration"`, supply a rate range in s⁻¹ or m³/s matching the separate-stream basis. Mechanical ventilation and independent boundary temperatures stay fixed. Invalid samples retain an explanation and create gaps in the shared Study Chart. No study mutates the active configuration.

## Persistence and engineering reports

Local save uses `formulaFoundry.buildingThermalStudioProject`. Portable JSON has `workflowId: "building-thermal-studio"`, `schemaVersion: 1`, `modelVersion: 1` and a project with ID, title, description, notes, active/baseline IDs and configurations. Each configuration carries its ID, name, status and physical model. `BuildingThermalProject.serialize(project)` and `parse(text)` perform exchange. Display preferences, result objects, history, selection and drafts are outside the file. Imports validate the complete project before replacing it. A saved solved configuration is solved again from its inputs.

The latest display units and building view are remembered under `formulaFoundry.buildingThermalStudioView` for this browser and site origin. The preference applies across building projects and configurations, survives navigation and is saved as the view changes. SI and Axonometric are the defaults. Unsupported preferences fall back to defaults, and unavailable storage leaves the view usable for the current session. Preferences and placement drafts stay out of physical history and portable files. Reports retain the presentation units used at capture.

Limits are 2 MiB UTF-8 per project, eight configurations, six surfaces, 64 openings, 24 assemblies, eight paths per assembly, 64 layers per region and 192 distinct layers per model. Unknown fields, nonfinite values, duplicate IDs, unresolved references and invalid geometry are rejected. Local storage failures are reported in the project controls.

The schema-v1 Project Report stores detached identification, quantities, requirements, sources, construction schedules, openings, component balances and alternatives. One table records each layer once in its own region. A separate path table carries fractions, both films and effective values. The three-column comparison schedule records the baseline envelope, outcomes and differences for each alternative, including changes to surface assignments. It flags inactive stale alternatives and leaves their solved values blank. This keeps the five-table limit and permits all eight configurations to print on portrait pages. The primary drawing retains all opening hosts and rectangles. A companion static temperature profile records the first complete south-wall path when active and within the 64-station diagram limit. The numerical construction tables remain available for larger paths. The line chart records signed thermal energy over the specified interval, or one explicitly labeled illustrative hour when duration is absent. Print uses the shared report page with static graphics and stored data. [Report system](reporting.md)

## Independent numerical verification

The reference worksheet uses Python rational arithmetic and the specified physical inputs. It imports no production calculation code. For the principal numerical tests the absolute tolerance is $10^{-9}+10^{-9}|x_{reference}|$ in the tested units. The production solver preserves full floating-point results. [Independent worksheet](../tests/fixtures/building-thermal-reference.py) · [Loadable mathematical examples](../workflows/building-thermal.html#worked-examples)

| Quantity | Original workshop | 200 mm alternative | 85% cavity / 15% framing |
| --- | ---: | ---: | ---: |
| Effective wall R (m²·K/W) | 2.72 | 5.22 | 2.198260870 |
| Effective wall U (W/(m²·K)) | 0.367647059 | 0.191570881 | 0.454905063 |
| Opaque walls (W) | 838.235294 | 436.781609 | 1037.183544 |
| Windows / door / roof / floor (W) | 576 / 120 / 480 / 240 | same | same |
| Transmission (W) | 2254.235294 | 1852.781609 | 2453.183544 |
| Infiltration / ventilation after recovery (W) | 1005 / 150.75 | same | same |
| Preliminary heating (W) | 3409.985294 | 3008.531609 | 3608.933544 |
| Delivered energy in 24 h (kWh) | 81.839647 | 72.204759 | 86.614405 |

The workshop requires 11,635.35 BTU/h at the specified conditions. Doubling the wall insulation removes 401.453685 W, or 11.772886% of the whole-building heating requirement. Introducing the illustrative timber path increases **wall** heat transfer by 23.734177%.

### New Hampshire workshop UAT

The December 14 case uses a 40 × 30 × 10 ft zone at 60°F indoors, 5°F outdoors and 40°F across the floor. Its R-15 walls, R-30 upper boundary and R-10 floor are complete assembly inputs, including films. Enter them as direct layers with zero additional film resistance. Door and window areas are 165 and 48 ft². Subtracting the combined 213 ft² from 1,400 ft² of gross wall leaves 1,187 ft² opaque. The 12,000 ft³ volume at 0.5 ACH yields 100 cfm of infiltration. Separate mechanical outdoor air is 40 cfm at 70% recovery.

| Contribution | Baseline (BTU/h) |
| --- | ---: |
| Operating infiltration | 5,934.15 |
| Doors | 4,364.25 |
| Opaque walls | 4,352.33 |
| Floor | 2,400.00 |
| Roof / ceiling | 2,200.00 |
| Windows | 792.00 |
| Recovered mechanical outdoor-air load | 712.10 |
| Total | 20,754.83 |

The total is approximately 6.083 kW. Upgrading the shared walls to R-25 yields 19,013.89 BTU/h (8.39% less). Halving infiltration yields 17,787.75 BTU/h (14.30% less). Upgrading the west wall alone from R-15 to R-20 cuts its loss from 1,100 to 825 BTU/h and lowers the total to 20,479.83 BTU/h. A separate west wall with 75% R-20 and 25% R-5 has effective U = 0.0875 BTU/(h·ft²·°F), effective R = 11.428571 h·ft²·°F/BTU and west-wall loss of 1,443.75 BTU/h. [UAT inputs](../tests/fixtures/building-thermal-new-hampshire.json) · [Independent calculations](../tests/fixtures/building-thermal-reference.py)

## Browser verification

Run the following from the checkout with the project's Node dependencies, Python Playwright, Chromium and the pinned KaTeX 0.16.11 distribution available. The KaTeX directory includes its fonts and contrib files. The browser runner serves the actual static site on a free loopback port. An optional `FORMULA_FOUNDRY_BASE_URL` selects a supplied site origin and optional subdirectory. Use an environment with authorized access to that origin. The script makes no deployment or access changes.

~~~sh
export FORMULA_FOUNDRY_KATEX_DIR=/path/to/katex-0.16.11/dist
python tests/fixtures/building-thermal-reference.py
npm test
python tests/browser/building-thermal.py /tmp/building-thermal-review
python tests/browser/building-thermal-uat.py /tmp/building-thermal-uat
~~~

The original five journeys use actual Chromium controls, SVG pointer and keyboard input, emulated touch, downloads, JSON file inputs and an A4 print capture. The UAT runner builds the New Hampshire project through the same controls, tests the original 1348 × 926 layout with pinned and collapsed navigation, exercises eight configuration columns, and prints a report containing both unsolved and edited inactive alternatives. Desktop, tablet and phone widths include 1440, 768, 390 and 320 CSS pixels. The four pre-existing workflow runners exercise the shared platform and report page. [Original acceptance evidence](building-thermal-screenshots/README.md) · [UAT screenshots and print](building-thermal-uat/README.md) · [Checkpoint history](building-thermal-progress.md)
