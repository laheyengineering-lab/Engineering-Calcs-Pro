// Read-only projection of FF-002's version-1 accepted records and source files.
window.RevisionComparison = (() => {
    "use strict";

    const names = { shaft: "Bearing life", fluid: "Pump power" };
    const workflows = { shaft: "shaft-bearing", fluid: "fluid-system" };

    function sourceMetadata(kind, pair, entry) {
        const file = pair.sources[entry.sourceRevision - 1];
        let envelope;
        try { envelope = JSON.parse(file); }
        catch { return { issue: "Missing source provenance" }; }
        const version = envelope?.modelVersion;
        if (!Number.isInteger(version)) return { issue: "Missing solver version" };
        if (envelope.workflowId !== workflows[kind] || envelope.schemaVersion !== 1 || version !== 1) {
            return { version, issue: "Incompatible source solver or file version" };
        }
        const configs = envelope.project?.configurations;
        const config = Array.isArray(configs) && configs.find(item => item?.id === entry.configurationId);
        const units = kind === "shaft" ? config?.units : config?.inputs?.units;
        if (!units || envelope.project.activeId !== config.id) {
            return { version, issue: "Missing source configuration provenance" };
        }
        return { version, units, inputs: config.inputs };
    }

    function projectRevision(project, kind, revision) {
        const pair = project[kind];
        const entry = pair.accepted[revision - 1];
        if (!entry || entry.acceptedRevision !== revision || entry.projectId !== project.id
            || entry.sourceId !== pair.sourceId || entry.destinationId !== pair.destinationId) {
            throw new Error("Select a saved revision of this analysis.");
        }
        const source = sourceMetadata(kind, pair, entry);
        const model = kind === "shaft" ? FormulaFoundryShaftProject : FormulaFoundryFluidSystem;
        const fields = [], assumptions = [];
        const quantity = (id, label, value, unit, group, meaning = id) => {
            const savedUnit = group ? source.units?.[group] : unit;
            const displayUnit = savedUnit && (!group || model.validUnit(group, savedUnit)) ? savedUnit : null;
            fields.push({ id, label, value, unit, displayUnit, meaning,
                displayScale: displayUnit && group ? model.fromSI(1, group, displayUnit) : 1 });
        };
        const transfer = (id, label, destination, field, unit, group) => {
            const mapped = entry.transfers.find(item => item.destinationField === destination);
            if (!mapped) return;
            quantity(id, label, mapped.value, unit, group,
                mapped.unit === unit && mapped.field === field ? field : null);
        };
        const output = (id, label, index, unit, group) => {
            // FF-002 version 1 validates a fixed output order. Labels are presentation only.
            const item = entry.outputs[index];
            if (item) quantity(id, label, item.value, unit, group, item.unit === unit ? id : null);
        };
        const assumption = (id, label, value) => {
            if (typeof value === "string" && value) assumptions.push({ id, label, value });
        };

        assumption("method", "Transfer method", entry.assumptions[0]);
        if (kind === "shaft") {
            const { side, rating, speed } = entry.settings;
            transfer("equivalent-load", "Equivalent radial load P", "equivalentLoadN",
                "reactions." + side + ".resultant", "N", "outputForce");
            quantity("dynamic-rating", "Dynamic rating C", rating, "N");
            if (speed !== null) quantity("operating-speed", "Bearing speed", speed, "rpm");
            output("l10", "L10 bearing life", 0, "million rev");
            // A blank speed is recorded as unavailable in FF-002, never as zero hours.
            if (speed !== null) output("l10-hours", "L10 operating life", 1, "h");
            assumption("support", "Shaft support", side?.toUpperCase());
            assumption("rating-warning", "Load applicability warning", entry.assumptions[1]);
        } else {
            transfer("volumetric-flow", "Volumetric flow", "flow", "conditions.flow", "m³/s", "flow");
            transfer("pressure-rise", "Required pressure rise", "pressure", "totals.pumpPressure", "Pa", "pressure");
            output("hydraulic-power", "Hydraulic power", 0, "W", "power");
            if (source.inputs?.systemType) {
                assumption("fluid-boundary", "Fluid boundary", FormulaFoundryFluidSystem.systems[source.inputs.systemType]?.assumption);
            }
        }
        return {
            projectId: entry.projectId, sourceId: entry.sourceId, destinationId: entry.destinationId, kind,
            revision, sourceRevision: entry.sourceRevision, configurationId: entry.configurationId,
            name: entry.name || "Unnamed configuration", solverVersion: source.version, sourceIssue: source.issue,
            freshness: ConnectedProjects.freshness(pair, entry), fields, assumptions
        };
    }

    function byId(before, after, compareRow) {
        const left = new Map(before.map(item => [item.id, item]));
        const right = new Map(after.map(item => [item.id, item]));
        return Array.from(new Set([...left.keys(), ...right.keys()]), id => {
            const a = left.get(id), b = right.get(id);
            return { id, label: (a ?? b).label, before: a, after: b, ...compareRow(a, b) };
        });
    }

    function changes(before, after, sourceIssue) {
        if (!before) return { state: "Added" };
        if (!after) return { state: "Removed" };
        if (sourceIssue) return { state: sourceIssue };
        if (!before.meaning || !after.meaning || !before.displayUnit || !after.displayUnit) {
            return { state: "Missing field or unit provenance" };
        }
        if (before.meaning !== after.meaning || before.unit !== after.unit) {
            return { state: "Incompatible quantity" };
        }
        if (![before.value, after.value].every(Number.isFinite)) return { state: "Invalid value" };

        const changedUnit = before.displayUnit !== after.displayUnit;
        const rawDelta = after.value - before.value;
        // Re-expression can introduce binary roundoff when a workflow converts its input units.
        const roundoff = 4 * Number.EPSILON * Math.max(Math.abs(before.value), Math.abs(after.value));
        const equivalent = rawDelta === 0 || (changedUnit && Math.abs(rawDelta) <= roundoff);
        const delta = equivalent ? 0 : rawDelta;
        const common = before.displayUnit;
        const values = [before.value, after.value, delta].map(value => value * before.displayScale);
        if (!values.every(Number.isFinite)) return { state: "Invalid value" };
        const percentage = before.value > 0 ? 100 * (delta / before.value) : null;
        return {
            state: equivalent ? (changedUnit ? "Unit-only change" : "Unchanged") : "Physical change",
            common, values, delta, percentage: Number.isFinite(percentage) ? percentage : null
        };
    }

    function compare(before, after) {
        if (!before || !after || ["kind", "projectId", "sourceId", "destinationId"].some(key =>
            !before[key] || before[key] !== after[key])) {
            throw new Error("Choose two revisions of the same saved analysis.");
        }
        if (before.revision === after.revision) throw new Error("Choose two different saved revisions.");
        let sourceIssue = before.sourceIssue || after.sourceIssue;
        if (before.solverVersion !== after.solverVersion && before.solverVersion && after.solverVersion) {
            sourceIssue = "Incompatible solver versions";
        } else if (!before.solverVersion || !after.solverVersion) {
            sourceIssue ||= "Missing solver provenance";
        }
        return {
            before, after, sourceIssue,
            fields: byId(before.fields, after.fields, (a, b) => changes(a, b, sourceIssue)),
            assumptions: byId(before.assumptions, after.assumptions, (a, b) => ({
                state: !a ? "Added" : !b ? "Removed" : a.value === b.value ? "Unchanged" : "Changed assumption"
            }))
        };
    }

    const number = new Intl.NumberFormat("en", { maximumSignificantDigits: 8, useGrouping: false });
    const percentNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 2, useGrouping: false });
    const format = value => (value !== 0 && Math.abs(value) < 0.000001) || Math.abs(value) >= 1e12
        ? value.toExponential(5) : number.format(value);
    const signed = (value, display = format) => (value > 0 ? "+" : "") + display(value).replace(/^-/, "−");
    const formatPercentage = value => value !== 0 && Math.abs(value) < 0.01 ? format(value) : percentNumber.format(value);
    const withUnit = (value, unit) => format(value) + " " + unit;

    function fieldCells(row) {
        const original = field => {
            if (!field) return "Unavailable";
            if (!Number.isFinite(field.value)) return "Invalid value";
            const displayed = field.value * field.displayScale;
            if (field.displayUnit && Number.isFinite(displayed)) return withUnit(displayed, field.displayUnit);
            return withUnit(field.value, field.unit);
        };
        const value = (field, index) => {
            if (!row.values) return original(field);
            const text = withUnit(row.values[index], row.common);
            return field.displayUnit === row.common ? text :
                text + " (" + withUnit(field.value * field.displayScale, field.displayUnit) + " saved)";
        };
        const difference = row.values ? signed(row.values[2]) + " " + row.common : "Unavailable";
        const percent = row.percentage == null ? "" : " (" + signed(row.percentage, formatPercentage) + "%)";
        return [value(row.before, 0), value(row.after, 1), difference + percent, row.state];
    }

    function reference(revision) {
        return "Accepted r" + revision.revision + " · Source r" + revision.sourceRevision + " · "
            + revision.name + " · " + revision.freshness + " · Solver " + (revision.solverVersion ?? "unknown");
    }

    function snapshot(projectTitle, comparison) {
        const { before, after, fields, assumptions, sourceIssue } = comparison;
        const calculatorName = names[before.kind] + " revision comparison";
        const resultIds = before.kind === "shaft" ? ["l10", "l10-hours"] : ["hydraulic-power"];
        const outputs = fields.filter(row => resultIds.includes(row.id))
            .map(row => ({ label: row.label, value: fieldCells(row).slice(2).join(" · ") }));
        return {
            calculatorId: "connected-projects", path: "projects.html", calculatorName,
            title: calculatorName + " · " + projectTitle,
            inputs: [
                { label: "Before", value: reference(before) },
                { label: "After", value: reference(after) }
            ],
            outputs: outputs.length ? outputs : [{ label: "Result comparison", value: "Unavailable" }],
            tables: [
                { caption: "Compared quantities", columns: ["Field", "Before", "After", "Difference", "Change"],
                    rows: fields.map(row => [row.label, ...fieldCells(row)]) }
            ],
            assumptions: assumptions.map(row => row.state === "Unchanged"
                ? row.label + " · Both revisions · " + row.before.value
                : row.label + " · " + row.state + " · Before · " + (row.before?.value ?? "Unavailable")
                    + " · After · " + (row.after?.value ?? "Unavailable")),
            method: [
                "Project " + before.projectId, "Destination " + before.destinationId, "Source " + before.sourceId,
                "Before configuration " + before.configurationId, "After configuration " + after.configurationId
            ].join(" · "),
            warnings: sourceIssue ? [sourceIssue] : []
        };
    }

    return { projectRevision, compare, fieldCells, reference, snapshot };
})();
