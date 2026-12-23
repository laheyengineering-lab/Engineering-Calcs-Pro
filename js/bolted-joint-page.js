(function (root, document) {
    "use strict";

    const joint = root.BoltedJoint;
    const units = root.BoltedJointUnits;
    const projects = root.BoltedJointProject;
    const results = root.BoltedJointResults;
    const byId = id => document.getElementById(id);
    const make = (tag, text) => {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        return node;
    };
    let project = projects.fresh();
    let system = "metric";
    let sweep = null;
    const fields = {};
    const draft = new Set();
    const active = () => projects.active(project);

    function table({ caption, columns, rows }, comparison = false) {
        const wrapper = make("div");
        wrapper.className = "joint-table";
        wrapper.tabIndex = 0;
        wrapper.setAttribute("role", "region");
        const grid = make("table");
        if (comparison) {
            wrapper.setAttribute("aria-labelledby", "comparisonTitle");
            wrapper.setAttribute("aria-describedby", "comparisonHint");
            grid.setAttribute("aria-labelledby", "comparisonTitle");
        } else {
            wrapper.setAttribute("aria-label", caption);
            grid.append(make("caption", caption));
        }
        const header = grid.createTHead().insertRow();
        for (const column of columns) {
            const cell = make("th", column);
            cell.scope = "col";
            header.append(cell);
        }
        const body = grid.createTBody();
        for (const row of rows) {
            const tr = body.insertRow();
            row.forEach((value, index) => {
                const heading = comparison && index === 0;
                const cell = make(heading ? "th" : "td", value);
                if (heading) cell.scope = "row";
                tr.append(cell);
            });
        }
        wrapper.append(grid);
        return wrapper;
    }

    const drawing = root.BoltedJointDiagram.draw(document, results.diagramData(active().model, active().result, system), select);
    byId("jointDiagram").append(drawing.svg);

    function select(component) {
        byId("inspectorTitle").textContent = component === "bolt" ? "Bolt properties" : "Clamped member properties and service load";
        for (const group of ["bolt", "members"]) byId(group + "Fields").hidden = group !== component;
        document.querySelectorAll("[data-component]").forEach(button =>
            button.setAttribute("aria-pressed", String(button.dataset.component === component)));
    }
    byId("components").addEventListener("click", event => {
        const button = event.target.closest("[data-component]");
        if (button) select(button.dataset.component);
    });

    for (const [key, field] of Object.entries(joint.inputs)) {
        const row = make("div");
        row.className = "joint-field";
        const label = make("label");
        label.htmlFor = "joint-" + key;
        const input = make("input");
        input.id = label.htmlFor;
        input.type = "number";
        input.step = "any";
        input.min = "0";
        input.required = !field.optional;
        const message = make("small");
        message.id = "error-" + key;
        input.setAttribute("aria-describedby", message.id);
        fields[key] = { input, label, message };
        row.append(label, input, message);
        byId(field.group + "Fields").append(row);
        input.addEventListener("input", () => {
            draft.add(key);
            byId("reportStatus").textContent = "";
            validateDraft();
            renderResults();
        });
        input.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                event.preventDefault();
                byId("analysisForm").requestSubmit();
            }
            if (event.key === "Escape" && draft.size) {
                event.preventDefault();
                discard();
            }
        });
    }

    function fieldErrors(errors = {}) {
        for (const [key, { input, message }] of Object.entries(fields)) {
            input.setAttribute("aria-invalid", String(Boolean(errors[key])));
            message.textContent = errors[key] || "";
        }
    }

    function renderFields() {
        const model = active().model;
        for (const [key, { input, label }] of Object.entries(fields)) {
            const field = joint.inputs[key];
            const unit = units.unit(field.quantity, system);
            label.textContent = field.label + (unit ? " (" + unit + ")" : "") + (field.optional ? " · optional" : "");
            input.value = model[key] === null ? "" : String(units.fromModel(model[key], field.quantity, system));
        }
        fieldErrors();
    }

    function validateDraft(focusError = false) {
        const model = { ...active().model };
        for (const key of draft) {
            const { input } = fields[key];
            const field = joint.inputs[key];
            model[key] = input.validity.badInput ? NaN : input.value === "" && field.optional ? null
                : units.toModel(input.valueAsNumber, field.quantity, system);
        }
        let result;
        try {
            result = joint.solve(model);
        } catch (error) {
            fieldErrors(error.fields);
            byId("editStatus").textContent = error.message;
            if (focusError && error.fields) {
                const key = Object.keys(error.fields)[0];
                select(joint.inputs[key].group);
                fields[key].input.focus();
            }
            return null;
        }
        fieldErrors();
        byId("editStatus").textContent = "";
        return { model, result };
    }

    function discard() {
        const key = [...draft].at(-1);
        if (!key) return;
        draft.clear();
        byId("editStatus").textContent = "";
        renderFields();
        renderResults();
        select(joint.inputs[key].group);
        fields[key].input.focus();
    }
    byId("discard").addEventListener("click", discard);

    function renderResults() {
        const config = active();
        const result = draft.size ? null : config.result;
        const blocked = Boolean(draft.size);
        drawing.update(results.diagramData(config.model, result, system));
        byId("resultStatus").textContent = result ? joint.states[result.state] + " · " + results.proofStatus(result)
            : blocked ? "Solve the joint to apply input edits, or discard them." : "Solve the joint to refresh results.";
        const metrics = [];
        if (result) {
            for (const [key, field] of Object.entries(joint.quantities)) {
                const block = make("div");
                const value = result[key];
                block.append(make("dt", field.label), make("dd", value === null
                    ? key === "torque" ? "Not requested" : "Outside model"
                    : units.format(value, field.quantity, system)));
                metrics.push(block);
            }
        }
        byId("resultValues").replaceChildren(...metrics);
        const comparison = results.comparison(project, system, blocked ? config.id : null);
        byId("comparisonTitle").textContent = comparison.caption;
        byId("comparison").replaceChildren(table(comparison, true));
        for (const id of ["units", "configuration", "duplicate", "baseline", "remove", "reload", "import", "save", "export",
            "configName", "projectName", "loadExample"]) byId(id).disabled = blocked;
        byId("duplicate").disabled ||= project.configurations.length >= projects.maximumConfigurations;
        byId("baseline").disabled ||= config.id === project.baselineId;
        byId("remove").disabled ||= config.id === project.baselineId;
        byId("discard").hidden = !blocked;
        byId("addReport").disabled = !result;
        byId("runSweep").disabled = !result;
        byId("sweepResults").hidden = blocked;
        byId("sweepStatus").hidden = blocked;
    }

    function renderProject() {
        const config = active();
        const selector = byId("configuration");
        selector.replaceChildren(...project.configurations.map(item => {
            const option = make("option", item.name + (item.id === project.baselineId ? " (baseline)" : ""));
            option.value = item.id;
            return option;
        }));
        selector.value = config.id;
        byId("configName").value = config.name;
        byId("projectName").value = project.title;
        renderFields();
        renderResults();
    }

    byId("analysisForm").addEventListener("submit", event => {
        event.preventDefault();
        const solved = validateDraft(true);
        if (!solved) return;
        const config = active();
        if ([...draft].some(key => solved.model[key] !== config.model[key])) {
            config.model = Object.freeze(solved.model);
            clearSweep();
        }
        config.result = Object.freeze(solved.result);
        draft.clear();
        renderFields();
        renderResults();
    });

    function clearSweep() {
        sweep = null;
        byId("sweepStatus").textContent = "";
        byId("sweepResults").replaceChildren();
    }

    function resetSweep() {
        clearSweep();
        const { model } = active();
        const { separation } = joint.solve(model);
        const end = Math.max(separation, model.service, 1);
        byId("sweepStart").value = "0";
        byId("sweepEnd").value = String(units.fromModel(end <= Number.MAX_VALUE / 1.5 ? 1.5 * end : end, "force", system));
        byId("sweepCount").value = "9";
        byId("sweepForm").querySelectorAll("[data-force-unit]").forEach(node =>
            node.textContent = "(" + units.unit("force", system) + ")");
    }

    function switchConfiguration() {
        byId("reportStatus").textContent = "";
        byId("configStatus").textContent = "";
        resetSweep();
        renderProject();
    }

    byId("units").addEventListener("change", event => {
        const previous = system;
        system = event.target.value;
        for (const id of ["sweepStart", "sweepEnd"]) {
            const field = byId(id);
            if (field.value !== "") field.value = String(units.fromModel(units.toModel(field.valueAsNumber, "force", previous), "force", system));
        }
        byId("sweepForm").querySelectorAll("[data-force-unit]").forEach(node =>
            node.textContent = "(" + units.unit("force", system) + ")");
        renderFields();
        renderResults();
        if (sweep) renderSweep();
    });
    byId("configuration").addEventListener("change", event => {
        project.activeId = event.target.value;
        switchConfiguration();
    });
    byId("duplicate").addEventListener("click", () => {
        projects.duplicate(project);
        switchConfiguration();
        byId("configName").focus();
    });
    byId("configName").addEventListener("change", event => {
        const name = event.target.value.trim();
        if (projects.validName(name)) {
            active().name = name;
            byId("configStatus").textContent = "";
        } else {
            byId("configStatus").textContent = "Enter a configuration name of 1–70 characters.";
        }
        renderProject();
    });
    byId("baseline").addEventListener("click", () => {
        project.baselineId = project.activeId;
        renderProject();
    });
    byId("remove").addEventListener("click", () => {
        if (!root.confirm("Delete " + active().name + "?")) return;
        project.configurations = project.configurations.filter(config => config.id !== project.activeId);
        project.activeId = project.baselineId;
        switchConfiguration();
    });

    function renderSweep() {
        const force = " (" + units.unit("force", system) + ")";
        const charts = [["bolt", "Bolt force" + force], ["compression", "Member compression" + force]].map(([key, label]) => {
            const wrap = make("div");
            wrap.className = "joint-plot";
            wrap.tabIndex = 0;
            wrap.setAttribute("role", "region");
            wrap.setAttribute("aria-label", label + " against tensile service load");
            const chart = {
                title: joint.quantities[key].label, xLabel: "Tensile service load" + force, yLabel: label,
                points: sweep.map(row => ({
                    x: units.fromModel(row.service, "force", system),
                    y: row[key] === null ? null : units.fromModel(row[key], "force", system)
                }))
            };
            const { points } = chart;
            const first = points[0].x, last = points.at(-1).x;
            if (Number.isFinite(last) && last > first && points.every(point => point.y === null || Number.isFinite(point.y))) {
                wrap.append(root.FormulaFoundryChart.createLineChart(document, chart, { missingLabel: "Outside joint model" }));
            } else {
                wrap.textContent = "Plot range is unavailable in these display units. See the sample table below.";
            }
            return wrap;
        });
        byId("sweepResults").replaceChildren(...charts, table(results.sweepTable(sweep, system)));
    }

    byId("sweepForm").addEventListener("input", clearSweep);
    byId("sweepForm").addEventListener("submit", event => {
        event.preventDefault();
        if (!active().result || draft.size) return;
        clearSweep();
        try {
            const load = id => units.toModel(byId(id).valueAsNumber, "force", system);
            sweep = joint.sweep(active().model, load("sweepStart"), load("sweepEnd"), byId("sweepCount").valueAsNumber);
            renderSweep();
            const separation = make("span", units.format(active().result.separation, "force", system) + ".");
            byId("sweepStatus").replaceChildren(sweep.length + " evaluated loads. Separation limit: ", separation);
        } catch (error) {
            clearSweep();
            byId("sweepStatus").textContent = error.message;
        }
    });

    byId("projectName").addEventListener("change", event => {
        const title = event.target.value.trim();
        if (projects.validName(title)) {
            project.title = title;
            byId("saveStatus").textContent = "";
        } else {
            byId("saveStatus").textContent = "Enter a project name of 1–70 characters.";
        }
        event.target.value = project.title;
    });

    const saveStatus = text => { byId("saveStatus").textContent = text; };
    const reportStatus = text => { byId("reportStatus").textContent = text; };
    function restore(source, message) {
        project = projects.parse(source);
        switchConfiguration();
        saveStatus(message);
    }

    byId("save").addEventListener("click", () => {
        try {
            root.localStorage.setItem(projects.storageKey, projects.serialize(project));
            saveStatus("Project saved in this browser.");
        } catch {
            saveStatus("Local storage is unavailable. Export workflow JSON to keep a copy.");
        }
    });
    byId("reload").addEventListener("click", () => {
        try {
            const saved = root.localStorage.getItem(projects.storageKey);
            if (saved && root.confirm("Replace the open project with the local save?")) restore(saved, "Local project reloaded.");
            if (!saved) saveStatus("No local project has been saved.");
        } catch (error) { saveStatus("Could not reload the project. " + error.message); }
    });
    byId("export").addEventListener("click", () => {
        const file = new Blob([projects.serialize(project)], { type: "application/json" });
        const url = root.URL.createObjectURL(file);
        const link = make("a");
        link.href = url;
        link.download = "bolted-joint-project.json";
        link.click();
        root.setTimeout(() => root.URL.revokeObjectURL(url), 1000);
        saveStatus("Workflow JSON exported.");
    });
    byId("import").addEventListener("click", () => byId("projectFile").click());
    byId("projectFile").addEventListener("change", async event => {
        const [file] = event.target.files;
        event.target.value = "";
        if (!file) return;
        try {
            if (file.size > projects.maximumSize) throw new Error("Workflow JSON must fit within 64 KiB.");
            const imported = projects.parse(await file.text());
            if (draft.size) throw new Error("Finish or discard input edits before importing.");
            if (!root.confirm("Replace the open project with " + imported.title + "?")) return;
            project = imported;
            switchConfiguration();
            saveStatus("Workflow project imported.");
        } catch (error) { saveStatus("Import failed. " + error.message); }
    });

    byId("addReport").addEventListener("click", () => {
        if (draft.size || !active().result) return;
        const saved = root.FormulaFoundryReport.addSnapshot(results.snapshot(project, system, sweep));
        reportStatus(saved.ok ? saved.persisted ? "Added to Project Report." : "Added for this session only. Local storage is unavailable."
            : saved.error);
    });

    byId("loadExample").addEventListener("click", () => {
        if (!root.confirm("Replace the active configuration with the worked example inputs?")) return;
        active().model = Object.freeze(joint.example());
        active().result = Object.freeze(joint.solve(active().model));
        switchConfiguration();
        byId("results").scrollIntoView();
    });

    byId("assumptions").replaceChildren(...joint.assumptions.map(text => make("li", text)));
    select("bolt");
    try {
        const saved = root.localStorage.getItem(projects.storageKey);
        if (saved) restore(saved, "Opened locally saved project.");
    } catch (error) { saveStatus("Could not open a local project. " + error.message); }
    resetSweep();
    renderProject();
})(window, document);
