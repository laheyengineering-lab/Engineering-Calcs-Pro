(function (root) {
    "use strict";
    const registry = root.FormulaFoundryCalculatorDiagrams;
    const { scene, add } = root.FormulaFoundryDiagram;
    const { T } = registry;
    const id = "assembly-fit-studio";
    const variables = {
        single: ["hole", "pin"], plates: ["first", "second", "pin", "offset"],
        stepped: ["entrance", "pilot", "land", "tip", "length", "reach", "projection", "depth"]
    };
    const schema = {
        type: T.pick(Object.keys(variables)), control: T.str(80), placement: T.pick(["free", "first"]),
        radii: T.nums(2), center: T.num(), feasible: T.pick([0, 1])
    };
    for (const key of Object.values(variables).flat()) schema[key] = key === "offset" ? T.nonneg() : T.pos();

    function valid(m) {
        const keys = variables[m.type];
        if (!keys || !Object.hasOwn(variables, m.type) || !m.control || !keys.every(k => Number.isFinite(m[k]))) return false;
        const plates = m.type === "plates";
        return Object.keys(m).length === keys.length + (plates ? 6 : 2)
            && (!plates || (m.radii?.length === 2 && m.placement && Number.isFinite(m.center) && m.feasible !== undefined));
    }

    const value = number => String(+number.toPrecision(6));
    const label = (g, x, y, text) => {
        const node = g.text(x, y, text, { anchor: "middle" });
        if (text.length > 19) {
            node.setAttribute("textLength", "156");
            node.setAttribute("lengthAdjust", "spacingAndGlyphs");
        }
    };
    function feature(scene, m, key) {
        const limit = m.control.split(" ").includes(key);
        return scene.group(limit ? "assembly-limit" : "", { "data-feature": key });
    }

    function section(g, m) {
        const two = m.type === "plates";
        const largest = two ? Math.max(m.first, m.second, m.pin, m.offset) : Math.max(m.hole, m.pin);
        const scale = n => n / largest * (two ? 44 : 64);
        const mid = 92;
        const shift = two ? scale(m.offset) : 0;
        const pinY = mid - shift / 2 + (two ? scale(m.center) : 0);
        function sleeve(key, x, w, axis, caption) {
            const part = feature(g, m, key);
            const radius = scale(m[key]) / 2;
            part.hatchRect(x, axis - radius - 18, w, 18);
            part.hatchRect(x, axis + radius, w, 18);
            part.centerline(x - 8, axis, x + w + 8, axis);
            part.construction(x + w / 2, 28, x + w / 2, axis - radius - 18);
            label(part, x + w / 2, 22, caption + " Ø" + value(m[key]));
        }
        if (two) {
            sleeve("first", 40, 116, mid - shift / 2, "H1");
            sleeve("second", 204, 116, mid + shift / 2, "H2");
        } else sleeve("hole", 66, 228, mid, "Bore");
        const pin = feature(g, m, "pin");
        pin.rect(18, pinY - scale(m.pin) / 2, 324, scale(m.pin), "ff-accent-body");
        pin.construction(26, pinY + scale(m.pin) / 2, 26, 157);
        label(pin, 90, 171, "Pin Ø" + value(m.pin));
        if (two) {
            label(feature(g, m, "offset"), 265, 171, "d = " + value(m.offset));
            endViews(g, m);
        } else label(g, 266, 171, "Section · mm");
    }

    let serial = 0;
    function endViews(g, m) {
        // Rotate the offset direction into the horizontal for both end views.
        const y = 266;
        const [a, b] = m.radii;
        const extent = Math.max(m.first, m.second, m.offset, m.pin);
        const size = n => n / extent * 70;
        const left = 90 - size(m.offset) / 2;
        const rim = (key, x, cls) => feature(g, m, key).circle(x, y, size(m[key]) / 2, cls);
        rim("first", left, "ff-outline");
        rim("second", left + size(m.offset), "ff-ghost");
        rim("pin", left + size(m.center), "ff-ghost-fill");
        const offset = feature(g, m, "offset");
        offset.line(left, y, left + size(m.offset), y, "ff-accent-line");
        label(g, 90, 201, "End · actual ratio");
        label(g, 270, 201, "Centers · zoom");
        label(g, 90, 349, "Dashed = H2");
        if (a < 0 || b < 0) {
            label(g, 270, y, "No local fit");
            return;
        }
        const reference = Math.max(a, b, m.offset) || 1;
        const zoom = n => n / reference * 50;
        const x1 = 270 - zoom(m.offset) / 2, x2 = x1 + zoom(m.offset);
        const disc = (key, x, radius, cls) => {
            const region = feature(g, m, key);
            region.circle(x, y, zoom(radius), cls);
            region.line(x - 3, y, x + 3, y, "ff-outline-thin");
            region.line(x, y - 3, x, y + 3, "ff-outline-thin");
        };
        const clip = "assembly-intersection-" + (++serial);
        const path = add(g.svg.ownerDocument, g.svg, "clipPath", { id: clip });
        add(g.svg.ownerDocument, path, "circle", { cx: x1, cy: y, r: zoom(a) });
        g.el("circle", { cx: x2, cy: y, r: zoom(b), fill: "var(--color-accent)", opacity: 0.5, "clip-path": "url(#" + clip + ")" });
        disc("first", x1, a, "ff-outline");
        disc("second", x2, b, "ff-ghost");
        offset.line(x1, y + 57, x2, y + 57, "ff-accent-line");
        if (m.feasible) g.circle(x1 + zoom(m.center), y, 4, "ff-pivot");
        label(g, 270, 349, m.feasible ? "Dot = pin axis" : "No valid axis");
    }

    function stepped(g, m, entering) {
        const datum = entering ? 208 : 154;
        const y = entering ? 102 : 287;
        const ref = Math.max(m.depth, m.projection, m.reach, m.length);
        const span = n => entering ? 28 + n / ref * 39 : 45 + n / ref * 81;
        const r = n => n / Math.max(m.entrance, m.land) * 38;
        const bore = (key, x, w) => {
            const part = feature(g, m, key);
            const radius = r(m[key]);
            part.hatchRect(x, y - 53, w, 53 - radius);
            part.hatchRect(x, y + radius, w, 53 - radius);
        };
        const mouth = datum - span(m.reach);
        const bottom = datum + span(m.depth);
        bore("entrance", mouth, span(m.reach));
        bore("pilot", datum, span(m.depth));
        feature(g, m, "depth").hatchRect(bottom, y - 53, 15, 106);
        const shoulder = entering ? mouth + Math.min(span(m.reach), span(m.projection)) / 2 - span(m.projection) : datum;
        const start = shoulder - span(m.length);
        const end = shoulder + span(m.projection);
        const land = feature(g, m, "land");
        land.rect(start, y - r(m.land), span(m.length), 2 * r(m.land), "ff-accent-body");
        feature(g, m, "tip").rect(shoulder, y - r(m.tip), span(m.projection), 2 * r(m.tip), "ff-accent-body");
        g.centerline(10, y, 350, y);
        if (entering) {
            g.arrow(18, 37, 96, 37, { kind: "motion" });
            label(g, 89, 20, "1 · Tip first");
            label(g, 266, 20, "Path · mm");
            label(feature(g, m, "entrance"), 90, 176, "Entry Ø" + value(m.entrance));
            label(feature(g, m, "pilot"), 270, 176, "Pilot Ø" + value(m.pilot));
        } else {
            label(g, 90, 202, "2 · Seat datum");
            label(g, 270, 202, "Final position");
            g.centerline(datum, y - 76, datum, y + 70);
            const lengths = [
                ["reach", mouth, datum, -64], ["depth", datum, bottom, -64],
                ["length", start, datum, 75], ["projection", datum, end, 75]
            ];
            for (const [key, x1, x2, dy] of lengths) {
                const part = feature(g, m, key);
                part.line(x1, y + dy, x2, y + dy, "ff-outline-thin");
                for (const x of [x1, x2]) part.line(x, y + dy - 6, x, y + dy + 6, "ff-outline-thin");
                const text = value(m[key]);
                const dim = part.text((x1 + x2) / 2, y + dy - 3, text, { anchor: "middle" });
                if (text.length * 9 > x2 - x1 - 6) {
                    dim.setAttribute("textLength", x2 - x1 - 6);
                    dim.setAttribute("lengthAdjust", "spacingAndGlyphs");
                }
            }
            label(feature(g, m, "land"), 90, 387, "Land Ø" + value(m.land));
            label(feature(g, m, "tip"), 270, 387, "Tip Ø" + value(m.tip));
        }
    }

    function build(document, model) {
        const g = scene(document, { size: [360, { single: 185, plates: 364, stepped: 400 }[model.type] || 185],
            label: "Worst-limit assembly section in millimeters", className: "assembly-section" });
        if (!valid(model)) return g.svg;
        if (model.type === "stepped") {
            stepped(g, model, true);
            stepped(g, model, false);
        } else section(g, model);
        return g.svg;
    }

    registry.register(id, { schema, validate: valid, build,
        caption: "Worst limits in mm, labels rounded to six significant digits. Highlighted interfaces govern. Schematic lengths. Ideal geometric positions only." });
})(window);
