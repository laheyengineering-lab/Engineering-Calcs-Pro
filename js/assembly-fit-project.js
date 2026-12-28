(function (root) {
    "use strict";
    const studio = root.AssemblyFit;
    const legacy = root.LinearToleranceStackProject;
    const workflowId = "assembly-fit-studio";
    const storageKey = "formulaFoundry.assemblyFit";
    const fresh = type => ({ baseline: studio.example(type), alternative: null, active: "baseline", name: "Alternative" });

    function validate(project) {
        if (!project || Object.keys(project).sort().join() !== "active,alternative,baseline,name"
            || !["baseline", "alternative"].includes(project.active) || !project[project.active]
            || typeof project.name !== "string" || !project.name.trim() || project.name.length > 48) {
            throw new Error("Check the configuration and alternative name (1–48 characters).");
        }
        studio.solve(project.baseline);
        if (project.alternative !== null) {
            studio.solve(project.alternative);
            if (project.baseline.type !== project.alternative.type) throw new Error("Use one template for both configurations.");
        }
    }

    function serialize(project) {
        validate(project);
        const source = JSON.stringify({ workflowId, schemaVersion: 2, project }, null, 2);
        if (new Blob([source]).size > legacy.maximumSize) throw new Error("Workflow exceeds 64 KiB.");
        return source;
    }

    function parse(source) {
        if (typeof source !== "string" || new Blob([source]).size > legacy.maximumSize) throw new Error("Expected workflow JSON up to 64 KiB.");
        const file = JSON.parse(source);
        if (file?.workflowId === legacy.workflowId) {
            const old = legacy.parse(source);
            const convert = rows => rows && ({
                type: "axial", displayUnit: old.displayUnit, rows: rows.map((row, i) => ({ ...row, id: "a" + (i + 1) }))
            });
            return { baseline: convert(old.baseline), alternative: convert(old.alternative), active: old.active, name: "Alternative" };
        }
        if (file?.schemaVersion !== 2 || file.workflowId !== workflowId || Object.keys(file).length !== 3) {
            throw new Error("Unsupported workflow or schema version.");
        }
        validate(file.project);
        return file.project;
    }

    function requirement(data) {
        const t = data.target;
        switch (data.type) {
            case "single": return "Diametral " + (t.mode === "minimum" ? "≥ " + t.min : t.min + " to " + t.max) + " " + t.unit;
            case "plates": return "Radial margin ≥ " + t + " mm";
            case "stepped": return Number(t) === 0 ? "Clear path, bottom gap > 0 mm" : "Clear path, bottom gap ≥ " + t + " mm";
            case "axial": return "Gap ≥ 0 " + data.displayUnit;
        }
    }

    function inputs(data) {
        if (data.type === "axial") return data.rows.map(row => [
            row.id + " · " + row.name, (row.direction > 0 ? "Add " : "Subtract ") + row.nominal
                + " (deviations " + row.lower + " to " + row.upper + ")", row.unit
        ]);
        return Object.entries(data.features).map(([id, feature]) => [
            studio.labels[id], feature.min + " to " + feature.max + (feature.nominal ? " · nominal " + feature.nominal : ""), feature.unit
        ]);
    }

    function summary(data) {
        const result = studio.solve(data);
        return [result.mode, result.state, result.metric + " · " + result.range.join(" to ") + " " + (result.unit || "mm"),
            result.control, requirement(data) + " · " + result.target, ...inputs(data).map(row => row.join(" "))];
    }

    function snapshot(project) {
        validate(project);
        const data = project[project.active];
        const result = studio.solve(data);
        const active = project.active === "baseline" ? "Baseline" : project.name;
        const item = ([label, value, unit = ""]) => ({ label, value, unit });
        return {
            calculatorId: workflowId, calculatorName: "Assembly Fit and Tolerance Studio",
            path: "workflows/assembly-fit.html", title: studio.names[data.type] + " · " + active,
            inputs: [["Mode", result.mode], ["Requirement", requirement(data)], ...inputs(data)].map(item),
            outputs: [["Geometry", result.state], [result.metric, result.range.join(" to "), result.unit || "mm"],
                ["Requirement check", result.target], ["Controlling limits", result.control], ...result.facts].map(item),
            assumptions: result.assumptions.slice(),
            method: "Independent endpoint bounds. Zero is exact contact. A geometric check cannot guarantee physical assembly.",
            diagram: { type: "calc-diagram", id: data.type === "axial" ? legacy.workflowId : workflowId, model: result.diagram }
        };
    }
    root.AssemblyProject = { fresh, storageKey, parse, serialize, snapshot, requirement, inputs, summary };
})(window);
