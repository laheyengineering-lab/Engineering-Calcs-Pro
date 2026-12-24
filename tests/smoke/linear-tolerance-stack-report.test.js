import { expect, it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

it('preserves report inputs, outputs and the gap figure after live edits and report import', () => {
    const scripts = ['engineering-units', 'engineering-diagram', 'calculator-diagrams',
        'linear-tolerance-stack-core', 'linear-tolerance-stack-project', 'linear-tolerance-stack-diagram',
        'report-builder', 'linear-tolerance-stack-results'];
    const { window, document } = loadCore(scripts.map(name => 'js/' + name + '.js'));
    try {
        const { LinearToleranceStack: stack, LinearToleranceStackProject: projects,
            LinearToleranceStackResults: results, FormulaFoundryReport: reports,
            FormulaFoundryCalculatorDiagrams: diagrams } = window;
        const project = projects.fresh();
        const saved = reports.addSnapshot(results.snapshot(project, stack.solve(project.baseline)));
        expect(saved.ok).toBe(true);
        expect(saved.entry.outputs).toContainEqual({ label: 'Minimum gap', value: '0.55', unit: 'mm' });
        expect(saved.entry.tables[0].rows[2]).toEqual(['3. Insert', '− (subtracts)', 'mm', '14', '-0.2', '0.3']);
        expect(saved.entry.tables[1].rows[2]).toEqual(['3. Insert', 'Upper · -14.3 mm', 'Lower · -13.8 mm', '0.5 mm']);
        expect(saved.entry.assumptions[0]).toMatch(/independent/);
        project.baseline[2].nominal = 15;
        project.displayUnit = 'in';
        const changed = reports.addSnapshot(results.snapshot(project, stack.solve(project.baseline)));
        expect(changed.entry.outputs).toContainEqual({ label: 'Gap classification', value: 'Possible sign change', unit: '' });
        const imported = reports.parseProjectJSON(JSON.stringify(reports.store.load()));
        expect(imported.ok).toBe(true);
        expect(imported.project.entries[0]).toEqual(saved.entry);
        const { id, model } = imported.project.entries[0].diagram;
        expect(diagrams.normalize(id, model, true)).toEqual({ minimum: 0.00055, maximum: 0.00145, nominal: 0.001 });
        expect(diagrams.render(document, id, model).textContent).toContain('0 · Contact');
        expect(diagrams.normalize(id, { minimum: 1, maximum: 2, nominal: 0 }, true)).not.toBeNull();
        expect(diagrams.normalize(id, { minimum: 2, maximum: 1, nominal: 0 }, true)).toBeNull();
    } finally {
        window.close();
    }
});
