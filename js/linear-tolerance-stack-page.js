(function (root) {
    "use strict";

    const document = root.document;
    const stack = root.LinearToleranceStack;
    const projects = root.LinearToleranceStackProject;
    const results = root.LinearToleranceStackResults;
    const reports = root.FormulaFoundryReport;
    const diagrams = root.FormulaFoundryCalculatorDiagrams;
    const get = id => document.getElementById("stack" + id);
    const fields = [...document.querySelectorAll("[data-stack-field]")];
    const activeRows = () => project[project.active];
    const say = (id, text) => {
        if (get(id).textContent !== text) get(id).textContent = text;
    };

    let project = projects.fresh();
    let selected = 0;
    let solved = null;

    function readLocal() {
        const source = root.localStorage.getItem(projects.storageKey);
        return source === null ? null : projects.parse(source);
    }

    function node(tag, text) {
        const element = document.createElement(tag);
        if (text !== undefined) element.textContent = text;
        return element;
    }

    function rowLabel(row, index) {
        const sign = { 1: "+ →", "-1": "− ←" }[row.direction] || "?";
        return (index + 1) + ". " + (row.name.trim() || "Unnamed dimension") + " " + sign;
    }

    function syncPicker() {
        [...get("Rows").children].forEach((button, index) => {
            button.textContent = rowLabel(activeRows()[index], index);
            button.setAttribute("aria-pressed", index === selected);
        });
    }

    function renderEditor() {
        const row = activeRows()[selected];
        for (const input of fields) {
            const value = row[input.dataset.stackField];
            input.value = Number.isNaN(value) || (input.id === "stackDirection" && value === 0) ? "" : value;
        }
        say("RowTitle", "Edit dimension " + (selected + 1));
        get("MoveUp").disabled = selected === 0;
        get("MoveDown").disabled = selected === activeRows().length - 1;
        get("RemoveRow").disabled = activeRows().length === 1;
        syncPicker();
    }

    function select(index, focus = false) {
        if (index !== selected) {
            selected = index;
            renderEditor();
            renderChain();
        }
        if (focus) get("Rows").children[index].focus({ preventScroll: true });
    }

    function renderRows() {
        get("Rows").replaceChildren(...activeRows().map((row, index) => {
            const button = node("button");
            button.type = "button";
            button.className = "secondary-button";
            button.setAttribute("aria-controls", "stackEditor");
            button.addEventListener("click", () => select(index));
            return button;
        }));
        get("AddRow").disabled = activeRows().length >= stack.maximumRows;
    }

    function renderChain() {
        const rows = activeRows();
        get("Chain").replaceChildren();
        if (solved) get("Chain").append(root.LinearToleranceStackDiagram.chain(document, rows, solved, selected));
    }

    function pairs(items) {
        return items.flatMap(([label, value]) => [node("dt", label), node("dd", value)]);
    }

    function metrics(result) {
        return results.quantities.map(([label, key]) => [label, results.quantity(result[key], project.displayUnit)]);
    }

    function card(title, items) {
        const wrapper = node("div");
        const list = node("dl");
        list.append(...pairs(items));
        wrapper.append(node("h3", title), list);
        return wrapper;
    }

    function attempt(rows) {
        try {
            return { result: stack.solve(rows) };
        } catch (error) {
            return { error: error.message };
        }
    }

    function render() {
        const checked = { baseline: attempt(project.baseline) };
        if (project.alternative) checked.alternative = attempt(project.alternative);
        const current = checked[project.active];
        solved = current.result || null;
        renderChain();
        say("Status", solved ? stack.states[solved.state] : current.error);
        get("Results").replaceChildren(...(solved ? metrics(solved).map(item => {
            const wrapper = node("div");
            wrapper.append(...pairs([item]));
            return wrapper;
        }) : []));
        get("Interval").hidden = !solved;
        get("GapGraphic").replaceChildren();
        get("Endpoints").hidden = !solved;
        get("Contributions").replaceChildren();
        if (solved) {
            diagrams.mount(get("GapGraphic"), projects.workflowId, results.intervalModel(solved));
            const cards = solved.details.map((detail, index) => {
                const [minimum, maximum, width] = results.endpointSummary(detail, project.displayUnit);
                return card(rowLabel(activeRows()[index], index), [
                    ["Minimum gap endpoint", minimum], ["Maximum gap endpoint", maximum], ["Contribution width", width]
                ]);
            });
            get("Contributions").append(...cards);
        }
        get("Report").disabled = !solved;
        get("ComparisonSection").hidden = !project.alternative;
        get("Comparison").replaceChildren();
        if (project.alternative) {
            for (const [configuration, { result, error }] of Object.entries(checked)) {
                get("Comparison").append(card(results.names[configuration], result
                    ? [["Classification", stack.states[result.state]], ...metrics(result)]
                    : [["Inputs", error]]));
            }
        }
    }

    function resetSelection(index = 0) {
        selected = index;
        get("DisplayUnit").value = project.displayUnit;
        get("Configuration").options[1].disabled = !project.alternative;
        get("Configuration").value = project.active;
        get("Duplicate").disabled = Boolean(project.alternative);
        get("RemoveAlternative").hidden = !project.alternative;
        renderRows();
        renderEditor();
        render();
    }

    for (const input of fields) {
        input.addEventListener(input.tagName === "SELECT" ? "change" : "input", () => {
            const key = input.dataset.stackField;
            const row = activeRows()[selected];
            if (input.type === "number") row[key] = input.valueAsNumber;
            else if (key === "direction") row[key] = Number(input.value);
            else row[key] = input.value;
            syncPicker();
            render();
        });
    }

    get("Chain").addEventListener("click", event => {
        const lane = event.target.closest("[data-stack-lane]");
        if (lane) select(Number(lane.dataset.stackLane), true);
    });
    get("DisplayUnit").addEventListener("change", event => {
        project.displayUnit = event.target.value;
        render();
    });
    get("Configuration").addEventListener("change", event => {
        project.active = event.target.value;
        resetSelection();
    });
    get("Duplicate").addEventListener("click", () => {
        project.alternative = project.baseline.map(row => ({ ...row }));
        project.active = "alternative";
        resetSelection(selected);
        get("Configuration").focus();
    });
    get("RemoveAlternative").addEventListener("click", () => {
        project.alternative = null;
        project.active = "baseline";
        resetSelection();
        get("Configuration").focus();
    });
    get("AddRow").addEventListener("click", () => {
        const rows = activeRows();
        rows.push({ name: "", direction: 0, unit: project.displayUnit, nominal: NaN, lower: NaN, upper: NaN });
        resetSelection(rows.length - 1);
        get("Name").focus();
    });
    get("RemoveRow").addEventListener("click", () => {
        const rows = activeRows();
        rows.splice(selected, 1);
        resetSelection(Math.min(selected, rows.length - 1));
        select(selected, true);
    });
    for (const [id, offset] of [["MoveUp", -1], ["MoveDown", 1]]) {
        get(id).addEventListener("click", () => {
            const rows = activeRows();
            const next = selected + offset;
            [rows[selected], rows[next]] = [rows[next], rows[selected]];
            resetSelection(next);
            if (get(id).disabled) select(next, true);
        });
    }
    get("Example").addEventListener("click", () => {
        project[project.active] = stack.example();
        resetSelection();
        get("RowTitle").scrollIntoView({ block: "nearest" });
        get("Name").focus({ preventScroll: true });
    });

    get("Save").addEventListener("click", () => {
        try {
            root.localStorage.setItem(projects.storageKey, projects.serialize(project));
            say("ProjectStatus", "Workflow saved in this browser.");
        } catch (error) {
            say("ProjectStatus", "Save failed. " + error.message);
        }
    });
    get("Reload").addEventListener("click", () => {
        try {
            const saved = readLocal();
            if (!saved) throw new Error("No local workflow has been saved.");
            project = saved;
            resetSelection();
            say("ProjectStatus", "Local workflow loaded.");
        } catch (error) {
            say("ProjectStatus", "Reload failed. " + error.message);
        }
    });
    get("Export").addEventListener("click", () => {
        try {
            const source = projects.serialize(project);
            const url = root.URL.createObjectURL(new Blob([source], { type: "application/json" }));
            const link = node("a");
            link.href = url;
            link.download = "linear-tolerance-stack.json";
            link.click();
            root.setTimeout(() => root.URL.revokeObjectURL(url), 1000);
            say("ProjectStatus", "Workflow JSON exported.");
        } catch (error) {
            say("ProjectStatus", "Export failed. " + error.message);
        }
    });
    get("Import").addEventListener("click", () => get("File").click());
    get("File").addEventListener("change", async event => {
        const file = event.target.files[0];
        event.target.value = "";
        if (!file) return;
        try {
            if (file.size > projects.maximumSize) throw new Error("Workflow JSON must fit within 64 KiB.");
            project = projects.parse(await file.text());
            resetSelection();
            say("ProjectStatus", "Workflow JSON imported.");
        } catch (error) {
            say("ProjectStatus", "Import failed. " + error.message);
        }
    });
    get("Report").addEventListener("click", () => {
        if (!solved) return;
        const saved = reports.addSnapshot(results.snapshot(project, solved));
        say("ReportStatus", saved.ok
            ? (saved.persisted ? "Snapshot added to Project Report." : "Report storage is unavailable in this browser.")
            : saved.error);
    });

    get("Assumptions").append(...stack.assumptions.map(assumption => node("li", assumption)));
    say("Precision", results.precision);
    try {
        project = readLocal() || project;
    } catch (error) {
        say("ProjectStatus", "Local workflow could not be loaded. " + error.message);
    }
    resetSelection();
})(window);
