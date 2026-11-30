(function (root) {
    "use strict";
    const M = root.BeamStudioModel, core = root.BeamStudioCore;
    const STORAGE_KEY = "formulaFoundry.beamStudioProject";
    const MAX_BYTES = 256 * 1024, MAX_CONFIGS = 8, HISTORY_LIMIT = 50;
    const clone = value => JSON.parse(JSON.stringify(value));
    const quantities = {
        length: ["m", "ft", distanceUnits], dimension: ["mm", "in", distanceUnits],
        force: ["kN", "lbf", forceUnits], intensity: ["kN/m", "lbf/ft", distributedLoadUnits],
        moment: ["kN·m", "lbf·ft", momentUnits], modulus: ["GPa", "ksi", stressUnits],
        stress: ["MPa", "ksi", stressUnits], density: ["kg/m³", "lb/ft³", fluidThermalUnits.density],
        area: ["mm²", "in²", areaUnits], inertia: ["mm⁴", "in⁴", inertiaUnits],
        sectionModulus: ["mm³", "in³", { "mm³": distanceUnits.mm ** 3, "in³": distanceUnits.in ** 3 }],
        rigidity: ["N·m²", "lbf·ft²", { "N·m²": 1, "lbf·ft²": forceUnits.lbf * distanceUnits.ft ** 2 }],
        mass: ["kg", "lb", { kg: 1, lb: 0.45359237 }], slope: ["mrad", "mrad", { mrad: .001 }]
    };
    const unit = (key, system) => quantities[key][system === "us" ? 1 : 0];
    const factor = (key, system) => quantities[key][2][unit(key, system)];
    const fromSI = (value, key, system) => Number.isFinite(value) ? value / factor(key, system) : null;
    const toSI = (value, key, system) => Number.isFinite(value) ? value * factor(key, system) : null;
    const percent = (base, value) => Number.isFinite(base) && base !== 0 && Number.isFinite(value) ? (value - base) / Math.abs(base) * 100 : null;

    function ownedModel(m) {
        const copy = clone(m);
        for (const part of [copy.section.dimensions, copy.section, copy.material.overrides, copy.material,
            ...copy.supports, ...copy.loads, copy.supports, copy.loads]) Object.freeze(part);
        return Object.freeze(copy);
    }

    function fresh() {
        const id = M.uid();
        return { title: "", description: "", notes: "", activeId: id, baselineId: id,
            configurations: [{ id, name: "Baseline", model: ownedModel(M.blank()), units: "si", status: "draft", result: null }] };
    }
    function serialize(project) {
        return JSON.stringify({ workflowId: "beam-studio", schemaVersion: 1, modelVersion: M.VERSION,
            project: { ...project, configurations: project.configurations.map(({ result, ...config }) => config) } }, null, 2);
    }
    function parse(source) {
        if (typeof source !== "string" || source.length > MAX_BYTES || new Blob([source]).size > MAX_BYTES) throw Error("Beam projects must be 256 KiB or smaller.");
        let data;
        try { data = JSON.parse(source); } catch { throw Error("Invalid beam project JSON."); }
        if (!M.shape(data, ["workflowId", "schemaVersion", "modelVersion", "project"]) || data.workflowId !== "beam-studio"
            || data.schemaVersion !== 1 || data.modelVersion !== M.VERSION) throw Error("Unsupported beam project or schema version.");
        const p = data.project;
        if (!M.shape(p, ["title", "description", "notes", "activeId", "baselineId", "configurations"])
            || !M.shortText(p.title, 100) || !M.shortText(p.description, 400) || !M.shortText(p.notes, 800)
            || !Array.isArray(p.configurations) || !p.configurations.length || p.configurations.length > MAX_CONFIGS) throw Error("Invalid beam project metadata.");
        const ids = new Set(), models = new Set();
        for (const c of p.configurations) {
            if (!M.shape(c, ["id", "name", "model", "units", "status"]) || !M.validId(c.id) || ids.has(c.id)
                || !M.shortText(c.name, 70) || !c.name.trim() || !["si", "us"].includes(c.units)
                || !["draft", "edited", "solved"].includes(c.status)) throw Error("Invalid configuration record.");
            M.validate(c.model, { complete: c.status === "solved" });
            if (models.has(c.model.id)) throw Error("Duplicate beam model identifier.");
            models.add(c.model.id);
            ids.add(c.id);
            c.model = ownedModel(c.model);
            c.result = c.status === "solved" ? core.solve(c.model) : null;
        }
        if (!ids.has(p.activeId) || !ids.has(p.baselineId)) throw Error("Unknown active or baseline configuration.");
        return p;
    }

    function editor() {
        let project = fresh();
        const past = [], future = [];
        const active = () => project.configurations.find(c => c.id === project.activeId);
        function clearHistory() { past.length = 0; future.length = 0; }
        function apply(model) {
            const c = active();
            c.model = model;
            c.status = c.status === "draft" ? "draft" : "edited";
            c.result = null;
        }
        function travel(source, target) {
            if (!source.length) return false;
            target.push(active().model);
            apply(source.pop());
            return true;
        }
        function activate(id) {
            if (!project.configurations.some(c => c.id === id)) throw Error("Unknown configuration.");
            project.activeId = id;
            clearHistory();
        }
        function solve() {
            const c = active();
            c.result = core.solve(c.model);
            c.status = "solved";
            return c.result;
        }
        return {
            get project() { return project; }, active, solve,
            get canUndo() { return past.length > 0; }, get canRedo() { return future.length > 0; },
            commit(next) {
                M.validate(next, { complete: false });
                if (JSON.stringify(next) === JSON.stringify(active().model)) return false;
                past.push(active().model);
                if (past.length > HISTORY_LIMIT) past.shift();
                future.length = 0;
                apply(ownedModel(next));
                return true;
            },
            undo: () => travel(past, future), redo: () => travel(future, past), activate,
            duplicate() {
                if (project.configurations.length >= MAX_CONFIGS) throw Error("A project supports up to eight configurations.");
                const c = active();
                const next = { ...c, name: c.name.slice(0, 63) + " (copy)", id: M.uid(), model: ownedModel({ ...c.model, id: M.uid() }), result: null, status: "draft" };
                project.configurations.push(next);
                activate(next.id);
            },
            remove() {
                if (project.activeId === project.baselineId) throw Error("Choose another baseline before deleting this configuration.");
                project.configurations = project.configurations.filter(c => c.id !== project.activeId);
                activate(project.baselineId);
            },
            rename(name) {
                if (!M.shortText(name, 70) || !name.trim()) throw Error("Enter a configuration name of 1–70 characters.");
                active().name = name.trim();
            },
            baseline() { project.baselineId = project.activeId; },
            changeUnits(system) {
                if (!["si", "us"].includes(system)) throw Error("Unknown display units.");
                active().units = system;
            },
            loadExample(key) { apply(ownedModel(M.example(key))); clearHistory(); solve(); },
            restore(source) { const next = parse(source); project = next; clearHistory(); }
        };
    }

    root.BeamStudioProject = { STORAGE_KEY, MAX_BYTES, MAX_CONFIGS, HISTORY_LIMIT, editor, fresh, parse, serialize,
        unit, factor, toSI, fromSI, percent };
})(window);
