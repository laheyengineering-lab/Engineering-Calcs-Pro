# Building Thermal independent UAT corrections

These are corrected-state captures from Chromium 156.0.8078.79 running the New Hampshire workshop against the local static site. Desktop uses the original 1348 × 926 CSS-pixel viewport. Tablet and phone captures use emulated touch.

| Finding | Evidence |
| --- | --- |
| FF-01 · Configuration traceability | [Desktop west-only comparison](comparison-west-r20.jpg) · [Phone comparison](comparison-mobile.jpg) · [Printed west-wall comparison](printed-comparison.jpg) |
| FF-02 · Opening validation | [Overlap with navigation expanded](opening-overlap-expanded.jpg) · [Boundary rejection with navigation collapsed](opening-boundary-collapsed.jpg) · [Tablet placement](placement-tablet.jpg) · [Phone placement](placement-mobile.jpg) |
| FF-03 · Recovery scale | [Rejected percentage and restored value](recovery-feedback.jpg) |
| FF-04 · Presentation preferences | The Chromium runner checks that US customary units and the East elevation survive refresh and report navigation. It also checks SI, the floor plan, invalid preference fallback, cancelled local reload and portable project equivalence. [Browser runner](../../tests/browser/building-thermal-uat.py) |

The eight-page A4 report records the active west-only R-20 upgrade against a baseline with all four walls at R-15. The west wall drops from 1,100 to 825 BTU/h. The comparison names each affected surface, distinguishes shared and local assemblies, and shows **Needs solve** for the inactive stale and draft alternatives. The exported report survived reimport and a later live edit with identical saved entries. [Complete printed report](new-hampshire-uat-report.pdf)

The full Vitest suite passed 1,136 tests across 70 files. The original Building Thermal acceptance suite and the Chromium suites for Fluid System Designer, Shaft & Bearing System Designer, Beam Design Studio and Fluid Power System Designer also passed. Firefox, WebKit, physical devices and authenticated preview interaction are outside this local verification. [Engineering specification and independent benchmarks](../building-thermal-studio.md#new-hampshire-workshop-uat)
