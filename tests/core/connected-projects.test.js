import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

const { window } = loadCore(['engineering-units', 'beam-section-properties', 'beam-study-calculations',
    'shaft-torsion-calculation', 'factor-of-safety-calculation', 'bearing-life-calculation',
    'polynomial-roots', 'shaft-bearing-core', 'shaft-bearing-project', 'shaft-bearing-example',
    'fluid-thermal-calculations', 'fluid-system-core', 'fluid-system-project', 'report-builder',
    'connected-projects'].map(name => 'js/' + name + '.js'));
const core = window.ConnectedProjects;
const bearing = { side: 'a', axial: 0, factor: 1, rating: 10000, speed: null };
const pump = { medium: 'liquid', pressure: 'pumpPressure', power: 'hydraulic' };

it('uses radial equilibrium, preserves accepted history and requires speed only for hours', () => {
    const p = core.create();
    const pair = p.shaft;
    pair.sources.push(core.example('shaft', 2000));
    for (const side of ['a', 'b']) {
        const first = core.proposal(p, 'shaft', 1, { ...bearing, side }, 1);
        expect(first.transfers[0]).toMatchObject({ value: 1000, unit: 'N' });
        expect(first.outputs.map(o => o.value)).toEqual([1000, 'Missing speed (rpm)']);
    }
    const first = core.proposal(p, 'shaft', 1, bearing, 1);
    pair.accepted.push(first);
    pair.sources.push(core.example('shaft', 4000));
    const second = core.proposal(p, 'shaft', 2, { ...bearing, speed: 1000 }, 2);
    expect(pair.accepted).toEqual([first]);
    expect(core.freshness(pair, first)).toContain('Stale');
    expect(second.outputs[1].value).toBeCloseTo(125e6 / 60000, 9);
    pair.accepted.push(second);
    pair.deleted = true;
    const copy = core.library(JSON.stringify([p]))[0];
    expect(copy.shaft.accepted[0].outputs[0].value).toBe(1000);
    expect(core.freshness(copy.shaft, second)).toContain('deleted');
    for (const invalid of [{ axial: 1 }, { factor: 0.9 }, { rating: 0 }, { speed: -1 }]) {
        expect(() => core.proposal(p, 'shaft', 2, { ...bearing, ...invalid }, 3)).toThrow();
    }
});

it('checks the original shaft example and excludes the roller support', () => {
    const api = window.FormulaFoundryShaftProject;
    const example = window.FormulaFoundryShaftExample.create(api);
    example.configurations[0].status = 'calculated';
    const p = core.create();
    p.shaft.sources.push(api.serialize(example));
    // 1600/1200 N orthogonal components, A carries 0.36/0.60 of 2000 N.
    expect(core.proposal(p, 'shaft', 1, bearing, 1).transfers[0].value).toBeCloseTo(1200, 9);
    expect(() => core.proposal(p, 'shaft', 1, { ...bearing, side: 'b' }, 1)).toThrow();
});

it('uses 120 L/min and lossless static lift at a single point, independent of shaft efficiency', () => {
    const p = core.create();
    p.fluid.sources.push(core.example('fluid', 2));
    const entry = core.proposal(p, 'fluid', 1, pump, 1);
    expect(entry.transfers.map(t => [t.value, t.unit])).toEqual([[0.002, 'm³/s'], [100000, 'Pa']]);
    expect(entry.outputs[0]).toMatchObject({ value: 200, unit: 'W' });
    for (const invalid of [{ pressure: 'frictionPressure' }, { medium: 'gas' }, { power: 'shaft' }]) {
        expect(() => core.proposal(p, 'fluid', 1, { ...pump, ...invalid }, 1)).toThrow();
    }
    const file = JSON.parse(p.fluid.sources[0]);
    file.project.configurations[0].inputs.elevation = -1;
    p.fluid.sources.push(JSON.stringify(file));
    expect(() => core.proposal(p, 'fluid', 2, pump, 1)).toThrow();
});

it('rejects corrupt references, semantics, units, identities and oversized histories', () => {
    const p = core.create();
    p.fluid.sources.push(core.example('fluid', 2));
    p.fluid.accepted.push(core.proposal(p, 'fluid', 1, pump, 1));
    expect(core.validate(p)).toBe(p);
    expect(() => core.library(JSON.stringify([p, p]))).toThrow();
    for (const change of [
        e => e.sourceRevision++, e => e.acceptedRevision++, e => e.destinationId = p.shaft.destinationId,
        e => e.transfers[1].field = 'totals.frictionPressure', e => e.transfers[0].unit = 'L/s',
        e => e.transfers[1].value = -100000, e => e.outputs[0].value = 250
    ]) {
        const copy = structuredClone(p);
        change(copy.fluid.accepted[0]);
        expect(() => core.validate(copy)).toThrow();
    }
    p.fluid.sources = Array(33).fill(p.fluid.sources[0]);
    expect(() => core.validate(p)).toThrow();
});

it('preserves legacy schema-1 entries on report append', () => {
    let raw = readFileSync('tests/fixtures/project-report-before-graphics-2.json', 'utf8');
    const old = JSON.parse(raw).entries;
    const store = window.FormulaFoundryReport.createProjectStore({ getItem: () => raw, setItem: (_, value) => { raw = value; } });
    expect(store.addEntry({ calculatorId: 'connected-projects', inputs: [{ label: 'P', value: 1000 }],
        outputs: [{ label: 'L10', value: 1000 }] }).persisted).toBe(true);
    expect(JSON.parse(raw).entries.slice(0, -1)).toEqual(old);
    expect(window.FormulaFoundryReport.parseProjectJSON(raw).ok).toBe(true);
});

it.each(['shaft', 'fluid'])('reads standalone %s schema-1 files without migration', kind => {
    const file = readFileSync('tests/fixtures/' + kind + '-workflow-v1.json', 'utf8');
    const p = core.create();
    p[kind].sources.push(file);
    const entry = core.proposal(p, kind, 1, kind === 'shaft' ? bearing : pump, 1);
    expect(entry.outputs[0].value).toBe(kind === 'shaft' ? 1000 : 200);
});
