import { afterAll, describe, expect, it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

const scripts = ['engineering-units', 'linear-tolerance-stack-core', 'linear-tolerance-stack-project'];
const { window } = loadCore(scripts.map(name => 'js/' + name + '.js'));
const stack = window.LinearToleranceStack;
const projects = window.LinearToleranceStackProject;
const fixed = (nominal, direction = 1, unit = 'mm') => ({ name: 'Fixed', nominal, direction, unit, lower: 0, upper: 0 });
afterAll(() => window.close());

describe('independent signed axial bounds', () => {
    it('matches all eight independently evaluated endpoint corners', () => {
        // Independent worksheet in hundredths of a millimeter.
        const corners = [
            [990, 495, 1380, 105],
            [990, 495, 1430, 55],
            [990, 505, 1380, 115],
            [990, 505, 1430, 65],
            [1020, 495, 1380, 135],
            [1020, 495, 1430, 85],
            [1020, 505, 1380, 145],
            [1020, 505, 1430, 95]
        ];
        for (const [openingA, openingB, insert, gap] of corners) {
            expect(openingA + openingB - insert).toBe(gap);
            const point = stack.solve([fixed(openingA / 100), fixed(openingB / 100), fixed(insert / 100, -1)]);
            expect([point.nominal, point.minimum, point.maximum]).toEqual(Array(3).fill(gap / 100000));
        }

        const baseline = stack.solve(stack.example());
        const gaps = corners.map(row => row[3] / 100000);
        expect(baseline).toMatchObject({ nominal: 0.001, minimum: Math.min(...gaps), maximum: Math.max(...gaps), state: 'clearance' });
        expect(baseline.details.map(({ minEndpoint, maxEndpoint, width }) => [minEndpoint, maxEndpoint, width])).toEqual([
            ['Lower', 'Upper', 0.00030],
            ['Lower', 'Upper', 0.00010],
            ['Upper', 'Lower', 0.00050]
        ]);
        expect(baseline.details[2]).toMatchObject({ from: 0.015, to: 0.001, minTerm: -0.01430, maxTerm: -0.01380 });
        const alternative = stack.example();
        alternative[2].nominal = 15;
        expect(stack.solve(alternative)).toMatchObject({ nominal: 0, minimum: -0.00045, maximum: 0.00045, state: 'crossing' });
    });

    it('distinguishes exact endpoint contact, interference, and nonzero cancellations', () => {
        const contact = stack.solve([fixed(25.4), fixed(1, -1, 'in')]);
        expect(contact).toMatchObject({ nominal: 0, minimum: 0, maximum: 0, state: 'contact' });
        expect(contact.details[0]).toMatchObject({ minEndpoint: 'Both', maxEndpoint: 'Both', width: 0 });
        expect(stack.solve([fixed(0.1), fixed(0.2), fixed(0.3, -1)]).state).toBe('contact');
        expect(stack.solve([fixed(25.400000000000002), fixed(1, -1, 'in')])).toMatchObject({
            minimum: 2e-18, maximum: 2e-18, state: 'clearance'
        });
        expect(stack.solve([fixed(25.399999999999995), fixed(1, -1, 'in')]).state).toBe('interference');
        expect(stack.solve([fixed(1), { ...fixed(2, -1), lower: -1 }])).toMatchObject({
            minimum: -0.001, maximum: 0, state: 'maximumContact'
        });
        expect(stack.solve([fixed(2), { ...fixed(1, -1), upper: 1 }])).toMatchObject({
            minimum: 0, maximum: 0.001, state: 'minimumContact'
        });
    });

    it('handles one-sided deviations, zero-length limits, and a full chain', () => {
        expect(stack.solve([{ ...fixed(10), lower: 1, upper: 2 }])).toMatchObject({
            nominal: 0.010, minimum: 0.011, maximum: 0.012, state: 'clearance'
        });
        expect(stack.solve([{ ...fixed(1), lower: -1 }]).state).toBe('minimumContact');
        expect(stack.solve(Array.from({ length: stack.maximumRows }, () => fixed(1))).nominal).toBe(0.012);
    });

    it('rejects missing dimensions, inverted deviations, signs, units and invalid lengths', () => {
        expect(() => stack.solve([])).toThrow(/between/);
        expect(() => stack.solve(Array(stack.maximumRows + 1).fill(fixed(1)))).toThrow(/between/);
        expect(() => stack.solve(Array(1))).toThrow(/needs a name/);
        for (const [changes, error] of [
            [{ name: ' ' }, /needs a name/],
            [{ direction: '1' }, /direction/],
            [{ direction: 0 }, /direction/],
            [{ unit: 'cm' }, /supported input unit/],
            [{ nominal: NaN }, /finite/],
            [{ upper: Infinity }, /finite/],
            [{ upper: null }, /finite/],
            [{ lower: 1, upper: -1 }, /lower deviation greater/],
            [{ lower: -2 }, /nonnegative/],
            [{ nominal: -1, lower: 2, upper: 2 }, /nonnegative/]
        ]) {
            expect(() => stack.solve([{ ...fixed(1), ...changes }])).toThrow(error);
        }
        expect(() => stack.solve([fixed(Number.MAX_VALUE, 1, 'in')])).toThrow(/numerical range/);
    });
});

describe('portable stack projects', () => {
    it('round trips mixed units, row order and an independent alternative', () => {
        const project = projects.fresh();
        project.baseline.reverse();
        project.alternative = [fixed(25.4), fixed(1, -1, 'in')];
        project.active = 'alternative';
        project.displayUnit = 'in';
        const roundTrip = projects.parse(projects.serialize(project));
        expect(roundTrip).toEqual(project);
        expect(stack.solve(roundTrip.alternative).state).toBe('contact');
        roundTrip.baseline[0].name = 'Changed';
        expect(project.baseline[0].name).toBe('Insert');
    });

    it('rejects malformed, oversized, incompatible and invalid project imports', () => {
        expect(() => projects.parse('not JSON')).toThrow(/Invalid workflow JSON/);
        expect(() => projects.parse('é'.repeat(40000))).toThrow(/64 KiB/);
        const fresh = () => JSON.parse(projects.serialize(projects.fresh()));
        for (const [change, message] of [
            [file => { file.schemaVersion = 2; }, /schema version/],
            [file => { file.workflowId = 'bolted-joint-studio'; }, /schema version/],
            [file => { file.project.active = 'alternative'; }, /active configuration/],
            [file => { file.project.displayUnit = 'ft'; }, /display unit/],
            [file => { file.project.baseline[0].direction = '+'; }, /direction/],
            [file => { file.project.baseline[0].upper = -1; }, /lower deviation greater/],
            [file => { file.project.baseline = []; }, /between/],
            [file => { file.project.alternative = [null]; }, /dimension fields/],
            [file => { file.project.baseline[0].override = 100; }, /dimension fields/],
            [file => { file.project.alternative = { nominal: 1 }; }, /dimension fields/]
        ]) {
            const file = fresh();
            change(file);
            expect(() => projects.parse(JSON.stringify(file))).toThrow(message);
        }
    });
});
