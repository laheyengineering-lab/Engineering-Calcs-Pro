import { readFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

const {window:w, document} = loadCore(['engineering-units', 'cylinder-geometry', 'column-buckling-calculation',
    'fluid-thermal-calculations','engineering-diagram','calculator-diagrams','diagram-renderers-loads','diagram-renderers-fasteners',
    'diagram-renderers-structural','beam-section-properties','beam-deflection-diagram','expansion-diagrams','fluid-power-model','fluid-power-project',
    'fluid-power-diagram','report-builder','fluid-power-report'].map(id => 'js/' + id + '.js'));
afterAll(() => w.close());
const M = w.FluidPowerModel, P = w.FluidPowerProject, R = w.FluidPowerReport, diagram = w.FluidPowerDiagram;
const report = w.FormulaFoundryReport;
const legacy = JSON.parse(readFileSync('tests/fixtures/project-report-before-graphics-2.json','utf8'));

describe('schema-v1 actuator report', () => {
    it('round trips both media alongside a prior standalone report and reconstructs static drawings', () => {
        const e = P.editor(); e.loadExample('hydraulic'); e.project.title = 'Machine 7';
        e.commit({...e.active().model, structure: {...e.active().model.structure, enabled:true, requiredRatio:2}});
        e.solve();
        const entryA = report.addSnapshot(R.snapshot(e.project));
        expect(entryA.ok, entryA.error).toBe(true);
        expect(JSON.stringify(entryA.entry.tables)).toContain('Unspecified');
        for(let i=1; i<8; i++) {
            e.duplicate(); e.loadExample('pneumatic'); e.rename('Alternative '+i); e.solve();
        }
        e.changeUnits('us');
        const entryB = report.addSnapshot(R.snapshot(e.project));
        expect(entryB.ok, entryB.error).toBe(true);
        expect(entryB.entry.tables).toHaveLength(5);
        expect(entryB.entry.tables.at(-1).columns).toHaveLength(9);
        const serialized = JSON.stringify({...legacy, entries:[...legacy.entries, entryA.entry, entryB.entry]});
        const parsed = report.parseProjectJSON(serialized);
        expect(parsed.ok, parsed.error).toBe(true);
        for (const entry of parsed.project.entries.slice(-2)) {
            expect(entry.chart.points).toHaveLength(5);
            const g = entry.diagram;
            const svg = w.FormulaFoundryCalculatorDiagrams.render(document,g.id,g.model);
            expect(svg.textContent).toContain('Directional valve');
            expect(svg.outerHTML).not.toMatch(/NaN|Infinity|data-object|fp-picked/);
        }
        const original = JSON.stringify(report.store.load().entries);
        e.commit({...e.active().model,bore:.08});
        expect(R.snapshot(e.project)).toBeNull(); expect(JSON.stringify(report.store.load().entries)).toBe(original);
        const corrupt = JSON.parse(serialized); corrupt.entries.at(-1).diagram.model.fraction = 1.5;
        expect(report.parseProjectJSON(JSON.stringify(corrupt)).ok).toBe(false);
    });
    it('uses signed force and distinct port pressures while keeping dwell conditions unspecified', () => {
        const m = M.example(); m.hydraulic.extensionOpposing = 9e6;
        const r = M.solve(m);
        const ext = diagram.describe(m,r,{time:.2}), ret = diagram.describe(m,r,{time:1});
        expect(ext.axialForce).toBeLessThan(0);
        expect(ext.capPressure).toBe(6); expect(ext.rodPressure).toBe(9);
        expect(ret.rodPressure).toBe(6); expect(ret.capPressure).toBe(.3); expect(ret.capFlow).toBeGreaterThan(ret.rodFlow);
        const dwell = diagram.describe(m,r,{time:.7});
        expect(dwell.fraction).toBe(1);
        for(const key of ['capPressure','rodPressure','axialForce','capFlow','rodFlow'])
            expect(dwell).not.toHaveProperty(key);
        expect(w.FormulaFoundryCalculatorDiagrams.normalize('fluid-power-studio',dwell,true)).toBeTruthy();
        const initial = JSON.stringify({m,r});
        for(const units of ['us','si']) for(const time of [0,.25,.7,1,1.3,1.5])
            diagram.schematic(document,m,r,{time,units,editable:true,selected:'rod'});
        expect(JSON.stringify({m,r})).toBe(initial);
    });
});
