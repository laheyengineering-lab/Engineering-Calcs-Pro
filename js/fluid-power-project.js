// Versioned project envelope and edit transactions. Physical models are owned, frozen SI snapshots.
(function (root) {
    "use strict";
    const Model = root.FluidPowerModel;
    const STORAGE_KEY = "formulaFoundry.fluidPowerStudioProject";
    const MAX_BYTES = 256 * 1024, MAX_CONFIGS = 8, HISTORY_LIMIT = 50;
    const quantities = {
        dimension: ["mm", "in", distanceUnits], area: ["mm²", "in²", areaUnits],
        inertia: ["mm⁴", "in⁴", inertiaUnits], force: ["N", "lbf", forceUnits],
        pressure: ["MPa", "psi", stressUnits], absolutePressure: ["kPa", "psi", stressUnits],
        modulus: ["GPa", "ksi", stressUnits], stress: ["MPa", "ksi", stressUnits],
        volume: ["L", "in³", { ...fluidThermalUnits.volume, "in³": distanceUnits.in ** 3 }],
        flow: ["L/min", "US gpm", { ...fluidThermalUnits.flow, "US gpm": fluidThermalUnits.flow.GPM }],
        referenceVolume: ["L ref", "ft³ ref", { "L ref": .001, "ft³ ref": fluidThermalUnits.volume["ft³"] }],
        referenceFlow: ["L/min ref", "ft³/min ref", { "L/min ref": fluidThermalUnits.flow["L/min"], "ft³/min ref": fluidThermalUnits.flow.CFM }],
        speed: ["m/s", "ft/s", fluidThermalUnits.velocity], time: ["s", "s", fluidThermalUnits.duration],
        duration: ["h", "h", fluidThermalUnits.duration], frequency: ["cycles/min", "cycles/min", fluidThermalUnits.frequency],
        temperature: ["K", "°R", { K: 1, "°R": 5 / 9 }], percent: ["%", "%", { "%": .01 }],
        ratio: ["", "", { "": 1 }], power: ["kW", "hp", fluidThermalUnits.power],
        energy: ["kJ", "ft·lbf", { ...fluidThermalUnits.energy, "ft·lbf": forceUnits.lbf * distanceUnits.ft }]
    };
    quantities.length = quantities.dimension;
    quantities.efficiency = quantities.percent;
    const unit = (key, system) => quantities[key][system === "us" ? 1 : 0];
    const factor = (key, system) => quantities[key][2][unit(key, system)];
    const fromSI = (value, key, system) => Number.isFinite(value) ? value / factor(key, system) : null;
    const toSI = (value, key, system) => Number.isFinite(value) ? value * factor(key, system) : null;
    function quantity(value, key = "ratio", system = "si") {
        if (!Number.isFinite(value)) return "Unavailable";
        return (Number(fromSI(value, key, system).toPrecision(6)) + " " + unit(key, system)).trimEnd();
    }
    const uid = () => "FP-" + (root.crypto?.randomUUID?.() || Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
    const validId = v => typeof v === "string" && /^[A-Za-z][A-Za-z0-9-]{0,63}$/.test(v);
    const short = (v, n) => typeof v === "string" && v.length <= n;
    const validName = v => short(v, 70) && v.trim().length > 0;
    const shape = (v, keys) => v && typeof v === "object" && !Array.isArray(v)
        && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
    function freeze(value) {
        if (value && typeof value === "object") {
            Object.values(value).forEach(freeze);
            Object.freeze(value);
        }
        return value;
    }
    function own(model) {
        Model.validate(model);
        return freeze(JSON.parse(JSON.stringify(model)));
    }
    function fresh() {
        const id = uid();
        return { id: uid(), title: "", description: "", notes: "", activeId: id, baselineId: id,
            configurations: [{ id, name: "Baseline", units: "si", status: "draft", model: own(Model.example()), result: null }] };
    }
    function serialize(p) {
        return JSON.stringify({ workflowId: "fluid-power-studio", schemaVersion: 1, modelVersion: 1,
            project: { ...p, configurations: p.configurations.map(({ result, ...config }) => config) } }, null, 2);
    }
    function parse(source) {
        if (typeof source !== "string" || source.length > MAX_BYTES || new Blob([source]).size > MAX_BYTES)
            throw Error("Fluid Power projects must fit within 256 KiB.");
        let envelope;
        try { envelope = JSON.parse(source); } catch { throw Error("Invalid Fluid Power project JSON."); }
        if (!shape(envelope, ["workflowId", "schemaVersion", "modelVersion", "project"]) || envelope.workflowId !== "fluid-power-studio"
            || envelope.schemaVersion !== 1 || envelope.modelVersion !== 1) throw Error("Unsupported Fluid Power project or schema version.");
        const p = envelope.project;
        if (!shape(p, ["id", "title", "description", "notes", "activeId", "baselineId", "configurations"]) || !validId(p.id)
            || !short(p.title, 100) || !short(p.description, 400) || !short(p.notes, 800)
            || !Array.isArray(p.configurations) || !p.configurations.length || p.configurations.length > MAX_CONFIGS)
            throw Error("Invalid project metadata or configuration count.");
        const ids = new Set();
        for (const c of p.configurations) {
            if (!shape(c, ["id", "name", "units", "status", "model"]) || !validId(c.id) || ids.has(c.id) || !validName(c.name)
                || !["si", "us"].includes(c.units) || !["draft", "edited", "solved"].includes(c.status))
                throw Error("Invalid configuration record.");
            ids.add(c.id);
            c.model = own(c.model);
            c.result = c.status === "solved" ? freeze(Model.solve(c.model)) : null;
        }
        if (!ids.has(p.activeId) || !ids.has(p.baselineId)) throw Error("Unknown active or baseline configuration.");
        return p;
    }
    function editor() {
        let project = fresh();
        const past = [], future = [];
        const active = () => project.configurations.find(c => c.id === project.activeId);
        function clearHistory() { past.length = 0; future.length = 0; }
        function apply(model) { Object.assign(active(), { model, status: "edited", result: null }); }
        function travel(source, target) {
            if (!source.length) return false;
            target.push(active().model);
            apply(source.pop());
            return true;
        }
        function solve() {
            const c = active();
            c.result = freeze(Model.solve(c.model));
            c.status = "solved";
            return c.result;
        }
        function activate(id) {
            if (!project.configurations.some(c => c.id === id)) throw Error("Unknown configuration.");
            project.activeId = id;
            clearHistory();
        }
        return {
            get project() { return project; }, active, solve, activate,
            get canUndo() { return past.length > 0; }, get canRedo() { return future.length > 0; },
            undo: () => travel(past, future), redo: () => travel(future, past),
            commit(model) {
                const next = own(model);
                if (JSON.stringify(next) === JSON.stringify(active().model)) return false;
                past.push(active().model);
                if (past.length > HISTORY_LIMIT) past.shift();
                future.length = 0;
                apply(next);
                return true;
            },
            duplicate() {
                if (project.configurations.length >= MAX_CONFIGS) throw Error("A project supports up to eight configurations.");
                const c = active();
                const next = { ...c, id: uid(), name: c.name.slice(0, 63) + " (copy)", model: own(c.model), status: "draft", result: null };
                project.configurations.push(next);
                activate(next.id);
            },
            rename(name) {
                if (!validName(name)) throw Error("Enter a configuration name of 1–70 characters.");
                active().name = name.trim();
            },
            baseline() { project.baselineId = project.activeId; },
            remove() {
                if (project.activeId === project.baselineId) throw Error("Choose another baseline before deleting this configuration.");
                project.configurations = project.configurations.filter(c => c.id !== project.activeId);
                activate(project.baselineId);
            },
            changeUnits(system) {
                if (!["si", "us"].includes(system)) throw Error("Unknown display system.");
                active().units = system;
            },
            loadExample(mode) {
                this.commit(Model.example(mode));
                solve();
            },
            restore(source) { project = parse(source); clearHistory(); }
        };
    }
    root.FluidPowerProject = { STORAGE_KEY, MAX_BYTES, MAX_CONFIGS, HISTORY_LIMIT,
        fresh, parse, serialize, editor, unit, factor, fromSI, toSI, quantity };
})(window);
