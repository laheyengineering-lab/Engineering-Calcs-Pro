# Connected Engineering Projects

Open [Connected Engineering Projects](../projects.html) from the homepage. Use **Save details** for the title, objective and notes. Each project has one shaft and one fluid source, each paired with a destination. New projects have separate identities. The destination editors use the same calculation engines as the standalone tools and Design Studies.

1. Calculate a configuration in [Shaft & Bearing](shaft-bearing-workflow.md) or [Fluid System](fluid-system-workflow.md). Export the workflow JSON and load it in the corresponding source panel. The active configuration must be calculated. Alternatively save a built-in example.
2. Check the source summary before opening the destination review. Enter the bearing assumptions and rating or identify the fluid convention. These are draft controls. Review compares the previous acceptance with the proposed fields, units, assumptions and results. Cancel leaves the destination unchanged.
3. Confirm to append an accepted revision. **Add to Project Report** explicitly copies that destination, including provenance and freshness at capture, into the [schema-1 report](reporting.md). Print from the report page.
4. To revise a source, save another example or load an updated workflow export. External edits are invisible until loaded. The previous destination becomes stale even if numbers match. Accept again to supersede it. Delete source retires the active source and retains its history for audit. Earlier captures stay unchanged.

## Compare saved revisions

After accepting two transfers in the same analysis, open **Compare saved revisions**. Choose the **Before** and **After** revisions, or swap their order to reverse the calculation. The source revision and transfer freshness appear with each accepted revision. **Revision references** shows the stable project, analysis and configuration IDs. Repeated configuration names are fine.

The display uses the Before revision's unit for each compatible quantity and gives the After revision's saved representation when its unit differs. Differences use the saved values at full precision. Percentages use the Before value and appear for strictly positive, compatible baselines. A unit-only change has zero physical difference. When the saved units differ, the comparison allows up to four floating-point epsilons relative to the quantities to absorb unit-conversion roundoff. A blank bearing speed leaves speed and hours unavailable. Changing the shaft support changes the reaction being transferred, so the load row indicates an incompatible quantity. The bearing life can still be compared, and the support change appears under Assumptions.

Choose **Add comparison to Project Report** to capture the values, differences, assumptions, freshness and revision references. Print the capture from **View Project Report**. After a new source revision, reopen the comparison to review its current freshness. The captured report keeps the freshness and revision order recorded when you added it.

### Worked example

**Given.** Model two equal-pressure reservoirs with water density 1000 kg/m³, standard gravity 9.80665 m/s² and steady flow of 120 L/min (2 L/s). Use one 50 mm segment with zero length, roughness and fitting loss. Use 80% pump efficiency in both cases. Enter reservoir elevation changes of 100000 / (1000 × 9.80665) ≈ 10.1971621298 m and 150000 / (1000 × 9.80665) ≈ 15.2957431947 m. Calculate each case, export its workflow JSON, load each into the same Connected Engineering Project in order, and accept the pump transfer. [Fluid System](../workflows/fluid-system.html)

**Find.** Determine the signed change in hydraulic output from the first revision to the second.

**Solution.** Convert Q = 120 / 60000 = 0.002 m³/s. The lossless rise is Δp = ρgΔz, so the two rises are 100,000 and 150,000 Pa. Hydraulic output is Q × Δp.
ho g Delta z), so the two rises are 100,000 and 150,000 Pa. Hydraulic output is (Q Delta p).

```text
Before   0.002 m³/s × 100,000 Pa = 200 W
After    0.002 m³/s × 150,000 Pa = 300 W
Change   300 W − 200 W = +100 W
Percent  100 × (+100 W / 200 W) = +50%
Reverse  200 W − 300 W = −100 W
Percent  100 × (−100 / 300) ≈ −33.33%
```

**Result.** The 50 kPa increase at fixed flow raises hydraulic output by 100 W (+50%). Reopen the first configuration, choose **bar** for pressure under Engineering units, export and accept it as another source. Compare the new acceptance with the first to see 100 kPa and 1 bar, a unit-only change with 0 W change in hydraulic output.

For the bearing check, save and accept the 2000 N and 4000 N centered-load examples on the same support at a fixed 10,000 N rating. The reactions are 2000 / 2 = 1000 N and 4000 / 2 = 2000 N. Substituting into basic L10 gives (10000 / 1000)³ = 1000 and (10000 / 2000)³ = 125 million revolutions. The change is −875 million revolutions, or 100 × (125 − 1000) / 1000 = −87.5%.

## Simulated assistant

The [Simulated assistant](simulated-assistant.md) uses a separate pair of revisions for Pipe Flow and Pump Hydraulic Power. Confirm a local run, review the results and explicitly adopt them into the selected project. A portable plan carries editable inputs, while the project export includes adopted revisions.

## Mapping checks

**Shaft** — Given a simply supported 1 m shaft with one centered 2000 N transverse force, find the bearing load and basic ball bearing life. Moment balance gives Rᵦ = 2000 N × 0.5 m / 1 m = 1000 N. Force balance gives Rₐ = 2000 − 1000 = 1000 N. Both example supports are ball bearings. The isolated transverse force gives no thrust. Confirm the actual bearing permits X = 1 and P = |R|. With C = 10000 N the result is L10 = (10000 / 1000)³ = 1000 million revolutions. Leave rpm blank to verify hours are unavailable. With positive speed n the hours equal L10 × 10⁶ / (60 n). The standalone conveyor example has a ball bearing at A and a roller at B. Only A qualifies here, with |Rₐ| = √(1600² + 1200²) × 0.36 / 0.60 = 1200 N. Exclude thrust, combined loading and non-unit X.

**Fluid** — Given equal-pressure reservoirs, liquid density 1000 kg/m³, lift 100000 / (1000 × 9.80665) m, zero straight length and K = 0, find hydraulic output at 120 L/min. The required rise is ρgΔz = 100000 Pa. Flow is 120 / 60000 = 0.002 m³/s. The result is Q Δp = 0.002 × 100000 = 200 W. The example's 80% efficiency would require 250 W shaft input. Only hydraulic output qualifies. A positive flow and positive rise must come from the same steady design point. Absolute pressure, pipe loss alone, gas and sweep data cannot substitute. Verify medium and bearing eligibility independently. Neither a pump curve intersection nor bearing suitability is established by the transfer.

## Portability and limits

Export JSON before clearing browser data. The version 1 connected-project envelope contains UUIDs, metadata, ordered workflow JSON snapshots, source deletion flags and accepted histories. Revision numbers start at one. Each acceptance records its project, source, configuration and destination IDs, both revisions, settings, assumptions, mapped fields, semantic quantities, SI values and units, and outputs. The importer replays the original workflow and checks each stored mapping. A repeated project ID requires explicit replacement. Duplicate analysis identities across projects are rejected. There is no merge or synchronization.

The localStorage key `formulaFoundry.connectedProjects` holds up to 20 projects and 2,000,000 JSON characters overall. Each project allows 1,048,576 characters, 32 revisions per analysis and 1,000 characters per metadata field. Workflow limits apply separately. On storage failure or a conflicting tab, export in-memory changes before leaving.

Revision comparison covers accepted shaft-to-bearing and fluid-to-pump revisions in the existing version-1 connected-project format. The workflow importer reports unsupported model or file versions. Missing provenance or incompatible semantics suppress arithmetic. A zero or negative pump duty cannot be accepted through the transfer workflow, so the percentage guard for these values is verified directly in the regression tests.

## Verification

Run `npm test -- tests/core/connected-projects.test.js` and the [full suite](testing.md). For browser checks serve the repository with `python3 -m http.server 8078 --bind 127.0.0.1` and run `python3 tests/browser/connected-projects.py` with Python Playwright, Chromium and pdftotext. The test uses a fresh context and checks both captures, cancellation, revision history, mobile width, deletion, collision handling and A4 PDF text after editing.

Run `CHROMIUM=/usr/bin/chromium python3 tests/browser/revision-comparison-evidence.py /path/to/new-output` for the comparison evidence. It starts a loopback server, checks the forward, reversed, unit-only and bearing cases, and captures desktop and touch-emulated 320, 390 and 430 CSS px views. The desktop case prints actual A4 and Letter PDFs before and after accepting third revisions and compares extracted text and rendered pages. The existing CI evidence entry point includes the FF-006 cases under `initial/ff-006-revision-comparison/` and `rerun/ff-006-revision-comparison/` for the exact PR head. It retains the existing negative controls. Browser evidence uses synthetic projects and headless Chromium.
