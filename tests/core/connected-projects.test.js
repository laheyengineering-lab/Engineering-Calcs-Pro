import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

const { window } = loadCore(['engineering-units', 'beam-section-properties', 'beam-study-calculations',
    'shaft-torsion-calculation', 'factor-of-safety-calculation', 'bearing-life-calculation',
    'polynomial-roots', 'shaft-bearing-core', 'shaft-bearing-project', 'shaft-bearing-example',
    'fluid-thermal-calculations', 'fluid-system-core', 'fluid-system-project', 'report-builder',
    'connected-projects', 'revision-comparison'].map(name => 'js/' + name + '.js'));
const core = window.ConnectedProjects;
const revisions = window.RevisionComparison;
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

function accept(p, kind, file, settings) {
    const pair = p[kind];
    pair.sources.push(file);
    pair.accepted.push(core.proposal(p, kind, pair.sources.length, settings, pair.accepted.length + 1));
    return revisions.projectRevision(p, kind, pair.accepted.length);
}

function duty(pressure, unit = 'kPa') {
    const file = JSON.parse(core.example('fluid', 2));
    const { inputs } = file.project.configurations[0];
    inputs.elevation = pressure / (1000 * 9.80665);
    inputs.units.pressure = unit;
    return JSON.stringify(file);
}

const row = (comparison, id) => comparison.fields.find(field => field.id === id);

it('compares saved unrounded pump results in both directions and recognizes 100 kPa as 1 bar', () => {
    const p = core.create();
    accept(p, 'fluid', duty(100000), pump);
    const second = accept(p, 'fluid', duty(150000), pump);
    const first = revisions.projectRevision(p, 'fluid', 1);
    // Independently, 0.002 m³/s × 100000 and 150000 Pa gives 200 and 300 W.
    expect(row(revisions.compare(first, second), 'hydraulic-power')).toMatchObject({
        state: 'Physical change', values: [200, 300, 100], delta: 100, percentage: 50
    });
    const reverse = row(revisions.compare(second, first), 'hydraulic-power');
    expect(reverse.delta).toBe(-100);
    expect(reverse.percentage).toBeCloseTo(-100 / 3, 12);
    expect(revisions.fieldCells(reverse)[2]).toBe('−100 W (−33.33%)');
    expect(first.name).toBe(second.name);
    expect(first.configurationId).not.toBe(second.configurationId);
    expect(first.freshness).toMatch(/Stale/);
    expect(second.freshness).toBe('Current');

    const inBar = accept(p, 'fluid', duty(100000, 'bar'), pump);
    const equal = revisions.compare(first, inBar);
    expect(row(equal, 'pressure-rise')).toMatchObject({ state: 'Unit-only change', delta: 0, percentage: 0 });
    expect(revisions.fieldCells(row(equal, 'pressure-rise'))).toEqual([
        '100 kPa', '100 kPa (1 bar saved)', '0 kPa (0%)', 'Unit-only change'
    ]);
    expect(row(equal, 'hydraulic-power')).toMatchObject({ state: 'Unchanged', delta: 0 });
});

it('compares bearing life, optional speed and hours, and changes in shaft support', () => {
    const p = core.create();
    const first = accept(p, 'shaft', core.example('shaft', 2000), bearing);
    const second = accept(p, 'shaft', core.example('shaft', 4000), { ...bearing, speed: 1000 });
    // C = 10 kN, centered reactions are 1 and 2 kN, L10 = (C/P)^3 million rev.
    const forward = revisions.compare(first, second);
    expect(row(forward, 'l10')).toMatchObject({ values: [1000, 125, -875], percentage: -87.5 });
    for (const id of ['operating-speed', 'l10-hours']) {
        expect(row(forward, id)).toMatchObject({ state: 'Added', before: undefined });
        expect(row(revisions.compare(second, first), id)).toMatchObject({ state: 'Removed', after: undefined });
        expect(revisions.fieldCells(row(forward, id))[0]).toBe('Unavailable');
    }
    const third = accept(p, 'shaft', core.example('shaft', 4000), { ...bearing, side: 'b' });
    const changed = revisions.compare(first, third);
    expect(changed.assumptions.find(item => item.id === 'support')).toMatchObject({ state: 'Changed assumption' });
    expect(row(changed, 'equivalent-load')).toMatchObject({ state: 'Incompatible quantity' });
    expect(row(changed, 'equivalent-load').delta).toBeUndefined();
});

it('keeps duplicate labels distinct and suppresses percentages for zero, negative, invalid and incompatible quantities', () => {
    const p = core.create();
    const left = accept(p, 'fluid', duty(100000), pump);
    const right = accept(p, 'fluid', duty(150000), pump);
    const power = left.fields.find(field => field.id === 'hydraulic-power');
    const other = right.fields.find(field => field.id === 'hydraulic-power');
    // Zero/negative pump duty cannot be accepted by FF-002; exercise comparison arithmetic directly.
    for (const value of [0, -200]) {
        power.value = value;
        expect(row(revisions.compare(left, right), power.id)).toMatchObject({
            delta: 300 - value, percentage: null, state: 'Physical change'
        });
    }
    power.value = 299.99999999;
    expect(row(revisions.compare(left, right), power.id).delta).toBeGreaterThan(0);
    for (const value of [NaN, Infinity, '300']) {
        power.value = value;
        expect(row(revisions.compare(left, right), power.id)).toMatchObject({ state: 'Invalid value' });
    }
    power.value = 200;
    power.label = other.label = left.fields[0].label = right.fields[0].label = 'Duplicate';
    const duplicate = revisions.compare(left, right).fields.filter(item => item.label === 'Duplicate');
    expect(duplicate.map(item => [item.id, item.delta])).toEqual([['volumetric-flow', 0], ['hydraulic-power', 100]]);
    other.unit = 'kW';
    expect(row(revisions.compare(left, right), power.id).state).toBe('Incompatible quantity');
    other.unit = 'W';
    other.meaning = null;
    expect(row(revisions.compare(left, right), power.id).state).toContain('Missing');
});

it('flags unavailable provenance and solver incompatibility and rejects unrelated identities', () => {
    const p = core.create();
    const first = accept(p, 'fluid', duty(100000), pump);
    accept(p, 'fluid', duty(150000), pump);
    const copy = JSON.parse(p.fluid.sources[1]);
    copy.modelVersion = 2;
    p.fluid.sources[1] = JSON.stringify(copy);
    const future = revisions.projectRevision(p, 'fluid', 2);
    const incompatible = revisions.compare(first, future);
    expect(incompatible.sourceIssue).toBe('Incompatible solver versions');
    expect(row(incompatible, 'hydraulic-power').delta).toBeUndefined();
    expect(() => core.validate(p)).toThrow(/version/i);
    delete copy.modelVersion;
    p.fluid.sources[1] = JSON.stringify(copy);
    expect(revisions.compare(first, revisions.projectRevision(p, 'fluid', 2)).sourceIssue).toBe('Missing solver version');
    expect(() => revisions.compare(first, first)).toThrow(/different/);
    const unrelated = accept(core.create(), 'fluid', duty(100000), pump);
    expect(() => revisions.compare(first, unrelated)).toThrow(/same saved analysis/);
});

it('round-trips a frozen schema-1 comparison without mutating old transfers or reports', () => {
    const p = core.create();
    accept(p, 'fluid', duty(100000), pump);
    const second = accept(p, 'fluid', duty(150000), pump);
    const first = revisions.projectRevision(p, 'fluid', 1);
    const prior = JSON.stringify(p.fluid.accepted);
    let raw = readFileSync('tests/fixtures/project-report-before-graphics-2.json', 'utf8');
    const store = window.FormulaFoundryReport.createProjectStore({ getItem: () => raw, setItem: (_, value) => { raw = value; } });
    const existing = JSON.parse(raw).entries;
    const snapshot = revisions.snapshot(p.title, revisions.compare(first, second));
    expect(store.addEntry(snapshot).persisted).toBe(true);
    const captured = raw;
    accept(p, 'fluid', duty(200000), pump);
    const imported = core.library(JSON.stringify([p]))[0];
    expect(JSON.stringify(imported.fluid.accepted.slice(0, 2))).toBe(prior);
    expect(revisions.projectRevision(imported, 'fluid', 2).freshness).toMatch(/Stale/);
    expect(raw).toBe(captured);
    const restored = window.FormulaFoundryReport.parseProjectJSON(raw);
    expect(restored.ok).toBe(true);
    expect(restored.project.entries.slice(0, -1)).toEqual(existing);
    expect(restored.project.entries.at(-1).inputs[1].value).toContain('Current');
    expect(restored.project.entries.at(-1).assumptions).toEqual(expect.arrayContaining([
        expect.stringContaining('Transfer method · Both revisions')
    ]));
    expect(restored.project.entries.at(-1).tables[0].rows).toContainEqual([
        'Hydraulic power', '200 W', '300 W', '+100 W (+50%)', 'Physical change'
    ]);
});
