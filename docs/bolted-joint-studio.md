# Bolted Joint Design Studio

Use the sixth Engineering Workflow to assess one representative preloaded joint under concentric axial tension. The workspace opens on the solved reference joint. Select the bolt or the clamped members in the section, or use the equivalent part buttons. Enter exact values in the inspector and choose **Solve joint** to update the engineering results. [Open the workspace](../workflows/bolted-joint.html) · [Worked example](../workflows/bolted-joint.html#worked-example)

## Engineering model

The bolt and clamped members act as two linear elastic springs. Supply their effective axial stiffnesses, including any compliance the joint design requires. Use the tensile stress area of the bolt and a proof or allowable stress appropriate to the entered basis. The diagram draws the preload and service tension outward and the remaining member compression inward. Arrows show directions and their labels give magnitudes. The section shows a hex-head bolt, a clearance hole through two plates, washers, and a hex nut on the threaded end. Geometry and arrow lengths are schematic. The ≈ symbol marks a rounded force label. Around the reference separation load, the section distinguishes 12,499 N, 12,500 N, and 12,501 N.

| Quantity | Stored units | Domain |
| --- | --- | --- |
| Effective bolt and member stiffness, $k_b, k_m$ | N/mm | Positive |
| Bolt tensile stress area, $A_t$ | mm² | Positive |
| Installation preload, $F_i$ | N | Nonnegative |
| Tensile service load, $P$ | N | Nonnegative |
| User proof or allowable stress, $\sigma_{\rm proof}$ | MPa | Positive |
| Nut factor, $K$ | Dimensionless | Optional, positive when entered |
| Nominal bolt diameter, $d$ | m | Optional, positive when entered |

Display systems use N and mm², kN and cm², or US customary force, length, area, stress and torque. Stiffness follows the selected force and length units. The model retains the stored values across display changes. The stress result uses $1\,\mathrm{N/mm^2}=1\,\mathrm{MPa}$.

$$
C=\frac{k_b}{k_b+k_m},\qquad \Delta F_b=CP,\qquad F_b=F_i+CP,\qquad F_m=F_i-(1-C)P.
$$

Member compression $F_m$ is a positive magnitude. The force difference $F_b-F_m$ equals the applied load before separation. At $P_{\rm sep}=F_i/(1-C)$, the bolt carries the external load and remaining compression is zero. Floating-point comparisons allow a few relative machine epsilons at the boundary for equivalent unit entries. A joint with zero preload reaches the boundary at zero external load. Above separation the workspace still reports the separation load, bolt load fraction, proof load and optional installation torque, and withholds service-dependent force, stress and proof assessment.

Nominal stress is $\sigma=F_b/A_t$. The user limit corresponds to a proof or allowable load of $F_{\rm proof}=\sigma_{\rm proof} A_t$. The result indicates whether the nominal stress exceeds that user limit. Torque is available when **both** nut factor and nominal diameter are supplied. The empirical estimate $T_{\rm est}=K F_i d$ uses installation preload, with diameter in metres for an answer in N·m. Nut factor represents friction at the threads and bearing surfaces, so the estimate depends on the specified hardware and installation condition. [Bolt Torque Calculator](../calculators/bolt-torque.html)

### Applicability and separate checks

The model covers one concentric axial joint through incipient separation. Prying, multibolt load distribution, fatigue, nonlinear contact, FEA and compliance certification are outside its scope. The Thread Strength Calculator separately requires compatible thread geometry and engagement, parent material or shear strength, and an appropriate tensile load basis. The studio receives aggregate stiffnesses and bolt tensile area. Those quantities cannot establish the thread stripping area or strength, so it omits thread engagement assessment. [Thread Strength Calculator](../calculators/thread-strength.html)

## Configurations, studies and reports

- Duplicate an independent configuration, name it, and solve it. Set a baseline for the changed-input comparison. On narrow screens, scroll within the comparison to read every column. Unsolved and edited configurations remain visible with their results pending. Each configuration owns its own model and solution.
- Set the tensile service-load range and 2–41 nominal samples. When the separation load lies in the range, the sweep also includes the exact boundary. The plots and accessible sample table mark points beyond that limit and leave bolt force, member compression and stress blank there.
- Input edits stay pending when a field loses focus. While edits are pending, results, sweep and report capture are unavailable. **Solve joint** validates and applies the edits and clears any sweep based on changed inputs. **Discard input edits** or Escape in an input restores the committed values, their results and any existing sweep. Field-level messages explain invalid values. Clear both optional torque fields to omit torque, or supply both before solving.
- **Save locally** stores up to eight configurations. A valid local save opens on reload. Exported workflow JSON uses `workflowId: "bolted-joint-studio"`, `schemaVersion: 1` and `modelVersion: 1`. It records the active and baseline IDs, names, physical inputs and solved flags. A solved flag triggers a fresh calculation during load. The complete document is validated before replacement. The 64 KiB file limit bounds imports. View state, drafts and sweep results stay in the workspace session.
- **Add to Project Report** saves a schema-v1 snapshot of inputs, units, methodology, assumptions, outputs, warnings and a reconstructible section. Current comparison and sweep data are captured as tables when available. The shared report supports JSON exchange and browser printing. Later edits leave saved entries as captured. [Project Report](reporting.md)

## Independent verification

The reference case uses a 1:4 stiffness ratio, so one fifth of the 5,000 N service load adds 1,000 N to the bolt. The remaining 4,000 N relieves member compression. Independent nominal stress is $11{,}000/58=189.6551724137931\,\mathrm{MPa}$, proof load is $600\times58=34{,}800\,\mathrm{N}$, and the empirical torque estimate is $0.20\times10{,}000\times0.010=20\,\mathrm{N\,m}$.

| Applied load (N) | Contact state | Bolt (N) | Compression (N) |
| ---: | --- | ---: | ---: |
| 0 | Contact maintained | 10,000 | 10,000 |
| 5,000 | Contact maintained | 11,000 | 6,000 |
| 12,499 | Contact maintained | 12,499.8 | 0.8 |
| 12,500 | Incipient separation | 12,500 | 0 |
| 12,501 | Above separation | — | — |

The core tests check these values, the zero-preload boundary, equivalent kN and imperial inputs, invalid values and optional-pair errors. The report tests check immutability and schema-v1 exchange. The Chromium acceptance script exercises mouse and keyboard selection, the rendered worked example, stale results, and workflow and report JSON. At 320, 390, and 430 CSS pixels, it uses touch emulation to inspect the section, edit and solve an alternative, pan the comparison, run a sweep, and capture the report. It saves screenshots and verifies the captured report in A4 and Letter PDFs before and after a live edit.

```sh
export FORMULA_FOUNDRY_KATEX_DIR=/path/to/katex-0.16.11/dist
npm test
python tests/browser/bolted-joint.py /path/to/review-output
```

Use Python Playwright, Chromium and Poppler for the browser check. Supply a new or empty output directory outside the repository. See the [mobile and print evidence procedure](roadmap/mobile-print-evidence.md#run-and-inspect-the-evidence) for preview runs, negative controls, and review instructions.
