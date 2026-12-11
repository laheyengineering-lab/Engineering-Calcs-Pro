# Formula Foundry Studio

Every platform page uses the Studio shell, including the 36 standalone calculators and the report editor. All destinations are ordinary links and can be served from a subdirectory.

## Architecture and migration

| Area | Owner | Integration rule |
| --- | --- | --- |
| Platform tokens | `css/style.css` | Reuse the graphite/copper palette, type scale, spacing, control height, radii, shadows, transitions and focus outline. |
| Studio controls and layout | `css/studio.css` | Load after page CSS on platform pages. Toolbar height, sidebar width, warm canvas, separators, selection color and toolbar layer are scoped here. |
| Navigation | Static platform header on each page, `assets/studio-icons.svg`, `js/studio-shell.js` | Keep the ordinary brand, primary and resource links, and mark the current route. Load both registries and the shared shell immediately after the fallback header. The script moves these links into the sidebar and creates the toolbar and dialogs once. The document title and current route supply the breadcrumb. |
| Discovery | Calculator and workflow registries | Load both registry scripts before user interaction. The palette reads them on demand. New active entries appear automatically. The homepage retains its independent category filter and search. |
| Engineering workspace | Workflow HTML and its page controller | Bind numeric inputs, native selects and radios to the active configuration. Render unit labels and property provenance from that configuration. |
| Physics, graphics, reporting | Existing core, diagram, project and report modules | Compute from physical inputs, render the appropriate live or snapshot figure, and serialize through the existing adapter. UI preferences belong to the shell. |

The #42 SVG renderers, #43 verified examples, #44 and #45 project models, and #46 registry cards supply the underlying content. No production build is needed. For each new page, test its direct URL, related links, stale-result states, storage round trip and print output.

## Interaction conventions

- The 64 px toolbar stays in document flow and sticks while scrolling. Its offset is reserved for anchors and focused controls. Keep skip navigation above the toolbar.
- Above 800 px, the toolbar toggle collapses pinned navigation to a rail. Opening the rail temporarily overlays the workspace. An outside click or Escape dismisses it. Pin navigation reserves a column until explicitly collapsed. Each rail link retains an accessible name and a title. At 800 px and below, the same links move into a native modal drawer. Close, Escape and a tap on the backdrop dismiss the drawer and restore focus. Native modality keeps background controls out of the focus sequence.
- Without enhancement, the links stay in normal document flow. The shell stores only `expanded` or `collapsed` at `formulaFoundry.studio.sidebar`. Expanded means pinned. A temporary overlay uses the collapsed preference. Unexpected values select the pinned default. A storage failure allows the current session to continue in memory.
- Find a tool opens with its toolbar button or Ctrl/Cmd+K. Type to filter by name, description, discipline or keyword. Arrow keys select a destination, Enter follows its link, and Escape dismisses the palette. The active option and match count are exposed to assistive technology.
- At 680 px and below, the homepage groups calculators in expandable categories with active counts. Search and category filters open matching groups. Workflow matches remain separate.
- The persistent workspace Actions popover reads calculation and save messages from the editor and delegates Calculate, Save and Export to its original form and buttons. Report options targets the existing report section.
- Use a primary button for calculation, a secondary button for save/reload, and a clearly named destructive button for deletion. Disable actions with native `disabled`. Use `aria-busy` for pending work and give its outcome in a status region.
- Pair numerical inputs and their unit select with `.studio-quantity`. An integrated selector can change the display unit for multiple fields. Every affected label must reflect the shared quantity group. Keep signed/scientific entry, min/step constraints, optional labels and native validation semantics appropriate to the model.
- Use `.studio-choice` with a fieldset, legend and native radios for geometry. Keep help, invalid-state text, material basis and overrides associated with their fields. Preserve descriptive status text alongside semantic color.
- In a modeling workspace, place the engineering figure and its inspector in `.studio-model`. They stack at 1100 px. Allow local horizontal scrolling for annotated figures and quantitative tables. Put plots, comparisons and the worked example in the normal page flow. Use native disclosure for secondary settings. Print omits navigation, actions and dialogs.

## Beam Design Studio integration

The third workflow opens on a dimensioned beam elevation with a modeling toolbar, selectable object list and contextual properties. Its compact inspector moves below the viewport on phones. The shared Actions popover delegates solve, save and export to the same page controls.

The drawing and inspector select objects by ID. An inverse screen transformation maps both mouse and touch positions to beam stations. Numerical edits and completed drags pass through the same validation and history boundary. A canceled gesture restores the current solved view immediately. Model snapshots, presentation state and pointer capture have separate lifetimes. See the [engineering specification and implementation guide](beam-studio.md).

## Browser review

The [screenshot directory](studio-screenshots/) contains matched 1440 px before/after views of all three pilot pages, the standalone calculator and report editor, pinned and temporary navigation, the rail, palette, mobile catalog and drawer, tablet workspaces, plots, comparison, results and a rasterized A4 report page. The automated shaft Chromium review also exercises drawer modality, preference reload, print CSS, engineering edits, units, workflow JSON, report JSON and print-to-PDF. Run it with the pinned KaTeX distribution as described in its file header.

## Fluid Power System Designer

Select a chamber, port path, cylinder or motion stage to edit the corresponding operating condition. The sectional drawing and position/velocity chart share a time cursor. Only the physical editor can commit a model revision. Cursor movement, selection and display units use view state. The report captures an independent static projection of the solved configuration. [Engineering model and verification](fluid-power-studio.md)

## Building Thermal System Designer

A single SI zone model drives the selectable axonometric envelope, exact wall elevations, layer section and contextual property sheet. Continuous layers keep their identity across path rows. Each row identifies a complete thermal path and its own interface temperatures. A committed placement or construction edit creates one validated history entry. Other workflows can reuse this selection and transaction pattern when an engineering object has both a geometric and a sectional view. [Engineering model and interaction guide](building-thermal-studio.md)
