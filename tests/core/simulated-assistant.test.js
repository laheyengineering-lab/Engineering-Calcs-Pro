import { expect, it, vi } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

const { window } = loadCore(['calculator-data', 'engineering-units', 'fluid-thermal-calculations',
    'expansion-models', 'connected-projects', 'simulated-assistant', 'report-builder'].map(id => 'js/' + id + '.js'));
window.structuredClone = structuredClone; // jsdom omits the browser built-in.
const api = window.SimulatedAssistant;
const projects = window.ConnectedProjects;
const output = (result, id) => result.outputs.find(item => item.id === id).value;

it('uses the full circular area, mean velocity and user-supplied pressure rise', () => {
    const result = api.run(api.example());
    // Hand reference: area = π × (0.05 m)². 100 kPa × 1,000 Pa/kPa.
    expect(output(result, 'area')).toBeCloseTo(0.007853981633974483, 14);
    expect(output(result, 'flow')).toBeCloseTo(0.007853981633974483, 14);
    expect(output(result, 'reynolds')).toBeCloseTo(100000, 8);
    expect(output(result, 'head')).toBeCloseTo(10.197162129779, 10);
    expect(output(result, 'hydraulicPower')).toBeCloseTo(785.3981633974483, 10);
    expect(output(result, 'shaftPower')).toBeCloseTo(981.7477042468104, 10);
    expect(result.transfers.map(t => [t.field, t.value, t.unit])).toEqual([
        ['pipe.flow', output(result, 'flow'), 'm³/s'], ['pump.pressure', 100000, 'Pa']
    ]);
});

it('round trips original units and converts independently of the selected display units', () => {
    const plan = api.example();
    Object.assign(plan.steps[0].inputs, {
        diameter: { value: 4, unit: 'in' }, velocity: { value: 3, unit: 'ft/s' },
        dynamicViscosity: { value: 0.001, unit: 'Pa·s' }
    });
    plan.steps[1].inputs.pressure = { value: 1, unit: 'bar' };
    const copy = api.parse(JSON.stringify(plan));
    expect(copy).toEqual(plan);
    const result = api.run(copy);
    const q = Math.PI * (4 * 0.0254 / 2) ** 2 * (3 * 0.3048);
    expect(output(result, 'flow')).toBeCloseTo(q, 14);
    expect(output(result, 'hydraulicPower')).toBeCloseTo(q * 100000, 10);
    expect(result.inputs.map(item => item.unit)).toEqual(['in', 'ft/s', 'kg/m³', 'Pa·s', 'bar', '%']);
});

it.each([
    ['extra step', p => p.steps.push(p.steps[1])],
    ['missing step', p => p.steps.pop()],
    ['duplicate ID', p => p.steps[1].id = 'pipe'],
    ['wrong order', p => p.steps.reverse()],
    ['unknown tool', p => p.steps[1].tool = 'toString'],
    ['unknown tool version', p => p.steps[1].version = '2'],
    ['unsupported plan version', p => p.version = 2],
    ['no run confirmation', p => p.requires.run = false],
    ['no adoption confirmation', p => delete p.requires.adopt],
    ['preauthorization', p => p.confirmed = true],
    ['code field', p => p.steps[0].code = 'throw Error()'],
    ['absent input', p => delete p.steps[1].inputs.pressure],
    ['cycle', p => p.steps[0].inputs.velocity = { step: 'pump', output: 'head' }],
    ['self-reference', p => p.steps[1].inputs.flow.step = 'pump'],
    ['missing step reference', p => p.steps[1].inputs.flow.step = 'gone'],
    ['missing output', p => p.steps[1].inputs.flow.output = 'unknown'],
    ['undeclared property', p => p.steps[1].inputs.flow.output = 'constructor'],
    ['literal bypass', p => p.steps[1].inputs.flow = { value: 1, unit: 'm³/s' }],
    ['incompatible quantity', p => p.steps[1].inputs.flow.output = 'area'],
    ['dimensionless Reynolds as efficiency', p => p.steps[1].inputs.efficiency = { step: 'pipe', output: 'reynolds' }],
    ['pipe loss as rise', p => p.settings.pressure = 'frictionPressure'],
    ['absolute pressure', p => p.settings.pressure = 'absolute'],
    ['shaft as hydraulic', p => p.settings.power = 'shaft'],
    ['gas', p => p.settings.medium = 'gas'],
    ['wrong unit', p => p.steps[1].inputs.pressure.unit = 'kW'],
    ['numeric string', p => p.steps[1].inputs.pressure.value = '4'],
    ['non-finite', p => p.steps[1].inputs.pressure.value = Infinity],
    ['unit overflow', p => p.steps[1].inputs.pressure.value = 1e308],
    ['zero pressure', p => p.steps[1].inputs.pressure.value = 0],
    ['negative velocity', p => p.steps[0].inputs.velocity.value = -1],
    ['zero density', p => p.steps[0].inputs.density.value = 0],
    ['zero viscosity', p => p.steps[0].inputs.dynamicViscosity.value = 0],
    ['zero diameter', p => p.steps[0].inputs.diameter.value = 0],
    ['zero efficiency', p => p.steps[1].inputs.efficiency.value = 0],
    ['efficiency above 100%', p => p.steps[1].inputs.efficiency.value = 101]
])('rejects %s before either engine runs', (_, change) => {
    const plan = api.example();
    change(plan);
    const spies = api.route.map(adapter => vi.spyOn(adapter.model, 'engine'));
    try {
        expect(() => api.run(plan)).toThrow();
        expect(() => api.parse(JSON.stringify(plan))).toThrow();
        for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    } finally {
        vi.restoreAllMocks();
    }
});

it('bounds imports, propagates solver failures and checks each declared output', () => {
    expect(() => api.parse(' '.repeat(api.limit) + JSON.stringify(api.example()))).toThrow(/limit/);
    expect(() => api.parse('{')).toThrow();
    const plan = api.example();
    const pump = vi.spyOn(api.route[1].model, 'engine');
    try {
        plan.steps[0].inputs.diameter.value = 1e200;
        expect(() => api.run(plan)).toThrow(/Pump step blocked/);
        vi.spyOn(api.route[0].model, 'engine').mockReturnValueOnce({ area: 1, flow: NaN });
        expect(() => api.run(api.example())).toThrow(/Volumetric flow.*blocked/);
        expect(pump).not.toHaveBeenCalled();
        pump.mockReturnValueOnce({ pressure: 1, head: 1, hydraulicPower: 2 });
        expect(() => api.run(api.example())).toThrow(/shaft power/);
    } finally {
        vi.restoreAllMocks();
    }
});

it('replays adopted revisions, rejects tampering and freezes a schema-1 report', () => {
    const project = projects.create();
    const plan = api.example();
    projects.adopt(project, api.run(plan));
    const entry = project.assistant.accepted[0];
    let raw;
    const report = window.FormulaFoundryReport;
    const store = report.createProjectStore({ getItem: () => raw, setItem: (_, value) => { raw = value; } });
    expect(store.addEntry(api.snapshot(project, entry)).persisted).toBe(true);
    plan.steps[0].inputs.velocity.value = 2;
    projects.adopt(project, api.run(plan));
    expect(projects.library(JSON.stringify([project]))).toEqual([project]);
    expect(project.assistant.accepted[1].sourceRevision).toBe(2);
    expect(entry.plan.steps[0].inputs.velocity.value).toBe(1);
    for (const change of [
        e => e.outputs[0].value++, e => e.transfers[1].unit = 'bar', e => e.sourceRevision++,
        e => e.plan.steps[1].inputs.pressure.value++, e => e.destinationId = project.fluid.destinationId
    ]) {
        const copy = structuredClone(project);
        change(copy.assistant.accepted[0]);
        expect(() => projects.validate(copy)).toThrow();
    }
    expect(report.parseProjectJSON(raw).ok).toBe(true);
    const capture = JSON.parse(raw);
    expect(capture.schemaVersion).toBe(1);
    expect(capture.entries[0].method).toContain(entry.sourceId + ' r1');
    expect(capture.entries[0].outputs).toContainEqual({ label: 'Hydraulic output power', value: output(entry, 'hydraulicPower'), unit: 'W' });
});
