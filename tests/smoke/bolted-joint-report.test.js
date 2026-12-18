import { expect, it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

it('captures detachable schema-v1 quantities and a reconstructible section through a Project Report round trip', () => {
    const { window } = loadCore(['engineering-units', 'engineering-diagram', 'calculator-diagrams', 'bolt-torque-calculation',
        'bolted-joint-core', 'bolted-joint-units', 'bolted-joint-diagram', 'bolted-joint-project', 'bolted-joint-results',
        'report-builder'].map(name => 'js/' + name + '.js'));
    try {
        const { BoltedJoint: joint, BoltedJointProject: projects, BoltedJointResults: results,
            FormulaFoundryReport: report, FormulaFoundryCalculatorDiagrams: diagrams } = window;
        const project = projects.fresh();
        projects.duplicate(project);
        const active = projects.active(project);
        active.result = joint.solve(active.model);
        const sweep = joint.sweep(active.model, 0, 15000, 4);
        const saved = report.addSnapshot(results.snapshot(project, 'kilonewtons', sweep));
        expect(saved.ok).toBe(true);
        expect(saved.entry.outputs).toContainEqual({ label: 'Total bolt force', value: 11, unit: 'kN' });
        const diagram = saved.entry.diagram;
        expect(diagrams.normalize(diagram.id, diagram.model, true)).toEqual(diagram.model);
        expect(diagrams.render(window.document, diagram.id, diagram.model).textContent).toContain('6 kN');
        active.model = { ...active.model, service: 14000 };
        active.result = joint.solve(active.model);
        const second = report.addSnapshot(results.snapshot(project, 'metric'));
        expect(second.ok).toBe(true);
        expect(second.entry.outputs.some(output => output.label === 'Nominal bolt stress')).toBe(false);
        expect(second.entry.diagram.model).not.toHaveProperty('compression');

        const exported = JSON.stringify(report.store.load());
        const imported = report.parseProjectJSON(exported);
        expect(imported.ok).toBe(true);
        expect(imported.project.entries[0]).toEqual(saved.entry);
        expect(imported.project.entries[0].tables[1].rows.at(-1)).toEqual(['15 kN', 'Above separation · outside model', '—', '—', '—']);
    } finally {
        window.close();
    }
});
