(function (root) {
    "use strict";
    const joint = root.BoltedJoint;
    const units = root.BoltedJointUnits;
    const projectApi = root.BoltedJointProject;

    const proofStatus = result => result.withinProof === null ? "Unavailable above separation"
        : result.withinProof ? "Within user limit" : "Exceeds user limit";

    function diagramData(model, result, system) {
        const data = {
            service: units.fromModel(model.service, "force", system),
            preload: units.fromModel(model.preload, "force", system),
            unit: units.unit("force", system),
            state: result?.state || "pending"
        };
        if (result?.compression != null) data.compression = units.fromModel(result.compression, "force", system);
        return data;
    }

    function comparison(project, system, pendingId) {
        const base = project.configurations.find(config => config.id === project.baselineId);
        return {
            caption: "Design alternatives · relative to " + base.name,
            columns: ["Configuration", "Contact / proof assessment", "Bolt force", "Remaining compression", "Nominal stress", "Separation load", "Inputs changed from baseline"],
            rows: project.configurations.map(config => {
                const result = config.id === pendingId ? null : config.result;
                const format = (value, field) => units.format(value, field.quantity, system);
                const changed = Object.entries(joint.inputs).filter(([key]) => config.model[key] !== base.model[key])
                    .map(([key, field]) => field.label + " " + format(config.model[key], field));
                return [config.name + (config.id === base.id ? " (baseline)" : ""),
                    result ? joint.states[result.state] + " · " + proofStatus(result) : "Solve configuration",
                    ...["bolt", "compression", "stress", "separation"].map(key => format(result?.[key] ?? null, joint.quantities[key])),
                    config.id === pendingId ? "Uncommitted input edits" : changed.join(", ") || "—"];
            })
        };
    }

    function sweepTable(rows, system) {
        return {
            caption: "Service-load samples",
            columns: ["Service load", "Joint state", "Bolt force", "Member compression", "Nominal bolt stress"],
            rows: rows.map(row => [units.format(row.service, "force", system), joint.states[row.state],
                units.format(row.bolt, "force", system), units.format(row.compression, "force", system),
                units.format(row.stress, "stress", system)])
        };
    }

    function snapshot(project, system, sweep) {
        const { model, result, name } = projectApi.active(project);
        if (!result) return null;
        const item = (field, value) => ({
            label: field.label, value: units.fromModel(value, field.quantity, system),
            unit: units.unit(field.quantity, system)
        });
        const inputs = [{ label: "Configuration", value: name },
            ...Object.entries(joint.inputs).filter(([key]) => model[key] !== null).map(([key, field]) => item(field, model[key]))];
        const outputs = [{ label: "Contact state", value: joint.states[result.state] },
            { label: "Nominal stress vs. user limit", value: proofStatus(result) },
            ...Object.entries(joint.quantities).filter(([key]) => result[key] !== null).map(([key, field]) => item(field, result[key]))];
        const warnings = [];
        if (result.state === "outside") warnings.push("Service load exceeds separation. Bolt load, remaining compression and nominal bolt stress are outside this model.");
        if (result.state === "incipient") warnings.push("Incipient separation. Remaining member compression is zero.");
        if (result.withinProof === false) warnings.push("Nominal bolt stress exceeds the entered proof or allowable stress.");
        const tables = [];
        if (project.configurations.length > 1) tables.push(comparison(project, system));
        if (sweep) tables.push(sweepTable(sweep, system));
        return {
            calculatorId: projectApi.workflowId, calculatorName: "Bolted Joint Design Studio",
            title: project.title + " — " + name, path: "workflows/bolted-joint.html",
            inputs, outputs, equations: joint.equations, assumptions: joint.assumptions, warnings, tables,
            method: "Split concentric service load between bolt tension and release of member compression. Compare nominal tensile stress to the user-entered limit up to incipient separation.",
            diagram: { type: "calc-diagram", id: projectApi.workflowId, model: diagramData(model, result, system) }
        };
    }

    root.BoltedJointResults = { proofStatus, diagramData, comparison, sweepTable, snapshot };
})(window);
