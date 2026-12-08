// Editable fields are bound to canonical model paths. Unit conversion happens only on commit.
(function (root) {
    "use strict";
    const P = root.FluidPowerProject, M = root.FluidPowerModel;
    const components = {
        cylinder: "Cylinder", cap: "Cap chamber", rod: "Rod chamber", supply: "Supply",
        valve: "Directional valve", return: "Return path", load: "Mechanical load"
    };
    const stages = { extension: "Extension", "extended-dwell": "Extended dwell",
        retraction: "Retraction", "retracted-dwell": "Retracted dwell" };
    const design = { sizing: "Bore sizing", structure: "Rod assessment", production: "Cycle requirements" };
    function name(id, mode) {
        if (id === "return" && mode === "pneumatic") return "Exhaust path";
        if (id === "supply") return mode === "hydraulic" ? "Pump supply" : "Air supply";
        return components[id] || stages[id] || design[id];
    }
    function node(tag, text, cls) {
        const el = document.createElement(tag);
        if (text !== undefined) el.textContent = text;
        if (cls) el.className = cls;
        return el;
    }
    function location(model, path) {
        const keys = path.split(".");
        return keys.length === 2 ? [model[keys[0]], keys[1]] : [model, keys[0]];
    }
    function valueAt(model, path) {
        const [owner, key] = location(model, path);
        return owner[key];
    }
    function read(input, model, units) {
        const path = input.dataset.path;
        const next = JSON.parse(JSON.stringify(model));
        const [owner, key] = location(next, path);
        if (path === "structure.material") {
            Object.assign(owner, M.material(input.value));
        } else if (path === "sizing.candidates") {
            const text = input.value.trim();
            owner[key] = text ? text.split(/[,\s]+/).map(item => {
                const n = Number(item);
                if (!(Number.isFinite(n) && n > 0)) throw Error("Enter positive candidate diameters separated by commas or spaces.");
                return P.toSI(n, "dimension", units);
            }) : [];
        } else if (input.type === "checkbox") {
            owner[key] = input.checked;
        } else if (input.tagName === "SELECT") {
            owner[key] = path === "structure.end" && !input.value ? null : input.value;
        } else {
            if (input.validity.badInput || (!input.value && input.required)
                || (input.value && !Number.isFinite(input.valueAsNumber))) throw Error("Enter a finite value for " + input.dataset.label + ".");
            owner[key] = input.value ? P.toSI(input.valueAsNumber, input.dataset.key, units) : null;
        }
        return next;
    }

    function render(form, selected, c) {
        const m = c.model, u = c.units, mode = m.mode, hydraulic = mode === "hydraulic";
        const panel = document.createDocumentFragment();
        const displayed = (n, key) => n === null ? "" : String(Number(P.fromSI(n, key, u).toPrecision(14)));
        const help = text => panel.append(node("p", text, "fp-help"));
        function field(path, label, key, {optional = false, readonly = false} = {}) {
            const group = node("label"), control = node("span", undefined, "fp-value-field");
            const input = node("input");
            input.type = "number"; input.step = "any"; input.required = !optional;
            input.dataset.path = path; input.dataset.key = key; input.dataset.label = label; input.readOnly = readonly;
            input.value = displayed(valueAt(m, path), key);
            if (optional) input.placeholder = "Optional";
            const unit = P.unit(key, u);
            control.append(input);
            if (unit) control.append(node("span", unit, "fp-field-unit"));
            if (readonly) input.title = "Library property. Select Custom material to edit.";
            group.append(node("span", label), control); panel.append(group);
        }
        function select(path, label, choices) {
            const group = node("label", label), input = node("select");
            input.dataset.path = path;
            for (const [value, text] of choices) input.add(new Option(text, value));
            input.value = valueAt(m, path) ?? "";
            group.append(input); panel.append(group);
        }
        function stats(rows) {
            const dl = node("dl", undefined, "fp-stats");
            for (const [label, v, key] of rows) dl.append(node("dt", label), node("dd", P.quantity(v, key, u)));
            panel.append(dl);
        }
        function button(action, label, disabled = false) {
            const b = node("button", label); b.type = "button"; b.dataset.action = action; b.disabled = disabled; panel.append(b);
        }
        if (selected === "cylinder") {
            field("bore", "Bore diameter", "dimension"); field("rod", "Rod diameter", "dimension"); field("stroke", "Stroke length", "dimension");
            const g = computeCylinderVolumes(m.bore, m.rod, m.stroke);
            stats([["Piston area", g.pistonArea, "area"], ["Annular area", g.annularArea, "area"], ["Cap swept volume", g.capVolume, "volume"]]);
        } else if (selected === "cap" || selected === "rod") {
            const cap = selected === "cap";
            field(mode + (cap ? ".extensionWorking" : ".retractionWorking"), cap ? "Extension · working" : "Retraction · working", "pressure");
            field(mode + (cap ? ".retractionOpposing" : ".extensionOpposing"), cap ? "Retraction · opposing" : "Extension · opposing", "pressure");
            help("Gauge pressure at port " + (cap ? "A on the full piston face." : "B on the annular piston face.") + " Opposing pressure reduces the usable force.");
        } else if (selected === "load") {
            field("extensionLoad", "Required extension force", "force"); field("retractionLoad", "Required retraction force", "force");
            field("friction", "Resisting friction per stroke", "force");
            help("Enter positive resisting loads in each commanded direction. The same friction allowance is subtracted once per moving stroke.");
        } else if (selected === "supply" && hydraulic) {
            field("hydraulic.loss", "Supply line pressure loss", "pressure"); field("hydraulic.inlet", "Pump inlet · gauge", "pressure");
            field("hydraulic.atmosphere", "Inlet atmospheric reference · absolute", "absolutePressure");
            field("hydraulic.efficiency", "Pump efficiency", "percent");
            field("hydraulic.motorEfficiency", "Motor efficiency", "percent", {optional:true});
            field("hydraulic.pressureLimit", "Available pressure rise", "pressure", {optional:true});
            field("hydraulic.supplyLimit", "Available inlet flow", "flow", {optional:true});
            help("Pump rise is working gauge pressure plus supply loss minus inlet gauge pressure. Dwell power is unspecified.");
        } else if (selected === "supply") {
            field("pneumatic.atmosphere", "Atmospheric pressure · absolute", "absolutePressure");
            field("pneumatic.reference", "Reference pressure · absolute", "absolutePressure");
            field("pneumatic.temperature", "Operating temperature", "temperature");
            field("pneumatic.referenceTemperature", "Reference temperature", "temperature");
            field("pneumatic.pressureLimit", "Available supply pressure · gauge", "pressure", {optional:true});
            field("pneumatic.supplyLimit", "Average reference-air capacity", "referenceFlow", {optional:true});
            help("The capacity uses the entered reference state. Air demand is estimated from swept volume and commanded travel time.");
        } else if (selected === "return") {
            if (hydraulic) {
                field("hydraulic.returnLimit", "Available return flow", "flow", {optional:true});
                help("During retraction the full cap chamber empties while the smaller annular chamber fills. Return flow can exceed the pump supply flow.");
                if (c.result) stats([["Peak return flow", c.result.hydraulic.peakReturn, "flow"]]);
            } else help("The inactive chamber vents through the directional valve. Set exhaust backpressure in the cap and rod chamber inspectors for their opposing strokes.");
        } else if (selected === "valve") {
            help("Extension connects supply P to cap port A and rod port B to the outlet. Retraction reverses these connections. The symbol shows the active paths. Spool geometry, switching time and dwell center condition are unspecified.");
        } else if (selected === "extended-dwell" || selected === "retracted-dwell") {
            field("motion." + (selected === "extended-dwell" ? "extendedDwell" : "retractedDwell"), "Dwell duration", "time");
            help("Zero skips this dwell. Commanded velocity is zero during the interval. Holding pressure and supply power require a separate operating assumption.");
        } else if (selected === "extension" || selected === "retraction") {
            const choices = [["time", "Travel time"], ["speed", "Travel speed"]];
            if (hydraulic) choices.push(["flow", "Chamber inlet flow"]);
            select("motion.basis", "Motion basis · both strokes", choices);
            const k = m.motion.basis;
            const suffix = {time:"Time", speed:"Speed", flow:"Flow"}[k];
            field("motion." + selected + suffix, {time:"Commanded travel time", speed:"Commanded travel speed", flow:"Inlet flow"}[k], k);
            field("targets." + selected + "Time", "Maximum allowed time", "time", {optional:true});
            if (c.result) stats([["Stroke duration", c.result[selected].time, "time"], ["Travel speed", c.result[selected].speed, "speed"]]);
            help("The selected basis governs both directions. Each stroke has its own value.");
        } else if (selected === "production") {
            field("targets.frequency", "Minimum cycle frequency", "frequency", {optional:true});
            field("duration", "Operating duration", "duration", {optional:true});
            help("Production and period totals assume uninterrupted four-stage cycles. Edit dwell and travel requirements by selecting a cycle stage.");
        } else if (selected === "sizing") {
            select("sizing.constraint", "Sizing constraint", [["fixed-rod", "Fixed rod diameter"], ["ratio", "Fixed rod / bore ratio"]]);
            if (m.sizing.constraint === "ratio") field("sizing.ratio", "Rod / bore ratio", "ratio");
            else field("rod", "Selected rod diameter", "dimension");
            field("extensionLoad", "Required extension force", "force"); field("retractionLoad", "Required retraction force", "force");
            const label = node("label", "Candidate bores (" + P.unit("dimension", u) + ")"), list = node("input");
            list.type = "text"; list.dataset.path = "sizing.candidates";
            list.value = m.sizing.candidates.map(d => displayed(d,"dimension")).join(", ");
            label.append(list); panel.append(label);
            if (c.result) {
                const s = c.result.sizing;
                stats([["Theoretical minimum", s.minimum, "dimension"], ["Qualifying candidate", s.candidate, "dimension"],
                    ["Design bore", m.bore, "dimension"]]);
                if (s.reason) help(s.reason);
                button("apply-bore", "Use candidate in design", !s.candidate);
            }
            help("Solve to verify the minimum and screen the listed trial sizes against both force requirements. Enter your own nominal candidates.");
        } else if (selected === "structure") {
            const box = node("input"), label = node("label", undefined, "fp-check");
            box.type = "checkbox"; box.dataset.path = "structure.enabled"; box.checked = m.structure.enabled;
            label.append(box, "Assess the piston rod"); panel.append(label);
            if (m.structure.enabled) {
                select("structure.material", "Material", [["", "Custom material"], ...getMaterialList().map(id => [id, getMaterial(id).displayName])]);
                const preset = Boolean(m.structure.material);
                field("structure.modulus", "Young’s modulus", "modulus", {optional:true,readonly:preset});
                field("structure.yieldStrength", "Yield strength", "stress", {optional:true,readonly:preset});
                field("structure.length", "Unsupported rod length", "dimension", {optional:true});
                select("structure.end", "Ideal end condition", [["", "Choose end condition"], ["pinned-pinned", "Pinned – pinned"], ["fixed-pinned", "Fixed – pinned"],
                    ["fixed-free", "Fixed – free"], ["fixed-fixed", "Fixed – fixed"]]);
                field("structure.load", "Design load (+ compression)", "force", {optional:true});
                field("structure.requiredRatio", "Minimum Euler load ratio", "ratio", {optional:true});
                if (preset) help(getMaterialMetadata(m.structure.material).condition + ". Verify the rod’s product form and properties.");
                if (c.result?.structure) help(c.result.structure.reason);
            }
            help("Specify the unsupported length, ideal restraints and axial demand independently of stroke and chamber force. Euler theory assumes a straight, slender elastic column.");
        }
        form.replaceChildren(panel);
    }
    root.FluidPowerInspector = { name, components, stages, design, render, read };
})(window);
