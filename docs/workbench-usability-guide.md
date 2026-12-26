# Calculator workbench and guided pump project

## Calculator behavior

The workbench places calculation controls before the detailed theory in the page and tab order. Jump links reach inputs and current results. Theory and standalone diagrams can be expanded on demand. On sufficiently wide and tall screens the compact result link follows the form while scrolling. On phones and short viewports it stays in the normal reading order.

Some tools open with example values, including the four priority calculators and representative electrical, mechanical, fluid power and thermal pages. The priority mechanical and thermal tools retain a Calculate button. Edits also recalculate after a short pause. Electrical results update directly using their existing live editor. The remaining legacy and fluid forms use an explicit Calculate step where the form has several interdependent inputs, or the result is a deliberate handoff. This keeps draft unit, geometry or transfer edits from appearing as a confirmed result. Invalid or stale results cannot be added to a report. Reset restores the calculator’s starting inputs and remembered selections, then clears the old result. The electrical editor recomputes its restored inputs immediately.

Metric small dimensions generally use mm. The small-dimension preference can use inches on applicable calculators. Explicit per-tool unit selections and built-in material choices are remembered when available. Existing calculator-level choices still include their authored units and material assumptions. Units are converted at the input boundary. Material values are reference properties and should be checked against the intended specification.

The workbench has its own browser-local record. Use its clear controls to remove recents, favorites, an individual calculator’s preferences, or all workbench data. The current numeric inputs and results are excluded from workbench persistence. Report snapshots, study data, workspace settings and their existing storage formats are independent.

## Run the guided project

1. Start from the homepage and calculate the example water line in Pipe Flow. Add the result to the project report and send the flow and fluid properties to Pipe Pressure Drop.
2. Review the transferred values and the supplied pipe segment geometry. Calculate friction loss, add it to the report and transfer that loss as the pump pressure rise.
3. Calculate shaft power with the supplied efficiency, add the result to the report and open the pump duty sweep. The example models one segment. A real pump duty requires the full system pressure rise and operating conditions.
4. Run the seven-point flow sweep in Design Studies. The pump model holds pressure and efficiency constant, so the sweep varies power linearly with flow. Add that sweep to the project report, then use **Export Project JSON** or **Print / Save as PDF**.

Transfer values use the established fluid calculator handoffs in one tab. A blocked tab store offers manual entry. A blocked local store allows calculations and a temporary workbench session, with persistence and cross-page report assembly dependent on storage.

## Evidence

The CI browser evidence runner generates FF-011 indexes under both clean passes. It compares the pinned base and branch at desktop and 320, 390 and 430 CSS pixels, exercises browser state and the guided report path, and retains the existing Bolted Joint negative controls. Timings are synthetic elapsed browser-action measurements. They include navigation and example entry where needed and are sensitive to browser and runner conditions. The generated captures support independent review.
