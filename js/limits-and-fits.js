(() => {
    "use strict";

    const $ = id => document.getElementById(id);
    const core = window.LimitsAndFits;
    const report = window.FormulaFoundryReport;
    const diagrams = window.FormulaFoundryCalculatorDiagrams;
    const { sectionModel, plotModel, dimensionText } = window.LimitsAndFitsDiagrams;
    const sectionId = "limits-and-fits";
    const plotId = "limits-and-fits-plot";
    const modes = {
        deviations: "Asymmetric deviations",
        symmetric: "Nominal ± tolerance",
        limits: "Explicit minimum and maximum"
    };
    const fields = {
        nominal: "Nominal diameter",
        lower: "Lower deviation",
        upper: "Upper deviation",
        tolerance: "Symmetric tolerance (±)",
        min: "Minimum diameter",
        max: "Maximum diameter"
    };
    const byMode = {
        deviations: ["nominal", "lower", "upper"],
        symmetric: ["nominal", "tolerance"],
        limits: ["nominal", "min", "max"]
    };
    const example = {
        hole: { mode: "deviations", unit: "mm", nominal: "10.000", lower: "0", upper: "+0.020" },
        shaft: { mode: "symmetric", unit: "mm", nominal: "9.980", tolerance: "0.010" }
    };
    const form = $("fitForm");
    const panel = $("result");

    report.declareStructured();
    $("fitSectionCaption").textContent = diagrams.caption(sectionId);
    $("fitPlotCaption").textContent = diagrams.caption(plotId);

    function append(parent, tag, text, attributes = {}) {
        const item = document.createElement(tag);
        if (text) item.textContent = text;
        for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
        parent.append(item);
        return item;
    }

    function control(parent, id, title, options) {
        append(parent, "label", title, { for: id, class: "input-label" });
        if (options) {
            const select = append(parent, "select", "", { id, class: "output-select" });
            for (const [value, label] of Object.entries(options)) append(select, "option", label, { value });
        } else {
            append(parent, "input", "", {
                id, type: "text", inputmode: /-(lower|upper)$/.test(id) ? "text" : "decimal", maxlength: "1024",
                spellcheck: "false", autocomplete: "off"
            });
        }
    }

    function featureInput(id, mode = $(id + "-mode").value) {
        return { mode, unit: $(id + "-unit").value,
            ...Object.fromEntries(byMode[mode].map(key => [key, $(id + "-" + key).value])) };
    }

    function writeFeature(id, input) {
        const mode = $(id + "-mode");
        mode.value = input.mode;
        mode.dataset.previous = input.mode;
        $(id + "-unit").value = input.unit;
        for (const key of Object.keys(fields)) {
            const field = $(id + "-" + key);
            const active = byMode[input.mode].includes(key);
            field.disabled = !active;
            field.parentElement.hidden = !active;
            field.value = active ? input[key] ?? "" : "";
        }
        const label = document.querySelector('label[for="' + id + '-nominal"]');
        label.textContent = input.mode === "limits" ? "Nominal diameter (optional)" : "Nominal diameter";
    }

    for (const [id, title] of [["hole", "Hole bore"], ["shaft", "Shaft outside diameter"]]) {
        const set = append($("fitFeatures"), "fieldset");
        append(set, "legend", title);
        control(set, id + "-mode", "Entry mode", modes);
        control(set, id + "-unit", "Dimension unit", { mm: "mm", in: "in" });
        $(id + "-unit").setAttribute("aria-describedby", "fitUnitHelp");
        for (const [key, name] of Object.entries(fields)) control(append(set, "div"), id + "-" + key, name);
        const note = append(set, "p", "", { role: "status", class: "fit-feature-note", id: id + "-note" });
        writeFeature(id, example[id]);
        const mode = $(id + "-mode");
        mode.addEventListener("change", () => {
            const previous = featureInput(id, mode.dataset.previous);
            note.textContent = "";
            try {
                const next = core.changeMode(previous, mode.value);
                writeFeature(id, next);
                if (next.mode !== "limits" && next.nominal !== previous.nominal) {
                    note.textContent = "The nominal is now the midpoint. The minimum and maximum diameters are unchanged.";
                }
            } catch {
                writeFeature(id, { mode: mode.value, unit: previous.unit, nominal: previous.nominal });
                note.textContent = "Enter the dimensions for this mode.";
            }
        });
        set.addEventListener("input", event => {
            if (event.target !== mode) note.textContent = "";
        });
    }

    function updateTargetFields() {
        const mode = $("target-mode").value;
        $("target-fields").hidden = mode === "none";
        $("target-max-field").hidden = mode !== "interval";
    }

    function targetInput() {
        return {
            mode: $("target-mode").value, unit: $("target-unit").value,
            min: $("target-min").value, max: $("target-max").value
        };
    }

    function rememberTransferSource() {
        // One history entry owns the form draft; the Press Fit packet stays single-use.
        const draft = { hole: featureInput("hole"), shaft: featureInput("shaft"), target: targetInput() };
        history.replaceState({ ...history.state, [sectionId]: draft }, "");
    }

    function restoreTransferSource() {
        const draft = history.state?.[sectionId];
        if (!draft) return false;
        for (const id of ["hole", "shaft"]) {
            writeFeature(id, draft[id]);
            $(id + "-note").textContent = "";
        }
        for (const [key, value] of Object.entries(draft.target)) $("target-" + key).value = value;
        return true;
    }

    function loadExample() {
        for (const id of ["hole", "shaft"]) {
            writeFeature(id, example[id]);
            $(id + "-note").textContent = "";
        }
        $("target-mode").value = "interval";
        $("target-unit").value = "mm";
        $("target-min").value = "0.010";
        $("target-max").value = "0.050";
        calculate();
    }

    const item = (label, value, unit = "") => ({ label, value, unit });
    const mm = (label, value) => item(label, dimensionText(value), "mm");
    const boundItems = (prefix, range, unit) => ["min", "max"].map((key, index) =>
        item(prefix + (index ? " maximum" : " minimum"), dimensionText(range[key]), unit));
    const quantity = row => row.value + (row.unit ? " " + row.unit : "");

    function outputsFor(solution) {
        const { hole, shaft, fit, nominal, clearance, radial, interference, target } = solution;
        const outputs = [
            item("Fit classification", core.fitLabels[fit]),
            ...boundItems("Diametral clearance", clearance, "mm"),
            ...boundItems("Coaxial radial clearance", radial, "mm"),
            ...(interference ? boundItems("Diametral interference magnitude", interference, "mm") : []),
            nominal === null ? item("Nominal clearance", "Requires both nominal diameters") : mm("Nominal clearance", nominal)
        ];
        for (const [name, feature] of [["Hole", hole], ["Shaft", shaft]]) {
            outputs.push(...boundItems(name + " diameter", feature.native, feature.authored.unit),
                item(name + " tolerance width", dimensionText(feature.native.width), feature.authored.unit));
        }
        for (const [key, label] of [["min", "Minimum controlled by"], ["max", "Maximum controlled by"]]) {
            outputs.push(item(label, solution.controlling[key].join(" and ")));
        }
        if (target) {
            const violations = [];
            if (target.below) violations.push("Minimum clearance below target minimum");
            if (target.above) violations.push("Maximum clearance above target maximum");
            outputs.push(item("Target assessment", core.targetLabels[target.state]),
                item("Target limits", violations.join(". ") || "Both clearance limits meet the target."));
            if (target.shaft.feasible) {
                if (Number(target.shaft.min) > 0) outputs.push(mm("Allowable shaft minimum ≥", target.shaft.min));
                else outputs.push(item("Allowable shaft minimum", "Any positive diameter within the upper bound"));
                outputs.push(mm("Allowable shaft maximum ≤", target.shaft.max));
            } else {
                outputs.push(item("Reverse sizing", "No positive shaft size range can guarantee this target."));
            }
        }
        return outputs;
    }

    function reportInputs(solution) {
        const items = [];
        for (const [title, { authored }] of [["Hole", solution.hole], ["Shaft", solution.shaft]]) {
            items.push(item(title + " entry mode", modes[authored.mode]));
            for (const id of byMode[authored.mode]) {
                if (authored[id] !== undefined) items.push(item(title + " " + fields[id].toLowerCase(), authored[id], authored.unit));
            }
        }
        const target = solution.target?.authored;
        if (target) {
            items.push(item("Target minimum clearance", target.min, target.unit));
            if (target.max !== undefined) items.push(item("Target maximum clearance", target.max, target.unit));
        }
        return items;
    }

    function showTransfers(interference) {
        const host = $("fitTransfer");
        host.replaceChildren();
        if (!interference) return;
        const endpoints = [["maximum", interference.max]];
        if (Number(interference.min) > 0 && interference.min !== interference.max) {
            endpoints.unshift(["minimum", interference.min]);
        }
        for (const [key, value] of endpoints) {
            const button = append(host, "button", "Send " + key + " interference to Press Fit", {
                class: "secondary-button", type: "button"
            });
            button.addEventListener("click", () => {
                try {
                    rememberTransferSource();
                    window.LimitsAndFitsTransfer.send(key, value);
                } catch {
                    $("fitTransferStatus").textContent = "Tab storage is unavailable. Enter " + dimensionText(value)
                        + " mm manually in the Press Fit Calculator.";
                }
            });
        }
    }

    function calculate() {
        updateTargetFields();
        $("fitTransferStatus").textContent = "";
        let result;
        try {
            result = core.solve(featureInput("hole"), featureInput("shaft"), targetInput());
        } catch (error) {
            panel.replaceChildren();
            append(panel, "h3", "Check the dimensions");
            append(panel, "p", error.message, { class: "error" });
            $("fitAnnouncement").textContent = error.message;
            diagrams.mount($("fitSection"), sectionId, {});
            $("fitPlotFigure").hidden = true;
            $("fitTransfer").replaceChildren();
            report.clearResult();
            return;
        }

        const outputs = outputsFor(result);
        const range = dimensionText(result.clearance.min) + " to " + dimensionText(result.clearance.max) + " mm";
        panel.replaceChildren();
        append(panel, "h3", core.fitLabels[result.fit]);
        append(panel, "p", range, { class: "result-value" });
        append(panel, "p", "Signed diametral clearance");
        const details = append(panel, "dl", "", { class: "fit-result-values" });
        for (const output of outputs.slice(3)) {
            append(details, "dt", output.label);
            append(details, "dd", quantity(output));
        }
        if (result.target?.shaft.feasible) {
            append(panel, "p", "The allowable range bounds the entire shaft tolerance zone. Shaft tolerance width above is the one currently entered.");
        }
        $("fitAnnouncement").textContent = core.fitLabels[result.fit] + ". " + range + "."
            + (result.target ? " " + core.targetLabels[result.target.state] + "." : "");

        const section = $("fitSection");
        const plot = $("fitPlot");
        diagrams.mount(section, sectionId, sectionModel(result));
        diagrams.mount(plot, plotId, plotModel(result));
        $("fitPlotFigure").hidden = false;
        showTransfers(result.interference);
        const snapshot = diagrams.snapshot(section);
        const companion = diagrams.snapshot(plot);
        report.recordResult({
            calculatorId: sectionId, calculatorName: "Limits and Fits Calculator",
            inputs: reportInputs(result), outputs, equations: core.equations, assumptions: core.assumptions,
            method: "Compare the smallest hole with the largest shaft and the largest hole with the smallest shaft. Fit and target decisions use exact decimal arithmetic.",
            warnings: ["Geometric interference alone cannot determine contact pressure, stress, force, or assembly feasibility."],
            diagram: { ...snapshot, companion: { id: companion.id, model: companion.model } }
        });
    }

    form.addEventListener("submit", event => {
        event.preventDefault();
        calculate();
        panel.focus();
    });
    form.addEventListener("input", event => {
        if (!(event.target instanceof HTMLSelectElement)) calculate();
    });
    form.addEventListener("change", event => {
        if (event.target instanceof HTMLSelectElement) calculate();
    });
    $("fitExample").addEventListener("click", loadExample);
    window.addEventListener("pagehide", () => {
        if (history.state?.[sectionId]) rememberTransferSource();
    });
    window.addEventListener("pageshow", () => {
        // History traversal can restore native controls after pageshow.
        if (history.state?.[sectionId]) setTimeout(() => {
            if (restoreTransferSource()) calculate();
        }, 0);
    });
    restoreTransferSource();
    calculate();
})();
