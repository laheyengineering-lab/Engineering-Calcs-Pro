# Calculator trust and verification

Implementation evidence for [FF-010](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/issues/71), based on `4886fbd848cdbbbe445b659c428ebad2d9d5bbf1`. The [pinned blind-audit ledger](https://github.com/laheyengineering-lab/Engineering-Calcs-Pro/blob/4886fbd848cdbbbe445b659c428ebad2d9d5bbf1/docs/workbench-audit-ledger.md) retains the original dispositions. Independent acceptance and production smoke are pending with the QA Coordinator.

| Finding | Baseline reproduction and regression evidence |
|---|---|
| A01 | On Column Buckling, select carbon steel, 2 m effective length, pinned–pinned ends, and a solid 25.4 mm diameter. The pinned page shows `0 m⁴` while its substitution shows `2.043171e-8 m⁴`. A circle gives π × 0.0254⁴/64 = 2.043171232590885 × 10⁻⁸ m⁴ and Euler's equation gives 10.082645894679082 kN. The result shows `2.04317e-8 m⁴` for either 25.4 mm or 1 in, and the JSON round trip preserves the numeric value. |
| A02 | The pinned page used fixed decimal places for legacy tools, seven significant digits in newer forms, and a separate six-digit formatter for numeric report cells. The shared formatter uses up to six significant digits by default, with seven for expansion/electrical forms and eight for million-revolution bearing life where used by the numerical readout. Exact zero prints as `0`, including signed zero. Magnitudes below 0.001 and at or above 10⁹ use scientific notation. The source unit travels with each result. Form inputs, calculation equations, repeat comparisons and structured exports retain their existing precision. Legacy report snapshots that already contain display strings retain those historical strings. |
| A03 | Expand Units on Multilayer Insulation. The pinned select is labeled “Diameter, stroke and roughness” because it shares length conversions with the cylinder tools. The label now reads “Layer thickness”; the stored unit-group key stays compatible with existing studies and diagrams. |
| A04 | Thermal Expansion shows two “Variable Definitions” headings. The single list retains the coefficient unit and all eight symbols. The browser also verifies that a zero temperature interval produces a genuine zero displacement. |
| A05 | At 320 CSS px, inspect the long Hertzian Contact context and pipe pressure drop equations. Overflowing rendered display equations must have their leading visual term reachable and their scrolling contained within the equation. The browser checks CSS viewport width, leading-term geometry and the presence of MathML after KaTeX loads. The initial CI run also detected a 3 px document overflow on Cylinder Force at 320 px that local Chromium did not reproduce. The narrow layout now allows long headings and text to wrap and anchors inline MathML inside each expression. |
| A06 | About listed four categories. The complete category set is checked against the production registry at each tested width. |
| A07 | The pinned tree has no root 404 page. The root recovery page keeps nested-URL assets and links usable and includes the regular search palette, catalog, workflow and home links. The browser exercises a real missing nested HTTP request on a local server implementing the [Vercel static 404 convention](https://vercel.com/docs/routing/custom-404-pages). The deployed candidate response is a separate QA check. |
| A08 | The matrix below records the shipped calculator inventory and reference fixtures. Registry changes that lack a matrix row fail the test. |
| A09 | The browser bundle exercises global search, catalog, seven workflows from hub to saved report entry, a Pipe Flow → Pipe Pressure Drop transfer with provenance, a signed Moment sweep with −20 and +20 N·m endpoints and an explicit failed zero-force sample, study reload, Project Report JSON export and clean-context reimport, and headless Chromium A4 and Letter downloads from the report print layout. |

## Calculator coverage matrix

The 37 active IDs below are explicit. The three separately registered coming-soon IDs are `bearing-pv`, `deep-drawing` and `bolt-preload`. Routes are relative to the site root. Fixture sources describe derivations and comparison tolerances.

- **L** refers to [legacy worked examples](../tests/calculators/legacy-worked-examples.test.js) and the [individual page/core tests](../tests/calculators). The reference cases use SI engine inputs unless the row identifies a standalone page unit.
- **F** refers to [independent expansion and equivalent-unit cases](../tests/core/engineering-expansion.test.js) and [published fluid/thermal fixtures](../tests/fixtures/worked-examples.js).
- **E** refers to [independent electrical and equivalent-voltage cases](../tests/core/electrical-integration.test.js), [published electrical fixtures](../tests/fixtures/worked-examples.js) and the electrical solver tests in [tests/core](../tests/core). The alternate input path uses the equivalent millivolt source; supporting integration tests check µA, mA, Ω prefixes, capacitance, inductance, frequency and time conversions.
- The CI unit suite checks these fixtures. The browser bundle adds rendered evidence for the named regressions and selected results. Its screenshots are identified below.

| Calculator route | Fixture and independent invariant | Unit path and representative boundary |
|---|---|---|
| `calculators/beam-bending-stress.html` | L, 5 kN·m and 50 × 100 mm rectangle give 60 MPa; T-section centroid and inertia separately checked | N·m, mm geometry to MPa; rectangular/T-section axis selection |
| `calculators/beam-deflection.html` | L, central 10 kN on 3 m simple span gives 0.5625 mm and 7500 N·m | kN/m inputs and alternate deflection units; support and load case switches |
| `calculators/bearing-life.html` | L, (30/10)³ = 27 million rev, 300 h at 1500 rpm | kN rating and load, speed conversion; ball versus roller exponent, invalid zero load |
| `calculators/bolt-torque.html` | L, 0.20 × 0.010 × 50,000 = 100 N·m | mm and kN to SI; nominal/manual diameter and invalid input |
| `calculators/column-buckling.html` | L and browser, Euler load and circular second moment | 25.4 mm / 1 in, m⁴ to report; pinned/free/fixed factors and invalid hollow geometry |
| `calculators/cylinder-force.html` | L, 100/50 mm, 10 MPa gives gross 78.54 / 58.90 kN and usable 70.69 / 53.01 kN | mm, MPa to kN; rod ≥ bore, zero rod and efficiency boundary |
| `calculators/differential-thermal-expansion.html` | L, independently sum 0.480 and 0.648 mm to get −0.168 mm difference | entered α, mm and temperature to mm; multiple segments and signed differential |
| `calculators/factor-of-safety.html` | L, 250 MPa / 100 MPa = 2.5 | MPa stress or force ratio; capacity versus load modes and zero demand rejection |
| `calculators/fillet-weld.html` | L, ¼ in leg × 12 in gives 2.121 in² throat area; ASD capacity 44.54 kip | inch/kip to SI; ASD/LRFD and angle bounds |
| `calculators/hertzian-contact.html` | L, equal steel spheres give 0.4402 mm radius and 2464 MPa; cylinders give 0.3806 mm half-width | mm/in, MPa or GPa and N/lbf, spheres/cylinders/flat/concave and invalid geometry |
| `calculators/limits-and-fits.html` | [FF-007 size-fit benchmarks](limits-and-fits-calculator.md), 0.010–0.050 mm signed diametral clearance and inclusive target | Independent mm/in features, exact contact, reverse bounds and nonpositive size rejection |
| `calculators/moment.html` | L and browser sweep, 100 N × 25 mm = 2500 N·mm | metric and imperial input/output, positive length, signed sweep in Design Studies with a failed zero-force sample |
| `calculators/press-fit.html` | L, equal A36 ring/shaft with 0.05 mm diametral interference gives 75 MPa and hub-governed factor 2 | mm interference to Pa/MPa, sub-yield factor, invalid interference/geometry |
| `calculators/shaft-torsion.html` | L, 50 mm / 500 N·m gives 20.37 MPa and 0.0204 rad | mm/in and m/ft for the solid benchmark, N·mm and GPa; hollow geometry rejection, report retains 10⁻¹² m⁴ |
| `calculators/spring-calculations.html` | L, 5/40 mm and ten coils give index 8, 9.7656 N/mm, deflection 51.20 mm | mm, N and GPa to stress and rate; coil index/domain limits |
| `calculators/stress-strain.html` | L, 10 kN / 100 mm² = 100 MPa; 200 GPa and 0.5 m give 0.25 mm deformation | kN, mm², m and GPa; four solution modes and invalid divisors |
| `calculators/thermal-expansion.html` | L, 2 m × 12 µm/(m·°C) × 50 °C = 1.2 mm, fully restrained magnitude 120 MPa | 50 °C interval / 90 °F interval; signed temperature change and zero length rejection |
| `calculators/thick-walled-cylinder.html` | L, 50/100 mm internal pressure case gives 166.67 MPa inner hoop; external-only gives −266.67 MPa | mm, MPa to stress; inside/outside pressure envelopes and exact zero boundary traction |
| `calculators/thread-strength.html` | L, 61.2 mm² at 400 MPa gives 24.48 kN bolt tensile capacity | mm pitch / TPI, inch, lbf and psi; absent stripping input and short engagement |
| `calculators/pipe-flow.html` | F, 0.020 m/s in 100 mm pipe with 1 cSt gives Re 2000 | metric/imperial, stopped and regime switches |
| `calculators/pipe-pressure-drop.html` | F, 1.04 Pa with laminar fitting loss; independent Colebrook iteration for turbulent fixture | kPa/psi; smooth, zero flow and transitional regime |
| `calculators/pump-hydraulic-power.html` | F, 60 L/min × 200 kPa / 0.80 gives 250 W shaft power | pressure rise/head, kW/hp and GPM; zero work and efficiency invalidity |
| `calculators/hydraulic-cylinder-speed.html` | F, swept volumes over 6 L/min give 25.7611 s | mm/in, L/min/GPM; one stroke, input direction and rod ≥ bore |
| `calculators/pneumatic-air-consumption.html` | F, 2.5761 L × 600/100 × 10 gives 154.566 L/min | absolute/gauge pressure and temperature, kPa/psi and °C/°F; zero cycles |
| `calculators/multilayer-insulation.html` | F, 0.1/0.04 + 0.20 + 0.13 + 0.04 = 2.87 m²·K/W | layer thickness mm/in, metric/US thermal resistance; unused layers and invalid conductivity |
| `calculators/wall-heat-loss.html` | F, 20 m² × 0.30 × 20 K = 120 W and 1.2 kWh over 10 h | m²/ft² and °C/°F; sign reversal and zero duration |
| `calculators/wall-mounting.html` | F, 200 N × 0.30 m / 0.15 m / 2 = 200 N per upper fastener for bracket case | N/lbf and m/ft; centered versus eccentric and invalid arrangement |
| `calculators/ohms-law.html` | E, 12 V / 120 Ω = 0.1 A | V/mV, A/mA; zero V/current and undefined resistance |
| `calculators/circuit-studio.html` | E, series 100+200 Ω gives 0.04 A at 12 V | V/mV and Ω/kΩ; series/parallel, open/short and extreme conductance |
| `calculators/kirchhoff-circuit.html` | E, equal 100 Ω branches with 12 V and 6 V sources give 6 V center | V/mV; singular and inconsistent ideal shorts; large cancelling currents |
| `calculators/electrical-divider.html` | E, 12 V with 1 kΩ top and parallel 2 kΩ lower/load gives 6 V | V/mV, Ω/kΩ and mA; load and current divider branches |
| `calculators/dc-wire-voltage-drop.html` | E, 5 A × 2 × 10 m × 1.7241e−8 Ω·m / 2 mm² gives 0.86205 V | V/mV, mm²/AWG; zero drop and temperature bounds |
| `calculators/rc-transients.html` | E, 2 → 10 V is 6 V at ln(2) time constants | V/mV, µF and s/ms; zero time, tiny early changes, asymptote and invalid intervals |
| `calculators/rl-transients.html` | E, −1 → 3 A is 1 A at ln(2) time constants | V/mV, mH and ms; current decay, zero resistance/inductance and large time |
| `calculators/rlc-impedance.html` | E, 3 Ω and 4 Ω quadrature give 5 Ω magnitude | V/mV, Hz/kHz, mH and µF; resonance and ideal zero-impedance singularity |
| `calculators/ac-power-factor.html` | E, 120 V × 5 A × 0.8 = 480 W | V/mV and W/kW, rad/degrees; leading/lagging, unity, purely reactive and zero power |
| `calculators/speaker-impedance.html` | E, two parallel 8 Ω speakers give 4 Ω and 25 W at 10 V RMS | V/mV and Ω; idle, minimum load, series/parallel, invalid nominal impedance |

## Browser artifacts and gaps

The existing FF-004 CI evidence driver calls the FF-010 browser suite through its clean-run test entry point. In the exact-head `ff-browser-evidence-<sha>-<attempt>` bundle, look under `initial/calculator-trust/` or `rerun/calculator-trust/` for the assignment index and captures. Width directories show the named calculator regressions. `journeys/` shows the transfer, seven hub-to-report journeys including the restored Assembly Fit two-plate case, Design Studies sweep and reimported report. `a4/` and `letter/` contain actual PDFs and rendered first pages. The three isolated FF-004 negative controls retain their original assertions.

Deeper workflow paths have separate browser drivers under [tests/browser](../tests/browser) and persisted workflow coverage in [tests/smoke](../tests/smoke). The FF-010 bundle exercises each workspace from hub through local save and reload to a solved report snapshot at desktop width, and checks layout on all 37 calculator routes and seven workflow routes at all four widths. Browser tests do not manually rework every calculator at every width. The matrix distinguishes unit and boundary fixtures from captured browser results. Some legacy calculator unit tests cover selected conversion paths without a full SI/US equivalence pair for every tool. The QA Coordinator should retain these differences in the independent disposition and verify the deployed 404 status and search at the candidate revision. Physical mobile devices, native printer dialogs and a live screen reader were outside the Chromium evidence run.
