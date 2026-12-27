(function (root) {
    "use strict";

    const registry = root.FormulaFoundryCalculatorDiagrams;
    const { T } = registry;
    const { scene } = root.FormulaFoundryDiagram;

    function dimensionText(value) {
        const text = String(value).trim();
        if (/^-?\d{1,9}(?:\.\d{0,3})?$/.test(text)) {
            const [whole, fraction = ""] = text.split(".");
            return whole + "." + fraction.padEnd(3, "0");
        }
        return text;
    }

    function compact(value) {
        if (value === undefined || value === null) return "—";
        const text = dimensionText(value).replace(/^-/, "−");
        return text.length <= 16 ? text : "≈" + Number(value).toExponential(5).replace(/-/g, "−");
    }

    function label(d, x, y, text, anchor = "middle", cls = "ff-label") {
        return d.text(x, y, text, { anchor, cls });
    }

    function section(document, m) {
        const d = scene(document, {
            size: [360, 204],
            label: "Dimensioned mating features",
            description: "Aligned longitudinal sections show the hole bore and shaft outside diameter, with their entered nominal and calculated size limits."
        });
        label(d, 90, 25, "Hole bore", "middle", "ff-title");
        label(d, 270, 25, "Shaft OD", "middle", "ff-title");
        d.hatchRect(34, 47, 112, 17);
        d.hatchRect(34, 120, 112, 17);
        d.rect(205, 70, 108, 44, "ff-body-muted");
        d.centerline(18, 92, 342, 92);
        d.dimension(146, 64, 146, 120, "ØH", { offset: -9 });
        d.dimension(313, 70, 313, 114, "ØS", { offset: -9 });
        for (const [feature, x] of [["hole", 90], ["shaft", 270]]) {
            const unit = m[feature + "Unit"];
            for (const [field, name, y] of [["Nominal", "Nominal", 154], ["Min", "Min", 175], ["Max", "Max", 196]]) {
                const value = m[feature + field];
                const quantity = value === undefined ? "—" : "Ø" + value + " " + unit;
                const text = name + " " + quantity;
                const node = label(d, x, y, text);
                node.setAttribute("data-fit-dimension", feature + field);
                if (text.length > 22) {
                    node.setAttribute("textLength", "158");
                    node.setAttribute("lengthAdjust", "spacingAndGlyphs");
                }
            }
        }
        return d.svg;
    }

    const sectionSchema = {};
    for (const feature of ["hole", "shaft"]) {
        sectionSchema[feature + "Unit"] = T.pick(["mm", "in"]);
        sectionSchema[feature + "Size"] = T.nums(2);
        for (const suffix of ["Nominal", "Min", "Max"]) sectionSchema[feature + suffix] = T.str(32);
    }

    function validSection(model) {
        return ["hole", "shaft"].every(feature => {
            const [min, max] = model[feature + "Size"] ?? [];
            return model[feature + "Unit"] && min > 0 && max >= min && model[feature + "Min"] && model[feature + "Max"];
        });
    }

    // The numbers place the marks; the separate label strings retain decimal text
    // even when nearby positions resolve to the same pixel.
    const plotRows = [
        ["hole", "Hole size zone", "ff-accent-body"],
        ["shaft", "Shaft size zone", "ff-body-muted"],
        ["clearance", "Signed clearance", "ff-pivot"]
    ];

    function plot(document, m) {
        const d = scene(document, {
            size: [360, 230],
            label: "Zero-referenced tolerance zones and signed clearance in millimeters",
            description: "Size zones show diameter minus the minimum shaft diameter. The signed clearance shares the same scale and shows contact at zero."
        });
        const extent = Math.max(...plotRows.flatMap(([id]) =>
            [Math.abs(m[id + "Min"] ?? 0), Math.abs(m[id + "Max"] ?? 0)])) || 1;
        const values = plotRows.flatMap(([id]) => [(m[id + "Min"] ?? 0) / extent, (m[id + "Max"] ?? 0) / extent]);
        const low = Math.min(-0.08, ...values);
        const high = Math.max(0.08, ...values);
        const x = value => 14 + 332 * ((value / extent - low) / (high - low));
        const zero = x(0);
        d.centerline(zero, 20, zero, 209).setAttribute("data-fit-zero", "");
        label(d, zero, 16, "0").setAttribute("data-fit-axis-zero", "");
        plotRows.forEach(([id, name, style], index) => {
            const y = 26 + 63 * index;
            const row = d.group("", { "data-fit-zone": id });
            label(row, 14, y + 11, name, "start", "ff-title");
            row.line(14, y + 31, 346, y + 31, "ff-construction");
            const min = x(m[id + "Min"] ?? 0);
            const max = x(m[id + "Max"] ?? 0);
            if (max > min) row.rect(min, y + 26, max - min, 10, style);
            row.circle(min, y + 31, 3.5, style).setAttribute("data-endpoint", "min");
            row.circle(max, y + 31, 3.5, style).setAttribute("data-endpoint", "max");
            label(row, 14, y + 54, "Min " + (m[id + "MinText"] ?? "—"), "start");
            label(row, 346, y + 54, "Max " + (m[id + "MaxText"] ?? "—"), "end");
        });
        label(d, 180, 224, "Common scale (mm)");
        return d.svg;
    }

    const plotSchema = {};
    for (const [id] of plotRows) {
        for (const suffix of ["Min", "Max"]) {
            plotSchema[id + suffix] = T.num();
            plotSchema[id + suffix + "Text"] = T.str(32);
        }
    }

    registry.register("limits-and-fits", {
        title: "Mating feature sections",
        caption: "Schematic section through the common axis. Diameters and gaps are illustrative. Exact calculated limits are in the results.",
        schema: sectionSchema,
        validate: validSection,
        build: section
    });
    registry.register("limits-and-fits-plot", {
        title: "Tolerance zones and signed clearance",
        caption: "Both size zones show diameter minus the minimum shaft diameter. The signed clearance uses the same millimeter scale, with zero at contact.",
        schema: plotSchema,
        validate: m => plotRows.every(([id]) => Number.isFinite(m[id + "Min"])
            && Number.isFinite(m[id + "Max"]) && m[id + "Min"] <= m[id + "Max"]
            && m[id + "MinText"] && m[id + "MaxText"]),
        build: plot
    });

    function sectionModel(result) {
        if (!result) return {};
        const model = {};
        for (const [key, feature] of [["hole", result.hole], ["shaft", result.shaft]]) {
            model[key + "Unit"] = feature.authored.unit;
            model[key + "Size"] = [Number(feature.native.min), Number(feature.native.max)];
            // Very long exact values are shown in full in the results and report tables.
            for (const bound of ["Nominal", "Min", "Max"]) {
                const value = feature.native[bound.toLowerCase()];
                if (value !== null) model[key + bound] = compact(value);
            }
        }
        return model;
    }

    function plotModel(result) {
        const model = {};
        for (const [key, range] of [["hole", result.plot.hole], ["shaft", result.plot.shaft], ["clearance", result.clearance]]) {
            for (const bound of ["Min", "Max"]) {
                const value = range[bound.toLowerCase()];
                model[key + bound] = Number(value);
                model[key + bound + "Text"] = compact(value);
            }
        }
        return model;
    }

    root.LimitsAndFitsDiagrams = { sectionModel, plotModel, dimensionText };
})(window);
