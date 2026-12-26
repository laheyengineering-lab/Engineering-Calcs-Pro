(() => {
    "use strict";
    const prefs = WorkbenchPreferences;
    const $ = (id) => document.getElementById(id);
    const tool = calculators.find(({ path, status }) =>
        status !== "coming-soon" && window.location.pathname.endsWith("/" + path));

    function add(parent, tag, text, className) {
        const node = document.createElement(tag);
        if (text) node.textContent = text;
        if (className) node.className = className;
        parent.append(node);
        return node;
    }

    function button(parent, text, handler) {
        const node = add(parent, "button", text, "secondary-button");
        node.type = "button";
        node.addEventListener("click", handler);
        return node;
    }

    function disclosure(parent, title) {
        const details = add(parent, "details", null, "workbench-detail");
        add(details, "summary", title);
        return details;
    }

    function availability(node) {
        node.textContent = prefs.available ? "" : "Browser storage is unavailable. Workbench choices last on this page only.";
    }

    function unitPreference(host, apply) {
        const label = add(host, "label", "Small dimensions ");
        const select = add(label, "select");
        for (const [value, title] of [["", "Calculator defaults"], ["mm", "Metric (mm)"], ["in", "Inch (in)"]]) {
            add(select, "option", title).value = value;
        }
        select.value = prefs.state.length;
        select.addEventListener("change", () => {
            prefs.state.length = select.value;
            for (const saved of Object.values(prefs.state.tools)) {
                for (const key of Object.keys(saved)) if (key.startsWith("length:")) delete saved[key];
            }
            prefs.save();
            apply();
        });
        return select;
    }

    function home(host) {
        const controls = add(host, "div", null, "workbench-controls");
        const render = () => {
            for (const [name, list] of lists) {
                list.replaceChildren();
                for (const id of prefs.state[name]) {
                    const item = calculators.find((entry) => entry.id === id);
                    if (!item) continue;
                    const row = add(list, "li");
                    add(row, "a", item.name).href = item.path;
                    if (name === "favorites") button(row, "Remove " + item.name, () => {
                        prefs.state.favorites = prefs.state.favorites.filter((favorite) => favorite !== id);
                        prefs.save();
                        render();
                        controls.querySelector("button").focus();
                    });
                }
                if (!list.children.length) add(list, "li", name === "favorites" ? "No favorite tools yet." : "No recent tools yet.");
            }
            availability(note);
        };
        const picker = unitPreference(controls, render);
        button(controls, "Clear recent tools", () => { prefs.state.recents = []; prefs.save(); render(); });
        button(controls, "Clear favorites", () => { prefs.state.favorites = []; prefs.save(); render(); });
        button(controls, "Clear all workbench data", () => { prefs.clear(); picker.value = ""; render(); });
        const note = add(host, "p");
        note.setAttribute("role", "status");
        const lists = new Map([["recents", "Recent tools"], ["favorites", "Favorites"]].map(([key, label]) => {
            add(host, "h3", label);
            return [key, add(host, "ul", null, "workbench-tool-list")];
        }));
        render();
        window.addEventListener("pageshow", (event) => {
            if (!event.persisted) return;
            prefs.load();
            picker.value = prefs.state.length;
            render();
        });
    }

    const threadExampleForceN = 10_000;
    const threadExamplePitchM = 0.00175;
    const threadPitchFromMeters = (meters, unit) =>
        unit === "TPI" ? distanceUnits.in / meters : convertDistanceToUnit(meters, unit);
    const examples = {
        "differential-thermal-expansion": ["Free expansion of a steel pin and aluminum sleeve.", {
            secA1Material: "carbon-steel", secA1Length: 500, secA1Ti: 20, secA1Tf: 100,
            secB1Material: "aluminum", secB1Length: 500, secB1Ti: 20, secB1Tf: 100
        }],
        "thread-strength": ["M12 × 1.75 geometry, 84.3 mm² tensile stress area, and a 10 kN tensile load. Example strengths are entered directly.", {
            majorDiameter: 12, tensileStressArea: 84.3, engagementLength: 12,
            boltStrength: 800, internalStrength: 400
        }],
        "press-fit": ["A 50 mm steel shaft in a 90 mm steel hub with 0.04 mm diametral interference.", {
            interfaceDiameter: 50, diametralInterference: 0.04, hubOuterDiameter: 90, shaftBoreDiameter: 0,
            engagementLength: 30, hubMaterial: "carbon-steel", shaftMaterial: "carbon-steel"
        }],
        "fillet-weld": ["A 6 mm E70XX fillet with 300 mm total effective length.", { weldLeg: 6, weldLength: 300 }],
        "moment": ["A force of 150 N with a 0.4 m perpendicular lever arm.", { force: 150, distance: 0.4 }],
        "cylinder-force": ["A 50 mm bore, 20 mm rod and a 6 bar working pressure.", { boreDiameter: 50, rodDiameter: 20, workingPressure: 6 }]
    };
    const smallDimensions = {
        lengthUnit: ["originalLength"],
        distanceUnit: ["interfaceDiameter", "hubOuterDiameter", "shaftBoreDiameter", "engagementLength", "majorDiameter", "boreDiameter", "rodDiameter"],
        areaUnit: ["tensileStressArea"]
    };
    const liveTools = new Set(["differential-thermal-expansion", "thread-strength", "press-fit", "fillet-weld", "moment", "cylinder-force"]);
    const displayUnits = (option) => Array.from(option.options, ({ value }) => value);
    const has = (select, value) => displayUnits(select).includes(value);
    const isDimension = (select) => (has(select, "mm") && has(select, "in")) ||
        (select.id === "areaUnit" && has(select, "mm²") && has(select, "in²"));

    function calculator(column, result) {
        const header = document.querySelector(".calculator-header");
        const id = tool.id;
        const form = column.querySelector("form");
        const modern = Boolean(form?.matches("#expansionForm, #electricalForm"));
        const live = liveTools.has(id) || id === "multilayer-insulation" || form?.id === "electricalForm";
        const calculate = column.querySelector('.button-row button[onclick^="calculate"], button[type="submit"]');
        const reset = column.querySelector('.button-row button[onclick^="reset"], button[type="reset"]');
        const storageKey = (select) => isDimension(select) ? "length:" + select.id : select.id;
        const isMaterial = (select) => /material/i.test(select.id) && Array.from(select.options).some((option) =>
            typeof getMaterial === "function" && Boolean(getMaterial(option.value)));
        const saveable = (select) => select.id && (/unit/i.test(select.id) || isMaterial(select));
        const selectors = () => Array.from(column.querySelectorAll("select")).filter(saveable);
        const example = examples[id];
        const start = new Map(Array.from(column.querySelectorAll("input, select, textarea"), (node) => [node, node.value]));
        const threadForceUnit = id === "thread-strength" ? $("forceUnit") : null;
        const threadPitchUnit = id === "thread-strength" ? $("pitchUnit") : null;
        let previousThreadForceUnit = threadForceUnit?.value;
        let previousThreadPitchUnit = threadPitchUnit?.value;
        let adjusting = false;
        let worked = false;
        let state = "draft";
        let pending;

        prefs.visit(id);
        document.body.classList.add("workbench-page");
        const theory = document.querySelector(".theory-column, .electrical-theory");
        const analysis = document.querySelector(".electrical-analysis");
        if (theory?.parentElement === column.parentElement) column.after(theory);
        const diagram = column.querySelector(":scope > figure");
        if (diagram) {
            const supported = disclosure(column, "Calculator diagram");
            supported.append(diagram);
        }
        if (analysis) analysis.prepend(result);
        if (theory) {
            const detail = disclosure(theory, "Theory, assumptions and formulas");
            detail.append(...Array.from(theory.children).filter((node) => node !== detail));
            theory.id ||= "theory";
        }
        for (const member of ["membersA", "membersB"].map($).filter(Boolean)) {
            const optionalRows = Array.from(member.children).slice(1);
            const details = disclosure(member, "Add sections in series");
            details.append(...optionalRows);
        }
        for (const label of column.querySelectorAll("label:not([for])")) {
            const next = label.nextElementSibling;
            const field = next?.matches("input, select") ? next : next?.querySelector("input, select");
            if (field?.id) label.htmlFor = field.id;
        }

        column.id ||= "workbench-inputs";
        column.tabIndex = -1;
        result.tabIndex = -1;
        const controls = add(header, "div", null, "workbench-controls");
        add(controls, "a", "Jump to inputs").href = "#" + column.id;
        add(controls, "a", "Jump to results").href = "#result";
        if (theory) {
            const link = add(controls, "a", "Theory and assumptions");
            link.href = "#" + theory.id;
            link.addEventListener("click", () => { theory.querySelector("details").open = true; });
        }
        const favorite = button(controls, "", () => {
            const favorites = prefs.state.favorites;
            prefs.state.favorites = favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id];
            prefs.save();
            renderFavorite();
        });
        const settings = disclosure(header, "Workbench preferences");
        const note = add(header, "p", null, "workbench-storage");
        note.setAttribute("role", "status");
        function renderFavorite() {
            const saved = prefs.state.favorites.includes(id);
            favorite.textContent = saved ? "Remove favorite" : "Favorite this tool";
            favorite.setAttribute("aria-pressed", String(saved));
            availability(note);
        }
        renderFavorite();

        const status = add(document.createDocumentFragment(), "p", null, "workbench-state");
        status.setAttribute("role", "status");
        const resultHost = result.parentElement;
        resultHost.insertBefore(status, result);
        const compact = add(document.createDocumentFragment(), "a", null, "workbench-result-summary");
        compact.href = "#result";
        compact.hidden = true;
        (column.querySelector(".calculator-box") || column).prepend(compact);

        function show(next) {
            if (state !== next || !status.textContent) {
                state = next;
                status.dataset.workbenchState = next;
                status.textContent = {
                    draft: live ? "Draft · edit the inputs or select Calculate." : "Draft · select Calculate to run these inputs.",
                    live: live ? "Live result" : "Current result",
                    invalid: "Invalid inputs · check the result for details.",
                    stale: "Stale · inputs changed. Calculate again.",
                    reset: "Reset · ready to calculate."
                }[next];
            }
            const value = result.querySelector(".result-value")?.textContent.trim() || "";
            compact.hidden = next !== "live" || !value;
            if (!compact.hidden) compact.textContent = value + " · View results";
        }

        function readResult() {
            if (result.querySelector(".result-value")) {
                worked = true;
                show("live");
            } else if (result.querySelector("h3, h2")) {
                show("invalid");
            }
        }
        new MutationObserver(readResult).observe(result, { childList: true, subtree: true, characterData: true });

        function dimensionFields(select) {
            if (select.id === "lengthUnit" && id === "differential-thermal-expansion") {
                return [...column.querySelectorAll('input[id$="Length"]')];
            }
            const sibling = select.closest(".input-row")?.querySelector("input[type=number]");
            return sibling ? [sibling] : (smallDimensions[select.id] || []).map($).filter(Boolean);
        }

        function changeSelect(select, next) {
            const before = select.value;
            if (before === next || !has(select, next)) return;
            if (!modern && isDimension(select) && select !== threadPitchUnit) {
                const units = has(select, "mm²") ? areaUnits : distanceUnits;
                if (units[before] && units[next]) {
                    for (const field of dimensionFields(select)) {
                        if (Number.isFinite(field.valueAsNumber)) {
                            field.value = String(field.valueAsNumber * units[before] / units[next]);
                        }
                    }
                }
            }
            if (id === "differential-thermal-expansion" && select.id === "alphaUnit") {
                for (const field of column.querySelectorAll('input[id$="Alpha"]')) {
                    if (Number.isFinite(field.valueAsNumber)) {
                        field.value = String(field.valueAsNumber * DTE_ALPHA_UNITS[before] / DTE_ALPHA_UNITS[next]);
                    }
                }
            }
            if (id === "differential-thermal-expansion" && select.id === "temperatureUnit") {
                for (const field of column.querySelectorAll('input[id$="Ti"], input[id$="Tf"]')) {
                    if (Number.isFinite(field.valueAsNumber)) {
                        field.value = String(convertAbsoluteTemperatureToUnit(convertAbsoluteTemperature(field.valueAsNumber, before), next));
                    }
                }
            }
            if (!modern && example && select !== threadForceUnit) {
                const table = select.id === "forceUnit" ? forceUnits :
                    select.id === "pressureUnit" ? stressUnits : null;
                const field = select.closest(".input-row")?.querySelector("input[type=number]");
                if (field && table?.[before] && table[next] && Number.isFinite(field.valueAsNumber)) {
                    field.value = String(field.valueAsNumber * table[before] / table[next]);
                }
            }
            select.value = next;
            select.dispatchEvent(new Event(modern ? "input" : "change", { bubbles: true }));
        }

        function preferred(select) {
            if (!prefs.state.length || !isDimension(select)) return start.get(select);
            if (has(select, "mm²")) return prefs.state.length === "mm" ? "mm²" : "in²";
            if (select.id === "units-distance" && id !== "wall-mounting") return start.get(select);
            if (start.get(select) === "m" && !["moment", "wall-mounting"].includes(id)) return start.get(select);
            return prefs.state.length;
        }

        function restoreChoices() {
            const saved = prefs.state.tools[id] || {};
            for (const select of selectors().filter((node) => !isMaterial(node))) {
                const next = saved[storageKey(select)] || preferred(select);
                changeSelect(select, next);
            }
            for (const select of selectors().filter(isMaterial)) {
                const next = saved[storageKey(select)] ?? select.value;
                changeSelect(select, next);
            }
        }

        function updateUnits() {
            adjusting = true;
            restoreChoices();
            adjusting = false;
            edited();
            renderFavorite();
        }

        const units = unitPreference(settings, updateUnits);
        button(settings, "Clear this tool’s preferences", () => {
            delete prefs.state.tools[id];
            prefs.save();
            reloadInputs();
        });
        button(settings, "Clear all workbench data", () => {
            prefs.clear();
            units.value = "";
            reloadInputs();
            renderFavorite();
        });

        function prepare() {
            if (example) {
                for (const [field, value] of Object.entries(example[1])) {
                    const node = $(field);
                    if (!node) continue;
                    if (node.tagName === "SELECT") changeSelect(node, String(value));
                    else node.value = String(value);
                }
            }
            if (threadForceUnit) {
                previousThreadForceUnit = threadForceUnit.value;
                previousThreadPitchUnit = threadPitchUnit.value;
                for (const [material, strength] of [["boltMaterial", "boltStrength"], ["internalMaterial", "internalStrength"]]) {
                    if (prefs.state.tools[id]?.[material] && has($(material), prefs.state.tools[id][material])) $(strength).value = "";
                }
            }
            restoreChoices();
            if (threadForceUnit) {
                $("appliedLoad").value = String(convertForceToUnit(threadExampleForceN, threadForceUnit.value));
                $("threadPitch").value = String(threadPitchFromMeters(threadExamplePitchM, threadPitchUnit.value));
            }
        }

        function reloadInputs() {
            clearTimeout(pending);
            adjusting = true;
            if (form) form.reset();
            else if (reset?.onclick) reset.onclick();
            else for (const [node, value] of start) node.value = value;
            queueMicrotask(() => {
                if (!modern) {
                    for (const [node, value] of start) if (node.tagName === "SELECT") node.value = value;
                    prepare();
                } else {
                    restoreChoices();
                }
                worked = false;
                if (!modern || form.id === "expansionForm") window.FormulaFoundryReport?.clearResult();
                show("reset");
                adjusting = false;
                availability(note);
            });
        }

        if (example) {
            const hint = add(document.createDocumentFragment(), "p", "Example inputs · " + example[0], "workbench-example");
            const box = column.querySelector(".calculator-box") || column;
            box.querySelector("h2")?.after(hint);
        }
        const mode = column.querySelector("h2");
        if (mode && !example) mode.after(add(document.createDocumentFragment(), "p",
            live ? "Results update as you edit." : "Calculate to refresh results after editing inputs.", "workbench-example"));

        function edited() {
            if (adjusting) return;
            if (live && calculate) {
                clearTimeout(pending);
                pending = setTimeout(() => calculate.click(), 150);
            }
            if (!form || form.id !== "electricalForm") {
                if (worked) {
                    result.textContent = "Inputs changed. Calculate again to update the result.";
                    show("stale");
                } else {
                    if (state === "invalid") result.textContent = "Ready to calculate.";
                    show("draft");
                }
                window.FormulaFoundryReport?.clearResult();
            }
        }

        threadForceUnit?.addEventListener("change", () => {
            const load = $("appliedLoad");
            const next = threadForceUnit.value;
            if (next !== previousThreadForceUnit && Number.isFinite(load.valueAsNumber)) {
                load.value = String(convertForceToUnit(convertForce(load.valueAsNumber, previousThreadForceUnit), next));
            }
            previousThreadForceUnit = next;
        });
        threadPitchUnit?.addEventListener("change", () => {
            const pitch = $("threadPitch");
            const value = pitch.valueAsNumber;
            const next = threadPitchUnit.value;
            if (next !== previousThreadPitchUnit && Number.isFinite(value) && value > 0) {
                const meters = previousThreadPitchUnit === "TPI"
                    ? distanceUnits.in / value : convertDistance(value, previousThreadPitchUnit);
                const converted = threadPitchFromMeters(meters, next);
                if (Number.isFinite(converted) && converted > 0) pitch.value = String(converted);
            }
            previousThreadPitchUnit = next;
        });
        column.addEventListener("input", edited);
        column.addEventListener("change", (event) => {
            const select = event.target;
            if (!adjusting && select.tagName === "SELECT" && saveable(select)) {
                const saved = prefs.state.tools[id] ||= {};
                saved[storageKey(select)] = select.value;
                prefs.save();
                availability(note);
            }
            if (select.tagName === "SELECT" && !modern) edited();
        });
        if (reset) {
            reset.addEventListener("click", (event) => {
                if (adjusting) return;
                event.preventDefault();
                event.stopImmediatePropagation();
                reloadInputs();
            }, true);
        }
        calculate?.addEventListener("click", () => clearTimeout(pending));
        if (!form && calculate) column.addEventListener("keydown", (event) => {
            if (event.key === "Enter" && event.target.matches('input:not([type="checkbox"])')) {
                event.preventDefault();
                calculate.click();
            }
        });

        adjusting = true;
        prepare();
        adjusting = false;
        show("draft");
        readResult();
    }

    function init() {
        if ($("workbenchHome")) home($("workbenchHome"));
        const column = document.querySelector(".calculator-column");
        const result = $("result");
        if (tool && column && result) calculator(column, result);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
})();
