# Connected Engineering Projects

Build browser-local projects containing stable project and analysis IDs, objectives, notes and versioned analysis snapshots. Start with the implemented adapters in docs/shaft-bearing-workflow.md, docs/fluid-system-workflow.md, docs/design-studies.md and docs/reporting.md. Preserve standalone pages, existing file formats and historical report entries.

## Implementation checkpoints

1. Define a versioned portable project envelope and validated localStorage representation. Each transfer records source project/analysis/field/revision, semantic quantity, canonical value/unit, assumptions, destination field and accepted revision. Bound imported collections, reject invalid references, escape user text, report storage failure. Importing colliding identities requires explicit resolution.
2. Implement two explicit transfer adapters. For a purely radial load on an eligible bearing with X=1 and no thrust, transfer the selected support reaction magnitude as equivalent dynamic load after displaying the assumptions. For a single fluid operating point transfer volumetric flow and required pressure rise into pump hydraulic power. Validate operating point, sign, medium and power convention. Reject other mappings even when units match.
3. Show source, destination, units, missing inputs and proposed changes together. Require confirmation before destination edits. Track source edits, deletion and superseded revisions visibly. Keep the accepted snapshot until the user adopts a new value. No reactive execution, accounts or synchronization.
4. Add portable JSON and project documentation listing accepted transfers, assumptions and freshness. Integrate explicit captures with schema-1 reports. Test old imports and standalone operation.

## Independent acceptance

Use a centered 2000 N radial point load on a simply supported span; each support carries 1000 N. For a radial ball bearing with dynamic rating 10000 N, L10=(C/P)^3 gives 1000 million revolutions. Independently establish a fluid operating point, then check hydraulic power Q Δp (e.g. 2 L/s and 100 kPa gives 200 W). Derive expected transfer values from the selected source case before opening the destination. Confirm the shaft example satisfies the selected adapter's assumptions. Reject axial load in a radial-only mapping and a pressure of the wrong physical meaning. Cancel a proposed update, edit source, inspect staleness, confirm update, delete source and export/import. Verify missing speed for life in hours. Inspect desktop/mobile provenance and a printed report captured before editing. Release requires both demonstrated mappings, independent unit/semantic checks, regression fixtures for old files and unchanged earlier snapshots.
