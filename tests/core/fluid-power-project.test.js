import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { describe, it, expect } from 'vitest';

const ctx = createContext({ Blob });
ctx.window = ctx;
for (const file of ['engineering-units', 'cylinder-geometry', 'column-buckling-calculation', 'fluid-thermal-calculations',
    'fluid-power-model', 'fluid-power-project', 'fluid-power-results']) {
    runInContext(readFileSync('js/' + file + '.js', 'utf8'), ctx);
}
const { FluidPowerProject: P, FluidPowerModel: M, FluidPowerResults: studies } = ctx;
const solved = (mode = 'hydraulic') => { const e = P.editor(); e.loadExample(mode); return e; };

describe('independent SI configurations', () => {
    it('owns model snapshots and isolates history, solves, names, units and baseline choices', () => {
        const e = solved(), baseline = e.active(), source = P.serialize(e.project);
        e.duplicate(); e.rename('Transfer slide');
        expect(e.active().model.hydraulic).not.toBe(baseline.model.hydraulic);
        expect(e.active().result).toBeNull();
        const input = JSON.parse(JSON.stringify(e.active().model));
        input.bore = .063; e.commit(input); input.bore = 1;
        expect(e.active().model.bore).toBe(.063);
        e.solve(); const r = e.active().result;
        e.changeUnits('us');
        expect(e.active().result).toBe(r);
        e.undo(); expect(e.active().model.bore).toBe(.05); expect(e.active().result).toBeNull();
        e.redo(); expect(e.active().model.bore).toBe(.063);
        e.baseline(); const chosen = e.active().id; e.activate(baseline.id);
        expect(e.canUndo).toBe(false);
        expect(e.active().result.extension.usable).toBeCloseTo(11286.171608, 6);
        e.remove(); expect(e.project.configurations).toHaveLength(1);
        expect(e.active().id).toBe(chosen); expect(() => e.remove()).toThrow();
        e.restore(source); expect(P.serialize(e.project)).toBe(source);
    });
    it('preserves the current solve on rejected edits and truncates history on branching', () => {
        const e = solved(), original = e.active().result;
        expect(() => e.commit({...e.active().model, rod: .051})).toThrow();
        expect(e.active().result).toBe(original);
        for(let i=0; i<60; i++) e.commit({...e.active().model, stroke:.16+i/100});
        let n=0; while(e.undo()) n++;
        expect(n).toBe(P.HISTORY_LIMIT);
        e.commit({...e.active().model, stroke:.2}); expect(e.canRedo).toBe(false);
        e.loadExample('pneumatic'); expect(e.active().result.pneumatic).toBeTruthy();
        e.undo(); expect(e.active().model.mode).toBe('hydraulic');
    });
    it.each([
        data => data.schemaVersion = 2, data => data.modelVersion = 2, data => data.project.activeId = 'Unknown',
        data => data.project.configurations.push(data.project.configurations[0]),
        data => data.project.configurations[0].model.pneumatic.temperature = -20,
        data => data.project.configurations[0].model.structure = {...data.project.configurations[0].model.structure, length:-1},
        data => data.project.configurations[0].model.structure.end = ['fixed-free'],
        data => data.project.configurations[0].model.sizing.candidates = Array(65).fill(.08),
        data => data.project.configurations[0].model.mode = 'gas circuit',
        data => data.project.configurations[0].model.motion.basis = 'acceleration',
        data => data.project.configurations[0].model.structure.material = 'unlisted',
        data => data.project.configurations[0].model.bore = '0.1',
        data => data.project.configurations[0].result = { force: 1e12 }
    ])('rejects malformed imports atomically %#', change => {
        const e = solved(), source=P.serialize(e.project), incoming=JSON.parse(source), current=e.active().result;
        change(incoming);
        expect(() => e.restore(JSON.stringify(incoming))).toThrow();
        expect(P.serialize(e.project)).toBe(source); expect(e.active().result).toBe(current);
    });
    it('enforces byte and configuration limits, including multibyte UTF-8 data', () => {
        const e = solved();
        expect(() => e.restore('〇'.repeat(P.MAX_BYTES/2))).toThrow(/256 KiB/);
        for(let i=1; i<8; i++) e.duplicate();
        expect(() => e.duplicate()).toThrow();
        const envelope=JSON.parse(P.serialize(e.project)); envelope.project.configurations.push(envelope.project.configurations[0]);
        expect(() => e.restore(JSON.stringify(envelope))).toThrow();
    });
    it('recalculates solved inputs, preserving drafts and excluding view state', () => {
        const e=solved('pneumatic'); e.duplicate();
        const source=P.serialize(e.project), raw=JSON.parse(source);
        expect(source).not.toMatch(/"result"|"cursor"|"selected"|"playback"/);
        raw.project.configurations[0].model.pneumatic.retractionWorking = .4e6;
        e.restore(JSON.stringify(raw));
        const [solvedConfig,draft]=e.project.configurations;
        expect(solvedConfig.result.retraction.working).toBe(.4e6);
        expect(draft.result).toBeNull();
    });
    it('reconstructs the two benchmark designs from US display values', () => {
        // Shared psi conversion rounds the last digits. Use exact lbf/in² here.
        const psi = 4.4482216152605 / .0254**2;
        for (const mode of ['hydraulic','pneumatic']) {
            const m=M.example(mode), ref=M.solve(m), p=m[mode];
            m.bore=P.toSI(1.968503937007874, 'dimension','us');
            m.rod=P.toSI(.7874015748031496, 'dimension','us');
            m.stroke=P.toSI(5.905511811023622, 'dimension','us');
            for (const d of ['extension','retraction']) {
                for (const k of ['Working','Opposing']) p[d+k]=P.toSI(p[d+k]/psi,'pressure','us');
            }
            if(mode==='pneumatic') {
                p.atmosphere=P.toSI(101325/psi,'absolutePressure','us');
                p.reference=p.atmosphere;
                p.temperature=P.toSI(527.67,'temperature','us');
            }
            const r=M.solve(m);
            expect(Math.abs(r.extension.theoretical/ref.extension.theoretical-1)).toBeLessThan(5e-8);
            const supply=mode==='hydraulic' ? r.hydraulic.peakSupply/ref.hydraulic.peakSupply : r.pneumatic.airPerCycle/ref.pneumatic.airPerCycle;
            expect(Math.abs(supply-1)).toBeLessThan(5e-8);
        }
    });
});

describe('solver-backed single-variable studies', () => {
    it('retains invalid fixed-rod samples and size/pressure trade-offs without editing the source', () => {
        const e=solved(), before=P.serialize(e.project), m=e.active().model;
        const [bad, valid] = studies.sweep(m, 'bore-fixed', .015, .05, 2);
        expect(bad.error).toMatch(/rod/i); expect(valid.result).toEqual(e.active().result);
        const [a,b]=studies.sweep(m,'bore-ratio',.05,.1,2).map(s => s.result);
        for(const read of [r=>r.geometry.totalVolume,r=>r.extension.theoretical,r=>r.hydraulic.peakReturn,r=>r.hydraulic.energy])
            expect(read(b)/read(a)).toBeCloseTo(4,12);
        const [low,high]=studies.sweep(m,'pressure',5e6,6e6,2).map(s=>s.result);
        expect(high.extension.theoretical-low.extension.theoretical).toBeCloseTo(1963.495408494,8);
        expect(high.retraction).toEqual(low.retraction); expect(high.hydraulic.peakSupply).toBe(low.hydraulic.peakSupply);
        expect(P.serialize(e.project)).toBe(before); expect(e.canUndo).toBe(false);
    });
    it('keeps air consumption tied to the individual working stroke', () => {
        const m=M.example('pneumatic');
        const [a,b]=studies.sweep(m,'pressure',4e5,6e5,2).map(s=>s.result);
        expect(b.pneumatic.retraction).toEqual(a.pneumatic.retraction);
        expect(b.pneumatic.extension.air/a.pneumatic.extension.air).toBeCloseTo(701325/501325,12);
        expect(b.cycle).toEqual(a.cycle);
    });
});
