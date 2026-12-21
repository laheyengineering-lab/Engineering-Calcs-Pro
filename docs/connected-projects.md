# Connected Engineering Projects

Open [Connected Engineering Projects](../projects.html) from the homepage. Use **Save details** for the title, objective and notes. Each project has one shaft and one fluid source, each paired with a destination. New projects have separate identities. The destination editors use the same calculation engines as the standalone tools and Design Studies.

1. Calculate a configuration in [Shaft & Bearing](shaft-bearing-workflow.md) or [Fluid System](fluid-system-workflow.md). Export the workflow JSON and load it in the corresponding source panel. The active configuration must be calculated. Alternatively save a built-in example.
2. Check the source summary before opening the destination review. Enter the bearing assumptions and rating or identify the fluid convention. These are draft controls. Review compares the previous acceptance with the proposed fields, units, assumptions and results. Cancel leaves the destination unchanged.
3. Confirm to append an accepted revision. **Add to Project Report** explicitly copies that destination, including provenance and freshness at capture, into the [schema-1 report](reporting.md). Print from the report page.
4. To revise a source, save another example or load an updated workflow export. External edits are invisible until loaded. The previous destination becomes stale even if numbers match. Accept again to supersede it. Delete source retires the active source and retains its history for audit. Earlier captures stay unchanged.

## Simulated assistant

The [Simulated assistant](simulated-assistant.md) uses a separate pair of revisions for Pipe Flow and Pump Hydraulic Power. Confirm a local run, review the results and explicitly adopt them into the selected project. A portable plan carries editable inputs, while the project export includes adopted revisions.

## Mapping checks

**Shaft** — Given a simply supported 1 m shaft with one centered 2000 N transverse force, find the bearing load and basic ball bearing life. Moment balance gives Rᵦ = 2000 N × 0.5 m / 1 m = 1000 N. Force balance gives Rₐ = 2000 − 1000 = 1000 N. Both example supports are ball bearings. The isolated transverse force gives no thrust. Confirm the actual bearing permits X = 1 and P = |R|. With C = 10000 N the result is L10 = (10000 / 1000)³ = 1000 million revolutions. Leave rpm blank to verify hours are unavailable. With positive speed n the hours equal L10 × 10⁶ / (60 n). The standalone conveyor example has a ball bearing at A and a roller at B. Only A qualifies here, with |Rₐ| = √(1600² + 1200²) × 0.36 / 0.60 = 1200 N. Exclude thrust, combined loading and non-unit X.

**Fluid** — Given equal-pressure reservoirs, liquid density 1000 kg/m³, lift 100000 / (1000 × 9.80665) m, zero straight length and K = 0, find hydraulic output at 120 L/min. The required rise is ρgΔz = 100000 Pa. Flow is 120 / 60000 = 0.002 m³/s. The result is Q Δp = 0.002 × 100000 = 200 W. The example's 80% efficiency would require 250 W shaft input. Only hydraulic output qualifies. A positive flow and positive rise must come from the same steady design point. Absolute pressure, pipe loss alone, gas and sweep data cannot substitute. Verify medium and bearing eligibility independently. Neither a pump curve intersection nor bearing suitability is established by the transfer.

## Portability and limits

Export JSON before clearing browser data. The version 1 connected-project envelope contains UUIDs, metadata, ordered workflow JSON snapshots, source deletion flags and accepted histories. Revision numbers start at one. Each acceptance records its project, source, configuration and destination IDs, both revisions, settings, assumptions, mapped fields, semantic quantities, SI values and units, and outputs. The importer replays the original workflow and checks each stored mapping. A repeated project ID requires explicit replacement. Duplicate analysis identities across projects are rejected. There is no merge or synchronization.

The localStorage key `formulaFoundry.connectedProjects` holds up to 20 projects and 2,000,000 JSON characters overall. Each project allows 1,048,576 characters, 32 revisions per analysis and 1,000 characters per metadata field. Workflow limits apply separately. On storage failure or a conflicting tab, export in-memory changes before leaving.

## Verification

Run `npm test -- tests/core/connected-projects.test.js` and the [full suite](testing.md). For browser checks serve the repository with `python3 -m http.server 8078 --bind 127.0.0.1` and run `python3 tests/browser/connected-projects.py` with Python Playwright, Chromium and pdftotext. The test uses a fresh context and checks both captures, cancellation, revision history, mobile width, deletion, collision handling and A4 PDF text after editing.
