import { afterAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadCore } from '../helpers/browser-test-utils.js';

const { window, document } = loadCore(['engineering-units', 'engineering-diagram', 'calculator-diagrams',
    'linear-tolerance-stack-core', 'linear-tolerance-stack-project', 'linear-tolerance-stack-diagram',
    'limits-and-fits-core', 'assembly-fit-core', 'assembly-fit-diagram', 'assembly-fit-project', 'report-builder']
    .map(name => 'js/' + name + '.js'));
const { AssemblyFit: { example, solve }, AssemblyProject: files, FormulaFoundryReport: reports,
    FormulaFoundryCalculatorDiagrams: diagrams } = window;
const limits = (min, max = min, unit = 'mm') => ({ min, max, unit });
const fact = (result, label) => result.facts.find(row => row[0].startsWith(label))[1];
afterAll(() => window.close());

describe('single cylindrical pair', () => {
    it('repeats the shared size benchmark, inclusive targets and reverse bounds', () => {
        const x = example('single');
        const result = solve(x);
        expect(result).toMatchObject({ state: 'Clearance', range: ['0.01', '0.05'], target: 'Guaranteed' });
        expect(fact(result, 'Radial')).toBe('0.005 to 0.025');
        expect(fact(result, 'Nominal')).toBe('0.02');
        expect(fact(result, 'Allowable')).toBe('Min ≥ 9.97 mm, max ≤ 9.99 mm');
        Object.assign(x.target, limits(.015, .04));
        expect(solve(x).target).toBe('Sometimes meets target');
        Object.assign(x.target, limits(.02, .03));
        expect(fact(solve(x), 'Allowable')).toContain('No positive');
        x.target = { mode: 'minimum', min: .05, unit: 'mm' };
        expect(solve(x).target).toBe('Sometimes meets target');
        Object.assign(x.features.pin, limits(10.01, 10.03));
        expect(solve(x)).toMatchObject({ state: 'Transition', range: ['-0.03', '0.01'] });
        Object.assign(x.features.pin, limits(10.03, 10.05));
        expect(solve(x)).toMatchObject({ state: 'Interference', target: 'Never meets target', range: ['-0.05', '-0.01'] });
        expect(fact(solve(x), 'Warning')).toBe('0.01 to 0.05');
        Object.assign(x.features.hole, limits(25.4), { nominal: '' });
        Object.assign(x.features.pin, limits(1, 1, 'in'), { nominal: '' });
        expect(solve(x).state).toBe('Exact contact throughout');
    });
});

describe('parallel axes and shared pin', () => {
    it.each([
        [.12, .12, 'free', '0.03', '0.03', 'Guaranteed', 'Overlapping'],
        [.12, .12, 'first', '-0.07', '-0.07', 'Impossible', 'Overlapping'],
        [.15, .15, 'free', '0', '0', 'Guaranteed', 'Externally tangent'],
        [.16, .16, 'free', '-0.01', '-0.01', 'Impossible', 'Separated'],
        [.10, .16, 'free', '-0.01', '0.05', 'Conditional', 'Separated'],
        [.10, .14, 'free', '0.01', '0.05', 'Guaranteed', 'Overlapping'],
        [.16, .18, 'free', '-0.03', '-0.01', 'Impossible', 'Separated'],
        [0, 0, 'free', '0.05', '0.05', 'Guaranteed', 'Contained'],
        [.05, .05, 'first', '0', '0', 'Guaranteed', 'Internally tangent'],
        [.05, .05, 'free', '0.05', '0.05', 'Guaranteed', 'Internally tangent']
    ])('checks d=[%s,%s] for %s placement', (min, max, placement, low, high, status, relation) => {
        const x = example('plates');
        x.features.offset = limits(min, max);
        x.placement = placement;
        const result = solve(x);
        expect(result.range).toEqual([low, high]);
        expect(result.state).toBe(status + ' geometric accommodation');
        expect(fact(result, 'Worst · center')).toBe(relation);
        expect(fact(result, 'Worst · offset')).toBe(placement === 'first' ? '0.05' : '0.15');
        expect(result.diagram.feasible).toBe(+(!low.startsWith('-')));
    });

    it('distinguishes tangency, target equality and arbitrarily small misses', () => {
        const x = example('plates');
        x.features.offset = limits('.10', '.15');
        x.target = '.05';
        expect(solve(x).target).toBe('Conditional');
        expect(fact(solve(x), 'Boundary')).toBe('Contact at worst');
        x.features.offset = limits('.15', '.1500000000000000001');
        expect(solve(x).range).toEqual(['-1e-19', '0']);
        expect(fact(solve(x), 'Boundary')).toBe('Contact at best');
        expect(solve(x).target).toBe('Impossible');
        x.features.offset = limits(.15);
        expect(fact(solve(x), 'Boundary')).toBe('Exact contact throughout');
        x.features.offset = limits(.12);
        x.target = '.0300000000000000001';
        expect(solve(x).target).toBe('Impossible');
        x.target = '.03';
        expect(solve(x).target).toBe('Guaranteed');
    });

    it.each(['free', 'first'])('matches an independent 16-corner worksheet for %s', placement => {
        // Hundredths of a millimeter, then double the radial margin to stay integral.
        const margins = [];
        for (const h1 of [1020, 1024]) for (const h2 of [1010, 1012]) {
            for (const p of [1000, 1004]) for (const d of [6, 10]) {
                const twice = placement === 'free'
                    ? Math.min(h1 - p, h2 - p, h1 + h2 - 2 * (p + d))
                    : Math.min(h1 - p, h2 - p - 2 * d);
                const point = { first: limits(h1 / 100), second: limits(h2 / 100), pin: limits(p / 100), offset: limits(d / 100) };
                expect(solve({ ...example('plates'), placement, features: point }).range).toEqual(Array(2).fill(String(twice / 200)));
                margins.push(twice / 200);
            }
        }
        const features = { first: limits(10.2, 10.24), second: limits(10.1, 10.12), pin: limits(10, 10.04), offset: limits(.06, .1) };
        const result = solve({ ...example('plates'), placement, features });
        expect(result.range.map(Number)).toEqual([Math.min(...margins), Math.max(...margins)]);
        expect(result.range).toEqual(placement === 'free' ? ['0.01', '0.06'] : ['-0.07', '0']);
    });

    it('handles coincidence and negative local fit even with unlimited space in the other plate', () => {
        const x = example('plates');
        x.features.offset = limits(0);
        x.features.first = limits(10.1);
        expect(fact(solve(x), 'Worst · center')).toBe('Coincident');
        x.features.first = limits(9.8);
        x.features.second = limits(100);
        expect(solve(x).range).toEqual(['-0.1', '-0.1']);
        expect(solve(x).state).toMatch(/^Impossible/);
        x.features = { first: limits(25.4), second: limits(25.4), pin: limits(1, 1, 'in'), offset: limits(0) };
        expect(solve(x).range).toEqual(['0', '0']);
    });
});

describe('step registers, crossing path and signed axial seat clearance', () => {
    it('checks all three interfaces and isolates bottom interference', () => {
        const x = example('stepped');
        const r = solve(x);
        expect(r.range).toEqual(['0.05', '0.35']);
        expect(fact(r, 'Land /')).toContain('0.02 to 0.06 mm');
        expect(fact(r, 'Tip / pilot')).toContain('0.02 to 0.05 mm');
        expect(fact(r, 'Tip / entrance')).toContain('4.03 to 4.06 mm');
        x.target = '.05';
        expect(solve(x).target).toBe('Guaranteed');
        x.target = '.35';
        expect(solve(x).target).toBe('Conditional');
        x.target = '.35001';
        expect(solve(x).target).toBe('Impossible');
        x.features.projection = limits(12.15, 12.25);
        expect(solve(x).range).toEqual(['-0.35', '-0.05']);
        expect(solve(x).control).toContain('Bottom-out before seat');
        expect(solve(x).state).toMatch(/^Impossible/);
    });
    it('distinguishes seated contact, bottom contact and obstructed passage', () => {
        const x = example('stepped');
        x.features.land = limits(10.04);
        expect(fact(solve(x), 'Land /')).toContain('Contact at worst');
        expect(solve(x).state).toMatch(/^Guaranteed/);
        x.features.projection = limits(11.9);
        expect(solve(x).state).toMatch(/^Conditional/);
        x.features.depth = limits(11.9);
        expect(solve(x).state).toMatch(/^Impossible/);
        expect(fact(solve(x), 'Bottom')).toBe('Exact contact throughout');
        x.features.depth = limits(25.4);
        x.features.projection = limits(1, 1, 'in');
        expect(solve(x).range).toEqual(['0', '0']);
        x.features.tip = limits(10.07);
        x.features.land = limits(10.08);
        expect(fact(solve(x), 'Tip / entrance')).toContain('obstruction');
        expect(solve(x).state).toMatch(/^Impossible/);
    });
});

it('rejects disallowed modes, topologies, dimensions and nonphysical seats before capture', () => {
    for (const [type, change] of [
        ['plates', x => x.features.offset.min = -1], ['plates', x => x.placement = 'tilt'],
        ['plates', x => x.features.pin = limits(0)], ['plates', x => x.features.pin = limits(11, 10)],
        ['plates', x => x.features.second.unit = 'm'], ['plates', x => x.features.third = limits(12)],
        ['plates', x => x.features.first.min = NaN], ['plates', x => x.features.pin.max = Infinity],
        ['plates', x => x.target = -1], ['single', x => x.target.mode = 'guess'],
        ['single', x => x.target.min = .9], ['single', x => x.features.hole.min = ''],
        ['stepped', x => x.direction = 'land-first'], ['stepped', x => x.features.depth = limits(0)],
        ['stepped', x => x.features.length = limits(-2)], ['stepped', x => x.features.reach.max = 1],
        ['stepped', x => x.features.land = limits(6.04)],
        ['stepped', x => Object.assign(x.features, { entrance: limits(6.5), pilot: limits(10.05), tip: limits(10) })],
        ['axial', x => x.rows[0].id = 'a2'], ['axial', x => x.rows[0].direction = 0]
    ]) {
        const project = files.fresh(type);
        change(project.baseline);
        expect(() => files.snapshot(project)).toThrow();
    }
    expect(() => solve({ type: 'cad' })).toThrow();
});

it('round trips both typed configurations and rejects unknown fields, versions and invalid alternatives', () => {
    const p = files.fresh('plates');
    p.alternative = example('plates');
    p.alternative.target = '0.04';
    p.active = 'alternative';
    const file = JSON.parse(files.serialize(p));
    expect(files.parse(JSON.stringify(file))).toEqual(p);
    for (const mutate of [
        x => x.schemaVersion++, x => x.extra = true, x => x.project.baseline.features.pin.gdt = 1,
        x => x.project.alternative.features.first.min = 0, x => x.project.alternative = example('single'),
        x => x.project.name = ' ', x => x.project.active = 'third'
    ]) {
        const altered = structuredClone(file);
        mutate(altered);
        expect(() => files.parse(JSON.stringify(altered))).toThrow();
    }
    expect(() => files.parse('a'.repeat(65537))).toThrow();
});

it('retains actual FF-005 workflow and report exports, including the historical diagram', () => {
    const p = files.parse(readFileSync('tests/fixtures/axial-v1.json', 'utf8'));
    expect(solve(p.baseline).range).toEqual(['0.55', '1.45']);
    expect(files.parse(files.serialize(p))).toEqual(p);
    const source = readFileSync('tests/fixtures/axial-report-v1.json', 'utf8');
    const imported = reports.parseProjectJSON(source);
    expect(imported.project).toEqual(JSON.parse(source));
    const { id, model } = imported.project.entries[0].diagram;
    expect(diagrams.render(document, id, model).textContent).toContain('0 · Contact');
    expect(diagrams.normalize(id, { ...model, minimum: 1 }, true)).toBeNull();
});

it.each(['single', 'plates', 'stepped', 'axial'])('captures immutable %s reports and validates their diagram on import', type => {
    const project = files.fresh(type);
    const baseline = JSON.stringify(project.baseline);
    const saved = reports.addSnapshot(files.snapshot(project));
    expect(saved.ok).toBe(true);
    const before = JSON.stringify(saved.entry);
    project.alternative = example(type);
    project.active = 'alternative';
    if (type === 'axial') project.alternative.rows[0].nominal = 20;
    else Object.values(project.alternative.features)[0].max = 12;
    expect(JSON.stringify(project.baseline)).toBe(baseline);
    expect(JSON.stringify(saved.entry)).toBe(before);
    const imported = reports.parseProjectJSON(JSON.stringify(reports.store.load()));
    expect(imported.ok).toBe(true);
    const { id, model } = saved.entry.diagram;
    expect(diagrams.render(document, id, model).querySelector('rect')).toBeTruthy();
    expect(diagrams.normalize(id, { ...model, unrelated: 5 }, true)).toBeNull();
});
