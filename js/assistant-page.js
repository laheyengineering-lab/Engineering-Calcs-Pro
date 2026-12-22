"use strict";
function setupAssistant({ project, adopt, download, describe }) {
    const api = SimulatedAssistant;
    const $ = selector => document.querySelector(selector);
    const form = $("#plan");
    const status = message => { $("#plan-status").textContent = message; };
    const fields = [];
    let result, generation = 0;

    for (const assumption of api.assumptions) {
        const li = document.createElement("li");
        li.textContent = assumption;
        $("#plan-assumptions").append(li);
    }
    for (const [index, adapter] of api.route.entries()) {
        for (const key of adapter.literals) {
            const { label, units } = api.fieldFor(adapter, key);
            const group = document.createElement("div");
            const title = document.createElement("label");
            const controls = document.createElement("div");
            const input = document.createElement("input");
            const select = document.createElement("select");
            controls.className = "plan-quantity";
            title.textContent = label;
            title.htmlFor = input.id = "plan-" + key;
            input.name = key;
            input.type = "number";
            input.step = "any";
            input.required = true;
            select.setAttribute("aria-label", label + " unit");
            select.name = key + "Unit";
            for (const unit of units) select.add(new Option(unit, unit));
            controls.append(input, select);
            group.append(title, controls);
            $("#" + adapter.id + "-fields").append(group);
            fields.push({ index, key, label, input, select });
        }
    }

    function clear(message) {
        generation++;
        result = null;
        $("#plan-results").hidden = true;
        $("#plan-results article").replaceChildren();
        status(message);
    }

    function load(plan, message) {
        clear(message);
        form.elements.meaning.value = plan.settings.pressure;
        for (const { index, key, input, select } of fields) {
            const { value, unit } = plan.steps[index].inputs[key];
            input.value = value;
            select.value = unit;
            input.removeAttribute("aria-invalid");
        }
    }

    function read() {
        const plan = api.example();
        plan.settings.pressure = form.elements.meaning.value;
        const missing = [];
        for (const { index, key, label, input, select } of fields) {
            const value = input.valueAsNumber;
            if (!Number.isFinite(value)) missing.push(label);
            input.setAttribute("aria-invalid", String(!Number.isFinite(value)));
            plan.steps[index].inputs[key] = { value, unit: select.value };
        }
        if (missing.length) throw new Error("Missing input — " + missing.join(", ") + ".");
        return api.validate(plan);
    }

    function review(action) {
        try { action(read()); }
        catch (error) {
            clear(error.message + " Pump result unavailable.");
            $("#plan-status").scrollIntoView({ block: "nearest" });
        }
    }

    form.oninput = () => {
        clear("Plan changed. Review and run again.");
        try { read(); }
        catch (error) { status(error.message + " Pump result unavailable."); }
    };
    $("#example-plan").onclick = () => load(api.example(), "Example loaded. Check each input before running.");
    $("#export-plan").onclick = () => review(plan => download(plan, "fluid-plan"));
    $("#import-plan").onchange = async event => {
        const file = event.target.files[0];
        event.target.value = "";
        if (!file) return;
        const token = ++generation;
        try {
            if (file.size > api.limit * 4) throw new Error("Plan exceeds size limit.");
            const plan = api.parse(await file.text());
            if (token === generation) load(plan, "Plan imported. Review and run to calculate.");
        } catch (error) {
            if (token === generation) {
                status("Import rejected. Current plan unchanged. " + error.message);
                $("#plan-status").scrollIntoView({ block: "nearest" });
            }
        }
    };

    const format = item => item.label + " = " + Number(item.value.toPrecision(9)) + " " + item.unit;
    const power = run => format(run.outputs.find(item => item.id === "hydraulicPower"));

    form.onsubmit = event => {
        event.preventDefault();
        review(plan => {
            const reviewInputs = fields.map(({ label, input, select }) => label + " = " + input.value + " " + select.value);
            if (!confirm(["Run Pipe Flow and Pump Hydraulic Power?", ...reviewInputs,
                "This does not save a revision."].join("\n"))) {
                clear("Run canceled.");
                return;
            }
            clear("Running plan…");
            result = api.run(plan);
            const article = $("#plan-results article");
            const primary = document.createElement("strong");
            primary.textContent = power(result);
            article.append(primary);
            for (const adapter of api.route) {
                const rows = result.outputs.filter(item => item.step === adapter.id);
                article.append("\n" + adapter.model.name + " v" + adapter.version + "\n" + rows.map(format).join("\n"));
            }
            article.append("\n" + result.warnings.join("\n"));
            status("Calculated draft. Review before adopting into " + project().title + ".");
            $("#plan-results").hidden = false;
            $("#plan-results").scrollIntoView({ block: "nearest" });
        });
    };
    $("#adopt-plan").onclick = () => review(plan => {
        if (!result || JSON.stringify(result.plan) !== JSON.stringify(plan)) {
            clear("Plan changed. Review and run again.");
            return;
        }
        const revision = (project().assistant?.accepted.length ?? 0) + 1;
        const target = project().title + " · " + project().id;
        if (!confirm(["Adopt both steps as revision " + revision + "?", target, power(result),
            "Earlier revisions will be retained."].join("\n"))) {
            status("Adoption canceled. Project unchanged.");
            return;
        }
        adopt(result);
        clear("Adopted revision " + revision + ". " + $("#status").textContent);
    });

    function render(current, reset) {
        const history = $("#plan-history");
        const entries = current.assistant?.accepted ?? [];
        if (reset) load(entries.at(-1)?.plan ?? api.example(), entries.length
            ? "Latest adopted inputs loaded. Run to calculate a new draft." : "Example inputs. Check each value before running.");
        history.textContent = entries.length ? "" : "No adopted plans in this project.";
        for (const entry of entries.slice().reverse()) {
            const snapshot = api.snapshot(current, entry);
            const article = document.createElement("article");
            const details = document.createElement("details");
            const summary = document.createElement("summary");
            summary.textContent = "Revision " + entry.acceptedRevision + " · " + power(entry);
            details.append(summary, describe(snapshot) + "\n" + entry.warnings.join("\n"));
            const feedback = document.createElement("span");
            feedback.setAttribute("role", "status");
            const button = document.createElement("button");
            button.textContent = "Add to Project Report";
            button.onclick = () => {
                const saved = FormulaFoundryReport.addSnapshot(snapshot);
                feedback.textContent = saved.error || (saved.persisted ? "Report snapshot saved." : "Report storage unavailable.");
            };
            article.append(details, button, " ", feedback);
            history.append(article);
        }
    }
    return { render };
}
