import { afterAll, describe, expect, it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

const { window } = loadCore(['engineering-units', 'beam-section-properties', 'beam-study-calculations',
    'polynomial-roots', 'beam-studio-model', 'beam-studio-core'].map(id => 'js/' + id + '.js'));
afterAll(() => window.close());
const model = window.BeamStudioModel;
const core = window.BeamStudioCore;
const point = (x, value, id = 'P1') => ({ id, type: 'point', x, value, name: '', notes: '' });
const udl = (start, end, value, id = 'W1') => ({ id, type: 'uniform', start, end, value, name: '', notes: '' });
const moment = (x, value) => ({ ...point(x, value, 'M1'), type: 'moment' });
const pin = x => ({ id: 'S1', type: 'pin', x });
const roller = x => ({ id: 'S2', type: 'roller', x });
const fixed = x => ({ id: 'S1', type: 'fixed', x });
const EI = 200e9 * 0.08 * 0.16 ** 3 / 12;
function beam(loads, supports = [pin(0), roller(4)]) {
    return { ...model.blank(), length: 4, section: { type: 'rectangular', dimensions: { width: .08, height: .16 } },
        material: model.preset('carbon-steel'), supports, loads };
}
const close = (actual, expected, floor = 1e-12) =>
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(floor + Math.abs(expected) * 2e-10);

describe('independent beam benchmarks', () => {
    it.each([
        ['ss-point', [point(2, -8000)], [pin(0), roller(4)], 8000, 8000, -8000 * 64 / (48 * EI), 2],
        ['ss-udl', [udl(0, 4, -2000)], [pin(0), roller(4)], 2000, 4000, -5 * 2000 * 256 / (384 * EI), 2],
        ['cant-point', [point(4, -3000)], [fixed(0)], 3000, -12000, -3000 * 64 / (3 * EI), 4],
        ['cant-udl', [udl(0, 4, -2000)], [fixed(0)], 2000, -16000, -2000 * 256 / (8 * EI), 4]
    ])('%s agrees with textbook and standalone results', (caseId, loads, supports, magnitude, m, v, x) => {
        const r = core.solve(beam(loads, supports));
        const ref = window.FormulaFoundryBeamCalculations.computeDeflection({ caseId, spanM: 4, modulusPa: 200e9, inertiaM4: EI / 200e9, loadSI: magnitude });
        close(r.extrema.moment.absolute.value, m);
        close(Math.abs(m), ref.maxMomentNm);
        close(r.extrema.displacement.min.value, v);
        close(r.extrema.displacement.min.x, x);
        close(-v, ref.maxDeflectionM);
        close(r.residual.force, 0);
        close(r.residual.moment, 0);
    });

    it('checks the documented mixed case against independently integrated influence ordinates', () => {
        const r = core.solve(beam([point(1.6, -8000), udl(2.5, 4, -2000)]));
        close(r.reactions[0].force, 5362.5);
        close(r.reactions[1].force, 5637.5);
        close(r.extrema.moment.max.value, 8580);
        close(r.extrema.moment.max.x, 1.6);
        close(r.stress.tension.value, 25136718.75);
        close(r.stress.compression.value, 25136718.75);
        close(r.extrema.displacement.min.x, 1.934509940210539);
        close(r.extrema.displacement.min.value, -.00222011351500794);
        close(core.at(r, 1.6).displacement, -.002138241577148437);
        close(core.at(r, 0).slope, -.0017553462982177733);
        close(core.at(r, 4).slope, .0016751346588134764);
    });

    it('finds partial UDL and asymmetric point-load peaks inside their actual intervals', () => {
        const partial = core.solve(beam([udl(1, 3, -2000)]));
        close(partial.extrema.moment.max.value, 3000);
        close(partial.extrema.moment.max.x, 2);
        // Unit-load integral of M(x)*m(x) for displacement at center.
        close(core.at(partial, 2).displacement, -4750 / EI);
        const r = core.solve(beam([point(1, -4000)]));
        close(r.reactions[0].force, 3000);
        close(r.extrema.moment.max.value, 3000);
        close(r.extrema.displacement.min.x, 4 - Math.sqrt(5));
        close(core.at(r, 1).displacement, -3000 / EI);
    });

    it('superposes overlapping UDLs, signed forces and couples at both sides of every jump', () => {
        const loads = [udl(0, 3, -1600), udl(2, 4, 500, 'W2'), point(2, 2600), point(4, -400, 'P2'), moment(2, 1800)];
        const r = core.solve(beam(loads));
        const individuals = loads.map(load => core.solve(beam([load])));
        for (const x of [0, 1, 2, 2.23, 3, 4]) {
            for (const side of ['left', 'right']) {
                const s = core.at(r, x, side);
                for (const key of ['shear', 'moment', 'displacement', 'slope']) {
                    close(s[key], individuals.reduce((sum, single) => sum + core.at(single, x, side)[key], 0), 1e-9);
                }
            }
        }
        close(core.at(r, 2).shear - core.at(r, 2, 'left').shear, 2600);
        close(core.at(r, 2).moment - core.at(r, 2, 'left').moment, -1800);
        close(core.at(r, 2.5).shear - core.at(r, 2).shear, -550);
        close(r.residual.force, 0);
        close(r.residual.moment, 0);
    });

    it.each([0, 4])('a tip moment gives constant internal moment with a fixed end at %s', clamp => {
        const tip = 4 - clamp;
        const r = core.solve(beam([moment(tip, 2500)], [fixed(clamp)]));
        close(r.reactions[0].moment, -2500);
        close(core.at(r, 2).moment, clamp === 0 ? 2500 : -2500);
        close(core.at(r, tip).displacement, (clamp === 0 ? 1 : -1) * 2500 * 16 / (2 * EI));
        close(core.at(r, tip).slope, 10000 / EI);
        close(core.at(r, clamp).slope, 0);
        close(core.at(r, clamp).displacement, 0);
        close(core.at(r, 0, 'left').moment, 0);
        close(core.at(r, 4, 'right').moment, 0);
    });

    it('checks the combined cantilever example and reflected right clamp', () => {
        for (const reflect of [false, true]) {
            const clamp = reflect ? 2 : 0, tip = 2 - clamp;
            const m = { ...beam([point(tip, -3000), moment(tip, reflect ? 1200 : -1200)], [fixed(clamp)]), length: 2 };
            const r = core.solve(m);
            close(r.reactions[0].moment, reflect ? -7200 : 7200);
            close(r.reactions[0].force, 3000);
            close(r.extrema.moment.min.value, -7200);
            close(r.stress.absolute.value, 21093750);
            close(core.at(r, tip).displacement, -.001904296875);
        }
    });

    it('enforces both inward supports and permits uplift and displacement on the overhangs', () => {
        const r = core.solve(beam([point(4, -6000)], [roller(3), pin(1)]));
        close(r.reactions[0].force, 9000);
        close(r.reactions[1].force, -3000);
        close(core.at(r, 3).moment, -6000);
        close(core.at(r, 1).displacement, 0);
        close(core.at(r, 3).displacement, 0);
        // At A the slope is PL_overhang*span/(6EI); at B it is -PL_overhang*span/(3EI).
        close(core.at(r, 0).displacement, -2000 / EI);
        close(core.at(r, 4).displacement, -6000 / EI);
        close(core.at(r, 4, 'left').moment, 0);
        const two = core.solve(beam([point(0, -1000), point(4, -1000, 'P2')], [pin(1), roller(3)]));
        close(core.at(two, 2).moment, -1000);
        close(core.at(two, 2).displacement, 500 / EI);
        close(core.at(two, 0).displacement, -(1000 + 1000 / 3) / EI);
    });

    it('preserves zero and cancellation and combines support loads before evaluating a cut', () => {
        for (const loads of [[], [point(0, -500)], [point(2, 700), point(2, -700, 'P2')]]) {
            const r = core.solve(beam(loads));
            close(r.extrema.displacement.absolute.value, 0);
            close(r.extrema.moment.absolute.value, 0);
            close(r.extrema.shear.absolute.value, 0);
            expect(r.stress.yieldRatio).toBeNull();
        }
    });
});


describe('sections, material basis and admissible models', () => {
    it('uses signed, unequal T-section fiber distances in bending of either sign', () => {
        // Bottom web 20 × 80 and upper flange 100 × 20 mm, measured up from the base.
        const cy = (20 * 80 * 40 + 100 * 20 * 90) / 3600;
        const Ix = 20 * 80 ** 3 / 12 + 1600 * (cy - 40) ** 2 + 100 * 20 ** 3 / 12 + 2000 * (90 - cy) ** 2;
        const sect = { type: 't-section', dimensions: { height: .1, flangeWidth: .1, flangeThickness: .02, webThickness: .02 } };
        for (const sign of [-1, 1]) {
            const r = core.solve({ ...beam([moment(4, sign * 1200)], [fixed(0)]), section: sect });
            close(r.geometry.centroidY, cy / 1000);
            close(r.geometry.inertia, Ix * 1e-12);
            close(r.stress.tension.value, 1200e9 * (sign > 0 ? cy : 100 - cy) / Ix);
            close(r.stress.compression.value, 1200e9 * (sign > 0 ? 100 - cy : cy) / Ix);
            expect(r.stress.tension.fiber).toBe(sign > 0 ? 'bottom' : 'top');
            expect(r.stress.absolute.fiber).toBe('bottom');
            close(r.stress.yieldRatio, 250e6 / r.stress.absolute.value);
        }
        const ry = core.solve({ ...beam([moment(4, 1000)], [fixed(0)]), section: sect, axis: 'y' });
        close(ry.geometry.inertia, (80 * 20 ** 3 + 20 * 100 ** 3) / 12 * 1e-12);
        expect(ry.stress.tension.fiber).toBe('left');
        close(ry.stress.compression.value, ry.stress.tension.value);
    });
    it.each([
        ['solid-circular', { diameter: .08 }, Math.PI * .08 ** 4 / 64],
        ['hollow-circular', { outerDiameter: .1, innerDiameter: .08 }, Math.PI * (.1 ** 4 - .08 ** 4) / 64],
        ['hollow-rectangular', { outerWidth: .08, outerHeight: .16, wallThickness: .01 }, (.08 * .16 ** 3 - .06 * .14 ** 3) / 12],
        ['i-beam', { flangeWidth: .1, height: .2, flangeThickness: .01, webThickness: .006 }, (.1 * .2 ** 3 - .094 * .18 ** 3) / 12]
    ])('uses the centroidal stiffness of %s', (type, dimensions, I) => {
        const r = core.solve({ ...beam([point(2, -8000)]), section: { type, dimensions } });
        close(r.geometry.inertia, I, 1e-18);
        close(r.extrema.displacement.min.value, -8000 * 64 / (48 * 200e9 * I));
    });
    it('preserves the stress and displacement solutions without yield or density', () => {
        const m = beam([point(2, -8000)]);
        m.material = model.setProperty(model.preset(''), 'youngsModulus', 200e9);
        const before = core.solve(m);
        expect(before.stress.yieldRatio).toBeNull();
        expect(before.geometry.mass).toBeNull();
        const deeper = core.solve({ ...m, section: { type: 'rectangular', dimensions: { width: .08, height: .32 } } });
        close(deeper.stress.absolute.value, before.stress.absolute.value / 4);
        close(deeper.extrema.displacement.min.value, before.extrema.displacement.min.value / 8);
        const stiffer = core.solve({ ...m, material: model.setProperty(m.material, 'youngsModulus', 400e9) });
        close(stiffer.stress.absolute.value, before.stress.absolute.value);
        close(stiffer.extrema.displacement.min.value, before.extrema.displacement.min.value / 2);
    });
    it.each([
        [[], 'one pin'], [[pin(0)], 'one pin'], [[fixed(1)], 'beam end'], [[pin(0), roller(0)], 'Separate'],
        [[pin(0), roller(2e-6)], 'Separate'], [[pin(1), { ...pin(3), id: 'S2' }], 'one pin'],
        [[fixed(0), roller(4)], 'one pin'], [[pin(0), roller(2), fixed(4)], 'one end clamp']
    ])('rejects unsupported restraints %#', (supports, message) => {
        expect(() => core.solve(beam([], supports))).toThrow(message);
    });
    it.each([
        m => ({ ...m, length: 0 }), m => ({ ...m, length: Infinity }),
        m => ({ ...m, section: { type: 'hollow-circular', dimensions: { outerDiameter: .1, innerDiameter: .11 } } }),
        m => ({ ...m, axis: 'z' }), m => ({ ...m, material: model.preset('') }),
        m => ({ ...m, material: { ...m.material, density: NaN } }),
        m => ({ ...m, loads: [point(NaN, 0)] }), m => ({ ...m, loads: [moment(2, Infinity)] }),
        m => ({ ...m, loads: [udl(-.1, 2, 5)] }), m => ({ ...m, loads: [udl(2, 2, -5)] }),
        m => ({ ...m, length: 3.99 }), m => ({ ...m, loads: [point(1, 5, 'S1')] }),
        m => ({ ...m, loads: Array.from({ length: 21 }, (_, i) => point(i / 21, -100, 'P' + i)) })
    ])('rejects nonphysical or malformed physical input %#', change => {
        expect(() => core.solve(change(beam([])))).toThrow();
    });
    it('checks 20 simultaneous objects and a bounded discontinuity-preserving report profile', () => {
        const loads = Array.from({ length: 20 }, (_, i) => udl(.03 * i, 4 - .02 * i, i % 2 ? -731 : 861, 'W' + i));
        const m = beam(loads);
        const r = core.solve(m);
        close(r.residual.force, 0, 1e-9);
        close(r.residual.moment, 0, 1e-8);
        expect(core.profile(r).length).toBeLessThanOrEqual(250);
        for (const e of Object.values(r.extrema)) expect(core.profile(r).some(s => s.x === e.absolute.x)).toBe(true);
        expect(JSON.stringify(core.solve(m))).toBe(JSON.stringify(r));
    });
    it('locates peaks for both end couples and a signed loading pair', () => {
        const r = core.solve(beam([{ ...moment(0, 1000), id: 'M1' }, { ...moment(4, -1000), id: 'M2' }]));
        close(r.reactions[0].force, 0);
        close(core.at(r, 0).moment, -1000);
        close(core.at(r, 4, 'left').moment, -1000);
        close(core.at(r, 2).displacement, 2000 / EI);
        const pair = core.solve(beam([point(1, 1000), point(3, -1000, 'P2')]));
        close(pair.extrema.moment.max.value, 500);
        close(pair.extrema.moment.min.value, -500);
        close(pair.extrema.moment.min.x, 1);
        close(pair.extrema.moment.max.x, 3);
    });
});

it('checks both loaded overhangs with an independent unit-load work integral', () => {
    // Integral of physical M times virtual unit-force (or unit-couple) moment,
    // divided by EI. Quadrature is split at every real and virtual load station.
    const m = { ...beam([point(0, -2000), point(2.65, 3400, 'P2'), udl(.4, 2.25, -830), udl(1.6, 4.8, 1200, 'W2'),
        moment(3.2, -2600), { ...moment(5, 1700), id: 'M2' }], [pin(1), roller(3.8)]), length: 5 };
    const r = core.solve(m);
    close(r.reactions[0].force, 1530.84375);
    close(r.reactions[1].force, -5235.34375);
    for (const [x, v, theta] of [[0, -.0008715095967224665, .0009333654316834039], [1, 0, .0007447887715271539],
        [2.25, .0005520391421232904, .00007506255473409375], [3.2, .00030590545412472294, -.0005534505930968694],
        [3.8, 0, -.00042585572157587327], [5, -.00025211573307854787, -.00001569947157587305]]) {
        close(core.at(r, x).displacement, v);
        close(core.at(r, x).slope, theta);
    }
    close(r.extrema.displacement.max.x, 2.3574061288104686);
    close(r.extrema.displacement.max.value, .0005560921666977175);
});
