# Engineering AI Readiness

Build a provider-independent guided planning demonstrator labeled “Simulated assistant”. Reuse the validated project transfer contracts from FF-002 and existing DOM-free solvers. Follow docs/calculator-architecture.md, docs/design-studies.md and docs/reporting.md.

## Implementation checkpoints

1. Register an explicit allowlist of versioned tool IDs with validated input/output schemas, physical meanings, units, assumptions, limits and solver adapters. A plan consists of bounded ordered steps with unique IDs, literal inputs or references to declared earlier outputs, and explicit required confirmations. Reject unknown tools/versions, cycles, missing references, invalid ranges, incompatible meanings and excessive steps before execution. Test each failure path.
2. Demonstrate a steady incompressible fluid calculation using Pipe Flow to obtain volumetric flow from circular area and mean velocity, then Pump Hydraulic Power with user-supplied pressure rise. Use the Average velocity input mode in js/expansion-models.js. Supply the additional required fluid properties and pump efficiency explicitly. State boundary conditions, fluid properties, friction model and excluded losses. Confirm actual contracts before implementing. Keep deterministic solver calls and block downstream steps on errors. Never evaluate generated code.
3. Show editable plan, missing fields, equations, assumptions, original units, intermediate results and referenced revisions. Require confirmation to run and separate confirmation to adopt into a project. Invalidate dependent results on edits. Preserve accepted snapshots. Provide validated portable plan data and schema-1 report capture.
4. Document possible future controlled provider integration, including a provider-neutral proposal format, validation, confirmation, credential isolation and audit trail. External calls, keys, backends and automated engineering decisions are outside this phase.

## Independent acceptance

Run the demonstrator through visible controls. For the area/velocity route use diameter 0.1 m and velocity 1 m/s; Q=πd²v/4=0.007853982 m³/s, at 100 kPa hydraulic power is 785.398 W. Include independently calculated unit conversions and stated tolerance. Omit an input, supply an incompatible same-dimensional output, cancel adoption, edit a source, and inspect the frozen report. Release requires reproducible benchmarks for the implemented route, visible failure propagation and missing-input recovery, successful portable round trip, mobile and desktop walkthroughs, and explicit adoption into a project.
