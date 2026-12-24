# Mobile and Print Evidence for Bolted Joint Design Studio

Use this guide to reproduce the browser and PDF evidence for Bolted Joint Design Studio and its Project Report. See the [independent acceptance criteria](roadmap/mobile-print-evidence.md#independent-acceptance).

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

Open `index.json` for the runner commit and worktree status, target type, tested routes, Chromium version, viewport, case outcomes, and artifact paths. The desktop case retains the existing workflow and report JSON checks. The 320, 390 and 430 CSS px cases use Chromium touch emulation for the page and comparison pans, diagram and report taps, and a service-load edit. The runner checks that both tables can scroll within their regions and captures each column for review. Geometry checks detect split words and value–unit pairs, clipping, overlapping controls, and unreachable content.

The reference starts at 10,000 N preload with bolt and member stiffnesses of 100,000 and 400,000 N/mm. The bolt takes 20% of the 5,000 N service load, giving 11,000 N total bolt force. The other 80% releases 4,000 N of preload, leaving 6,000 N compression. At 12,499 N service load the synthetic alternative gives 12,499.8 N bolt force and 0.8 N compression. The report formats those numeric values as `11000`, `6000`, `12499.8`, and `0.8` with a separate `N` column. The print checks capture both configurations, change the live alternative to 7,500 N, and confirm that the saved rows and diagram still represent the earlier inputs. The PDFs use the site's A4 page rule and override only its paper size for Letter. The checks read actual paper dimensions, extracted word bounds, and matching result rows and units. They compare extracted text and rendered PNG pages before and after the edit.

## Readability corrections

The sweep sample table scrolls inside its existing focusable region on narrow screens. State descriptions and headers can wrap between words, while numeric cells and the separation limit in the sweep summary keep values and units together. The Bolted Joint print report applies the same wrapping rules to its supplemental table headers, descriptions, and numeric cells. These presentation changes preserve the reported text, calculations, and saved data. The runner treats split values, clipping, unreachable content, and failed result or PDF assertions as failures.

## CI evidence handoff

On eligible same-repository pull requests, the CI test job runs the browser suite against a clean checkout of the exact PR head on loopback. It checks an initial run, the three isolated failures below, and a clean rerun. The seven-day GitHub Actions artifact is named `ff-browser-evidence-<full PR head>-<run attempt>`. It contains `run.json`, case indexes, synthetic screenshots, rendered page images, and PDFs. Local workflow and report JSON exports are excluded.

Match the artifact to the current full PR head and CI run attempt. Check the run and case indexes for their recorded revision, clean worktree, loopback target, browser, and outcomes. The QA Coordinator independently inspects the graphical evidence and operates the verified preview. CI runs against the exact source on loopback and records no preview execution or acceptance.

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

The injected styles and simulated error are confined to isolated local contexts. Run the final command above with the controls disabled. Review the screenshots and rendered pages for spacing, legibility, diagram labels, and page breaks. Physical-device gestures, other mobile browsers, accessibility settings, native print dialogs, and printer hardware require separate testing. Keep manual evidence local and delete your output directories when review is finished.
