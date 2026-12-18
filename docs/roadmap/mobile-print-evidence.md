# Mobile and Print QA Evidence

Reduce repeated manual checks for the Bolted Joint Design Studio and its Project Report using existing browser tests and synthetic data. Keep this a test and documentation change. Preserve release policy, workflow permissions and independent graphical review.

## Implementation checkpoints

1. Reuse the existing browser runner. Document one repeatable command for the local site and an optional explicitly supplied verified preview. Record commit, tested URL, browser, viewport, case and outcome in a local evidence index. Distinguish local runs, preview runs and skipped checks. Never include credentials or private project data.
2. Exercise a reference joint and a named alternative using touch emulation at 320, 390 and 430 CSS px and a desktop control. Check scrolling, input edits, comparison, diagram, sweep and report capture. Detect clipped labels, split digits or units, overlapping controls and inaccessible horizontal overflow even when the page fits. Support deliberately scrollable table regions with reachable content.
3. Produce actual Chromium PDFs for Letter and A4 using print styles. Verify key values and units, page bounds and snapshot persistence after a live edit. Save screenshots and rendered page evidence outside source control. Document residual visual and real-device checks. Missing capabilities must be reported explicitly. Do not automatically publish evidence or approve QA.
4. Run targeted tests and npm test. Document reproduction and cleanup. Keep unrelated product fixes separate.

## Independent acceptance

On a clean run reproduce the FF-001 reference with 11,000 N bolt load and 6,000 N remaining compression. Inspect phone evidence for complete numbers and headers and both PDFs for readable, intact historical values. Prove detection with isolated test-only failures for a one-character-wide numeric column and a clipped print result. Remove the injected faults and reproduce a clean run. Verify unavailable PDF generation cannot yield a pass. Report emulation separately from physical touch testing.
