// A source revision embeds a portable workflow. Acceptance freezes the mapping
// and destination separately, so later edits never propagate automatically.
window.ConnectedProjects = (() => {
    "use strict";
    const kinds = ["shaft", "fluid"];
    const limit = 1024 * 1024;
    const uuid = () => crypto.randomUUID();
    const check = (ok, message = "Invalid connected project or revision.") => {
        if (!ok) throw new Error(message);
    };
    const positive = n => Number.isFinite(n) && n > 0;
    const workflow = kind => kind === "shaft" ? FormulaFoundryShaftProject : FormulaFoundryFluidProject;

    function create() {
        const pair = () => ({ sourceId: uuid(), destinationId: uuid(), sources: [], accepted: [], deleted: false });
        return { type: "connected-project", version: 1, id: uuid(), title: "New project",
            objective: "", notes: "", shaft: pair(), fluid: pair() };
    }

    function example(kind, value) {
        const api = workflow(kind);
        const project = api.newProject();
        const config = project.configurations[0];
        config.status = "calculated";
        if (kind === "shaft") {
            config.name = "Centered radial load";
            Object.assign(config.inputs, { span: 1, outerDiameter: 0.05,
                loads: [{ ...api.newLoad(), position: 0.5, fy: -value }] });
            for (const bearing of Object.values(config.inputs.bearings)) bearing.dynamicRating = 10000;
        } else {
            config.name = "Ideal reservoir lift";
            Object.assign(config.inputs, { systemType: "open", flow: value * 60, density: 1000,
                dynamicViscosity: 1, efficiency: 80, elevation: 100000 / (1000 * 9.80665),
                segments: [{ ...api.newSegment(), diameter: 50, length: 0, roughness: 0, minorCoefficient: 0 }] });
        }
        return api.serialize(project);
    }

    function source(kind, file) {
        check(kinds.includes(kind) && typeof file === "string");
        const parsed = workflow(kind).parse(file);
        check(parsed.ok, parsed.error);
        const config = parsed.project.configurations.find(c => c.id === parsed.project.activeId);
        check(config.result, "Calculate the active configuration before exporting it.");
        return config;
    }

    function proposal(project, kind, sourceRevision, settings, acceptedRevision) {
        check(kinds.includes(kind));
        const pair = project[kind];
        check(Number.isInteger(sourceRevision) && sourceRevision > 0 && sourceRevision <= pair.sources.length);
        const { id, name, inputs, result } = source(kind, pair.sources[sourceRevision - 1]);
        const transfers = [], outputs = [], assumptions = [];
        const map = (field, quantity, value, unit, destinationField) => {
            check(positive(value), "A positive finite duty or reaction is required.");
            transfers.push({ field, quantity, value, unit, destinationField });
        };
        if (kind === "shaft") {
            const { side, axial, factor, rating, speed } = settings;
            check(["a", "b"].includes(side) && inputs.bearings[side].type === "ball" &&
                axial === 0 && factor === 1, "Requires a radial ball bearing, X = 1 and zero axial load.");
            check(positive(rating) && (speed === null || positive(speed)), "Supply positive C and either positive rpm or blank speed.");
            const equivalentLoadN = result.reactions[side].resultant;
            map("reactions." + side + ".resultant", "Radial reaction magnitude", equivalentLoadN, "N", "equivalentLoadN");
            assumptions.push("Radial ball bearing, X = 1, no thrust. Constant equivalent load P = |R|. Basic L10 only.");
            const args = { bearingType: "ball", dynamicLoadRatingN: rating, equivalentLoadN, speedRpm: speed };
            const life = speed === null ? computeBearingLifeRevolutions(args) : computeBearingLife(args);
            outputs.push({ label: "L10", value: life.lifeMillionRevolutions, unit: "million rev" },
                { label: "L10h", value: life.lifeHours ?? "Missing speed (rpm)", unit: speed === null ? "" : "h" });
            if (life.loadExceedsRating) assumptions.push("Warning — P meets or exceeds C.");
        } else {
            check(settings.medium === "liquid" && settings.pressure === "pumpPressure" &&
                settings.power === "hydraulic", "Use incompressible liquid, required pressure rise and hydraulic output only.");
            const { flow, density, efficiency } = result.conditions;
            const pressure = result.totals.pumpPressure;
            map("conditions.flow", "Volumetric flow", flow, "m³/s", "flow");
            map("totals.pumpPressure", "Required pressure rise", pressure, "Pa", "pressure");
            assumptions.push("One steady incompressible liquid duty at " + density + " kg/m³. Hydraulic output Q Δp before efficiency losses. No pump curve matching.");
            outputs.push({ label: "Hydraulic power", value: computePumpPower({ flow, pressure, density, efficiency }).hydraulicPower, unit: "W" });
        }
        check(outputs.every(o => typeof o.value === "string" || positive(o.value)));
        return { projectId: project.id, sourceId: pair.sourceId, sourceRevision, configurationId: id, name,
            destinationId: pair.destinationId, acceptedRevision, settings, transfers, assumptions, outputs };
    }

    function freshness(pair, entry) {
        if (pair.deleted) return "Source deleted";
        return entry.sourceRevision === pair.sources.length ? "Current" : "Stale — source revised";
    }

    function shape(obj, keys) {
        check(obj && Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k)));
    }

    // Object key order is immaterial in portable JSON. Arrays retain order.
    function sameSnapshot(expected, actual) {
        if (expected === actual) return true;
        if (!expected || !actual || typeof expected !== "object" || typeof actual !== "object"
            || Array.isArray(expected) !== Array.isArray(actual)) return false;
        const keys = Object.keys(expected);
        return keys.length === Object.keys(actual).length &&
            keys.every(key => Object.hasOwn(actual, key) && sameSnapshot(expected[key], actual[key]));
    }

    function validate(p, ids = new Set()) {
        shape(p, ["type", "version", "id", "title", "objective", "notes", ...kinds]);
        check(p.type === "connected-project" && p.version === 1 && JSON.stringify(p).length <= limit);
        check([p.title, p.objective, p.notes].every(s => typeof s === "string" && s.length <= 1000));
        for (const id of [p.id, ...kinds.flatMap(k => [p[k].sourceId, p[k].destinationId])]) {
            check(typeof id === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id) && !ids.has(id), "Invalid or duplicate identity.");
            ids.add(id);
        }
        for (const kind of kinds) {
            const pair = p[kind];
            shape(pair, ["sourceId", "destinationId", "deleted", "sources", "accepted"]);
            check([pair.sources, pair.accepted].every(a => Array.isArray(a) && a.length <= 32), "Limit of 32 revisions per analysis.");
            check(typeof pair.deleted === "boolean" && (!pair.deleted || pair.sources.length));
            pair.sources.forEach(file => source(kind, file));
            let previous = 0;
            pair.accepted.forEach((entry, i) => {
                shape(entry.settings, kind === "shaft" ? ["side", "axial", "factor", "rating", "speed"] : ["medium", "pressure", "power"]);
                check(entry.sourceRevision >= previous);
                previous = entry.sourceRevision;
                const expected = proposal(p, kind, previous, entry.settings, i + 1);
                check(sameSnapshot(expected, entry), "Inconsistent transfer or result.");
            });
        }
        return p;
    }

    function library(raw) {
        check(typeof raw === "string" && raw.length <= 2000000, "Project library exceeds size limit.");
        const list = JSON.parse(raw);
        check(Array.isArray(list) && list.length <= 20, "Limit of 20 local projects.");
        const ids = new Set();
        return list.map(p => validate(p, ids));
    }
    return { create, example, source, proposal, freshness, validate, library, limit, kinds };
})();
