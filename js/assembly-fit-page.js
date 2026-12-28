(function (root) {
    "use strict";
    const studio = root.AssemblyFit;
    const files = root.AssemblyProject;
    const legacy = root.LinearToleranceStackProject;
    const diagrams = root.FormulaFoundryCalculatorDiagrams;
    const get = id => document.getElementById(id);
    const node = (tag, text = "") => Object.assign(document.createElement(tag), { textContent: text });
    const active = () => project[project.active];
    const drafts = new Map();
    const units = { mm: "mm", in: "in" };
    let project, selected;
    const captions = {
        single: "Check diametral and radial clearance.",
        plates: "Find the allowable center offset.",
        stepped: "Trace the tip to the shoulder seat.",
        axial: "Sum signed shaft and spacer lengths."
    };

    function thumbnail(type) {
        const g = root.FormulaFoundryDiagram.scene(document, { size: [210, 90], label: studio.names[type] });
        const sleeve = (x, w, r) => {
            g.hatchRect(x, 6, w, 39 - r);
            g.hatchRect(x, 45 + r, w, 39 - r);
        };
        if (type === "axial") {
            g.rect(10, 38, 186, 14, "ff-accent-body");
            g.rect(25, 14, 24, 62, "ff-accent-body");
            sleeve(49, 93, 9);
            sleeve(160, 18, 9);
            g.arrow(142, 12, 160, 12, { kind: "motion" });
        } else if (type === "stepped") {
            sleeve(28, 70, 27);
            sleeve(98, 90, 16);
            g.rect(8, 22, 90, 46, "ff-accent-body");
            g.rect(98, 33, 77, 24, "ff-accent-body");
            g.hatchRect(188, 6, 12, 78);
        } else {
            if (type === "single") sleeve(37, 136, 23);
            else { sleeve(25, 60, 23); sleeve(125, 60, 20); }
            g.rect(6, 29, 198, 32, "ff-accent-body");
        }
        g.centerline(0, 45, 210, 45);
        return g.svg;
    }

    for (const [type, title] of Object.entries(studio.names)) {
        const button = node("button");
        button.dataset.template = type;
        button.append(thumbnail(type), node("strong", title), node("small", captions[type]));
        button.onclick = () => open(drafts.get(type) || files.fresh(type));
        get("templates").append(button);
    }

    function open(next, push = true) {
        project = next;
        selected = push ? null : history.state?.selected;
        get("choose").hidden = true;
        get("bench").hidden = false;
        get("fileStatus").textContent = "";
        if (push) history.pushState({ project }, "", "?template=" + active().type);
        render();
        get("templateName").focus({ preventScroll: true });
        root.scrollTo(0, 0);
    }

    function route() {
        const type = new URLSearchParams(location.search).get("template");
        if (Object.hasOwn(studio.names, type)) {
            let next = history.state?.project;
            if (!next && type === "axial") {
                try {
                    const source = localStorage.getItem(legacy.storageKey);
                    if (source) next = files.parse(source);
                } catch { /* Explicit restore also shows validation errors. */ }
            }
            open(next || files.fresh(type), false);
        } else {
            get("choose").hidden = false;
            get("bench").hidden = true;
            if (type) get("fileStatus").textContent = "Unknown template.";
        }
    }
    root.addEventListener("popstate", route);
    // Native history may restore form fields after popstate even if a different
    // feature previously owned the same editor. Rebind from the saved model.
    root.addEventListener("pageshow", event => {
        if (event.persisted && project && !get("bench").hidden) render();
    });
    get("back").onclick = () => {
        history.pushState(null, "", location.pathname);
        route();
        root.scrollTo(0, 0);
    };

    function field(host, id, title, object, key, choices, transform) {
        const label = node("label", title);
        const input = node(choices ? "select" : "input");
        if (choices) {
            for (const [value, text] of Object.entries(choices)) input.add(new Option(text, value));
        } else if (key !== "name") {
            input.inputMode = "decimal";
            input.maxLength = 80;
        } else input.maxLength = 60;
        input.id = id;
        input.value = Number.isNaN(object[key]) ? "" : object[key];
        input.addEventListener(choices ? "change" : "input", () => {
            object[key] = transform ? transform(input.value) : input.value;
            if (key === "mode") {
                if (object.mode === "minimum") delete object.max;
                else object.max = object.min;
                requirements();
                get("targetMode").focus();
            }
            refresh();
        });
        label.append(input);
        host.append(label);
    }

    function pair(host, first, second) {
        const row = node("div");
        row.className = "assembly-fields";
        field(row, ...first);
        field(row, ...second);
        host.append(row);
    }

    function action(host, title, click) {
        const button = node("button", title);
        button.type = "button";
        button.className = "secondary-button";
        button.onclick = click;
        host.append(button);
        return button;
    }

    function edit() {
        const host = get("editor"), data = active();
        host.replaceChildren();
        if (data.rows) {
            const index = data.rows.findIndex(row => row.id === selected);
            const row = data.rows[index];
            const number = text => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text.trim()) ? Number(text) : NaN;
            field(host, "rowName", "Dimension name", row, "name");
            field(host, "direction", "Direction", row, "direction", { 1: "+ Adds", "-1": "− Subtracts" }, Number);
            pair(host, ["nominal", "Nominal", row, "nominal", null, number], ["unit", "Input unit", row, "unit", units]);
            pair(host, ["lower", "Lower deviation", row, "lower", null, number], ["upper", "Upper deviation", row, "upper", null, number]);
            const actions = node("div");
            actions.className = "assembly-actions";
            action(actions, "Add dimension", () => {
                const id = "a" + (1 + Math.max(...data.rows.map(item => Number(item.id.slice(1)))));
                data.rows.push({ id, name: "Spacer", direction: -1, unit: "mm", nominal: 1, lower: 0, upper: 0 });
                selected = id;
                render();
            }).disabled = data.rows.length >= root.LinearToleranceStack.maximumRows;
            for (const [step, title] of [[-1, "Move earlier"], [1, "Move later"]]) {
                action(actions, title, () => {
                    data.rows.splice(index, 1);
                    data.rows.splice(index + step, 0, row);
                    render();
                }).disabled = !data.rows[index + step];
            }
            action(actions, "Remove", () => {
                data.rows.splice(index, 1);
                selected = data.rows[0].id;
                render();
            }).disabled = data.rows.length <= 1;
            host.append(actions);
        } else {
            const feature = data.features[selected];
            host.append(node("strong", studio.labels[selected]));
            field(host, "unit", "Input unit", feature, "unit", units);
            if (Object.hasOwn(feature, "nominal")) field(host, "nominal", "Nominal (optional)", feature, "nominal");
            pair(host, ["min", "Minimum", feature, "min"], ["max", "Maximum", feature, "max"]);
            host.append(node("small", "Use equal limits for a fixed value. Changing units reinterprets both limits."));
            action(host, "Fix at minimum", () => {
                feature.max = feature.min;
                get("max").value = feature.min;
                refresh();
            });
        }
    }

    function requirements() {
        const host = get("requirement"), data = active();
        host.replaceChildren();
        if (data.type === "single") {
            field(host, "targetMode", "Diametral clearance", data.target, "mode", { interval: "Interval", minimum: "Minimum" });
            field(host, "targetUnit", "Target unit", data.target, "unit", units);
            field(host, "target", "Target minimum", data.target, "min");
            if (data.target.mode === "interval") field(host, "targetMax", "Target maximum", data.target, "max");
        } else if (data.type === "axial") {
            field(host, "displayUnit", "Gap unit", data, "displayUnit", units);
            host.append(node("p", "Require a nonnegative gap. Zero is contact."));
        } else {
            if (data.type === "plates") {
                field(host, "placement", "Pin placement", data, "placement", { free: "Laterally free", first: "On first center" });
                host.append(node("p", "Use measured center displacement, not a true-position callout."));
            } else host.append(node("p", "Insert tip first. Both blind depth and projection start at the shoulder seat. Bottom clearance must be positive."));
            field(host, "target", data.type === "plates" ? "Minimum radial margin (mm)" : "Minimum bottom gap (mm)", data, "target");
        }
    }

    function select(id) {
        selected = id;
        edit();
        refresh();
        get(active().rows ? "rowName" : "min").focus();
    }

    function draw(data, result) {
        const host = get("section");
        if (data.rows) {
            const chain = root.LinearToleranceStackDiagram.chain(document, data.rows, result.chain,
                data.rows.findIndex(row => row.id === selected));
            chain.querySelectorAll("[data-stack-lane]").forEach(lane => {
                lane.dataset.feature = data.rows[lane.dataset.stackLane].id;
            });
            host.replaceChildren(chain, diagrams.render(document, legacy.workflowId, result.diagram));
        } else host.replaceChildren(diagrams.render(document, "assembly-fit-studio", result.diagram));
        for (const part of host.querySelectorAll("[data-feature]")) {
            part.setAttribute("aria-pressed", part.dataset.feature === selected);
            part.onclick = () => select(part.dataset.feature);
        }
    }

    function compare() {
        const host = get("compare");
        host.replaceChildren();
        get("comparison").hidden = !project.alternative;
        if (!project.alternative) return;
        const baseline = files.summary(project.baseline);
        for (const [name, lines] of [["Baseline", baseline], [project.name, files.summary(project.alternative)]]) {
            const block = node("div");
            block.append(node("h3", name));
            lines.forEach((line, i) => {
                const row = node("p", line);
                if (line !== baseline[i]) row.className = "changed";
                block.append(row);
            });
            host.append(block);
        }
    }

    function refresh() {
        const data = active();
        const buttons = get("parts").querySelectorAll("button");
        buttons.forEach((button, i) => {
            button.setAttribute("aria-pressed", button.dataset.id === selected);
            if (data.rows) {
                const row = data.rows[i];
                button.textContent = (i + 1) + ". " + row.name + (row.direction === 1 ? " + " : " − ")
                    + (Number.isFinite(row.nominal) ? row.nominal + " " + row.unit : "—");
            } else {
                const key = button.dataset.id;
                const { min, max, unit } = data.features[key];
                const limits = min === max ? min : min + " to " + max;
                button.replaceChildren(studio.labels[key], node("small", limits + " " + unit));
            }
        });
        get("saveStatus").textContent = "";
        const controls = ["copy", "addReport", "save", "export"];
        try {
            files.serialize(project);
            const result = studio.solve(data);
            draw(data, result);
            get("headline").replaceChildren(node("strong", result.state),
                node("p", result.metric + " · " + result.range.join(" to ") + " " + (result.unit || "mm")),
                node("p", files.requirement(data).replace(/ (mm|in)$/, " $1") + " · " + result.target),
                ...(data.type === "plates" ? [node("p", result.facts[0][1])] : []),
                node("p", result.control));
            get("facts").replaceChildren(...result.facts.map(([label, value, unit]) => {
                const block = node("div");
                block.append(node("dt", label), node("dd", value + (unit ? " " + unit : "")));
                return block;
            }));
            get("limits").replaceChildren(...result.assumptions.map(text => node("li", text)));
            get("error").textContent = "";
            get("assessment").hidden = false;
            get("config").disabled = false;
            get("discard").hidden = true;
            compare();
            controls.forEach(id => get(id).disabled = false);
            drafts.set(data.type, JSON.parse(JSON.stringify(project)));
            // A browser may rate-limit history updates. Keep calculation and
            // export available even when session history cannot be written.
            try { history.replaceState({ project, selected }, ""); } catch { /* optional persistence */ }
        } catch (error) {
            get("error").textContent = error.message;
            get("headline").replaceChildren();
            get("config").disabled = true;
            get("discard").hidden = !history.state?.project;
            get("section").replaceChildren(node("p", "Fix the inputs to update the section."));
            get("assessment").hidden = get("comparison").hidden = true;
            controls.forEach(id => get(id).disabled = true);
        }
    }

    function render() {
        const data = active();
        get("templateName").textContent = studio.names[data.type];
        get("config").value = project.active;
        get("config").options[1].disabled = !project.alternative;
        get("copy").hidden = !!project.alternative;
        get("nameField").hidden = project.active !== "alternative";
        get("altName").value = project.name;
        get("viewTitle").textContent = data.rows ? "Nominal chain and gap" : "Worst limits · mm";
        get("legend").textContent = ({
            single: "Coaxial section. Pin at maximum, bore at minimum. Small gaps may be invisible.",
            plates: "Worst sizes and offset. Shading shows the common center region. The end view rotates the offset horizontally. A pin without a valid axis illustrates conflict only.",
            stepped: "Axial lengths schematic. Top dimensions run from the entrance to the seat and then to the bottom. Lower dimensions show land and projection. Overlap at the seat position indicates conflict.",
            axial: "Select a numbered lane to edit. The diamond marks nominal gap on a separate scale."
        })[data.type] + (data.rows ? "" : " Copper labels mark controlling features. Labels rounded to six significant digits.");
        const parts = get("parts");
        parts.replaceChildren();
        const keys = data.rows ? data.rows.map(row => row.id) : Object.keys(data.features);
        if (!keys.includes(selected)) selected = keys[0];
        for (const id of keys) action(parts, studio.labels[id], () => select(id)).dataset.id = id;
        edit();
        requirements();
        refresh();
    }

    get("analysisForm").onsubmit = event => {
        event.preventDefault();
        refresh();
        get(get("error").textContent ? "error" : "headline").scrollIntoView();
    };
    get("discard").onclick = () => open(history.state.project, false);
    get("sample").onclick = () => {
        project[project.active] = studio.example(active().type);
        render();
    };
    get("config").onchange = event => { project.active = event.target.value; render(); };
    get("copy").onclick = () => {
        project.alternative = JSON.parse(JSON.stringify(project.baseline));
        project.active = "alternative";
        render();
    };
    get("altName").oninput = event => { project.name = event.target.value; refresh(); };
    get("save").onclick = () => {
        try {
            localStorage.setItem(files.storageKey, files.serialize(project));
            get("saveStatus").textContent = "Saved in this browser.";
        } catch { get("saveStatus").textContent = "Local save unavailable. Export the workflow to keep a copy."; }
    };
    get("export").onclick = () => {
        const link = node("a");
        link.href = URL.createObjectURL(new Blob([files.serialize(project)], { type: "application/json" }));
        link.download = "assembly-fit.json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
    get("addReport").onclick = () => {
        const saved = root.FormulaFoundryReport.addSnapshot(files.snapshot(project));
        get("saveStatus").textContent = saved.ok
            ? (saved.persisted ? "Snapshot added to Project Report." : "Report storage unavailable.") : saved.error;
    };
    for (const [id, key] of [["restore", files.storageKey], ["legacy", legacy.storageKey]]) {
        get(id).onclick = () => {
            try {
                const source = localStorage.getItem(key);
                if (!source) throw new Error("No local workflow found.");
                open(files.parse(source));
            } catch (error) { get("fileStatus").textContent = error.message; }
        };
    }
    try { get("legacy").hidden = !localStorage.getItem(legacy.storageKey); } catch { /* Import still works. */ }
    get("file").onchange = async event => {
        const file = event.target.files[0];
        if (!file) return;
        try {
            if (file.size > legacy.maximumSize) throw new Error("Workflow exceeds 64 KiB.");
            open(files.parse(await file.text()));
        } catch (error) { get("fileStatus").textContent = "Import failed. " + error.message; }
        event.target.value = "";
    };
    route();
})(window);
