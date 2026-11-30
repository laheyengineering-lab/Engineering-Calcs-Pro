(function (root) {
    "use strict";
    const M = root.BeamStudioModel, P = root.BeamStudioProject, R = root.BeamStudioReport;
    const node = (tag, text, cls) => {
        const el = document.createElement(tag);
        if (text !== undefined) el.textContent = text;
        if (cls) el.className = cls;
        return el;
    };
    function select(id, options, value) {
        const field = node("select");
        field.id = id;
        for (const [key, name] of options) field.add(new Option(name, key));
        field.value = value;
        return field;
    }
    function field(label, control, group = null) {
        const row = node("div", undefined, "beam-field"), caption = node("label", label);
        caption.htmlFor = control.id;
        row.append(caption, group || control);
        return row;
    }
    function numeric(id, label, value, key, units, optional = false) {
        const input = node("input");
        input.type = "number"; input.step = "any"; input.id = id; input.dataset.key = key;
        input.required = !optional;
        input.value = value === null ? "" : String(Number(P.fromSI(value, key, units).toPrecision(14)));
        const choices = ["si", "us"].map(sys => [sys, P.unit(key, sys)]);
        const unit = select(id + "-unit", choices, units);
        unit.dataset.unit = "";
        unit.setAttribute("aria-label", label + " unit system");
        unit.title = "Change display units for this configuration";
        const group = node("div", undefined, "studio-quantity");
        group.append(input, unit);
        return field(label, input, group);
    }
    function textField(id, label, value, limit) {
        const input = node(id === "object-notes" ? "textarea" : "input");
        input.id = id; input.value = value; input.maxLength = limit;
        if (input.tagName === "TEXTAREA") input.rows = 2;
        return field(label, input);
    }
    function disclosure(label, open) {
        const details = node("details");
        details.open = open;
        details.append(node("summary", label));
        return details;
    }
    function geometry(c, detailsState) {
        const m = c.model, u = c.units;
        const box = node("div", undefined, "beam-property-body");
        box.append(numeric("beam-length", "Beam length", m.length, "length", u));
        const shape = select("section-type", Object.entries(root.BeamSectionProperties.names), m.section.type);
        box.append(field("Cross section", shape));
        const section = node("div", undefined, "beam-section-editor"), dimensions = node("div", undefined, "beam-fields");
        for (const f of root.BeamSectionUI.getFields(m.section.type)) dimensions.append(numeric("dim-" + f.key, f.label, m.section.dimensions[f.key], "dimension", u));
        const graphic = root.BeamSectionProperties.createDiagram(document, m.section.type, m.section.dimensions, m.axis);
        graphic.setAttribute("class", "beam-cross-section");
        section.append(graphic, dimensions);
        box.append(section, field("Bending axis", select("section-axis", [["x", "x · horizontal centroidal axis"], ["y", "y · vertical centroidal axis"]], m.axis)));
        const material = select("material-id", [["", "Manual properties"], ...getMaterialList().map(id => [id, getMaterial(id).displayName])], m.material.id);
        box.append(field("Material", material), numeric("material-youngsModulus", "Young’s modulus", m.material.youngsModulus, "modulus", u),
            node("small", M.materialBasis(m.material, "youngsModulus"), "beam-basis"));
        const more = disclosure("Material properties and basis", detailsState.material);
        more.id = "materialDetails";
        for (const [key, name, group] of [["yieldStrength", "Yield strength", "stress"], ["density", "Density", "density"]]) {
            more.append(numeric("material-" + key, name + " (optional)", m.material[key], group, u, true), node("small", M.materialBasis(m.material, key), "beam-basis"));
        }
        if (m.material.id) {
            const meta = getMaterialMetadata(m.material.id);
            if (meta?.condition) more.append(node("p", meta.condition));
            if (meta?.caveats) more.append(node("p", meta.caveats));
            for (const source of getMaterialSources(m.material.id)) more.append(node("p", source.title + " · " + source.publisher));
        }
        box.append(more);
        const props = disclosure("Section properties", detailsState.section), dl = node("dl", undefined, "beam-pairs");
        props.id = "sectionDetails";
        const g = M.geometry(m);
        for (const [name, n, group] of [["Area", g.area, "area"], ["Centroid x", g.centroidX, "dimension"], ["Centroid y", g.centroidY, "dimension"],
            ["Second moment I", g.inertia, "inertia"], ["Positive fiber c+", g.positive, "dimension"], ["Negative fiber |c−|", g.negative, "dimension"],
            ["Modulus S+", g.modulusPositive, "sectionModulus"], ["Modulus S−", g.modulusNegative, "sectionModulus"],
            ["Rigidity EI", g.rigidity, "rigidity"], ["Beam mass", g.mass, "mass"]]) {
            dl.append(node("dt", name), node("dd", R.quantity(n, group, u)));
        }
        props.append(root.BeamSectionProperties.createDiagram(document, m.section.type, m.section.dimensions, m.axis), dl); box.append(props);
        return box;
    }

    function object(c, obj) {
        const u = c.units, box = node("div", undefined, "beam-property-body");
        const support = M.isSupport(obj.type);
        if (support) box.append(field("Support type", select("object-type", ["pin", "roller", "fixed"].map(t => [t, M.types[t]]), obj.type)));
        else box.append(textField("object-name", "Load name", obj.name, 50));
        const positions = obj.type === "uniform" ? [["start", "Start station"], ["end", "End station"]] : [["x", "Axial position"]];
        for (const [key, label] of positions) box.append(numeric("object-" + key, label, obj[key], "length", u));
        if (support) {
            const notes = { fixed: "End clamp · transverse displacement and slope restrained.", pin: "Pin · axial and transverse translation restrained. Rotation free.",
                roller: "Roller · transverse translation restrained. Axial translation and rotation free." };
            box.append(node("p", notes[obj.type], "beam-help"));
            if (c.model.supports.length === 1 && obj.type !== "fixed") box.append(node("p", "Place the complementary support to solve.", "beam-help"));
        } else {
            const group = obj.type === "point" ? "force" : obj.type === "uniform" ? "intensity" : "moment";
            const label = obj.type === "point" ? "Signed transverse force" : obj.type === "uniform" ? "Signed uniform intensity" : "Signed bending moment";
            box.append(numeric("object-value", label, obj.value, group, u), node("p", obj.type === "moment" ? "Positive turns counterclockwise." : "Positive acts upward.", "beam-help"));
            if (obj.type === "uniform") box.append(node("p", "Resultant  " + R.quantity(obj.value * (obj.end - obj.start), "force", u)
                + " at " + R.quantity((obj.start + obj.end) / 2, "length", u), "beam-resultant"));
            box.append(textField("object-notes", "Notes (optional)", obj.notes, 160));
        }
        const del = node("button", "Delete " + obj.id, "beam-secondary");
        del.type = "button"; del.dataset.action = "delete";
        box.append(del);
        return box;
    }
    function render(form, c, obj, tool, start, valuesOnly = false) {
        const placement = Object.hasOwn(M.types, tool);
        const state = { material: document.querySelector("#materialDetails")?.open, section: document.querySelector("#sectionDetails")?.open };
        document.querySelector("#selectedId").textContent = placement ? "Placement" : obj?.id || "Beam";
        const name = placement ? "Place " + M.types[tool].toLowerCase() : obj ? M.types[obj.type] : "Beam geometry";
        if (!placement) {
            const body = obj ? object(c, obj) : geometry(c, state);
            if (valuesOnly) {
                // Preserve input nodes, focus and scroll while tabbing through scalar edits.
                for (const selector of [".beam-cross-section", "#sectionDetails", ".beam-resultant", ".beam-basis"]) {
                    const fresh = body.querySelectorAll(selector);
                    form.querySelectorAll(selector).forEach((el, i) => { if (fresh[i]) el.replaceWith(fresh[i]); });
                }
                return;
            }
            form.replaceChildren(node("h3", name), body);
            return;
        }
        form.replaceChildren(node("h3", name));
        const body = node("div", undefined, "beam-property-body");
        body.append(node("p", "Tap the beam or enter an exact station.", "beam-help"));
        const x = start ?? (tool === "pin" || tool === "fixed" ? 0 : tool === "roller" ? c.model.length : c.model.length / 2);
        body.append(numeric("place-x", tool === "uniform" ? "Start station" : "Axial position", x, "length", c.units));
        if (tool === "uniform") body.append(numeric("place-end", "End station", c.model.length, "length", c.units));
        const add = node("button", "Place " + M.types[tool].toLowerCase(), "beam-secondary");
        add.type = "submit"; body.append(add); form.append(body);
    }
    root.BeamStudioInspector = { render, node, select };
})(window);
