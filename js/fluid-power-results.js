// Engineering tables and solver-backed, single-variable design studies.
(function (root) {
    "use strict";

    const P = root.FluidPowerProject;
    const node = (tag, text, className) => {
        const item = document.createElement(tag);
        if (text !== undefined) item.textContent = text;
        if (className) item.className = className;
        return item;
    };

    function table(data) {
        const wrap = node("div", undefined, "fp-table-scroll");
        const el = node("table");
        el.append(node("caption", data.caption));
        const header = el.createTHead().insertRow();
        for (const column of data.columns) {
            const th = node("th", column);
            th.scope = "col";
            header.append(th);
        }
        const body = el.createTBody();
        for (const values of data.rows) {
            const row = body.insertRow();
            for (const value of values) {
                const cell = row.insertCell();
                cell.textContent = value;
                if (typeof value === "string" && ["met", "not met", "unavailable"].includes(value.toLowerCase()))
                    cell.dataset.status = value.toLowerCase();
            }
        }
        wrap.append(el);
        return wrap;
    }

    function renderResults(host, c) {
        const opened = new Set([...host.querySelectorAll("details[open]")].map(d => d.dataset.group));
        host.replaceChildren();
        if (!c.result) {
            host.append(node("p", "Solve this configuration to assess its requirements and supply duty."));
            return;
        }
        const r = c.result, u = c.units;
        const supply = r.hydraulic
            ? ["Peak supply flow", P.quantity(r.hydraulic.peakSupply, "flow", u)]
            : ["Average reference air", P.quantity(r.pneumatic.averageFlow, "referenceFlow", u)];
        const metrics = node("dl", undefined, "fp-result-metrics");
        for (const [label, value] of [
            ["Usable extension force", P.quantity(r.extension.usable, "force", u)],
            ["Usable retraction force", P.quantity(r.retraction.usable, "force", u)],
            ["Machine cycle", P.quantity(r.cycle.time, "time", u)], supply
        ]) {
            const tile = node("div");
            tile.append(node("dt", label), node("dd", value));
            metrics.append(tile);
        }
        const failed = r.requirements.filter(x => x.status === "not met");
        const summary = node("p", failed.length
            ? "Unmet requirements · " + failed.map(x => x.label).join(", ")
            : "All assessed requirements met.", "fp-constraint-summary");
        summary.dataset.status = failed.length ? "not met" : "met";
        if (!failed.length && r.requirements.some(x => x.status === "unavailable")) {
            summary.textContent = "Some requirements await engineering inputs.";
            summary.dataset.status = "unavailable";
        }
        host.append(metrics, summary);
        const tables = root.FluidPowerReport.tables(c);
        host.append(table(tables.find(t => t.id === "requirements")));
        const groups = [
            ["forces", "Cylinder geometry and directional forces", ["geometry", "forces"]],
            ["supply", r.hydraulic ? "Hydraulic flow, shaft power and energy" : "Pneumatic reference-air consumption", [c.model.mode, "supply-summary"]],
            ["cycle", "Stage timing and production", ["cycle", "production"]],
            ["sizing", "Minimum bore and nominal candidates", ["sizing"]]
        ];
        if (r.structure) groups.push(["structure", "Preliminary rod assessment", ["structure"]]);
        for (const [id, title, ids] of groups) {
            const section = node("details");
            section.dataset.group = id; section.open = opened.has(id);
            section.append(node("summary", title));
            for (const t of tables.filter(t => ids.includes(t.id))) section.append(table(t));
            host.append(section);
        }
    }

    function renderComparison(host, project, units) {
        host.replaceChildren(table(root.FluidPowerReport.comparison(project, units)));
    }

    // Each sampled model owns its nested values. No project or history object is touched.
    function sweep(model, kind, first, last, count) {
        if (!["bore-fixed", "bore-ratio", "pressure"].includes(kind)) throw Error("Select a supported study.");
        if (!Number.isInteger(count) || count < 2 || count > 30 || !Number.isFinite(first)
            || !Number.isFinite(last) || first < 0 || last <= first) throw Error("Enter an increasing nonnegative range and 2–30 samples.");
        return Array.from({length: count}, (_, i) => {
            const x = first + (last - first) * i / (count - 1);
            const trial = JSON.parse(JSON.stringify(model));
            if (kind === "pressure") trial[model.mode].extensionWorking = x;
            else {
                if (kind === "bore-ratio") trial.rod = x * model.rod / model.bore;
                trial.bore = x;
            }
            try { return {x, result: root.FluidPowerModel.solve(trial)}; }
            catch (error) { return {x, error: error.message}; }
        });
    }

    function field(form, label, el) {
        const wrapper = node("label", label);
        wrapper.append(el);
        form.append(wrapper);
    }

    function renderStudies(host, model, units) {
        host.replaceChildren();
        const form = node("form", undefined, "fp-study-form");
        const kind = node("select");
        for (const [key, label] of [["bore-fixed", "Bore · fixed rod diameter"], ["bore-ratio", "Bore · fixed rod/bore ratio"],
            ["pressure", "Extension working pressure"]]) kind.add(new Option(label, key));
        field(form, "Varied input", kind);
        function numberInput(name, value, step) {
            const el = node("input");
            el.type = "number"; el.step = step; el.required = true;
            el.setAttribute("aria-label", name);
            el.value = value;
            return el;
        }
        const first = numberInput("First sample", "", "any"), last = numberInput("Last sample", "", "any");
        const count = numberInput("Sample count", 7, "1");
        count.min = 2; count.max = 30;
        field(form, "From", first); field(form, "To", last); field(form, "Samples", count);
        const button = node("button", "Run study");
        button.type = "submit"; form.append(button);
        const note = node("p"), output = node("div", undefined, "fp-study-output");
        const key = () => kind.value === "pressure" ? "pressure" : "dimension";
        function presets() {
            const base = kind.value === "pressure" ? model[model.mode].extensionWorking : model.bore;
            const display = P.fromSI(base, key(), units);
            first.value = Number((display * .65).toPrecision(8));
            last.value = Number((display * 1.35 || 1).toPrecision(8));
            const fixed = kind.value === "pressure" ? "Geometry, retraction pressure and both opposing pressures stay fixed."
                : kind.value === "bore-ratio" ? "Rod / bore stays at " + P.quantity(model.rod / model.bore, "ratio", units) + "."
                : "Rod diameter stays fixed.";
            note.textContent = "Range in " + P.unit(key(), units) + ". " + fixed + " Each sample uses the active motion specification and dwell times.";
            output.replaceChildren();
        }
        kind.onchange = presets;
        presets();
        form.onsubmit = e => {
            e.preventDefault();
            let samples;
            try { samples = sweep(model, kind.value, P.toSI(first.valueAsNumber, key(), units),
                P.toSI(last.valueAsNumber, key(), units), count.valueAsNumber); }
            catch (err) { output.replaceChildren(node("p", err.message)); return; }
            const hydraulic = model.mode === "hydraulic", format = (v,k) => P.quantity(v,k,units);
            const xLabel = (key() === "pressure" ? "Extension working pressure" : "Bore") + " (" + P.unit(key(),units) + ")";
            const points = samples.map(s => ({x: P.fromSI(s.x,key(),units), y: s.result ? P.fromSI(s.result.extension.usable,"force",units) : null}));
            const chart = root.FormulaFoundryChart.createLineChart(document, {
                title: "Extension force sensitivity", xLabel, yLabel: "Usable force (" + P.unit("force",units) + ")", points
            });
            const rows = samples.map(({x,result:r,error}) => {
                const value = format(x,key());
                if (!r) return [value, "—", "—", "—", error];
                return [value, format(r.extension.usable,"force"), format(r.retraction.usable,"force"),
                    hydraulic ? format(r.hydraulic.peakSupply,"flow") : format(r.pneumatic.averageFlow,"referenceFlow"),
                    hydraulic ? format(r.hydraulic.peakShaft,"power") : format(r.pneumatic.airPerCycle,"referenceVolume")];
            });
            const basis = hydraulic ? "Hydraulic duty" : "Reference air at " + format(model.pneumatic.reference, "absolutePressure")
                + " absolute and " + model.pneumatic.referenceTemperature + " K";
            output.replaceChildren(chart, table({caption: basis, columns: [xLabel, "Extension force", "Retraction force",
                hydraulic ? "Peak supply flow" : "Average reference demand", hydraulic ? "Peak shaft power / sample error" : "Reference air per cycle / sample error"], rows}));
        };
        host.append(form, note, output);
    }

    root.FluidPowerResults = { renderResults, renderComparison, renderStudies, sweep };
})(window);
