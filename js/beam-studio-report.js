(function (root) {
    "use strict";
    const M = root.BeamStudioModel, P = root.BeamStudioProject, C = root.BeamStudioCore;
    const fmt = root.FormulaFoundryReport.formatValue;
    const profiles = root.BeamSectionProperties.names;
    const materialName = m => m.id ? getMaterial(m.id).displayName : "Manual properties";
    function display(value, key, system) {
        if (!Number.isFinite(value)) return "Unavailable";
        return key ? P.fromSI(value, key, system) : value;
    }
    function quantity(value, key, system) {
        return Number.isFinite(value) ? fmt(display(value, key, system)) + (key ? " " + P.unit(key, system) : "") : "Unavailable";
    }
    function comparison(project, system) {
        const baseline = project.configurations.findIndex(c => c.id === project.baselineId);
        const rows = [
            ["Status", null, c => c.status], ["Beam length", "length", c => c.model.length],
            ["Section", null, c => profiles[c.model.section.type] + " · " + c.model.axis + " axis"],
            ["Section dimensions", null, c => root.BeamSectionUI.getFields(c.model.section.type).map(f =>
                f.label + " " + quantity(c.model.section.dimensions[f.key], "dimension", system)).join(" · ")],
            ["Section area", "area", c => M.geometry(c.model).area],
            ["Material", null, c => materialName(c.model.material)],
            ["Young’s modulus", "modulus", c => c.model.material.youngsModulus],
            ["Second moment of area", "inertia", c => M.geometry(c.model).inertia],
            ["Flexural rigidity", "rigidity", c => M.geometry(c.model).rigidity],
            ["Mass", "mass", c => M.geometry(c.model).mass],
            ["Peak |M|", "moment", c => c.result && Math.abs(c.result.extrema.moment.absolute.value)],
            ["Peak nominal |σ|", "stress", c => c.result?.stress.absolute.value],
            ["Peak |v|", "dimension", c => c.result && Math.abs(c.result.extrema.displacement.absolute.value)],
            ["Nominal yield ratio", null, c => c.result?.stress.yieldRatio]
        ];
        return { caption: "Configuration comparison · change from baseline", columns: ["Quantity",
            ...project.configurations.map((c, i) => c.name + (i === baseline ? " (baseline)" : ""))],
            rows: rows.map(([label, key, read]) => {
                const raw = project.configurations.map(read);
                return [label + (key ? " (" + P.unit(key, system) + ")" : ""), ...raw.map((value, i) => {
                    if (typeof value === "string") return value;
                    if (!Number.isFinite(value)) return "Unavailable";
                    const v = fmt(display(value, key, system)), delta = P.percent(raw[baseline], value);
                    if (i === baseline) return v;
                    return v + (Number.isFinite(delta) ? " (" + (delta > 0 ? "+" : "") + fmt(delta) + "%)" : " (Δ undefined)");
                })];
            }) };
    }
    function sections(c) {
        const m = c.model, r = c.result, u = c.units;
        const q = (v, k) => quantity(v, k, u);
        const supports = { caption: "Support reactions and elastic boundary values", columns: ["ID", "Support", "Station", "Reaction ↑", "Couple ↺", "Rotation", "Displacement"],
            rows: r.reactions.map(s => {
                const v = C.at(r, s.x);
                return [s.id, M.types[s.type], q(s.x, "length"), q(s.force, "force"), q(s.moment, "moment"), q(v.slope, "slope"), q(v.displacement, "dimension")];
            }) };
        const loads = { caption: "Applied loads and displacement at their stations", columns: ["ID / name", "Type", "Station or interval", "Signed input", "Resultant force", "Displacement", "Notes"],
            rows: m.loads.map(l => {
                const udl = l.type === "uniform", a = udl ? l.start : l.x;
                const end = udl ? " → " + q(l.end, "length") : "";
                const v = x => q(C.at(r, x).displacement, "dimension");
                return [[l.id, l.name].filter(Boolean).join(" · "), M.types[l.type], q(a, "length") + end,
                    q(l.value, udl ? "intensity" : l.type === "point" ? "force" : "moment"),
                    l.type === "moment" ? "—" : q(udl ? l.value * (l.end - l.start) : l.value, "force"),
                    v(a) + (udl ? " → " + v(l.end) : ""), l.notes];
            }) };
        const peaks = { caption: "Governing stations and extreme fibers", columns: ["Response", "Value", "Station", "Limit / fiber"], rows: [] };
        for (const [key, group, name] of [["shear", "force", "Shear"], ["moment", "moment", "Bending moment"], ["displacement", "dimension", "Displacement"]]) {
            for (const [which, label] of [["max", "maximum"], ["min", "minimum"], ["absolute", "peak magnitude"]]) {
                const p = r.extrema[key][which];
                peaks.rows.push([name + " · " + label, q(which === "absolute" ? Math.abs(p.value) : p.value, group), q(p.x, "length"), p.side]);
            }
        }
        for (const [key, label] of [["tension", "Maximum tension"], ["compression", "Maximum compression magnitude"], ["absolute", "Maximum |σ|"]]) {
            const p = r.stress[key];
            peaks.rows.push([label, q(p.value, "stress"), q(p.x, "length"), p.side + " · " + p.fiber]);
        }
        return { supports, loads, peaks };
    }

    function snapshot(project) {
        const c = project.configurations.find(c => c.id === project.activeId);
        if (!c.result) return null;
        const m = c.model, r = c.result, g = r.geometry, u = c.units;
        const { supports, loads, peaks } = sections(c);
        const number = (label, v, k) => ({ label, value: display(v, k, u), unit: k ? P.unit(k, u) : "" });
        const string = (label, value) => ({ label, value });
        const samples = C.profile(r, 20);
        const sampleKeys = [["x", "length", "x"], ["shear", "force", "V"], ["moment", "moment", "M"], ["slope", "slope", "θ"], ["displacement", "dimension", "v"]];
        const table = { caption: "Beam response samples, including critical stations and one-sided limits",
            columns: ["Side", ...sampleKeys.map(([, k, label]) => label + " (" + P.unit(k, u) + ")")],
            rows: samples.map(s => [s.side, ...sampleKeys.map(([key, k]) => P.fromSI(s[key], k, u))]) };
        const tables = [supports, loads, peaks, table];
        if (project.configurations.length > 1) tables.push(comparison(project, u));
        const metadata = m.material.id && getMaterialMetadata(m.material.id);
        return {
            calculatorId: "beam-studio", calculatorName: "Beam Design Studio", path: "workflows/beam-studio.html",
            title: (project.title || "Untitled beam project") + " — " + c.name,
            inputs: [string("Configuration", c.name + (c.id === project.baselineId ? " (baseline)" : "")), string("Model identifier", m.id),
                number("Model revision", m.version), number("Beam length", m.length, "length"), string("Cross section", profiles[m.section.type]),
                string("Bending axis", m.axis), ...root.BeamSectionUI.getFields(m.section.type).map(f => number(f.label, m.section.dimensions[f.key], "dimension")),
                string("Material", materialName(m.material)), ...(metadata ? [string("Material condition", metadata.condition)] : []),
                ...[["youngsModulus", "Young’s modulus", "modulus"], ["yieldStrength", "Yield strength", "stress"], ["density", "Density", "density"]]
                    .map(([key, label, group]) => number(label + " · " + M.materialBasis(m.material, key), m.material[key], group))],
            outputs: [number("Area", g.area, "area"), number("Centroid x", g.centroidX, "dimension"), number("Centroid y", g.centroidY, "dimension"),
                number("Centroidal second moment I", g.inertia, "inertia"), number("Positive fiber distance", g.positive, "dimension"),
                number("Negative fiber distance (magnitude)", g.negative, "dimension"), number("Positive-fiber section modulus", g.modulusPositive, "sectionModulus"),
                number("Negative-fiber section modulus", g.modulusNegative, "sectionModulus"), number("EI", g.rigidity, "rigidity"), number("Beam mass", g.mass, "mass"),
                number("Vertical force residual", r.residual.force, "force"), number("Moment residual about x = 0", r.residual.moment, "moment"),
                number("Peak |M|", Math.abs(r.extrema.moment.absolute.value), "moment"), number("Peak |v|", Math.abs(r.extrema.displacement.absolute.value), "dimension"),
                number("Peak nominal |σ|", r.stress.absolute.value, "stress"), number("Nominal static bending yield ratio", r.stress.yieldRatio)],
            tables, chart: { type: "line", title: "Signed bending moment", xLabel: "Station (" + P.unit("length", u) + ")",
                yLabel: "M (" + P.unit("moment", u) + ")", points: samples.map(p => ({ x: P.fromSI(p.x, "length", u), y: P.fromSI(p.moment, "moment", u) })) },
            diagram: { type: "calc-diagram", id: "beam-studio", model: root.BeamStudioDiagram.describe(m, r, u) },
            equations: [...root.BeamSectionProperties.equations(m.section.type), ...C.equations],
            method: "Take +x right, positive transverse loading and displacement up, external couples counterclockwise and internal sagging moment positive. Balance all resultants, integrate curvature between load boundaries, and enforce the constraints at the actual support stations. Compare both sides of every jump. Locate displacement extrema from interval slope roots at normalized station tolerance 10⁻¹².",
            assumptions: [...C.assumptions, ...(project.description ? ["Application — " + project.description] : []),
                ...(metadata?.caveats ? [metadata.caveats] : []),
                ...(project.notes ? ["Engineering notes — " + project.notes] : []),
                ...(m.material.id ? getMaterialSources(m.material.id).map(s => "Material reference — " + s.title + " (" + s.publisher + ")") : [])]
        };
    }
    root.BeamStudioReport = { comparison, quantity, materialName, sections, snapshot };
})(window);
