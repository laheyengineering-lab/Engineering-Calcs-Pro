// Only these two versioned adapters, in this order, can participate in a plan.
// The JSON supplies data. Modes, equations, units and executable code stay local.
window.SimulatedAssistant = (() => {
    "use strict";
    const limit = 16384;
    const pipe = expansionModels["pipe-flow"];
    const pump = expansionModels["pump-hydraulic-power"];
    const route = [
        {
            id: "pipe", tool: "pipe-flow", version: "1", model: pipe,
            modes: { flowMode: "Average velocity", viscosityMode: "Dynamic" },
            literals: ["diameter", "velocity", "density", "dynamicViscosity"],
            references: {},
            outputs: {
                area: { label: "Flow area", unit: "m²" },
                flow: { label: "Volumetric flow", unit: "m³/s" },
                velocity: { label: "Average velocity", unit: "m/s" },
                reynolds: { label: "Reynolds number", unit: "dimensionless" },
                // Pass the operating density through for the same liquid.
                density: { label: "Fluid density", unit: "kg/m³" }
            }
        },
        {
            id: "pump", tool: "pump-hydraulic-power", version: "1", model: pump,
            modes: { riseMode: "Pressure rise" },
            literals: ["pressure", "efficiency"],
            references: { flow: "pipe.flow", density: "pipe.density" },
            outputs: {
                pressure: { label: "Required pressure rise", unit: "Pa" },
                head: { label: "Equivalent head rise", unit: "m" },
                hydraulicPower: { label: "Hydraulic output power", unit: "W" },
                shaftPower: { label: "Required shaft power", unit: "W" }
            }
        }
    ];
    const assumptions = [
        ...pipe.assumptions,
        "One incompressible liquid at the same steady duty in the pipe and pump. Use positive values and pump efficiency up to 100%.",
        "Supply the required pump pressure rise across equal elevations and mean velocities. No friction model is applied. Straight-pipe and fitting losses are excluded.",
        "Standard gravity 9.80665 m/s². Shaft input excludes motor and drive losses. No pump selection or curve matching."
    ];
    const equations = [...pipe.equations, pump.equations[0], "P_s=P_h/\\eta"];
    const check = (ok, message) => { if (!ok) throw new Error(message); };
    const positive = value => Number.isFinite(value) && value > 0;
    function shape(obj, keys) {
        check(obj && typeof obj === "object" && !Array.isArray(obj) &&
            Object.keys(obj).length === keys.length && keys.every(key => Object.hasOwn(obj, key)),
            "Missing or unexpected plan fields.");
    }

    function example() {
        return {
            type: "fluid-plan", version: 1, requires: { run: true, adopt: true },
            settings: { medium: "liquid", pressure: "pumpPressure", power: "hydraulic" },
            steps: [
                { id: "pipe", tool: "pipe-flow", version: "1", inputs: {
                    diameter: { value: 0.1, unit: "m" }, velocity: { value: 1, unit: "m/s" },
                    density: { value: 1000, unit: "kg/m³" }, dynamicViscosity: { value: 1, unit: "mPa·s" }
                } },
                { id: "pump", tool: "pump-hydraulic-power", version: "1", inputs: {
                    flow: { step: "pipe", output: "flow" }, density: { step: "pipe", output: "density" },
                    pressure: { value: 100, unit: "kPa" }, efficiency: { value: 80, unit: "%" }
                } }
            ]
        };
    }

    function fieldFor(adapter, key) {
        const field = adapter.model.inputs.find(input => input.id === key);
        return { label: field.label, group: field.group,
            units: field.group ? adapter.model.groups[field.group].options : [field.unit] };
    }

    // Preflight the entire graph before either solver runs, including downstream literals.
    function validate(plan) {
        shape(plan, ["type", "version", "requires", "settings", "steps"]);
        check(plan.type === "fluid-plan" && plan.version === 1, "Unknown plan type or version.");
        shape(plan.requires, ["run", "adopt"]);
        check(plan.requires.run === true && plan.requires.adopt === true, "Both confirmations are required.");
        shape(plan.settings, ["medium", "pressure", "power"]);
        ConnectedProjects.checkDuty(plan.settings);
        check(Array.isArray(plan.steps) && plan.steps.length === route.length, "Exactly two steps are required.");
        const earlier = new Map();
        for (const [index, adapter] of route.entries()) {
            const step = plan.steps[index];
            shape(step, ["id", "tool", "version", "inputs"]);
            check(!earlier.has(step.id), "Duplicate step ID.");
            check(step.id === adapter.id && step.tool === adapter.tool && step.version === adapter.version &&
                adapter.model.version === step.version, "Unsupported step, tool version or order.");
            shape(step.inputs, [...adapter.literals, ...Object.keys(adapter.references)]);
            for (const [key, input] of Object.entries(step.inputs)) {
                if (input && Object.hasOwn(input, "step")) {
                    shape(input, ["step", "output"]);
                    const source = earlier.get(input.step);
                    check(source, "Cyclic, forward or missing step reference.");
                    check(typeof input.output === "string" && Object.hasOwn(source, input.output), "Unknown referenced output.");
                    check(input.step + "." + input.output === adapter.references[key],
                        "Incompatible meaning for " + key + ". Use the specified physical quantity.");
                    continue;
                }
                check(adapter.literals.includes(key), key + " must reference Pipe Flow.");
                const { label, group, units } = fieldFor(adapter, key);
                shape(input, ["value", "unit"]);
                check(units.includes(input.unit), "Invalid unit for " + label + ".");
                check(positive(input.value), label + " must be a positive finite number.");
                if (group) {
                    check(positive(adapter.model.groups[group].toBase(input.value, input.unit)), label + " outside SI range.");
                } else {
                    check(input.value <= 100 && input.value / 100 > 0, "Efficiency must be above 0 and at most 100%.");
                }
            }
            earlier.set(step.id, adapter.outputs);
        }
        return plan;
    }

    function parse(raw) {
        check(typeof raw === "string" && raw.length <= limit, "Plan exceeds size limit.");
        return validate(JSON.parse(raw));
    }

    function run(plan) {
        validate(plan);
        const outputs = [], inputs = [];
        let transfers, warnings;
        for (const [index, adapter] of route.entries()) {
            const step = plan.steps[index];
            const values = { ...adapter.modes }, units = {};
            for (const key of adapter.literals) {
                const { value, unit } = step.inputs[key];
                const { label, group } = fieldFor(adapter, key);
                inputs.push({ label, value, unit });
                values[key] = value;
                if (group) units[group] = unit;
            }
            for (const key of Object.keys(adapter.references)) {
                const { step: source, output } = step.inputs[key];
                const item = outputs.find(o => o.step === source && o.id === output);
                values[key] = item.value;
                units[key] = item.unit;
            }
            try {
                const si = adapter.model.toSI(values, units);
                if (step.id === "pump") {
                    transfers = ConnectedProjects.dutyTransfers(plan.settings, si.flow, si.pressure, "pipe.flow", "pump.pressure");
                }
                const result = adapter.model.engine(si);
                if (step.id === "pipe") {
                    result.density = si.density;
                    warnings = pipe.warningsFor(values, result);
                }
                for (const [id, field] of Object.entries(adapter.outputs)) {
                    check(positive(result[id]), field.label + " outside the positive numerical range.");
                    outputs.push({ step: step.id, id, ...field, value: result[id] });
                }
            } catch (error) {
                const blocked = step.id === "pipe" ? " Pump step blocked." : "";
                throw new Error(adapter.model.name + " failed. " + error.message + blocked);
            }
        }
        return { plan: structuredClone(plan), inputs, transfers, outputs, assumptions, equations, warnings };
    }

    function snapshot(project, entry) {
        const method = [
            project.title + " · " + entry.projectId,
            "Pipe Flow v1 (Average velocity, dynamic viscosity) · " + entry.sourceId + " r" + entry.sourceRevision,
            "→ Pump Hydraulic Power v1 · " + entry.destinationId + " r" + entry.acceptedRevision,
            "pipe.flow → pump.flow and pipe.density → pump.density. Required rise supplied by user."
        ].join("\n");
        const { inputs, outputs, assumptions, equations, warnings } = entry;
        return { calculatorId: "simulated-assistant", calculatorName: "Simulated assistant", path: "projects.html",
            title: "Pipe Flow → Pump Hydraulic Power · " + project.title,
            method, inputs, outputs, assumptions, equations, warnings };
    }
    return { route, limit, example, fieldFor, assumptions, validate, parse, run, snapshot };
})();
