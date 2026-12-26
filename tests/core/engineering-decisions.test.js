import { describe, expect, it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

const { window } = loadCore(['js/engineering-decision-checks.js']);
const { compare, beam, column, hertz, bearing, bolt, wire, weld } = window.FormulaFoundryDecisionChecks;

describe('preliminary decision comparisons', () => {
    it.each([
        [9, 'below', 1], [10, 'equal', 0], [11, 'above', -1],
        [10 + 1e-12, 'above', -1e-12]
    ])('compares an actual of %s with an upper limit of 10', (actual, status, margin) => {
        const result = compare({ actual, requirement: 10, unit: 'mm' });
        expect(result.status).toBe(status);
        expect(result.margin).toBeCloseTo(margin, 14);
    });

    it('keeps a zero requirement and an unavailable value distinct', () => {
        expect(compare({ actual: 0, requirement: 0 }).status).toBe('equal');
        expect(compare({ actual: 0, requirement: null }).status).toBe('missing');
        expect(compare({ actual: 2, requirement: NaN }).status).toBe('invalid');
        expect(compare({ actual: 2, requirement: 3, kind: 'minimum' }).margin).toBe(-1);
    });

    it('checks magnitude at exactly L/360 and supports a custom limit', () => {
        const caseData = { span: 3600, actual: -10, unit: 'mm', scope: 'yes' };
        expect(beam({ ...caseData, choice: '360' })).toMatchObject({ requirement: 10, actual: 10, margin: 0, status: 'equal' });
        expect(beam({ ...caseData, choice: 'custom-length', custom: 9 })).toMatchObject({ requirement: 9, actual: 10, margin: -1, status: 'above' });
        expect(beam({ ...caseData, choice: 'custom-span', custom: 300 })).toMatchObject({ requirement: 12, margin: 2, status: 'below' });
    });

    it('compares Euler load only in the verified elastic regime', () => {
        // A solid 40 mm circle, pinned over 2 m, with E = 200 GPa.
        const caseData = { criticalN: 62012.55336059963, inertiaM4: Math.PI * 0.04 ** 4 / 64, diameterM: 0.04,
            boreM: 0, effectiveLengthM: 2, compressionN: 50000, proportionalPa: 100e6, yieldPa: 250e6,
            scope: 'yes', forceUnit: 'kN', stressUnit: 'MPa', lengthUnit: 'm',
            asForce: (n) => n / 1e3, asStress: (pa) => pa / 1e6, asLength: (m) => m };
        const [validity, load] = column(caseData);
        expect(validity.actual).toBeCloseTo(49.3480220054, 9);
        expect(validity.inputs['Slenderness KL/r']).toBeCloseTo(200, 10);
        expect(load.margin).toBeCloseTo(12.0125533606, 9);
        const [invalid, unevaluatedLoad] = column({ ...caseData, criticalN: caseData.criticalN * 16, effectiveLengthM: 0.5 });
        expect(invalid.actual).toBeCloseTo(789.568352087, 8);
        expect(invalid.status).toBe('unsupported');
        expect(unevaluatedLoad).toMatchObject({ status: 'unsupported', requirement: null, margin: null });
        expect(column({ ...caseData, proportionalPa: null })[0].status).toBe('missing');
    });

    it('uses the circular contact principal-stress difference and an explicit yield strength', () => {
        const caseData = { pressure: 1000, allowable: null, yieldStrength: 640, configuration: 'spheres',
            shape: 'flat', nu1: 0.3, nu2: 0.3, radiusRatio: 0.01, scope: 'yes', ductile: 'yes', unit: 'MPa' };
        const [surface, subsurface] = hertz(caseData);
        expect(surface).toMatchObject({ actual: 1000, requirement: null, status: 'missing' });
        expect(subsurface.actual).toBeCloseTo(620.041003909043, 8);
        expect(subsurface.inputs['Depth of axial maximum z/a']).toBeCloseTo(0.480864485293, 10);
        expect(hertz({ ...caseData, configuration: 'cylinders' })[1].status).toBe('unsupported');
        expect(hertz({ ...caseData, nu2: 0.31 })[1].status).toBe('unsupported');
        expect(hertz({ ...caseData, ductile: '' })[1].status).toBe('missing');
    });

    it.each([[90, null, 1000], [95, 0.64, 640], [99, 0.25, 250]])(
        'applies the supplied bearing correction for %s%% reliability', (reliability, factor, actual) => {
            const result = bearing({ basicHours: 1000, requiredHours: 500, reliability, factor, scope: 'yes',
                modification: 'basic', source: 'SKF 17000/1 EN, table 3' });
            expect(result.actual).toBe(actual);
            expect(result.margin).toBe(actual - 500);
        }
    );

    it('does not manufacture a bearing factor or an ampacity', () => {
        const life = bearing({ basicHours: 1000, requiredHours: 500, reliability: 95, factor: null,
            scope: 'yes', modification: 'basic', source: '' });
        expect(life).toMatchObject({ status: 'missing', actual: null, requirement: 500 });
        expect(wire({ current: 5, ampacity: null, ambient: null, scope: 'yes' })).toMatchObject({
            status: 'missing', actual: 5, requirement: null, margin: null
        });
    });

    it('uses upper initial preload for proof and lower embedded preload for retained load', () => {
        const data = { preload: 10, proofStrength: 250e6, tensileArea: 58e-6, minimum: 8, scatter: 25, embedment: 5,
            source: 'Synthetic benchmark', scope: 'yes', unit: 'kN', asForce: (n) => n / 1000 };
        const [proof, retained] = bolt(data);
        expect(proof.actual).toBe(12.5);
        expect(proof.requirement).toBeCloseTo(14.5, 12);
        expect(proof.margin).toBeCloseTo(2, 12);
        expect(retained.actual).toBeCloseTo(7.125, 12);
        expect(retained.margin).toBeCloseTo(-0.875, 12);
        expect(bolt({ ...data, scatter: 100 }).map((check) => check.status)).toEqual(['invalid', 'invalid']);
        expect(bolt({ ...data, embedment: null }).map((check) => check.status)).toEqual(['below', 'missing']);
    });

    it('requires direct-weld effective length to stay within the unreduced geometry', () => {
        const data = { capacity: 30, load: 30, unit: 'kN', method: 'LRFD', angle: 0, scope: 'yes' };
        expect(weld({ ...data, lengthRatio: 4 }).status).toBe('equal');
        expect(weld({ ...data, lengthRatio: 100 }).status).toBe('equal');
        expect(weld({ ...data, lengthRatio: 3.99 })).toMatchObject({ status: 'unsupported', requirement: null });
        expect(weld({ ...data, lengthRatio: 100.01 })).toMatchObject({ status: 'unsupported', requirement: null });
    });
});
