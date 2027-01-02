// ======================================================
// Formula Foundry - Project Report workspace and printable document
// Renders the stored project (js/report-builder.js) as an editable
// on-screen workspace and a consolidated print-ready document.
// All user-supplied text is inserted with textContent (never as HTML).
// ======================================================
(function () {
    "use strict";

    const report = window.FormulaFoundryReport;
    const store = report.store;
    const doc = document;
    const MAX_PROJECT_FILE_BYTES = 32 * 1024 * 1024;

    const META_LABELS = [
        ["title", "Project title", "text"],
        ["number", "Project / reference number", "text"],
        ["customer", "Customer or organization", "text"],
        ["preparedBy", "Prepared by", "text"],
        ["date", "Date", "date"],
        ["revision", "Revision", "text"],
        ["scope", "Scope, requirements or design basis", "textarea"],
        ["notes", "General project notes", "textarea"]
    ];

    function el(tag, className, content) {
        const node = doc.createElement(tag);
        if (className) node.className = className;
        if (content !== undefined && content !== null) node.textContent = content;
        return node;
    }

    function setStatus(message) {
        doc.getElementById("reportStatus").textContent = message;
    }

    function bindText(selector, value) {
        doc.querySelectorAll(selector).forEach((node) => { node.textContent = value; });
    }

    function itemsTable(caption, items) {
        const wrapper = el("div", "report-table-wrap");
        const table = el("table", "report-table");
        table.appendChild(el("caption", null, caption));
        const head = el("tr");
        ["Quantity", "Value", "Unit"].forEach((name) => head.appendChild(el("th", null, name)));
        table.appendChild(el("thead")).appendChild(head);
        const body = el("tbody");
        items.forEach((item) => {
            const row = el("tr");
            row.appendChild(el("td", null, item.label));
            row.appendChild(el("td", "num", report.formatValue(item.value)));
            row.appendChild(el("td", null, item.unit));
            body.appendChild(row);
        });
        table.appendChild(body);
        wrapper.appendChild(table);
        return wrapper;
    }

    function dataTable(table, calculatorId) {
        const wrapper = el("div", "report-table-wrap");
        const node = el("table", "report-table report-data-table");
        const revisionQuantities = calculatorId === "connected-projects" && table.caption === "Compared quantities";
        if (revisionQuantities) {
            node.classList.add("report-revision-quantities");
            wrapper.classList.add("report-revision-scroll");
            wrapper.tabIndex = 0;
            wrapper.setAttribute("role", "region");
            wrapper.setAttribute("aria-label", table.caption + " scroll area");
        }
        if (calculatorId === "linear-tolerance-stack" && table.caption === "Ordered dimensions") {
            node.classList.add("report-axial-ordered");
        }
        const caption = el("caption", null, table.caption);
        if (revisionQuantities) {
            const hint = el("span", "report-revision-scroll-hint", "Scroll to see more columns.");
            hint.setAttribute("aria-hidden", "true");
            caption.appendChild(hint);
        }
        node.appendChild(caption);
        const head = el("tr");
        table.columns.forEach((name) => head.appendChild(el("th", null, name)));
        node.appendChild(el("thead")).appendChild(head);
        const body = el("tbody");
        table.rows.forEach((cells) => {
            const row = el("tr");
            cells.forEach((cell, index) => {
                const numeric = typeof cell === "number";
                const td = el("td", numeric ? "num" : null, numeric ? report.formatValue(cell) : cell);
                if (revisionQuantities && index > 0 && index < 4 && typeof cell === "string") {
                    // Keep the measured value and unit together while allowing the note to wrap.
                    const noteStart = cell.indexOf(" (");
                    const value = noteStart < 0 ? cell : cell.slice(0, noteStart);
                    td.replaceChildren(el("span", "report-value-with-unit", value));
                    if (noteStart >= 0) td.append(cell.slice(noteStart));
                }
                row.appendChild(td);
            });
            body.appendChild(row);
        });
        node.appendChild(body);
        wrapper.appendChild(node);
        return wrapper;
    }

    function chartSection(chart, calculatorId) {
        if (!chart || !window.FormulaFoundryChart) return null;
        const figure = el("figure", "report-chart");
        figure.appendChild(window.FormulaFoundryChart.createLineChart(doc, chart));
        const caption = calculatorId === "shaft-bearing"
            ? "The plot connects the saved profile samples. A vertical segment marks a change in equivalent stress at a torque boundary."
            : calculatorId === "beam-studio" ? "The profile includes one-sided limits and governing stations. A vertical segment shows the moment jump at an applied couple."
            : calculatorId === "building-thermal-studio" ? "The slope is the signed sensible thermal load at the recorded constant conditions."
            : calculatorId === "fluid-power-studio" ? "Straight segments show constant-speed travel. Horizontal intervals show commanded dwells at the stroke limits."
            : "Samples are joined only where consecutive calculations succeeded; no values between samples were calculated. The numerical data are listed in the table.";
        figure.appendChild(el("figcaption", null, chart.title + ". " + caption));
        return figure;
    }

    function listSection(heading, items) {
        const block = el("div", "report-block");
        block.appendChild(el("h4", null, heading));
        const list = el("ul");
        items.forEach((item) => list.appendChild(el("li", null, item)));
        block.appendChild(list);
        return block;
    }

    function calcDiagramFigure(id, model, withCaption) {
        const diagrams = window.FormulaFoundryCalculatorDiagrams;
        if (!diagrams || !diagrams.has(id)) return null;
        const clean = diagrams.normalize(id, model, true);
        if (!clean) return null;
        const figure = el("figure", "report-profile-diagram report-calc-diagram");
        figure.appendChild(diagrams.render(doc, id, clean));
        if (withCaption) figure.appendChild(el("figcaption", null, diagrams.caption(id)));
        return figure;
    }

    function profileDiagramSection(diagram) {
        if (diagram && diagram.type === "calc-diagram") {
            try {
                const figure = calcDiagramFigure(diagram.id, diagram.model, true);
                if (!figure) return null;
                if (diagram.companion) {
                    const extra = calcDiagramFigure(diagram.companion.id, diagram.companion.model, true);
                    if (extra) {
                        const wrapper = el("div", "report-calc-diagram-group");
                        wrapper.appendChild(figure);
                        wrapper.appendChild(extra);
                        return wrapper;
                    }
                }
                return figure;
            } catch (error) {
                return null;
            }
        }
        if (diagram && diagram.type === "beam-deflection"
            && window.FormulaFoundryBeamDeflectionDiagram
            && typeof window.FormulaFoundryBeamDeflectionDiagram.render === "function") {
            try {
                const figure = el("figure", "report-profile-diagram beam-interactive-diagram");
                figure.appendChild(window.FormulaFoundryBeamDeflectionDiagram.render(doc, {
                    caseId: diagram.caseId,
                    span: diagram.span,
                    lengthUnit: diagram.spanUnit,
                    load: diagram.load,
                    loadUnit: diagram.loadUnit,
                    maxDeflection: diagram.maxDeflection,
                    deflectionUnit: diagram.deflectionUnit
                }));
                const section = el("div", "beam-report-section");
                section.appendChild(el("h4", null, "Saved cross-section and selected bending axis"));
                section.appendChild(window.BeamSectionProperties.createDiagram(
                    doc, diagram.profile, diagram.dimensions, diagram.axis
                ));
                figure.appendChild(section);
                figure.appendChild(el("figcaption", null,
                    "Saved " + diagram.caseId + " model; applied load " + (diagram.caseId.endsWith("point") ? "P" : "w")
                    + " = " + diagram.load + " " + diagram.loadUnit + ". The deflected shape is illustrative and not to scale; actual results and section dimensions are listed in the tables."));
                return figure;
            } catch (error) {
                return null;
            }
        }
        if (!diagram || diagram.type !== "beam-section"
            || !window.BeamSectionProperties
            || typeof window.BeamSectionProperties.createDiagram !== "function") return null;
        try {
            const figure = el("figure", "report-profile-diagram");
            figure.appendChild(window.BeamSectionProperties.createDiagram(
                doc, diagram.profile, diagram.dimensions, diagram.axis
            ));
            const profileNames = {
                rectangular: "Solid rectangle / square",
                "solid-circular": "Solid circle",
                "hollow-circular": "Hollow circle / tube",
                "hollow-rectangular": "Hollow rectangle / tube",
                "i-beam": "Symmetric I-beam",
                "t-section": "T-section"
            };
            figure.appendChild(el("figcaption", null,
                profileNames[diagram.profile] + " cross-section; highlighted axis " + diagram.axis
                + " is the selected bending axis. Geometry shown proportionally; dimensions are listed above."));
            return figure;
        } catch (error) {
            return null;
        }
    }

    function buildEntry(entry, index, total) {
        const workflow = entry.path.startsWith("workflows/");
        const section = el("section", workflow ? "report-entry report-workflow" : "report-entry");
        section.id = "entry-" + entry.id;

        const controls = el("div", "entry-controls no-print");
        const titleLabel = el("label", null, "Entry title");
        const titleInput = el("input");
        titleInput.type = "text";
        titleInput.maxLength = 200;
        titleInput.value = entry.title;
        titleInput.setAttribute("aria-label", "Entry title");
        titleInput.addEventListener("input", () => {
            store.updateEntry(entry.id, { title: titleInput.value });
            bindText('[data-entry-title="' + entry.id + '"]', titleInput.value.trim() || entry.calculatorName);
        });
        titleLabel.appendChild(titleInput);
        controls.appendChild(titleLabel);

        const notesLabel = el("label", null, "Notes for this calculation");
        const notes = el("textarea");
        notes.rows = 2;
        notes.maxLength = 5000;
        notes.value = entry.notes;
        notes.addEventListener("input", () => {
            store.updateEntry(entry.id, { notes: notes.value });
            const printed = doc.querySelector('[data-entry-notes="' + entry.id + '"]');
            printed.textContent = notes.value;
            printed.parentElement.classList.toggle("is-empty", notes.value.trim() === "");
        });
        notesLabel.appendChild(notes);
        controls.appendChild(notesLabel);

        const buttons = el("div", "button-row");
        const makeButton = (label, handler, disabled) => {
            const button = el("button", "secondary-button", label);
            button.type = "button";
            button.disabled = Boolean(disabled);
            button.addEventListener("click", handler);
            return button;
        };
        buttons.appendChild(makeButton("Move up", () => { store.moveEntry(entry.id, -1); render(); }, index === 0));
        buttons.appendChild(makeButton("Move down", () => { store.moveEntry(entry.id, 1); render(); }, index === total - 1));
        buttons.appendChild(makeButton("Remove", () => { store.removeEntry(entry.id); render(); setStatus("Entry removed."); }));
        const source = el("a", "report-source-link", workflow ? "Open source workflow" : "Open source calculator");
        source.href = entry.path;
        buttons.appendChild(source);
        controls.appendChild(buttons);
        section.appendChild(controls);

        const heading = el("h2");
        heading.appendChild(el("span", "entry-number", (index + 1) + ". "));
        const title = el("span", null, entry.title);
        title.setAttribute("data-entry-title", entry.id);
        heading.appendChild(title);
        section.appendChild(heading);
        const added = new Date(entry.addedAt);
        section.appendChild(el("p", "entry-meta", (workflow ? "Workflow · " : "Calculator: ") + entry.calculatorName + " \u00b7 Added " + (Number.isNaN(added.getTime()) ? "" : added.toLocaleString())));

        if (entry.study) {
            const kinds = { scenario: "scenario", comparison: "scenario comparison", sweep: "parametric sweep" };
            section.appendChild(el("p", "entry-meta", "Design study: " + entry.study.name + " \u00b7 " + kinds[entry.study.kind]
                + (entry.study.scenarios.length ? " \u00b7 Scenarios: " + entry.study.scenarios.join(", ") : "")));
        }

        const diagram = profileDiagramSection(entry.diagram);
        if (diagram) section.appendChild(diagram);

        section.appendChild(itemsTable("Inputs", entry.inputs));
        const results = itemsTable("Results", entry.outputs);
        if (entry.calculatorId === "bolted-joint-studio") results.classList.add("report-bolted-results");
        section.appendChild(results);
        (entry.tables || []).forEach((table) => section.appendChild(dataTable(table, entry.calculatorId)));
        const chartFigure = chartSection(entry.chart, entry.calculatorId);
        if (chartFigure) section.appendChild(chartFigure);

        if (entry.equations.length) {
            const block = el("div", "report-block");
            block.appendChild(el("h4", null, "Governing equations"));
            entry.equations.forEach((tex) => block.appendChild(el("div", "formula-box", "\\[ " + tex + " \\]")));
            section.appendChild(block);
        }
        if (entry.method) {
            const block = el("div", "report-block");
            block.appendChild(el("h4", null, "Method"));
            block.appendChild(el("p", null, entry.method));
            section.appendChild(block);
        }
        if (entry.assumptions.length) section.appendChild(listSection("Assumptions and limitations", entry.assumptions));
        if (entry.warnings.length) section.appendChild(listSection("Warnings and applicability", entry.warnings));

        const notesBlock = el("div", "report-block entry-notes" + (entry.notes.trim() ? "" : " is-empty"));
        notesBlock.appendChild(el("h4", null, "Notes"));
        const notesText = el("p", "pre-wrap", entry.notes);
        notesText.setAttribute("data-entry-notes", entry.id);
        notesBlock.appendChild(notesText);
        section.appendChild(notesBlock);
        return section;
    }

    function buildCover(project) {
        const cover = el("section", "report-cover");
        const logo = el("img", "report-logo");
        logo.src = "assets/brand/logos/formula-foundry-logo-horizontal.svg";
        logo.alt = "Formula Foundry";
        logo.width = 274;
        logo.height = 34;
        cover.appendChild(logo);
        cover.appendChild(el("p", "report-tagline", "WHERE CALCULATIONS BECOME ENGINEERING"));
        const title = el("h1", "report-title", project.meta.title || "Engineering Calculation Report");
        title.setAttribute("data-meta", "title");
        title.setAttribute("data-default", "Engineering Calculation Report");
        cover.appendChild(title);

        const table = el("table", "report-meta-table");
        META_LABELS.filter(([key]) => !["title", "scope", "notes"].includes(key)).forEach(([key, label]) => {
            const row = el("tr", project.meta[key].trim() ? "" : "is-empty");
            row.appendChild(el("th", null, label));
            const cell = el("td", null, project.meta[key]);
            cell.setAttribute("data-meta", key);
            row.appendChild(cell);
            table.appendChild(row);
        });
        const generated = el("tr");
        generated.appendChild(el("th", null, "Report generated"));
        generated.appendChild(el("td", null, new Date().toLocaleDateString()));
        table.appendChild(generated);
        cover.appendChild(table);

        const scope = el("div", "report-block" + (project.meta.scope.trim() ? "" : " is-empty"));
        scope.appendChild(el("h4", null, "Scope, requirements and design basis"));
        const scopeText = el("p", "pre-wrap", project.meta.scope);
        scopeText.setAttribute("data-meta", "scope");
        scope.appendChild(scopeText);
        cover.appendChild(scope);
        return cover;
    }

    function render() {
        const project = store.load();
        const container = doc.getElementById("reportDocument");
        container.textContent = "";

        container.appendChild(buildCover(project));

        if (project.entries.length === 0) {
            const empty = el("section", "content-card report-empty no-print");
            empty.appendChild(el("h2", null, "No calculations in this project yet"));
            empty.appendChild(el("p", null, "Open a calculator, enter inputs, press Calculate, then choose \u201cAdd to Project Report\u201d."));
            const link = el("a", null, "Browse calculators");
            link.href = "index.html#catalog";
            empty.appendChild(link);
            container.appendChild(empty);
        } else {
            const toc = el("section", "report-toc");
            toc.appendChild(el("h2", null, "Calculation index"));
            const list = el("ol");
            project.entries.forEach((entry) => {
                const item = el("li");
                const link = el("a");
                link.href = "#entry-" + entry.id;
                const text = el("span", null, entry.title);
                text.setAttribute("data-entry-title", entry.id);
                link.appendChild(text);
                item.appendChild(link);
                item.appendChild(el("span", "toc-calculator", " \u2014 " + entry.calculatorName));
                list.appendChild(item);
            });
            toc.appendChild(list);
            container.appendChild(toc);
            project.entries.forEach((entry, index) => container.appendChild(buildEntry(entry, index, project.entries.length)));
        }

        const general = el("section", "report-general-notes" + (project.meta.notes.trim() ? "" : " is-empty"));
        general.appendChild(el("h2", null, "General project notes"));
        const generalText = el("p", "pre-wrap", project.meta.notes);
        generalText.setAttribute("data-meta", "notes");
        general.appendChild(generalText);
        container.appendChild(general);

        container.appendChild(el("p", "report-disclaimer", "Calculation results are preliminary and based on the stated assumptions. They do not certify a design or establish compliance with any standard or code."));

        report.updateCount();
        if (typeof window.FormulaFoundryRenderMath === "function") window.FormulaFoundryRenderMath();
    }

    function buildMetaForm() {
        const meta = store.load().meta;
        const grid = doc.getElementById("metaFields");
        META_LABELS.forEach(([key, label, type]) => {
            const wrapper = el("label", "report-field" + (type === "textarea" ? " wide" : ""), label);
            const input = type === "textarea" ? el("textarea") : el("input");
            if (type === "textarea") input.rows = 3; else input.type = type;
            input.id = "meta-" + key;
            input.value = meta[key];
            input.addEventListener("input", () => {
                store.updateMeta({ [key]: input.value });
                doc.querySelectorAll('[data-meta="' + key + '"]').forEach((node) => {
                    node.textContent = input.value || node.getAttribute("data-default") || "";
                    if (node.parentElement && node.parentElement.classList.contains("report-block")) {
                        node.parentElement.classList.toggle("is-empty", input.value.trim() === "");
                    }
                    if (node.parentElement && node.parentElement.classList.contains("report-general-notes")) {
                        node.parentElement.classList.toggle("is-empty", input.value.trim() === "");
                    }
                    if (node.parentElement && node.parentElement.closest(".report-meta-table")) {
                        node.parentElement.classList.toggle("is-empty", input.value.trim() === "");
                    }
                });
            });
            wrapper.appendChild(input);
            grid.appendChild(wrapper);
        });
    }

    function exportProject() {
        const project = store.load();
        const name = project.meta.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")
            .slice(0, 80).replace(/^-|-$/g, "");
        const link = el("a");
        let url;
        try {
            const file = new Blob([JSON.stringify(project, null, 2) + "\n"], { type: "application/json" });
            url = URL.createObjectURL(file);
            link.href = url;
            link.download = name ? "project-" + name + ".json" : "formula-foundry-project.json";
            link.hidden = true;
            doc.body.appendChild(link);
            link.click();
            setStatus(file.size <= MAX_PROJECT_FILE_BYTES ? "Project JSON download started."
                : "Project JSON download started. This file exceeds the 32 MiB import limit.");
        } catch (error) {
            setStatus("The browser could not start the project download.");
        } finally {
            link.remove();
            if (url) window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
    }

    async function importProject(file) {
        if (file.size > MAX_PROJECT_FILE_BYTES) {
            setStatus("The project file is too large. The import limit is 32 MiB.");
            return;
        }
        let source;
        try {
            source = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = reader.onabort = reject;
                reader.readAsText(file);
            });
        } catch (error) {
            setStatus("The project file could not be read.");
            return;
        }
        const result = report.parseProjectJSON(source);
        if (!result.ok) {
            setStatus(result.error);
            return;
        }
        if (!window.confirm("Replace the current project with the imported project? This overwrites all current project information and calculations.")) {
            setStatus("Import canceled. The current project was kept.");
            return;
        }
        const persisted = store.save(result.project);
        META_LABELS.forEach(([key]) => { doc.getElementById("meta-" + key).value = result.project.meta[key]; });
        render();
        setStatus(persisted ? "Project imported and saved in this browser."
            : "Project imported for this page session only. Browser storage failed. Export a copy before leaving or reloading.");
    }

    function init() {
        buildMetaForm();
        render();
        doc.getElementById("exportProject").addEventListener("click", exportProject);
        const importButton = doc.getElementById("importProject");
        const picker = doc.getElementById("projectFile");
        importButton.addEventListener("click", () => picker.click());
        picker.addEventListener("change", async () => {
            const file = picker.files[0];
            picker.value = "";
            if (!file || importButton.disabled) return;
            importButton.disabled = true;
            try {
                await importProject(file);
            } finally {
                importButton.disabled = false;
            }
        });
        doc.getElementById("printReport").addEventListener("click", () => {
            if (store.count() === 0) {
                setStatus("Add at least one calculation before printing.");
                return;
            }
            window.print();
        });
        doc.getElementById("clearReport").addEventListener("click", () => {
            if (!window.confirm("Clear the entire project (information, notes and all calculations)? This cannot be undone.")) return;
            store.clear();
            META_LABELS.forEach(([key]) => { doc.getElementById("meta-" + key).value = ""; });
            render();
            setStatus("Project cleared.");
        });
        window.addEventListener("storage", (event) => {
            if (event.key === report.STORAGE_KEY) render();
        });
    }

    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init);
    else init();

    window.FormulaFoundryReportPage = { render };
})();
