(() => {
    "use strict";
    const core = ConnectedProjects;
    const key = "formulaFoundry.connectedProjects";
    const $ = selector => document.querySelector(selector);
    const status = message => { $("#status").textContent = message; };
    const metadata = $("#metadata");
    const dialog = $("#projects dialog");
    let projects = [], current, stored, pending;
    const comparisons = {};

    function attempt(action) {
        try { action(); }
        catch (error) { status(error.message); }
    }

    // Validate before publishing. Keep a usable export in memory if storage fails.
    function save(next) {
        const list = projects.filter(p => p.id !== next.id).concat(next);
        const raw = JSON.stringify(list);
        core.library(raw);
        const switching = current?.id !== next.id;
        projects = list;
        current = next;
        render(switching);
        try {
            if (localStorage.getItem(key) !== stored) throw new Error();
            localStorage.setItem(key, raw);
            stored = raw;
            status("Saved in this browser.");
        } catch {
            status("Storage unavailable or changed elsewhere. Changes are in memory only. Export JSON before leaving.");
        }
    }

    function edit(change) {
        const next = structuredClone(current);
        change(next);
        save(next);
    }

    const format = item => [item.value, item.unit].join(" ").trim();
    function snapshot(kind, entry) {
        const pair = current[kind];
        const state = core.freshness(pair, entry);
        const destination = kind === "shaft" ? "Bearing life" : "Pump power";
        const method = [
            current.title + " · " + current.id,
            entry.name + " (" + entry.configurationId + ") · " + entry.sourceId + " r" + entry.sourceRevision,
            "→ " + destination + " · " + entry.destinationId + " r" + entry.acceptedRevision,
            state
        ].join("\n");
        const inputs = entry.transfers.map(t => ({
            label: t.quantity + " · " + t.field + " → " + t.destinationField, value: t.value, unit: t.unit
        }));
        if (kind === "shaft") {
            inputs.push({ label: "Dynamic rating C", value: entry.settings.rating, unit: "N" });
            if (entry.settings.speed) inputs.push({ label: "Speed", value: entry.settings.speed, unit: "rpm" });
        }
        return { calculatorId: "connected-projects", path: "projects.html", calculatorName: destination,
            title: destination + " · " + current.title, method, inputs, outputs: entry.outputs,
            assumptions: entry.assumptions, warnings: state === "Current" ? [] : [state] };
    }

    function describe(data) {
        return [data.method, ...data.inputs.concat(data.outputs).map(item => item.label + " = " + format(item)),
            ...data.assumptions].join("\n");
    }

    const assistant = setupAssistant({
        project: () => current, adopt: result => edit(p => core.adopt(p, result)), download, describe
    });

    function node(tag, text, className) {
        const element = document.createElement(tag);
        element.textContent = text;
        if (className) element.className = className;
        return element;
    }

    function comparisonRow(label, headings, cells, kind = "quantity") {
        const row = node("li", "", "comparison-row comparison-" + kind);
        row.append(node("h4", label));
        const values = document.createElement("dl");
        headings.forEach((heading, index) => {
            const group = document.createElement("div");
            const cell = node("dd", cells[index], heading === "Change" ? "comparison-change" : "");
            const number = heading === "Difference" && cells[index].match(/^[+−-]?\d\S*/)?.[0];
            if (number) {
                cell.replaceChildren(node("span", number, "comparison-signed-value"), cells[index].slice(number.length));
            }
            group.append(node("dt", heading), cell);
            values.append(group);
        });
        row.append(values);
        return row;
    }

    function comparisonPanel(kind) {
        const api = RevisionComparison;
        const panel = $("#revision-comparison-template").content.firstElementChild.cloneNode(true);
        const find = name => panel.querySelector(".comparison-" + name);
        const before = find("before"), after = find("after");
        let selected, destination;

        function show() {
            const results = find("results"), feedback = find("status");
            selected = null;
            results.replaceChildren();
            find("actions").hidden = true;
            feedback.textContent = "";
            if (!before.value || !after.value) return;
            try {
                selected = api.compare(...[before, after].map(control =>
                    api.projectRevision(current, kind, Number(control.value))));
            } catch (error) {
                feedback.textContent = error.message;
                return;
            }
            const references = node("dl", "", "comparison-references");
            for (const [label, revision] of [["Before", selected.before], ["After", selected.after]]) {
                const group = document.createElement("div");
                group.append(node("dt", label), node("dd", "Accepted r" + revision.revision
                    + " · Source r" + revision.sourceRevision), node("dd", revision.freshness
                    + " · Solver " + (revision.solverVersion ?? "unknown")));
                references.append(group);
            }
            const ids = node("details", "", "comparison-ids");
            ids.append(node("summary", "Revision references"), node("p", [
                "Project · " + selected.before.projectId,
                "Source · " + selected.before.sourceId,
                "Destination · " + selected.before.destinationId,
                "Before · " + selected.before.name + " · " + selected.before.configurationId,
                "After · " + selected.after.name + " · " + selected.after.configurationId
            ].join("\n")));
            const fields = node("ul", "", "comparison-rows");
            for (const row of selected.fields) {
                fields.append(comparisonRow(row.label, ["Before", "After", "Difference", "Change"], api.fieldCells(row)));
            }
            const assumptions = node("ul", "", "comparison-rows");
            for (const row of selected.assumptions) {
                if (row.state === "Unchanged") {
                    assumptions.append(comparisonRow(row.label, ["Both revisions"], [row.before.value], "assumption"));
                } else {
                    assumptions.append(comparisonRow(row.label, ["Before", "After", "Change"], [
                        row.before?.value ?? "Unavailable", row.after?.value ?? "Unavailable", row.state
                    ], "assumption"));
                }
            }
            results.append(references, ids, node("h3", "Compared quantities"), fields, node("h3", "Assumptions"), assumptions);
            feedback.textContent = "Comparing r" + selected.before.revision + " to r" + selected.after.revision + "."
                + (selected.sourceIssue ? " " + selected.sourceIssue + "." : "");
            find("actions").hidden = false;
        }

        before.onchange = after.onchange = show;
        find("swap").onclick = () => {
            [before.value, after.value] = [after.value, before.value];
            show();
        };
        find("capture").onclick = () => attempt(() => {
            const result = FormulaFoundryReport.addSnapshot(api.snapshot(current.title, selected));
            status(result.error || (result.persisted ? "Comparison snapshot saved." : "Report storage unavailable."));
        });
        $("#" + kind + " .history").before(panel);
        return (pair, reset) => {
            const count = pair.accepted.length;
            const choices = reset || destination !== pair.destinationId ? [] : [before.value, after.value];
            if (reset || destination !== pair.destinationId) panel.open = false;
            destination = pair.destinationId;
            find("empty").hidden = count >= 2;
            find("controls").hidden = count < 2;
            for (const [index, control] of [before, after].entries()) {
                control.replaceChildren(...pair.accepted.slice().reverse().map(entry =>
                    new Option("r" + entry.acceptedRevision + " · Source r" + entry.sourceRevision,
                        entry.acceptedRevision)));
                control.value = count >= 2 ? (choices[index] || count - 1 + index) : "";
            }
            show();
        };
    }

    for (const kind of core.kinds) comparisons[kind] = comparisonPanel(kind);

    function render(reset = true) {
        assistant.render(current, reset);
        $("#library").replaceChildren(...projects.map(p => new Option(p.title, p.id, false, p === current)));
        $("#identity").textContent = "Project ID · " + current.id;
        if (reset) {
            for (const field of metadata.querySelectorAll("[name]")) field.value = current[field.name];
        }
        for (const kind of core.kinds) {
            const section = $("#" + kind);
            const pair = current[kind];
            const latest = pair.sources.length;
            const active = latest && !pair.deleted;
            const form = section.querySelector("form");
            const last = pair.accepted.at(-1);
            if (reset) {
                form.reset();
                for (const [name, value] of Object.entries(last?.settings ?? {})) form.elements[name].value = value ?? "";
            }
            section.querySelector(".example").disabled = false;
            section.querySelector("[type=file]").disabled = false;
            section.querySelector(".delete").disabled = !active;
            form.querySelector("button").disabled = !active;
            let summary = pair.deleted ? "Source deleted · retained through r" + latest : "No source saved";
            if (active) {
                const { name, result } = core.source(kind, pair.sources.at(-1));
                summary = name + " · r" + latest + "\n" + (kind === "shaft"
                    ? "A = " + result.reactions.a.resultant + " N · B = " + result.reactions.b.resultant + " N"
                    : result.conditions.flow + " m³/s · required rise " + result.totals.pumpPressure + " Pa");
            }
            section.querySelector(".source").textContent = summary + "\nSource · " + pair.sourceId;
            comparisons[kind](pair, reset);
            const history = section.querySelector(".history");
            history.textContent = last ? "" : "No accepted destination yet.";
            for (const entry of pair.accepted.slice().reverse()) {
                const data = snapshot(kind, entry);
                const article = document.createElement("article");
                article.textContent = (last === entry ? "Accepted" : "Superseded") + "\n" + describe(data);
                if (last === entry) {
                    const button = document.createElement("button");
                    button.textContent = "Add to Project Report";
                    button.onclick = () => attempt(() => {
                        const result = FormulaFoundryReport.addSnapshot(data);
                        status(result.error || (result.persisted ? "Report snapshot saved." : "Report storage unavailable."));
                    });
                    article.append(document.createElement("br"), button);
                }
                history.append(article);
            }
        }
    }

    function upload(input, handle) {
        input.onchange = async () => {
            const file = input.files[0], target = current;
            input.value = "";
            if (!file) return;
            try {
                if (file.size > core.limit * 4) throw new Error("File too large.");
                const raw = await file.text();
                if (target !== current) throw new Error("Project changed. Select the file again.");
                handle(raw);
            } catch (error) { status(error.message); }
        };
    }

    upload($("#import"), raw => {
        const p = core.validate(JSON.parse(raw));
        if (projects.some(other => other.id === p.id) &&
            !confirm("Replace this local project and all its revisions with the imported copy?")) return;
        save(p);
        render();
    });
    $("#new").onclick = () => attempt(() => save(core.create()));
    $("#library").onchange = event => {
        current = projects.find(p => p.id === event.target.value);
        render();
    };
    metadata.onsubmit = event => {
        event.preventDefault();
        attempt(() => edit(p => Object.assign(p, Object.fromEntries(new FormData(metadata)))));
    };
    $("#export").onclick = () => download(current, current.id);
    function download(data, name) {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
        link.download = name + ".json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }

    for (const kind of core.kinds) {
        const section = $("#" + kind);
        const append = file => edit(p => {
            p[kind].sources.push(file);
            p[kind].deleted = false;
        });
        upload(section.querySelector("[type=file]"), append);
        section.querySelector(".example").onclick = () => attempt(() => {
            const value = section.querySelector("input").valueAsNumber;
            if (!(value > 0)) throw new Error("Enter a positive example input.");
            append(core.example(kind, value));
        });
        section.querySelector(".delete").onclick = () => attempt(() => edit(p => { p[kind].deleted = true; }));
        section.querySelector("form").onsubmit = event => {
            event.preventDefault();
            attempt(() => {
                const settings = {};
                for (const field of event.target.elements) {
                    if (field.name) settings[field.name] = field.type === "number" ? (field.value ? field.valueAsNumber : null) : field.value;
                }
                const pair = current[kind];
                const entry = core.proposal(current, kind, pair.sources.length, settings, pair.accepted.length + 1);
                const previous = pair.accepted.at(-1);
                $("#proposal").textContent = (previous ? "Previous destination\n" + describe(snapshot(kind, previous)) :
                    "Empty destination") + "\n\nProposed destination\n" + describe(snapshot(kind, entry));
                pending = { kind, entry, project: current };
                dialog.returnValue = "";
                dialog.showModal();
            });
        };
    }
    dialog.onclose = () => {
        if (dialog.returnValue === "confirm" && pending.project === current) {
            attempt(() => edit(p => p[pending.kind].accepted.push(pending.entry)));
        }
        pending = null;
    };
    try {
        stored = localStorage.getItem(key);
        projects = core.library(stored ?? "[]");
    } catch {
        stored = undefined;
        status("Cannot read project storage. Export any new work before leaving.");
    }
    if (!projects.length) projects.push(core.create());
    current = projects.at(-1);
    render();
})();
