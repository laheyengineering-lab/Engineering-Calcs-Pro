(function (root) {
    "use strict";

    const stack = root.LinearToleranceStack;
    const workflowId = "linear-tolerance-stack";
    const storageKey = "formulaFoundry.linearToleranceStackProject";
    const maximumSize = 64 * 1024;
    const rowKeys = ["name", "direction", "unit", "nominal", "lower", "upper"];

    function fresh() {
        return { displayUnit: "mm", active: "baseline", baseline: stack.example(), alternative: null };
    }

    function hasFields(object, fields) {
        return object && typeof object === "object" && !Array.isArray(object)
            && Object.keys(object).length === fields.length && fields.every(field => Object.hasOwn(object, field));
    }

    function validate(project) {
        if (!hasFields(project, ["displayUnit", "active", "baseline", "alternative"])
            || !stack.units.includes(project.displayUnit)
            || !["baseline", "alternative"].includes(project.active)
            || (project.active === "alternative" && project.alternative === null)) {
            throw new Error("Invalid display unit or active configuration.");
        }
        const configurations = [project.baseline];
        if (project.alternative !== null) configurations.push(project.alternative);
        for (const rows of configurations) {
            if (!Array.isArray(rows) || !rows.every(row => hasFields(row, rowKeys))) {
                throw new Error("Invalid dimension fields.");
            }
            stack.solve(rows);
        }
    }

    function serialize(project) {
        validate(project);
        return JSON.stringify({ workflowId, schemaVersion: 1, project }, null, 2);
    }

    function parse(source) {
        if (typeof source !== "string" || source.length > maximumSize || new Blob([source]).size > maximumSize) {
            throw new Error("Workflow JSON must fit within 64 KiB.");
        }
        let file;
        try {
            file = JSON.parse(source);
        } catch {
            throw new Error("Invalid workflow JSON.");
        }
        if (!hasFields(file, ["workflowId", "schemaVersion", "project"])
            || file.workflowId !== workflowId || file.schemaVersion !== 1) {
            throw new Error("Unsupported linear tolerance stack workflow or schema version.");
        }
        validate(file.project);
        return file.project;
    }

    root.LinearToleranceStackProject = { workflowId, storageKey, maximumSize, fresh, serialize, parse };
})(window);
