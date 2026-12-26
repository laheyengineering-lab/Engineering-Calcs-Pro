// Standalone calculator controls and frozen Project Report tables for the shared checks.
(function () {
    "use strict";

    const mount = document.querySelector("[data-engineering-decisions]");
    if (!mount) return;
    const id = mount.dataset.engineeringDecisions;
    const panel = document.getElementById("result");
    const checks = window.FormulaFoundryDecisionChecks;
    const number = (key, label, units) => ({ key, label, units, type: "number" });
    const option = (key, label, options) => ({ key, label, options });
    const text = (key, label) => ({ key, label, type: "text" });
    const force = ["kN", "N", "lbf"];
    const stress = ["MPa", "Pa", "psi", "ksi"];
    const length = ["mm", "in", "m", "ft"];
    const yesNo = { "": "Select applicability", yes: "Applies", no: "Outside these assumptions" };
    const configurations = {
        "beam-deflection": {
            scope: "Static service load, ideal supports, constant EI, small elastic deflection and negligible shear deformation.",
            fields: [option("criterion", "Serviceability limit", { "": "Select a limit", 180: "L/180", 240: "L/240", 360: "L/360", 480: "L/480", "custom-span": "Custom span ratio", "custom-length": "Custom absolute deflection" }),
                number("ratio", "Custom denominator in L/n"), number("deflection", "Maximum absolute deflection", length)]
        },
        "column-buckling": {
            scope: "Straight circular column under concentric static compression. Ideal end restraints and no governing local or other buckling mode.",
            fields: [number("compression", "Applied axial compression", force),
                number("proportional", "Compressive proportional limit", stress), number("yield", "Compressive yield strength", stress)]
        },
        "hertzian-contact": {
            scope: "Static normal load, smooth frictionless homogeneous elastic bodies, small nonconformal contact patch relative to curvature and body dimensions.",
            fields: [number("pressure", "Allowable peak contact pressure", stress),
                option("ductile", "Both bodies are ductile and isotropic", yesNo),
                number("yield", "Lower uniaxial yield strength of the two bodies", stress)]
        },
        "bearing-life": {
            scope: "Conventional rolling fatigue for the specific bearing at constant speed and load within manufacturer limits. Choose basic conditions only if the manufacturer confirms they apply.",
            fields: [number("hours", "Minimum required operating life (h)"), number("reliability", "Target reliability (%)"),
                number("factor", "Supplier reliability factor a₁ (above 90%)"),
                option("modification", "Lubrication and contamination model", { "": "Select operating model", basic: "Basic operating conditions", adjusted: "Supplier-adjusted operating conditions" }),
                number("operatingFactor", "Supplier operating factor (aISO or aSKF)"),
                number("viscosity", "Viscosity ratio κ"), text("contamination", "Lubricant and contamination context"),
                text("source", "Supplier, bearing, document revision and factor reference")]
        },
        "bolt-torque": {
            scope: "Compatible threaded fastener under static axial preload with characterized torque-control conditions. Enter the proof data for the specific grade, size and thread.",
            fields: [number("proof", "Proof strength for the selected fastener", stress),
                number("area", "Tensile stress area of the actual thread", ["mm²", "in²"]),
                text("source", "Grade, thread and proof data source"),
                number("scatter", "Initial preload scatter bound ± (%)"),
                number("embedment", "Short-term embedment loss of lower preload (%)"),
                number("minimum", "Minimum required retained preload", force)]
        },
        "dc-wire-voltage-drop": {
            scope: "The installed rating applies to the same conductor material, size and DC operating conditions. Use the corrected rating from an applicable source.",
            fields: [number("ampacity", "Corrected installed ampacity (A)"), text("insulation", "Insulation type and temperature rating"),
                text("installation", "Installation, grouping and terminal limits"),
                number("ambient", "Ambient temperature", ["°C", "°F"]), text("source", "Rating source, edition or manufacturer reference")]
        },
        "factor-of-safety": {
            scope: "Capacity and demand refer to the same governing static failure mode and load basis. Other failure modes and load combinations need separate checks.",
            fields: [number("minimum", "Minimum required safety factor"), text("mode", "Governing failure mode and capacity basis")]
        },
        "shaft-torsion": {
            scope: "Uniform solid or concentric hollow circular section under static pure torsion, with linear elasticity and small twist. Excludes stress concentrations, combined loads, fatigue and instability.",
            fields: [number("shear", "Maximum allowable shear stress", stress), number("twist", "Maximum allowable twist (°)")]
        },
        "fillet-weld": {
            scope: "A single straight equal-leg weld with direct static concentric load in the weld plane. The directional model requires strain compatibility and excludes HSS perimeter welds in tension. Enter demand on the selected ASD or LRFD basis.",
            fields: []
        },
        "wall-heat-loss": {
            scope: "Steady one-dimensional transmission through an assembly with representative effective U or R, constant temperatures, and no infiltration or storage.",
            fields: [number("maximum", "Maximum permitted transmission heat loss", ["W", "BTU/h", "kW"])]
        }
    };

    const config = configurations[id];
    const references = {
        "beam-deflection": "MIT 1.105, Engineering Mechanics for Structures, Ch. 10. Project-selected serviceability criterion.",
        "column-buckling": "MIT 2.002 (Spring 2004), Lecture 2. Project material data for the compressive limits.",
        "hertzian-contact": "Johnson, Contact Mechanics (1985), eq. 3.45 and p. 95; NBS Technical Note 962 (1978), §2.",
        "bearing-life": "ISO 281:2007 basic-life model; applicable supplier documentation for adjustment factors.",
        "bolt-torque": "NASA RP-1228 (1990), Fastener Torque; NASA-STD-5020B, §4.3 and Appendix A.",
        "dc-wire-voltage-drop": "Use the entered installation-specific rating source and governing edition.",
        "factor-of-safety": "Capacity-to-demand ratio on the entered governing failure basis.",
        "shaft-torsion": "MIT 3.11 (Fall 1999), Shear and Torsion. Project-entered shear and twist limits.",
        "fillet-weld": "ANSI/AISC 360-22 (August 2022), J2.2b and J2.4.",
        "wall-heat-loss": "DOE-HDBK-1012/2-92, Module 2, Conduction Heat Transfer."
    };
    const controls = new Map();
    function element(parent, tag, content, className) {
        const node = document.createElement(tag);
        if (content !== undefined) node.textContent = content;
        if (className) node.className = className;
        parent.append(node);
        return node;
    }

    function select(parent, id, options) {
        const node = element(parent, "select");
        node.id = id;
        const firstValue = options.some(([value]) => value === "") ? "" : options[0][0];
        for (const [value, label] of options) {
            const choice = element(node, "option", label);
            choice.value = value;
            choice.defaultSelected = value === firstValue;
        }
        return node;
    }

    function addControl(definition) {
        const area = element(mount, "div", undefined, "ff-decision-field");
        const inputId = "decision-" + definition.key;
        element(area, "label", definition.label).htmlFor = inputId;
        const row = element(area, "div", undefined, "ff-decision-input");
        let input;
        if (definition.options) {
            input = select(row, inputId, Object.entries(definition.options));
        } else {
            input = element(row, "input");
            input.id = inputId;
            input.type = definition.type;
            if (input.type === "number") input.step = "any";
            else input.maxLength = 200;
        }
        const unit = definition.units ? select(row, inputId + "-basis", definition.units.map((value) => [value, value])) : null;
        if (unit) unit.setAttribute("aria-label", definition.label + " units");
        controls.set(definition.key, { input, unit, area });
    }

    element(mount, "summary", "Preliminary decision checks");
    element(mount, "p", config.scope).id = "decision-model-scope";
    addControl(option("scope", "Do the model assumptions above apply?", yesNo));
    controls.get("scope").input.setAttribute("aria-describedby", "decision-model-scope");
    config.fields.forEach(addControl);

    const value = (key) => controls.get(key).input.value.trim();
    const magnitude = (key) => {
        const { input } = controls.get(key);
        return input.validity.badInput ? NaN : (input.value === "" ? null : input.valueAsNumber);
    };
    const basis = (key) => controls.get(key).unit.value;
    const converted = (key, convert, toUnit, outputUnit) => {
        const raw = magnitude(key);
        if (raw === null) return null;
        const si = convert(raw, basis(key));
        return toUnit ? toUnit(si, outputUnit) : si;
    };
    const scope = () => value("scope");
    const applicable = () => checks.applicable(scope());

    function updateVisibility() {
        if (id === "beam-deflection") {
            controls.get("ratio").area.hidden = value("criterion") !== "custom-span";
            controls.get("deflection").area.hidden = value("criterion") !== "custom-length";
        }
        if (id === "bearing-life") {
            const adjusted = value("modification") === "adjusted";
            for (const key of ["operatingFactor", "viscosity", "contamination"]) controls.get(key).area.hidden = !adjusted;
            controls.get("factor").area.hidden = !(magnitude("reliability") > 90);
            controls.get("source").area.hidden = !adjusted && !(magnitude("reliability") > 90);
        }
    }
    mount.addEventListener("input", updateVisibility);
    mount.addEventListener("change", updateVisibility);
    mount.closest("form")?.addEventListener("reset", () => queueMicrotask(updateVisibility));
    updateVisibility();

    const adapter = {
        "beam-deflection"({ spanM, actual, unit }) {
            const choice = value("criterion");
            const custom = choice === "custom-length"
                ? converted("deflection", convertDistance, convertDistanceToUnit, unit) : magnitude("ratio");
            return [checks.beam({ span: convertDistanceToUnit(spanM, unit), actual, choice, custom, scope: scope(), unit })];
        },
        "column-buckling"(data) {
            const { forceUnit, lengthUnit } = data;
            const stressUnit = forceUnit === "lbf" ? "ksi" : "MPa";
            return checks.column({ ...data, forceUnit, stressUnit, scope: scope(),
                compressionN: converted("compression", convertForce), proportionalPa: converted("proportional", convertStress),
                yieldPa: converted("yield", convertStress), asForce: (n) => convertForceToUnit(n, forceUnit),
                asStress: (pa) => convertStressToUnit(pa, stressUnit), asLength: (m) => convertDistanceToUnit(m, lengthUnit) });
        },
        "hertzian-contact"(data) {
            return checks.hertz({ ...data, scope: scope(), ductile: value("ductile"),
                allowable: converted("pressure", convertStress, convertStressToUnit, data.unit),
                yieldStrength: converted("yield", convertStress, convertStressToUnit, data.unit) });
        },
        "bearing-life"(data) {
            return [checks.bearing({ ...data, scope: scope(), requiredHours: magnitude("hours"), reliability: magnitude("reliability"),
                factor: magnitude("factor"), modification: value("modification"), operatingFactor: magnitude("operatingFactor"),
                viscosityRatio: magnitude("viscosity"), contamination: value("contamination"), source: value("source") })];
        },
        "bolt-torque"({ loadN, unit, torque, torqueUnit }) {
            return checks.bolt({ preload: convertForceToUnit(loadN, unit), unit, scope: scope(), torque, torqueUnit,
                proofStrength: converted("proof", convertStress), tensileArea: converted("area", convertArea),
                asForce: (load) => convertForceToUnit(load, unit),
                proofInput: [magnitude("proof"), basis("proof")], areaInput: [magnitude("area"), basis("area")], source: value("source"),
                minimum: converted("minimum", convertForce, convertForceToUnit, unit), scatter: magnitude("scatter"), embedment: magnitude("embedment") });
        },
        "dc-wire-voltage-drop"({ current, material, size }) {
            return [checks.wire({ current, material, size, scope: scope(), ampacity: magnitude("ampacity"),
                insulation: value("insulation"), installation: value("installation"), ambient: magnitude("ambient"),
                ambientUnit: basis("ambient"), source: value("source") })];
        },
        "factor-of-safety"({ actual, basis }) {
            const mode = value("mode");
            return [checks.compare({ title: "Minimum factor of safety", actual, requirement: magnitude("minimum"),
                kind: "minimum", limits: config.scope, inputs: { "Governing mode": mode, "Capacity basis selected": basis },
                issue: applicable() || (!mode ? { status: "missing", reason: "Identify the governing static failure mode and capacity basis." } : undefined) })];
        },
        "shaft-torsion"({ shear, twist, unit, boreMissing }) {
            const context = { limits: config.scope, issue: boreMissing
                ? { status: "missing", reason: "Enter the inner diameter explicitly for a hollow section." } : applicable() };
            return [
                checks.compare({ ...context, title: "Shaft shear stress magnitude", actual: Math.abs(shear),
                    requirement: converted("shear", convertStress, convertStressToUnit, unit), unit }),
                checks.compare({ ...context, title: "Shaft twist magnitude", actual: Math.abs(twist), requirement: magnitude("twist"), unit: "°" })
            ];
        },
        "fillet-weld"(data) {
            return [checks.weld({ ...data, scope: scope() })];
        },
        "wall-heat-loss"({ actual, unit }) {
            const raw = magnitude("maximum");
            const units = fluidThermalUnits.heatRate;
            return [checks.compare({ title: "Assembly transmission heat loss", actual,
                requirement: raw === null ? null : raw * units[basis("maximum")] / units[unit], unit, limits: config.scope,
                issue: actual < 0 ? { status: "unsupported", reason: "These temperatures produce heat gain. A heat-loss limit does not apply." } : applicable() })];
        }
    }[id];

    const labels = {
        above: "Above requirement", below: "Below requirement", equal: "At requirement",
        invalid: "Unevaluated — invalid check input", missing: "Unevaluated — missing governing data",
        unsupported: "Unevaluated — outside model"
    };
    let publication;
    function safe(value) {
        if (value === null || value === undefined || value === "") return "Unavailable";
        if (typeof value === "number" && !Number.isFinite(value)) return "Invalid";
        return value;
    }
    function format(value, unit) {
        return [typeof value === "number" ? formatEngineeringValue(value, { digits: 8 }) : value, unit].filter((item) => item !== "").join(" ");
    }

    function definitionList(parent, rows) {
        const values = element(parent, "dl");
        for (const [label, raw, unit] of rows) {
            element(values, "dt", label);
            element(values, "dd", format(raw, unit));
        }
    }

    function decisionContext(check) {
        const rows = [
            ["Model limits", check.limits, ""],
            ["Method reference", references[id], ""],
            ["Applicability input", yesNo[scope()], ""]
        ];
        for (const [label, entry] of Object.entries(check.inputs)) {
            const [raw, unit = ""] = Array.isArray(entry) ? entry : [entry];
            rows.push([label, safe(raw), Number.isFinite(raw) ? unit : ""]);
        }
        return rows;
    }

    function publish(data) {
        const container = element(panel, "section", undefined, "ff-decision-results");
        container.setAttribute("aria-label", "Preliminary decision checks");
        const results = adapter(data);
        const contexts = results.map(decisionContext);
        const shared = contexts[0].filter(([label, value, unit]) => contexts.every((rows) =>
            rows.some(([otherLabel, otherValue, otherUnit]) => label === otherLabel && value === otherValue && unit === otherUnit)));
        const sharedLabels = new Set(shared.map(([label]) => label));
        const tables = results.map((check, index) => {
            const card = element(container, "section", undefined, "ff-decision-result");
            card.dataset.decisionStatus = check.status;
            element(card, "h4", check.title);
            const outcome = labels[check.status];
            element(card, "p", outcome, "ff-decision-outcome");
            const comparison = [
                ["Requirement (" + check.kind + ")", safe(check.requirement), check.requirement === null ? "" : check.unit],
                ["Actual", safe(check.actual), check.actual === null ? "" : check.unit],
                ["Margin (positive is favorable)", safe(check.margin), check.margin === null ? "" : check.unit],
                ["Reason", check.reason, ""]
            ];
            definitionList(card, [...comparison, ...contexts[index].filter(([label]) => !sharedLabels.has(label))]);
            return { caption: check.title, columns: ["Decision detail", "Value", "Units"],
                rows: [["Outcome", outcome, ""], ...comparison, ...contexts[index]] };
        });
        const context = element(container, "section", undefined, "ff-decision-result ff-decision-context");
        element(context, "h4", "Decision inputs and model limits");
        definitionList(context, shared);
        publication = { container, tables };
    }

    window.FormulaFoundryDecisionPage = Object.freeze({
        publish,
        reset() {
            for (const { input, unit } of controls.values()) {
                if (input.tagName === "SELECT") input.value = [...input.options].find((choice) => choice.defaultSelected).value;
                else input.value = input.defaultValue;
                if (unit) unit.selectedIndex = 0;
            }
            mount.open = false;
            updateVisibility();
        },
        snapshotTables: () => publication?.container.parentNode === panel ? publication.tables : []
    });
})();
