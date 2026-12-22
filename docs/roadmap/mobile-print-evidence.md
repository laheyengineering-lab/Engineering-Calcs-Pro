# Mobile and Print QA Evidence

Reduce repeated manual checks for the Bolted Joint Design Studio and its Project Report using existing browser tests and synthetic data. Keep this a test and documentation change. Preserve release policy, workflow permissions and independent graphical review.

## Implementation checkpoints

1. Reuse the existing browser runner. Document one repeatable command for the local site and an optional explicitly supplied verified preview. Record commit, tested URL, browser, viewport, case and outcome in a local evidence index. Distinguish local runs, preview runs and skipped checks. Never include credentials or private project data.
2. Exercise a reference joint and a named alternative using touch emulation at 320, 390 and 430 CSS px and a desktop control. Check scrolling, input edits, comparison, diagram, sweep and report capture. Detect clipped labels, split digits or units, overlapping controls and inaccessible horizontal overflow even when the page fits. Support deliberately scrollable table regions with reachable content.
3. Produce actual Chromium PDFs for Letter and A4 using print styles. Verify key values and units, page bounds and snapshot persistence after a live edit. Save screenshots and rendered page evidence outside source control. Document residual visual and real-device checks. Missing capabilities must be reported explicitly. Do not automatically publish evidence or approve QA.
4. Run targeted tests and npm test. Document reproduction and cleanup. Keep unrelated product fixes separate.

## Independent acceptance

On a clean run reproduce the FF-001 reference with 11,000 N bolt load and 6,000 N remaining compression. Inspect phone evidence for complete numbers and headers and both PDFs for readable, intact historical values. Prove detection with isolated test-only failures for a one-character-wide numeric column and a clipped print result. Remove the injected faults and reproduce a clean run. Verify unavailable PDF generation cannot yield a pass. Report emulation separately from physical touch testing.

## Run and inspect the evidence

Run from the repository root with Python 3.10 or newer, Playwright 1.45 or newer, headless Chromium, Poppler's `pdftotext` and `pdftoppm`, and the full KaTeX 0.16.11 `dist` directory, including its fonts. Set `CHROMIUM` if the executable is installed under a different name. Run with a clean checkout to record reproducible source provenance.

```sh
export FORMULA_FOUNDRY_KATEX_DIR=/path/to/katex-0.16.11/dist
npm ci
npm exec -- vitest run tests/core/bolted-joint.test.js tests/smoke/bolted-joint-report.test.js
npm test

evidence_dir="$(mktemp -d)"
env -u FORMULA_FOUNDRY_BASE_URL PYTHONDONTWRITEBYTECODE=1 \
  python tests/browser/bolted-joint.py "$evidence_dir"
```

The runner starts a loopback server on a free port and closes it on exit. Each viewport gets a fresh browser context. The print cases share an isolated context so the same report survives a live edit. The evidence uses synthetic project data and a fixed application clock.

For a preview, independently verify the deployment's full commit before supplying its site root or subdirectory. Use a URL without credentials, tokens, a query or a fragment. The runner records the commit you supply and checks that navigation reaches the requested pages.

```sh
preview_evidence_dir="$(mktemp -d)"
FORMULA_FOUNDRY_BASE_URL="$verified_preview_url" PYTHONDONTWRITEBYTECODE=1 \
  python tests/browser/bolted-joint.py --preview-commit "$verified_deployed_sha" "$preview_evidence_dir"
```

Open `index.json` for the runner commit and worktree status, target type, tested routes, Chromium version, viewport, individual outcomes, findings, and artifact paths. The desktop case retains the existing workflow and report JSON checks. The 320, 390 and 430 CSS px cases use Chromium touch emulation for the page and comparison pans, diagram and report taps, a service-load edit, and a sweep. The comparison captures show successive columns so reviewers can check the headers and both rows. Geometry checks cover visible Studio text, controls, and the reachability of content in deliberate scrollers. The runner reports split words and value–unit pairs in the phone sweep table as findings on the pinned product. Inspect the sweep screenshots separately from the comparison.

The reference starts at 10,000 N preload with bolt and member stiffnesses of 100,000 and 400,000 N/mm. The bolt takes 20% of the 5,000 N service load, giving 11,000 N total bolt force. The other 80% releases 4,000 N of preload, leaving 6,000 N compression. At 12,499 N service load the synthetic alternative gives 12,499.8 N bolt force and 0.8 N compression. The report formats those numeric values as `11000`, `6000`, `12499.8`, and `0.8` with a separate `N` column. The print checks capture both configurations, change the live alternative to 7,500 N, and confirm that the saved rows and diagram still represent the earlier inputs. The PDFs use the site's A4 page rule and override only its paper size for Letter. The checks read actual paper dimensions, extracted word bounds, and matching result rows and units. They compare extracted text and rendered PNG pages before and after the edit.

In both paper sizes, the pinned report's supplemental comparison can wrap digits and units. Review that table alongside the intact key values in the Results tables. Existing wrap findings in that comparison and the phone sweep are visible in the index as `passed-with-findings`. Clipping, unreachable content and failed result or PDF assertions fail the run.

## Reproduce the negative controls

Run each control locally in its own output directory. Each command should exit nonzero and mark its selected case failed in `index.json`.

```sh
controls_dir="$(mktemp -d)"
for control in narrow-number clipped-print pdf-unavailable; do
  env -u FORMULA_FOUNDRY_BASE_URL PYTHONDONTWRITEBYTECODE=1 \
    python tests/browser/bolted-joint.py --negative-control "$control" "$controls_dir/$control"
done

rerun_dir="$(mktemp -d)"
env -u FORMULA_FOUNDRY_BASE_URL PYTHONDONTWRITEBYTECODE=1 \
  python tests/browser/bolted-joint.py "$rerun_dir"
```

- `narrow-number` constrains the alternative's bolt force to a one-character column at 320 CSS px. Expect a split `12.4998 kN` message from the comparison geometry check.
- `clipped-print` clips the saved reference bolt force through an overflow-hidden wrapper in the A4 print view. Inspect the rendered negative pages and expect a clipped `11000` message from the print geometry check. PDF text extraction can retain the text of visually clipped glyphs.
- `pdf-unavailable` simulates a Chromium PDF API error. Expect a PDF generation failure and no generated PDF. Missing Poppler also fails the print case.

The injected styles and simulated error are confined to isolated local contexts. Run the final command above with the controls disabled. Review the screenshots and rendered pages for spacing, legibility, diagram labels, and page breaks. Chromium's touch simulation does not cover physical-device gestures, mobile browser differences, or accessibility settings. The PDF checks do not exercise a native print dialog, printer hardware, or guarantee that every graphic is visually intact. Keep evidence local. Delete the output directories you created when review is finished.
