import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

const hole = { mode: 'deviations', unit: 'mm', nominal: '10.000', lower: '0', upper: '+0.020' };
const shaft = { mode: 'symmetric', unit: 'mm', nominal: '9.980', tolerance: '0.010' };
const limits = (min, max, unit = 'mm', nominal) => ({ mode: 'limits', unit, min, max, nominal });
const interval = (min, max, unit = 'mm') => ({ mode: 'interval', unit, min, max });
let page, solve, changeMode;

beforeAll(() => {
    page = loadCore(['js/engineering-units.js', 'js/limits-and-fits-core.js']);
    ({ solve, changeMode } = page.window.LimitsAndFits);
});
afterAll(() => page.dom.window.close());

describe('worst-case cylindrical size fit', () => {
    it('preserves the published authored inputs and independently derived results', () => {
        const result = solve(hole, shaft);
        expect(result.hole.authored).toEqual(hole);
        expect(result.shaft.authored).toEqual(shaft);
        expect(result.hole.mm).toEqual({ nominal: '10', min: '10', max: '10.02', width: '0.02' });
        expect(result.shaft.mm).toEqual({ nominal: '9.98', min: '9.97', max: '9.99', width: '0.02' });
        expect(result).toMatchObject({
            nominal: '0.02', fit: 'clearance', target: null, interference: null,
            clearance: { min: '0.01', max: '0.05' },
            radial: { min: '0.005', max: '0.025' },
            controlling: { min: ['Hole minimum', 'Shaft maximum'], max: ['Hole maximum', 'Shaft minimum'] },
            plot: { hole: { min: '0.03', max: '0.05' }, shaft: { min: '0', max: '0.02' } }
        });
    });

    it('preserves the same limits across entry modes and leaves absent nominal values undefined physically', () => {
        const original = solve(hole, shaft);
        const explicit = solve(limits('10.000', '10.020', 'mm', '10.000'), limits('9.970', '9.990', 'mm', '9.980'));
        expect(explicit.clearance).toEqual(original.clearance);
        expect(explicit.nominal).toBe(original.nominal);
        expect(solve(limits('10', '10.020'), shaft).nominal).toBeNull();
        const shifted = changeMode(hole, 'symmetric');
        expect(shifted).toEqual({ mode: 'symmetric', unit: 'mm', nominal: '10.01', tolerance: '0.01' });
        expect(solve(shifted, shaft).clearance).toEqual(original.clearance);
        expect(changeMode(shaft, 'deviations')).toEqual({
            mode: 'deviations', unit: 'mm', nominal: '9.980', lower: '-0.01', upper: '0.01'
        });
        expect(changeMode(limits('10', '10.001'), 'deviations')).toEqual({
            mode: 'deviations', unit: 'mm', nominal: '10.0005', lower: '-0.0005', upper: '0.0005'
        });
    });

    it.each([
        ['10.010', '10.030', 'transition', '-0.03', '0.01', '0', '0.03'],
        ['10.030', '10.050', 'interference', '-0.05', '-0.01', '0.01', '0.05'],
        ['9.980', '10.000', 'minimumContact', '0', '0.04', null, null],
        ['10.020', '10.040', 'maximumContact', '-0.04', '0', '0', '0.04']
    ])('classifies shaft range %s–%s as %s', (lo, hi, fit, min, max, intMin, intMax) => {
        const result = solve(hole, limits(lo, hi));
        expect(result.fit).toBe(fit);
        expect(result.clearance).toEqual({ min, max });
        expect(result.interference).toEqual(intMin === null ? null : { min: intMin, max: intMax });
    });

    it('uses exact mixed-unit contact and preserves much smaller authored differences than binary spacing', () => {
        const fixedInch = limits('1.000', '1.000', 'in');
        expect(solve(limits('25.4', '25.4'), fixedInch)).toMatchObject({
            fit: 'contact', clearance: { min: '0', max: '0' }, radial: { min: '0', max: '0' }
        });
        const metricDeviation = { mode: 'deviations', unit: 'mm', nominal: '25.3', lower: '+.1', upper: '1e-1' };
        expect(solve(metricDeviation, fixedInch).fit).toBe('contact');
        expect(solve(limits('25.400000000000000001', '25.400000000000000002'), fixedInch))
            .toMatchObject({ fit: 'clearance', clearance: { min: '1e-18', max: '2e-18' } });
        expect(solve(limits('25.399999999999999999', '25.399999999999999999'), fixedInch))
            .toMatchObject({ fit: 'interference', clearance: { min: '-1e-18', max: '-1e-18' } });
        const inch = { mode: 'deviations', unit: 'in', nominal: '1.0', lower: '-0.001', upper: '0.002' };
        expect(solve(limits('25.3746', '25.4508', 'mm', '25.4'), inch))
            .toMatchObject({ nominal: '0', clearance: { min: '-0.0762', max: '0.0762' } });
    });

    it('keeps target endpoints inclusive and identifies either violating bound', () => {
        expect(solve(hole, shaft, interval('0.015', '0.040')).target)
            .toMatchObject({ state: 'sometimes', below: true, above: true });
        expect(solve(hole, shaft, interval('0.010', '0.050')).target).toMatchObject({
            state: 'guaranteed', below: false, above: false, shaft: { feasible: true, min: '9.97', max: '9.99' }
        });
        expect(solve(hole, shaft, interval('0.020', '0.030')).target)
            .toMatchObject({ state: 'sometimes', shaft: { feasible: false, min: '9.99', max: '9.98' } });
        expect(solve(hole, shaft, interval('0.050', '0.060')).target)
            .toMatchObject({ state: 'sometimes', below: true, above: false });
        expect(solve(hole, shaft, interval('0.000', '0.010')).target)
            .toMatchObject({ state: 'sometimes', below: false, above: true });
        expect(solve(hole, shaft, interval('0.051', '0.060')).target.state).toBe('never');
        expect(solve(hole, shaft, interval('-0.04', '-0.01')).target.state).toBe('never');
        expect(solve(limits('25.4', '25.4'), limits('1', '1', 'in'), interval('-0.001', '0', 'in')).target.state)
            .toBe('guaranteed');
        expect(solve(limits('25.4', '25.4'), limits('0.999', '0.999', 'in'), interval('0.001', '0.002', 'in')).target)
            .toMatchObject({ state: 'guaranteed', below: false, above: false });
    });

    it('allows a fixed shaft at coincident reverse bounds and excludes nonpositive shaft solutions', () => {
        expect(solve(hole, shaft, interval('0.01', '0.03')).target.shaft)
            .toEqual({ feasible: true, min: '9.99', max: '9.99' });
        expect(solve(hole, shaft, { mode: 'minimum', unit: 'mm', min: '.010' }).target)
            .toMatchObject({ state: 'guaranteed', shaft: { feasible: true, min: null, max: '9.99' } });
        expect(solve(hole, shaft, { mode: 'minimum', unit: 'mm', min: '10' }).target)
            .toMatchObject({ state: 'never', shaft: { feasible: false, min: null, max: '0' } });
        expect(solve(hole, limits('10.03', '10.05'), interval('-0.05', '-0.01')).target)
            .toMatchObject({ state: 'guaranteed', shaft: { feasible: true, min: '10.03', max: '10.05' } });
    });
});

describe('invalid and unsupported dimensions', () => {
    it.each([
        [limits('10.02', '10.00'), /minimum.*maximum/],
        [limits('0', '10'), /positive/],
        [limits('-1', '-0.5'), /positive/],
        [limits('1', '2', 'mm', '-1'), /nominal.*positive/],
        [limits('1', '2', 'cm'), /supported unit/],
        [{ ...hole, mode: 'unknown' }, /entry mode/],
        [{ ...shaft, tolerance: '-0.01' }, /nonnegative/],
        [{ ...hole, lower: '0.03' }, /minimum.*maximum/],
        [{ ...hole, lower: '-10' }, /positive/],
        [limits('NaN', '10'), /finite decimal/],
        [limits(Infinity, '10'), /finite decimal/],
        [limits('', '10'), /finite decimal/],
        [limits('0x1', '10'), /finite decimal/],
        [limits('1e-400', '10'), /numerical range/],
        [limits('1e309', '1e309'), /numerical range/],
        [limits('1e-323', '1e-323'), /numerical range/],
        [limits('1.6e308', '1.6e308', 'in'), /numerical range/]
    ])('rejects invalid feature input %#', (input, message) => expect(() => solve(input, shaft)).toThrow(message));

    it.each([
        [interval('0.04', '0.01'), /target minimum.*maximum/i],
        [interval('0', '', 'mm'), /finite decimal/],
        [interval('0', '1', 'cm'), /supported unit/],
        [interval('0', '1e309'), /numerical range/],
        [{ mode: 'unknown', unit: 'mm' }, /supported target mode/]
    ])('rejects invalid target input %#', (input, message) => expect(() => solve(hole, shaft, input)).toThrow(message));
});
