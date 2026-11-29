# Formula Foundry Studio

The home catalog, Engineering Workflows hub and Shaft & Bearing workspace share the Studio shell. The remaining pages use the PR #46 navigation. All destinations are ordinary links and can be served from a subdirectory.

## Architecture and migration

| Area | Owner | Integration rule |
| --- | --- | --- |
| Platform tokens | `css/style.css` | Reuse the graphite/copper palette, type scale, spacing, control height, radii, shadows, transitions and focus outline. |
| Studio controls and layout | `css/studio.css` | Load after page CSS on an opted-in `.studio` body. Toolbar height, sidebar width, neutral canvas, separators, selection color and toolbar layer are scoped here. |
| Navigation | Static header, sidebar and dialogs in the three pilots, `assets/studio-icons.svg`, `js/studio-shell.js` | Copy the shell markup from the nearest pilot, adjust the relative URLs, context label, skip link and current destination. Load the shared behavior immediately after the dialogs. |
| Discovery | Calculator and workflow registries | Load both registry scripts before user interaction. The palette reads them on demand. New active entries appear automatically. The homepage retains its independent category filter and search. |
| Engineering workspace | Workflow HTML and its page controller | Bind numeric inputs, native selects and radios to the active configuration. Render unit labels and property provenance from that configuration. |
| Physics, graphics, reporting | Existing core, diagram, project and report modules | Compute from physical inputs, render the appropriate live or snapshot figure, and serialize through the existing adapter. UI preferences belong to the shell. |

The #42 SVG renderers, #43 verified examples, #44 and #45 project models, and #46 registry cards supply the underlying content. No production build is needed. Migrate one page at a time and exercise its direct URL, related links, stale-result states, storage round trip, and print output before adopting the shell elsewhere.

## Interaction conventions

- The 52 px toolbar stays in document flow and sticks while scrolling. Its offset is reserved for anchors and focused controls. Keep skip navigation above the toolbar.
- Above 800 px, navigation has labeled and icon-rail modes. Each rail link retains an accessible name and a title. At 800 px and below, the same links move into a native modal drawer. Close and Escape return to the opener. Native modality keeps background controls out of the focus sequence.
- Without enhancement, the links stay in normal document flow. The shell stores only `expanded` or `collapsed` at `formulaFoundry.studio.sidebar`. Unexpected values select the expanded default. A storage failure allows the current session to continue in memory.
- Find a tool opens with its toolbar button or Ctrl/Cmd+K. Type to filter by name, description, discipline or keyword. Arrow keys select a destination, Enter follows its link, and Escape dismisses the palette. The active option and match count are exposed to assistive technology.
- Use a primary button for calculation, a secondary button for save/reload, and a clearly named destructive button for deletion. Disable actions with native `disabled`. Use `aria-busy` for pending work and give its outcome in a status region.
- Pair numerical inputs and their unit select with `.studio-quantity`. An integrated selector can change the display unit for multiple fields. Every affected label must reflect the shared quantity group. Keep signed/scientific entry, min/step constraints, optional labels and native validation semantics appropriate to the model.
- Use `.studio-choice` with a fieldset, legend and native radios for geometry. Keep help, invalid-state text, material basis and overrides associated with their fields. Preserve descriptive status text alongside semantic color.
- In a modeling workspace, place the engineering figure and its inspector in `.studio-model`. They stack at 1100 px. Allow local horizontal scrolling for annotated figures and quantitative tables. Put plots, comparisons and the worked example in the normal page flow. Use native disclosure for secondary settings. Print omits navigation, actions and dialogs.

## Beam Design Studio integration

Use the workspace action group for support, point-load, distributed-load and moment tools. Place undo and redo beside those commands, with native disabled states derived from the future beam editor's history. Place the selectable SVG in the viewport. A labeled object list should select the same support or load as a keyboard or pointer action on the SVG.

Show the selected object's position, magnitude, extent and units in the inspector. Dragging and direct numerical entry should commit through one model-edit operation. Keep transient pointer movement and selection outside the persisted engineering values. Connect solve status, validation, result cards and plots to model changes. Follow the existing graphics and worked-example standards and use the report adapter for snapshots.

## Browser review

The [screenshot directory](studio-screenshots/) contains matched 1440 px before/after views of all three pilot pages, the collapsed rail, palette, tablet workspace, mobile drawer, plots, comparison, results and a rasterized A4 report page. The automated shaft Chromium review also exercises drawer modality, preference reload, print CSS, engineering edits, units, workflow JSON, report JSON and print-to-PDF. Run it with the pinned KaTeX distribution as described in its file header.
