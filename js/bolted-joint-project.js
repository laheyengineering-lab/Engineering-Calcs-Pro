(function (root) {
    "use strict";
    const joint = root.BoltedJoint;
    const storageKey = "formulaFoundry.boltedJointStudioProject";
    const maximumSize = 64 * 1024;
    const maximumConfigurations = 8;
    const workflowId = "bolted-joint-studio";
    const makeId = () => root.crypto?.randomUUID?.() || Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
    const validId = value => typeof value === "string" && /^[\w-]{1,64}$/.test(value);
    const validName = value => typeof value === "string" && value.length <= 70 && value.trim().length > 0;
    const hasFields = (object, keys) => object && typeof object === "object" && !Array.isArray(object)
        && Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));

    function configuration(name, model, solved = false) {
        return { id: makeId(), name, model: Object.freeze({ ...model }), result: solved ? Object.freeze(joint.solve(model)) : null };
    }
    function fresh() {
        const baseline = configuration("Reference joint", joint.example(), true);
        return { title: "Bolted joint project", activeId: baseline.id, baselineId: baseline.id, configurations: [baseline] };
    }
    function active(project) {
        return project.configurations.find(config => config.id === project.activeId);
    }
    function duplicate(project) {
        if (project.configurations.length >= maximumConfigurations) throw new Error("A project can hold up to eight configurations.");
        const source = active(project);
        const copy = configuration(source.name.slice(0, 63) + " (copy)", source.model);
        project.configurations.push(copy);
        project.activeId = copy.id;
    }
    function serialize(project) {
        const configurations = project.configurations.map(({ id, name, model, result }) => ({ id, name, model, solved: result !== null }));
        return JSON.stringify({ workflowId, schemaVersion: 1, modelVersion: 1, project: { ...project, configurations } }, null, 2);
    }
    function parse(source) {
        if (typeof source !== "string" || source.length > maximumSize || new Blob([source]).size > maximumSize) {
            throw new Error("Workflow JSON must fit within 64 KiB.");
        }
        let file;
        try { file = JSON.parse(source); }
        catch { throw new Error("Invalid workflow JSON."); }

        if (!hasFields(file, ["workflowId", "schemaVersion", "modelVersion", "project"])
            || file.workflowId !== workflowId || file.schemaVersion !== 1 || file.modelVersion !== 1) {
            throw new Error("Unsupported Bolted Joint workflow or schema version.");
        }
        const project = file.project;
        if (!hasFields(project, ["title", "activeId", "baselineId", "configurations"])
            || !validName(project.title) || !Array.isArray(project.configurations)
            || project.configurations.length < 1 || project.configurations.length > maximumConfigurations) {
            throw new Error("Invalid project name or configuration count.");
        }
        const ids = new Set();
        project.configurations = project.configurations.map(config => {
            if (!hasFields(config, ["id", "name", "model", "solved"]) || !validId(config.id) || ids.has(config.id)
                || !validName(config.name) || typeof config.solved !== "boolean"
                || !hasFields(config.model, Object.keys(joint.inputs))) {
                throw new Error("Invalid or duplicate configuration.");
            }
            const checked = joint.solve(config.model);
            ids.add(config.id);
            return { id: config.id, name: config.name, model: Object.freeze(config.model),
                result: config.solved ? Object.freeze(checked) : null };
        });
        if (!ids.has(project.activeId) || !ids.has(project.baselineId)) throw new Error("Unknown active or baseline configuration.");
        return project;
    }

    root.BoltedJointProject = { storageKey, maximumSize, maximumConfigurations, workflowId, validName, fresh, active, duplicate, serialize, parse };
})(window);
