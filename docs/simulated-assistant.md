# Simulated assistant

On the homepage, choose [Simulated assistant](../projects.html#assistant) under **Connected Engineering Projects**. Select or create a project at the top of the page before editing. The assistant runs one fixed calculation locally. It has no provider, credentials, network calls or generated code. It does not select equipment or decide whether a design is acceptable.

## Review, run and save

1. Check the example inputs or edit them. A unit selector changes the interpretation of its number. Enter the corresponding magnitude when changing units. All six values are required and positive. Pump efficiency is a percentage up to 100.
2. Use **Review and run** and confirm. Pipe Flow v1 uses **Average velocity** and dynamic viscosity. Its volumetric flow and unchanged operating density feed Pump Hydraulic Power v1. You supply the required differential pressure. A missing or invalid value prevents either calculation. A pipe failure blocks the pump. No partial result can be adopted.
3. Inspect area, flow, Reynolds number, regime, equivalent head and both powers. **Adopt into project** asks for separate confirmation. Cancel leaves the project unchanged. Confirmation appends a paired source and destination revision to the selected project. Editing a field or unit clears the draft results. Switching projects loads that project's latest accepted inputs or the example.
4. Expand a saved revision to inspect its provenance. **Add to Project Report** copies that revision to a [schema-1 report](reporting.md). Open **View Project Report** to inspect or print the original values and units, intermediate results, equations, assumptions, warnings, project ID, tool versions, source and destination IDs and revisions. Later edits and adoptions leave captures intact.

**Export plan JSON** saves the validated inputs and references only. **Import plan JSON** validates a file before replacing the draft. Review and confirm again after loading. Drafts do not persist across reloads. Use the project's separate **Export JSON** to back up adopted history. The optional `assistant` field in a version-1 connected project stores up to 32 paired revisions. The project validator replays recorded calculations to check mappings and results, following the [existing project contract](connected-projects.md). This is an integrity check, not a new adoption. Existing shaft and fluid histories remain independent. Earlier clients with strict field lists cannot read a project containing the new field.

## Independent benchmark

**Given** a full circular pipe of internal diameter 0.1 m, average velocity 1 m/s, liquid density 1000 kg/m³, dynamic viscosity 1 mPa·s, required pump rise 100 kPa and efficiency 80%.

**Find** the volume flow and hydraulic output at this duty point, then check the Reynolds number and shaft input.

**Solution** using SI units and equal elevations and mean velocities at the pump boundaries

- 100 mm × 0.001 m/mm = 0.1 m. The area is π × (0.1 m / 2)² = 0.007853981634 m².
- Q = 0.007853981634 m² × 1 m/s = 0.007853981634 m³/s. Multiplying by 1000 L/m³ and 60 s/min gives 471.238898 L/min.
- μ = 1 × 10⁻³ Pa·s. Re = 1000 × 1 × 0.1 / 0.001 = 100000.
- Δp = 100 × 1000 Pa = 100000 Pa = 1 bar. H = 100000 / (1000 × 9.80665) = 10.1971621 m.
- Pₕ = 0.007853981634 m³/s × 100000 Pa = 785.3981634 W. Pₛ = 785.3981634 / (80 / 100) = 981.747704 W.

**Result** of 0.007853982 m³/s and 785.398 W at the specified display precision. Compare these rounded values within ±0.0000000005 m³/s and ±0.0005 W. The browser test compares unrounded report values to the independent radius-based calculation within 10⁻¹² m³/s and 10⁻⁶ W.

Assume steady incompressible flow with properties at operating conditions. The Reynolds classification is approximate. This continuity calculation applies no friction model. It excludes pipe and fitting losses, elevation change, pump curve matching and motor and drive losses. Absolute pressure and friction loss alone cannot substitute for required pump rise.

## Proposal contract and future controls

The provider-neutral proposal is the exported `fluid-plan` JSON object, version 1. It has `requires` set to `{"run":true,"adopt":true}`, fixed duty settings `{"medium":"liquid","pressure":"pumpPressure","power":"hydraulic"}` and exactly two ordered `steps`. Each step has an ID, tool, string version and inputs. Files are limited to 16,384 JSON characters. Extra fields, identities, tools, versions, unresolved or forward references, unsupported units and invalid ranges fail preflight. Confirmation requirements in a file never grant consent.

| Step ID | Tool and version | Inputs |
| --- | --- | --- |
| pipe | `pipe-flow` v1 | diameter, velocity, density and dynamicViscosity as literals such as `{"value":100,"unit":"mm"}` |
| pump | `pump-hydraulic-power` v1 | flow from `{"step":"pipe","output":"flow"}`, density from `{"step":"pipe","output":"density"}`, pressure and efficiency as literals |

The local allowlist in `js/simulated-assistant.js` binds the two adapters from `js/expansion-models.js`. Only the declared flow and density can cross steps. The shared liquid-duty transfer checks use SI flow and pressure. The pressure literal belongs to the pump. No pressure drop is inferred from velocity.

A future provider would require separate approval. It could propose this data format only. Treat every proposal as untrusted, limit size before parsing and validate against pinned local schemas before presenting any inputs. Show changes and assumptions for review, require fresh confirmation for each run and adoption, and keep all calculations in the deterministic local adapters. Isolate any credentials in a separately authorized service, outside client scripts, exports and logs. With an approved retention policy, record the proposal origin, version, edits, validation errors, confirmation or cancellation events, operator, timestamps, solver revisions, results and resulting project revision for audit. Never let a provider authorize execution, adoption or an engineering decision.

## Reproduce the checks

Run `npm test -- tests/core/simulated-assistant.test.js tests/core/connected-projects.test.js` and `npm test`. With a local server running via `python3 -m http.server 8078 --bind 127.0.0.1`, run `python3 tests/browser/simulated-assistant.py` with Python Playwright, Chromium and pdftotext.

The desktop and mobile-width walkthroughs start on the homepage. Clear pressure and restore it, select pipe friction loss, then try 1e200 m diameter to force a solver failure. Restore 0.1 m, cancel a run, run again and cancel adoption. Export with 100 mm and 1 bar. In a copy, replace pump efficiency with `{"step":"pipe","output":"reynolds"}`. Import must reject this dimensionless value as physically incompatible. Reimport the valid original, confirm both actions and capture the first revision. Double velocity, run and adopt again. Export and reload the project. Inspect the report JSON and A4 printout for the first power and original units.
