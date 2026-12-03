import { afterAll, expect, it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

const { window, document } = loadCore(['engineering-units', 'engineering-diagram', 'calculator-diagrams', 'beam-section-properties',
    'beam-section-ui', 'polynomial-roots', 'beam-studio-model', 'beam-studio-core', 'beam-studio-project', 'beam-studio-diagram',
    'report-builder', 'beam-studio-report'].map(id => 'js/' + id + '.js'));
afterAll(() => window.close());
const { BeamStudioProject: P, BeamStudioModel: M, BeamStudioReport: beamReport, FormulaFoundryReport: report } = window;

it('round trips a maximum-size beam configuration and immutable schema-v1 diagrams, tables and profile', () => {
    const ed = P.editor();
    ed.loadExample('mixed');
    const m = ed.active().model;
    const loads = Array.from({ length: 20 }, (_, i) => ({
        ...M.makeObject(m, i % 3 === 0 ? 'moment' : i % 3 === 1 ? 'point' : 'uniform', i / 10, i / 10 + .5),
        id: 'L' + i, value: i % 2 ? -850 : 1370, name: 'Working load ' + i
    }));
    ed.commit({ ...m, loads }); ed.solve();
    for (let i = 1; i < 8; i++) { ed.duplicate(); ed.rename('Configuration ' + (i + 1)); ed.solve(); }
    ed.changeUnits('us');
    const entry = report.addSnapshot(beamReport.snapshot(ed.project));
    expect(entry.ok, entry.error).toBe(true);
    expect(entry.entry.tables).toHaveLength(5);
    expect(entry.entry.tables[1].rows).toHaveLength(20);
    expect(entry.entry.tables[4].columns).toHaveLength(9);
    expect(entry.entry.chart.points).toHaveLength(entry.entry.tables[3].rows.length);
    expect(entry.entry.chart.points.length).toBeLessThanOrEqual(250);
    const original = JSON.stringify(entry.entry);
    const exported = P.serialize(ed.project);
    ed.restore(exported);
    expect(P.serialize(ed.project)).toBe(exported);
    ed.commit({ ...ed.active().model, loads: [] });
    expect(beamReport.snapshot(ed.project)).toBeNull();
    expect(JSON.stringify(report.store.load().entries[0])).toBe(original);

    const file = JSON.stringify(report.store.load());
    const parsed = report.parseProjectJSON(file);
    expect(parsed.ok, parsed.error).toBe(true);
    const { diagram } = parsed.project.entries[0];
    expect(diagram.model.load19).toBe('L19');
    const svg = window.FormulaFoundryCalculatorDiagrams.render(document, diagram.id, diagram.model);
    expect(svg.textContent).toContain('L19');
    expect(svg.textContent).toContain('lbf');
    expect(svg.querySelector('[data-object], [data-handle], .beam-hit')).toBeNull();
    expect(svg.outerHTML).not.toMatch(/NaN|Infinity/);

    const corrupted = JSON.parse(file);
    corrupted.entries[0].diagram.model.loads[2][2] = -3;
    expect(report.parseProjectJSON(JSON.stringify(corrupted)).ok).toBe(false);
});

it('keeps a manual modulus with unavailable reference strength usable for reporting', () => {
    const ed = P.editor();
    ed.loadExample('cantilever');
    const material = M.preset('mild-steel');
    expect(material.yieldStrength).toBeNull();
    expect(material.youngsModulus).toBeNull();
    ed.commit({ ...ed.active().model, material: M.setProperty(material, 'youngsModulus', 190e9) });
    ed.solve();
    const s = beamReport.snapshot(ed.project);
    expect(s.inputs.find(i => i.label.startsWith('Young’s modulus'))).toMatchObject({ value: 190, unit: 'GPa' });
    expect(s.inputs.find(i => i.label.startsWith('Yield strength'))).toMatchObject({ value: 'Unavailable' });
    expect(s.outputs.find(i => i.label.includes('yield ratio')).value).toBe('Unavailable');
    expect(report.validateSnapshot(s).ok).toBe(true);
});
