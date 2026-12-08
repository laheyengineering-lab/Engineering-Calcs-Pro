import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

// No DOM, timers or storage. Fixed reference values below were evaluated in
// mm, MPa and litres in a separate 45-digit decimal worksheet.
const ctx = createContext({});
ctx.window = ctx;
for (const name of ['engineering-units', 'cylinder-geometry', 'fluid-thermal-calculations',
    'column-buckling-calculation', 'cylinder-force', 'fluid-power-model']) {
    runInContext(readFileSync('js/' + name + '.js', 'utf8'), ctx);
}
const M = ctx.FluidPowerModel;
const near = (actual, expected) => {
    expect(Number.isFinite(actual)).toBe(true);
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1e-15 + 2e-10 * Math.abs(expected));
};
function sizingCase() {
    const m = M.example('hydraulic');
    Object.assign(m.hydraulic, { extensionWorking: 5e6, extensionOpposing: 1e6, retractionOpposing: .5e6 });
    Object.assign(m, { extensionLoad: 14500, retractionLoad: 10000, friction: 500 });
    return m;
}

describe('50/20 × 150 mm hydraulic indexing slide', () => {
    it('reproduces the sectional geometry and both port duties', () => {
        const { geometry: g, extension: e, retraction: r, hydraulic: h, cycle: c } = M.solve(M.example());
        near(g.pistonArea * 1e6, 1963.495408494);
        near(g.rodArea * 1e6, 314.159265359);
        near(g.annularArea * 1e6, 1649.336143135);
        near(g.areaRatio, 25/21);
        near(g.capVolume * 1000, .294524311274);
        near(g.rodVolume * 1000, .247400421470);
        near(g.totalVolume, g.capVolume + g.rodVolume);
        near(e.theoretical, 11286.1716080);
        near(r.theoretical, 9306.96823626);
        near(e.inletFlow * 60000, 35.3429173529);
        near(e.outletFlow * 60000, 29.6880505764);
        near(r.inletFlow * 60000, 37.1100632205);
        near(r.outletFlow * 60000, 44.1786466911);
        near(h.peakSupply, r.inletFlow);
        near(h.peakReturn, r.outletFlow);
        near(h.averageFlow * c.time, g.totalVolume);
        near(e.inletFlow * e.time, r.outletFlow * r.time);
        near(e.outletFlow * e.time, r.inletFlow * r.time);
        near(c.time, 1.5); near(c.perMinute, 40); near(c.perHour, 2400); near(c.duty, .6);
    });
    it('integrates motion shaft work and preserves it when dwell time increases', () => {
        const m = M.example();
        const h = M.solve(m).hydraulic;
        near(h.extension.rise, 6500000);
        near(h.extension.shaftPower, 4786.020058203);
        near(h.retraction.shaftPower, 5025.321061113);
        near(h.peakShaft, h.retraction.shaftPower);
        near(h.energy, 4403.138453547);
        near(h.averagePower, 2935.425635698);
        expect(h.extension.electricalPower).toBeNull();
        m.motion.extendedDwell += 1.5;
        m.duration = 3600;
        const long = M.solve(m).hydraulic;
        near(long.energy, h.energy); near(long.averagePower, h.averagePower/2);
        near(long.periodEnergy, 3600 * long.averagePower);
    });
    it('honors pump inlet gauge basis and supplied efficiencies', () => {
        const m = M.example();
        m.hydraulic.inlet = 250000;
        m.hydraulic.motorEfficiency = .9;
        const r = M.solve(m), h = r.hydraulic.extension;
        near(h.rise, 6250000);
        near(h.hydraulicPower, 6250000 * r.extension.inletFlow);
        near(h.electricalPower, h.hydraulicPower / (.8 * .9));
        near(r.extension.cylinderPower, 6000000 * r.extension.inletFlow - 300000 * r.extension.outletFlow);
        near(r.extension.mechanicalPower, r.extension.cylinderPower);
    });
    it('resolves independent directional pressures, required pressure and one friction allowance', () => {
        const { extension: e, retraction: r } = M.solve(sizingCase());
        near(e.usable, 7668.1408993335); near(r.usable, 8414.2691545610);
        near(e.margin, e.usable - 14500); near(r.margin, r.usable - 10000);
        near(e.requiredPressure, 8479437.268410976); near(r.requiredPressure, 6961435.818913909);
        near(r.ratio, r.usable / 10000); near(e.theoretical - e.usable, 500);
    });
    it('exposes adverse net force and zero demand without a spurious availability ratio', () => {
        const m = M.example();
        m.hydraulic.extensionWorking = .2e6;
        m.hydraulic.extensionOpposing = 1e6;
        const r = M.solve(m);
        expect(r.extension.margin).toBeLessThan(0);
        expect(r.extension.ratio).toBeNull();
        expect(r.requirements.some(q => q.quantity === 'force' && q.status === 'not met')).toBe(true);
    });
    it('agrees with the standalone force relation at zero opposing pressure', () => {
        const m = M.example();
        m.hydraulic.extensionOpposing = m.hydraulic.retractionOpposing = 0;
        const ref = ctx.computeCylinderForce({ bore: m.bore, rod: m.rod, pressure: 6e6 });
        const r = M.solve(m);
        near(r.extension.theoretical, ref.extensionForce); near(r.retraction.theoretical, ref.retractionForce);
    });
    it('retains valid solutions with simultaneous pressure, inlet and return shortfalls', () => {
        const m = M.example();
        Object.assign(m.hydraulic, { pressureLimit: 6e6, supplyLimit: .0005, returnLimit: .0006 });
        const failed = M.solve(m).requirements.filter(q => q.status === 'not met');
        expect(failed).toHaveLength(3);
        for (const q of failed) near(q.margin, q.limit - q.actual);
    });
});

describe('inverse bore from force inequalities', () => {
    it.each([['fixed-rod', .06837139966942947], ['ratio', .06775697730717238]])(
        'checks the %s minimum using an independent forward solve', (constraint, minimum) => {
            const m = sizingCase();
            m.sizing.constraint = constraint; m.sizing.candidates = [.09, .06, .075];
            const inv = M.solve(m).sizing;
            near(inv.minimum, minimum); near(inv.candidate, .075);
            m.bore = inv.minimum;
            if (constraint === 'ratio') m.rod = .4 * m.bore;
            const r = M.solve(m);
            expect(Math.abs(r.extension.margin)).toBeLessThan(1e-8);
            expect(r.retraction.margin).toBeGreaterThan(0);
        }
    );
    it('identifies retraction as governing with a fixed rod', () => {
        const m = sizingCase(); m.extensionLoad = 0;
        near(M.solve(m).sizing.minimum, .05354524886778082);
    });
    it('rejects impossible force balances without losing the selected cylinder assessment', () => {
        const m = sizingCase();
        m.hydraulic.retractionWorking = .5e6;
        m.hydraulic.retractionOpposing = .6e6;
        const r = M.solve(m);
        expect(r.retraction.margin).toBeLessThan(0);
        expect(r.sizing.minimum).toBeNull(); expect(r.sizing.candidate).toBeNull(); expect(r.sizing.reason).toBeTruthy();
    });
});

describe('authoritative constant-speed cycle and timeline', () => {
    it('uses speed basis with zero dwells and signed retraction', () => {
        const m = M.example();
        Object.assign(m.motion, { basis: 'speed', extensionSpeed: .2, retractionSpeed: .2, extendedDwell: 0, retractedDwell: 0 });
        const r = M.solve(m);
        near(r.cycle.time, 1.5); near(r.cycle.duty, 1);
        near(M.sample(r, .8).velocity, -.2);
        near(M.sample(r, 1.5).position, 0);
        near(M.sample(r, 1.5).velocity, 0);
    });
    it('resolves the four stages and their boundary kinematics', () => {
        const r = M.solve(M.example());
        expect(r.cycle.stages.map(s => s.id)).toEqual(['extension', 'extended-dwell', 'retraction', 'retracted-dwell']);
        for (const [t, x, v] of [[.25,.075,.3], [.5,.15,0], [.7,.15,0], [.8,.15,-.375], [1,.075,-.375], [1.4,0,0]]) {
            const s = M.sample(r, t); near(s.position, x); near(s.velocity, v);
        }
    });
    it.each([.0001,.0002])('uses both entered inlet flows under flow control', ret => {
        const m = M.example();
        Object.assign(m.motion, { basis: 'flow', extensionFlow: .0001, retractionFlow: ret });
        const r = M.solve(m);
        near(r.extension.time, .000294524311274043/.0001);
        near(r.retraction.time, .000247400421470196/ret);
    });
});

describe('pneumatic reference volume and absolute state', () => {
    it('reproduces the transfer slide benchmark', () => {
        const m = M.example('pneumatic'), r = M.solve(m), p = r.pneumatic;
        near(r.extension.theoretical, 1095.63043793944);
        near(r.retraction.theoretical, 891.426915456104);
        near(p.extension.absolute, 701325);
        near(p.airPerCycle * 1000, 3.750953498069);
        near(p.extension.flow * 60000, 244.6274020480);
        near(p.retraction.flow * 60000, 256.8587721504);
        near(p.averageFlow * 60000, 150.0381399228);
        expect(r.hydraulic).toBeNull();
        const ref = ctx.computePneumaticConsumption({ bore: .05, rod: .02, stroke: .15, gaugePressure: 6e5,
            referencePressure: 101325, referenceTemperature: 293.15, operatingTemperature: 293.15, frequency: 1/1.5 });
        near(p.airPerCycle, ref.freeAir);
    });
    it('separates local atmosphere, reference pressure, two temperatures and supply pressures', () => {
        const m = M.example('pneumatic');
        Object.assign(m.pneumatic, { atmosphere: 90000, reference: 110000, referenceTemperature: 300, temperature: 320,
            retractionWorking: 400000, supplyLimit: .00001 });
        m.duration = 3600;
        const r = M.solve(m), p = r.pneumatic;
        near(p.extension.absolute, 690000); near(p.retraction.absolute, 490000);
        near(p.extension.air, .001732003762322); near(p.retraction.air, .001033177896481);
        near(p.periodAir, p.averageFlow * 3600);
        expect(r.requirements.some(q => q.status === 'not met' && q.quantity === 'flow')).toBe(true);
        m.pneumatic.retractionOpposing = 200000;
        const high = M.solve(m);
        near(high.pneumatic.airPerCycle, p.airPerCycle);
        expect(high.retraction.theoretical).toBeLessThan(r.retraction.theoretical);
        near(high.retraction.speed, r.retraction.speed);
    });
});

describe('explicit rod column and signed structural load', () => {
    function column() {
        const m = M.example();
        Object.assign(m.structure, M.material('carbon-steel'), { enabled: true, length: 1, end: 'pinned-pinned', load: 3000 });
        return m;
    }
    it('reproduces the 1 m, 3 kN steel column benchmark', () => {
        const s = M.solve(column()).structure;
        expect(s.available).toBe(true);
        near(s.area * 1e6, 314.159265359);
        near(s.inertia * 1e12, 7853.981633974);
        near(s.radius, .005); near(s.slenderness, 200); near(s.effectiveLength, 1);
        near(s.stress, 9549296.585514); near(s.criticalStress, 49348022.00545);
        near(s.criticalLoad, 15503.13834015); near(s.eulerRatio, 5.16771278005); near(s.yieldRatio, 26.1799387799);
        expect(s.elastic).toBe(true);
    });
    it('checks the effect of a changed end restraint and loss of elastic applicability', () => {
        const m = column(); m.structure.end = 'fixed-free';
        near(M.solve(m).structure.criticalLoad, 15503.13834015 / 4);
        m.structure.length = .1;
        expect(M.solve(m).structure.elastic).toBe(false);
    });
    it('leaves the rod check unavailable until unsupported length is entered', () => {
        const m = column(); m.structure.length = null;
        const r = M.solve(m);
        expect(r.structure.available).toBe(false); near(r.cycle.time, 1.5);
    });
    it('preserves the Euler load with missing yield strength and handles zero and tensile demand', () => {
        const m = column(); Object.assign(m.structure, { material: '', yieldStrength: null, load: 0 });
        const s = M.solve(m).structure;
        near(s.criticalLoad, 15503.13834015);
        expect(s.yieldRatio).toBeNull(); expect(s.eulerRatio).toBeNull();
        m.structure.load = -3000;
        expect(M.solve(m).structure.eulerRatio).toBeNull();
    });
});

describe('invalid physical inputs', () => {
    it.each([
        m => m.bore = 0, m => m.rod = 0, m => m.rod = m.bore, m => m.rod = m.bore * 2, m => m.stroke = -1,
        m => m.motion.extensionTime = 0, m => m.motion.retractionTime = -1, m => m.motion.extendedDwell = -1,
        m => m.hydraulic.efficiency = 1.01, m => m.hydraulic.efficiency = 0, m => m.sizing.ratio = 1,
        m => m.bore = NaN, m => m.rod = Infinity
    ])('rejects invalid geometry, time, efficiency and ratio %#', change => {
        const m = M.example(); change(m); expect(() => M.solve(m)).toThrow();
    });
    it.each([m => m.pneumatic.reference = 0, m => m.pneumatic.atmosphere = 0, m => m.pneumatic.temperature = 0,
        m => m.pneumatic.referenceTemperature = -273, m => m.motion.basis = 'flow'
    ])('rejects unusable gas references and unsupported flow-driven motion %#', change => {
        const m = M.example('pneumatic'); change(m); expect(() => M.solve(m)).toThrow();
    });
});

describe('limiting pressure and geometry cases', () => {
    it('retains the feasible upper bound imposed by adverse extension differential', () => {
        const m = M.example();
        Object.assign(m, { extensionLoad: 100, retractionLoad: 200 });
        Object.assign(m.hydraulic, { extensionWorking: 1e6, extensionOpposing: 2e6, retractionWorking: 4e6, retractionOpposing: 0 });
        m.sizing.candidates = [.03, .021, .024];
        const s = M.size(m);
        near(s.minimum, Math.sqrt(.02**2 + 4*200/(4e6*Math.PI)));
        expect(s.candidate).toBe(.024);
        for (const [bore, passes] of [[.021, false], [.024, true], [.03, false]]) {
            const { requirements } = M.solve({ ...m, bore });
            expect(requirements.every(r => r.status === 'met')).toBe(passes);
        }
    });
    it('separates the strict geometric boundary from an attained minimum', () => {
        const m = M.example();
        m.hydraulic.retractionOpposing = 0;
        const s = M.size(m);
        expect(s.minimum).toBeNull(); expect(s.verified).toBe(false);
        expect(s.candidate).toBe(.032);
        m.hydraulic.extensionWorking = m.hydraulic.extensionOpposing;
        m.extensionLoad = 200;
        expect(M.size(m).candidate).toBeNull(); // Equal pressures supply only pressure × rod area.
    });
    it('feeds the limiting ratio-constrained bore back through strict requirement statuses', () => {
        const m = sizingCase(); m.sizing.constraint = 'ratio';
        m.bore = M.size(m).minimum;
        m.rod = m.bore * m.sizing.ratio;
        expect(M.solve(m).requirements.every(req => req.status === 'met')).toBe(true);
    });
    it('separates signed power and resisting friction in an adverse pressure state', () => {
        const m = M.example();
        m.hydraulic.retractionWorking = 0;
        m.friction = 75;
        const s = M.solve(m).retraction;
        near(s.theoretical, -589.048622548);
        near(s.cylinderPower - s.mechanicalPower, 75*.375);
        expect(s.usable).toBeLessThan(s.theoretical);
        expect(s.ratio).toBeNull();
    });
    it('uses travel and dwell constraints at positive and zero minimum production targets', () => {
        const m = M.example();
        Object.assign(m.targets, { frequency: 0, extensionTime: .4, retractionTime: .5 });
        const rows = M.solve(m).requirements;
        expect(rows.find(r => r.id === 'frequency').status).toBe('met');
        near(rows.find(r => r.id === 'extension-time').margin, -.1);
        near(rows.find(r => r.id === 'retraction-time').margin, .1);
        m.targets.frequency = 1;
        expect(M.solve(m).requirements.find(r => r.id === 'frequency').status).toBe('not met');
    });
});

it('checks signed suction gauge pressure against its explicit atmospheric reference', () => {
    const m = M.example();
    m.hydraulic.atmosphere = 95000;
    m.hydraulic.inlet = -18000;
    near(M.solve(m).hydraulic.extension.rise, 6518000);
    m.hydraulic.inlet = -95000;
    expect(() => M.solve(m)).toThrow(/absolute pump inlet/i);
});
it('checks air pressure and average reference delivery as separate supply constraints', () => {
    const m = M.example('pneumatic');
    Object.assign(m.pneumatic, {retractionWorking: 7e5, pressureLimit: 6.5e5, supplyLimit:.003});
    const req = M.solve(m).requirements;
    expect(req.find(r => r.id === 'air-pressure')).toMatchObject({status:'not met', margin:-50000});
    expect(req.find(r => r.id === 'air').status).toBe('met');
});
it('meets the exact 40-cycle/min requirement of the four-stage benchmark', () => {
    const m = M.example();
    m.targets.frequency = 40/60;
    expect(M.solve(m).requirements.find(r => r.id === 'frequency')).toMatchObject({status:'met',margin:0});
});
