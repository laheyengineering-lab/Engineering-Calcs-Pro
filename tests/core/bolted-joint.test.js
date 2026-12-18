import { afterAll, describe, expect, it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

const scripts = ['engineering-units', 'bolt-torque-calculation', 'bolted-joint-core', 'bolted-joint-units',
    'bolted-joint-project'].map(name => 'js/' + name + '.js');
const { window } = loadCore(scripts);
const { BoltedJoint: joint, BoltedJointUnits: units, BoltedJointProject: projects } = window;
afterAll(() => window.close());

describe('axial spring model', () => {
    it('matches the independently calculated reference joint and the published example', () => {
        // A 1:4 stiffness ratio assigns 1/5 of 5000 N to the bolt.
        // The other 4000 N relieves clamp load. Stress is 5500/29 N/mm².
        const answer = joint.solve(joint.example());
        expect(answer).toMatchObject({ state: 'closed', share: 0.2, addedBolt: 1000, bolt: 11000,
            compression: 6000, separation: 12500, proofLoad: 34800, torque: 20, withinProof: true });
        expect(answer.stress).toBeCloseTo(189.6551724137931, 10);
        expect(answer.bolt - answer.compression).toBe(5000);
    });

    it.each([
        [0, 'closed', 10000, 10000],
        [12499, 'closed', 12499.8, 0.8],
        [12500, 'incipient', 12500, 0],
        [12501, 'outside', null, null]
    ])('uses the correct contact state at %i N', (service, state, bolt, compression) => {
        const result = joint.solve({ ...joint.example(), service });
        expect(result.state).toBe(state);
        if (bolt === null) {
            expect(result).toMatchObject({ addedBolt: null, bolt: null, compression: null, stress: null,
                withinProof: null, proofLoad: 34800, torque: 20, separation: 12500 });
        } else {
            expect(result.bolt).toBeCloseTo(bolt, 9);
            expect(result.compression).toBeCloseTo(compression, 9);
            expect(result.bolt - result.compression).toBeCloseTo(service, 9);
        }
    });

    it('recognizes zero preload and a user limit exceeded before separation', () => {
        const unloaded = { ...joint.example(), preload: 0, service: 0 };
        expect(joint.solve(unloaded)).toMatchObject({ state: 'incipient', separation: 0, bolt: 0, torque: 0 });
        expect(joint.solve({ ...unloaded, service: 1 }).state).toBe('outside');
        expect(joint.solve({ ...joint.example(), proofStress: 100 }).withinProof).toBe(false);
        expect(joint.solve({ ...joint.example(), diameter: null, nutFactor: null }).torque).toBeNull();
    });

    it.each([
        ['area', 0], ['area', undefined], ['kb', -1], ['km', 0], ['km', Infinity], ['kb', NaN],
        ['preload', -1], ['service', -1], ['proofStress', 0], ['nutFactor', null], ['diameter', null],
        ['nutFactor', 0], ['diameter', -1], ['kb', Number.MIN_VALUE]
    ])('returns a field-level error for %s = %s', (key, value) => {
        let error;
        try { joint.solve({ ...joint.example(), [key]: value }); } catch (caught) { error = caught; }
        expect(error?.fields[key]).toBeTypeOf('string');
    });

    it('does not lose a representable separation load for a very soft member spring', () => {
        const result = joint.solve({ ...joint.example(), kb: 1e20, km: 1, preload: 1 });
        expect(result.share).toBe(1);
        expect(result.separation).toBeCloseTo(1e20, 1);
    });

    it('inserts the separation point and keeps beyond-domain samples blank without changing the configuration', () => {
        const model = joint.example();
        const rows = joint.sweep(model, 0, 20000, 5);
        expect(rows.map(row => row.service)).toEqual([0, 5000, 10000, 12500, 15000, 20000]);
        expect(rows[3]).toMatchObject({ state: 'incipient', bolt: 12500, compression: 0 });
        expect(rows.slice(4).every(row => row.bolt === null && row.compression === null && row.stress === null)).toBe(true);
        expect(model.service).toBe(5000);
        expect(() => joint.sweep(model, 20, 10, 5)).toThrow('start < end');
        expect(() => joint.sweep(model, 0, 10, 42)).toThrow('2–41');
    });

    it('uses equivalent metric and US input values and preserves the contact boundary through conversions', () => {
        const metric = joint.example();
        metric.area = units.toModel(0.58, 'area', 'kilonewtons');
        metric.kb = units.toModel(100, 'stiffness', 'kilonewtons');
        metric.km = units.toModel(400, 'stiffness', 'kilonewtons');
        metric.preload = units.toModel(10, 'force', 'kilonewtons');
        metric.service = units.toModel(5, 'force', 'kilonewtons');
        expect(joint.solve(metric).stress).toBeCloseTo(189.6551724137931, 10);
        // 1 lbf = 4.4482216152605 N, 1 in = 25.4 mm, 1 in² = 645.16 mm².
        const us = {
            kb: units.toModel(100000 * 25.4 / 4.4482216152605, 'stiffness', 'customary'),
            km: units.toModel(400000 * 25.4 / 4.4482216152605, 'stiffness', 'customary'),
            area: units.toModel(58 / 645.16, 'area', 'customary'),
            diameter: units.toModel(10 / 25.4, 'length', 'customary'),
            preload: units.toModel(10000 / 4.4482216152605, 'force', 'customary'),
            service: units.toModel(12500 / 4.4482216152605, 'force', 'customary'),
            proofStress: units.toModel(600 / 6.894757, 'stress', 'customary'), nutFactor: 0.2
        };
        expect(joint.solve(us).state).toBe('incipient');
        expect(joint.solve(us).bolt).toBeCloseTo(12500, 9);
        expect(joint.solve(us).proofLoad).toBeCloseTo(34800, 9);
        expect(joint.solve(us).torque).toBeCloseTo(20, 10);
    });
});

describe('workflow project exchange', () => {
    it('keeps independent models and reconstitutes solved and unsolved configurations without storing results', () => {
        const project = projects.fresh();
        const baseline = projects.active(project);
        projects.duplicate(project);
        const alternative = projects.active(project);
        expect(alternative.model).not.toBe(baseline.model);
        alternative.model = { ...alternative.model, service: 12501 };
        alternative.name = 'Beyond separation';
        const serialized = projects.serialize(project);
        expect(serialized).not.toContain('"result"');
        const reloaded = projects.parse(serialized);
        expect(projects.serialize(reloaded)).toBe(serialized);
        expect(reloaded.baselineId).toBe(baseline.id);
        expect(reloaded.configurations[0].result.bolt).toBe(11000);
        expect(projects.active(reloaded)).toMatchObject({ name: 'Beyond separation', result: null, model: { service: 12501 } });
    });

    it.each([
        file => file.schemaVersion = 2,
        file => file.project.activeId = 'unknown',
        file => file.project.configurations.push(file.project.configurations[0]),
        file => file.project.configurations[0].model.area = 0,
        file => file.project.configurations[0].model.nutFactor = null,
        file => file.project.configurations[0].result = { stress: 123 }
    ])('rejects malformed or physically invalid projects', mutate => {
        const file = JSON.parse(projects.serialize(projects.fresh()));
        mutate(file);
        expect(() => projects.parse(JSON.stringify(file))).toThrow();
    });
});
