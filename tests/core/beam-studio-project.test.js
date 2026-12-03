import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

// Deliberately no document, elements, storage or event loop.
const context = createContext({ window: {}, Blob });
for (const id of ['engineering-units', 'beam-section-properties', 'polynomial-roots', 'beam-studio-model', 'beam-studio-core', 'beam-studio-project']) {
    runInContext(readFileSync('js/' + id + '.js', 'utf8'), context);
}
const { BeamStudioProject: P, BeamStudioModel: M, BeamStudioCore: C } = context.window;
const editLength = (ed, length) => ed.commit({ ...ed.active().model, length });
const setup = () => { const ed = P.editor(); ed.loadExample('mixed'); return ed; };

describe('beam project state', () => {
    it('preserves IDs across edits, undoes once per transaction and branches history', () => {
        const ed = setup(), initial = ed.active().model;
        const loads = initial.loads.map(o => o.id === 'P1' ? { ...o, x: .8 } : o);
        ed.commit({ ...initial, loads });
        expect(ed.active().result).toBeNull();
        ed.undo();
        expect(ed.active().model).toEqual(initial);
        expect(ed.active().result).toBeNull();
        expect(ed.canUndo).toBe(false);
        ed.redo();
        expect(ed.active().model.loads[0]).toMatchObject({ id: 'P1', x: .8 });
        ed.undo();
        editLength(ed, 4.2);
        expect(ed.canRedo).toBe(false);
        ed.commit({ ...ed.active().model, loads: ed.active().model.loads.slice(1) });
        expect(ed.active().model.loads.map(l => l.id)).toEqual(['W1']);
        expect(ed.undo()).toBe(true);
        expect(ed.active().model.loads[0].id).toBe('P1');
    });
    it('bounds history and leaves a rejected geometry edit and its solution intact', () => {
        const ed = setup(), before = ed.active().result;
        expect(() => editLength(ed, 3)).toThrow(/outside/);
        expect(ed.active().result).toBe(before);
        expect(ed.canUndo).toBe(false);
        for (let i = 1; i <= 60; i++) editLength(ed, 4 + i);
        let count = 0;
        while (ed.undo()) count++;
        expect(count).toBe(P.HISTORY_LIMIT);
        expect(ed.active().model.length).toBe(14);
    });
    it('isolates independent models, solutions, names, baseline, and history boundaries', () => {
        const ed = setup(), original = ed.active(), baselineInputs = JSON.stringify(original.model);
        ed.duplicate();
        const alt = ed.active();
        expect(alt.id).not.toBe(original.id);
        expect(alt.model.id).not.toBe(original.model.id);
        expect(alt.model.loads[0]).not.toBe(original.model.loads[0]);
        expect(alt.result).toBeNull();
        ed.rename('Deeper beam'); ed.baseline();
        expect(ed.project.baselineId).toBe(alt.id);
        editLength(ed, 5); ed.solve(); ed.activate(original.id);
        expect(ed.canUndo).toBe(false);
        expect(JSON.stringify(original.model)).toBe(baselineInputs);
        expect(original.result.extrema.moment.max.value).toBeCloseTo(8580, 8);
        ed.remove();
        expect(ed.active().name).toBe('Deeper beam');
        expect(ed.project.configurations).toHaveLength(1);
        expect(() => ed.remove()).toThrow();
        expect(P.percent(0, 12)).toBeNull();
    });
    it('preserves SI values and solved state across unit changes and JSON reload', () => {
        const ed = setup(), c = ed.active(), r = c.result, inputs = JSON.stringify(c.model);
        ed.changeUnits('us');
        expect(c.result).toBe(r);
        expect(JSON.stringify(c.model)).toBe(inputs);
        expect(ed.canUndo).toBe(false);
        const source = P.serialize(ed.project);
        expect(source).not.toContain('"result"');
        const imported = P.parse(source);
        expect(imported.configurations[0].result).toEqual(r);
        expect(imported.configurations[0].units).toBe('us');
        ed.restore(source);
        expect(ed.canUndo).toBe(false);
        expect(P.serialize(ed.project)).toBe(source);
    });
    it('reproduces the SI beam from independent US dimensions, forces, intensity and modulus', () => {
        const original = M.example('mixed'), m = M.example('mixed');
        const toSI = (v, key) => P.toSI(v, key, 'us');
        m.length = toSI(4 / .3048, 'length');
        m.supports[1].x = m.length;
        m.loads[0].x = toSI(1.6 / .3048, 'length');
        m.loads[0].value = toSI(-8000 / 4.4482216152605, 'force');
        m.loads[1].start = toSI(2.5 / .3048, 'length');
        m.loads[1].end = m.length;
        m.loads[1].value = toSI(-2000 * .3048 / 4.4482216152605, 'intensity');
        m.section.dimensions = { width: toSI(.08 / .0254, 'dimension'), height: toSI(.16 / .0254, 'dimension') };
        m.material = M.setProperty(m.material, 'youngsModulus', toSI(200e9 / 6894757.293168, 'modulus'));
        const a = C.solve(original), b = C.solve(m);
        // Established display-unit factors for ksi and lbf/ft have rounded final digits.
        for (const [v, ref] of [[b.stress.absolute.value, a.stress.absolute.value], [b.extrema.displacement.min.value, a.extrema.displacement.min.value]]) {
            expect(Math.abs(v / ref - 1)).toBeLessThan(3e-7);
        }
    });
    it('compares a moving load to independent simply supported peak moments and preserves the active solution', () => {
        const m = M.example('mixed'); m.loads = m.loads.slice(0, 1);
        const before = JSON.stringify(m);
        const rows = C.sweep(m, 'P1', 0, 4, 9);
        for (const row of rows) expect(row.moment).toBeCloseTo(8000 * row.x * (4 - row.x) / 4, 9);
        expect(rows[4].displacement).toBeCloseTo(8000 * 4 ** 3 / (48 * 200e9 * .08 * .16 ** 3 / 12), 11);
        expect(JSON.stringify(m)).toBe(before);
        expect(() => C.sweep(m, 'P1', -1, 4, 3)).toThrow();
        expect(() => C.sweep(m, 'W1', 0, 4, 9)).toThrow();
        expect(() => C.sweep(m, 'P1', 0, 4, 31)).toThrow();
    });
    it('loads incomplete geometry/material/support workflows in an editable draft and enforces size limits', () => {
        const ed = P.editor(), source = P.serialize(ed.project);
        expect(P.parse(source).configurations[0].result).toBeNull();
        expect(() => ed.solve()).toThrow();
        expect(() => ed.restore(' '.repeat(P.MAX_BYTES + 1))).toThrow(/256/);
        expect(() => ed.restore('紹'.repeat(P.MAX_BYTES / 3 + 1))).toThrow(/256/);
        expect(() => ed.restore('{')).toThrow(/JSON/);
    });
    it.each([
        d => { d.workflowId = 'shaft-bearing'; }, d => { d.schemaVersion++; }, d => { d.modelVersion++; },
        d => { d.project.activeId = 'X'; }, d => { d.project.configurations[0].units = 'unknown'; },
        d => { d.project.configurations[0].result = { reactions: [] }; },
        d => { d.project.configurations.push(d.project.configurations[0]); },
        d => { d.project.configurations[0].model.loads[0].id = 'S1'; },
        d => { d.project.configurations[0].model.material.youngsModulus++; },
        d => { d.project.configurations[0].model.loads[0].x = -1; },
        d => { d.project.configurations[0].model.loads[1].end = 2; },
        d => { d.project.configurations[0].model.supports[1].x = 0; },
        d => { d.project.configurations[0].model.loads[0].type = ['point']; },
        d => { d.project.configurations[0].model.loads[0].value = '100'; }
    ])('rejects invalid imports atomically %#', mutate => {
        const ed = setup(), active = ed.active(), source = JSON.parse(P.serialize(ed.project));
        mutate(source);
        expect(() => ed.restore(JSON.stringify(source))).toThrow();
        expect(ed.active()).toBe(active);
        expect(active.result).toBeTruthy();
    });
});
