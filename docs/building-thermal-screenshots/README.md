# Building Thermal System Designer acceptance captures

These captures come from a local Chromium 156.0.8078.79 run of the five building-thermal browser journeys. Desktop used a 1440-pixel viewport. Touch emulation covered widths of 768, 390 and 320 CSS pixels. The print sample is Chromium's five-page A4 PDF from the exported and reimported Project Report.

![Solved workshop in the desktop workspace](initial-workspace.jpg)

| Journey | What was exercised | Captures |
| --- | --- | --- |
| A · Model a building | Start a new project, change zone geometry and design temperatures, place two windows and a door, reject an overlapping opening, reposition a door, edit its product basis and solve with independent air streams. | [Complete building](complete-building.jpg) · [Window placement](window-placement.jpg) · [Door editing](door-editing.jpg) |
| B · Edit a construction | Select a wall or layer directly, add and reorder materials, apply a source-backed preset, model an 85% cavity and 15% timber framing path, and undo and redo a shared assembly duplication. | [Selected wall](selected-wall.jpg) · [Assembly editor](assembly-editor.jpg) · [Layer selection](selected-layer.jpg) · [Parallel paths](parallel-paths.jpg) |
| C · Compare designs | Reproduce 3409.985294 W and 3008.531609 W, compare the two wall designs, sweep thickness and infiltration, and retain the solved model when switching units. | [Signed heat transfer](heat-transfer.jpg) · [Engineering results](engineering-results.jpg) · [Design comparison](comparison.jpg) · [Thickness sweep](insulation-study.jpg) · [Infiltration sweep](infiltration-study.jpg) |
| D · Exchange and report | Save and reload, round-trip workflow and report JSON, reject invalid input, report an unmet project criterion and retain the original snapshot after editing. Load and solve each published example. | [Worked example](worked-example.jpg) · [Printed first page](printed-report.jpg) · [Complete five-page A4 report](workshop-report.pdf) |
| E · Edit on a small screen | Select obscured faces, place an opening by touch, edit its dimensions and a construction layer, navigate by keyboard, check visible focus and scroll with reduced motion enabled. | [Phone workspace](mobile-workspace.jpg) · [Phone assembly editor](mobile-assembly.jpg) |

The PDF records the 200 mm alternative and its 2900 W project criterion. Page 1 contains the building and path drawings, page 2 the heat balance and criterion, page 3 the component and opening schedules, page 4 the construction, alternatives and period-energy chart, and page 5 the equations and assumptions. The printed criterion misses by 108.532 W. The comparison retains the original 100 mm design.

All four existing workflow Chromium suites passed on this branch, covering Fluid System Designer, Shaft & Bearing System Designer, Beam Design Studio and Fluid Power System Designer. The full Vitest run passed 1,124 tests across 70 files with KaTeX available. The independent benchmark worksheet also passed.

Firefox and WebKit executables were unavailable in this environment. Touch tests used browser emulation. Verification used the local static site. The runner also accepts a supplied deployment origin through `FORMULA_FOUNDRY_BASE_URL`. [Engineering specification and reproduction commands](../building-thermal-studio.md)
