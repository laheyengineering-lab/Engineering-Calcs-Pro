# Workbench Usability and Guided Project

Make the existing calculators feel consistent and quicker to use. Use prior accepted QA inventory as a release baseline and retain existing engineering capabilities.

## Implementation

- Establish shared calculator input and output patterns with meaningful prefills, clear draft/live/invalid/stale states and reset. Prefer live recalculation for inexpensive tools, with a documented explicit Calculate pattern where warranted by cost or workflow semantics. Reset must clear stale results appropriately. Use examples comprehensible across categories.
- Default common small dimensions to mm in metric mode, honor inch context, normalize Fillet Weld and other inconsistent defaults, and remember applicable units and material locally. Add recent tools and favorites, visible reset/clear controls, and graceful unavailable storage handling. Keep authored units, report values and prior local data compatible. Simplify material selection without discarding strength assumptions or validation.
- Move calculation and results ahead of detailed theory, provide a jump link, responsive sticky result summary where useful and accessible, and progressively disclose supporting detail. Prioritize Differential Thermal Expansion, Thread Strength, Press Fit, Multilayer Insulation, and cross-category visual consistency. Preserve formulas, references and assumptions as discoverable content.
- Give Workflows, Design Studies and Project Reports clear homepage entry points and one guided first project from Pipe Flow through Pressure Drop and Pump Power to a real sweep and report export. Document maintained product status, help and contact path, storage and privacy behavior, scope, and formula provenance/versioning. Owner approves any pricing, terms, or claims requiring business commitments. Do not imply sign-in or pricing exists when it does not.

## Independent acceptance

Run first-visit and returning-user journeys on phone and desktop for representative mechanical, fluid, thermal and electrical pages. Validate mm/in preference changes, persistence, recent/favorite controls, material selection, reset and invalid-state behavior. Time a realistic first calculation before and after each priority UX change. Verify keyboard navigation, no sticky obstruction or content clipping, and full guided project transfer, sweep and export. Review product information for factual claims and verify existing reports and settings. Run npm test and attach browser/print evidence.
