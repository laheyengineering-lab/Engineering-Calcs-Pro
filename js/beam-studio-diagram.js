// The report registry draws from the same bounded projection as the live viewport.
(function (root) {
    "use strict";
    const D = root.FormulaFoundryDiagram, registry = root.FormulaFoundryCalculatorDiagrams;
    const fmt = value => D.formatNumber(value, 5);
    const supportTypes = ["pin", "roller", "fixed"], loadTypes = ["point", "uniform", "moment"];
    const caption = "Elevation with proportional axial stations. Positive forces point up and positive couples turn counterclockwise. Arrow lengths and beam depth are schematic.";
    function describe(m, result, system) {
        const P = root.BeamStudioProject;
        const q = (v, k) => P.fromSI(v, k, system);
        const view = { length: q(m.length, "length"), supports: [], loads: [] };
        for (const key of ["length", "force", "intensity", "moment"]) view[key + "Unit"] = P.unit(key, system);
        for (const [i, s] of m.supports.entries()) {
            view["support" + i] = s.id;
            view.supports.push([supportTypes.indexOf(s.type), q(s.x, "length")]);
        }
        if (result) view.reactions = result.reactions.map(r => [q(r.force, "force"), q(r.moment, "moment")]);
        for (const [i, l] of m.loads.entries()) {
            view["load" + i] = l.id;
            const distributed = l.type === "uniform";
            const from = q(distributed ? l.start : l.x, "length");
            view.loads.push([loadTypes.indexOf(l.type), from, distributed ? q(l.end, "length") : from,
                q(l.value, distributed ? "intensity" : l.type === "moment" ? "moment" : "force")]);
        }
        return view;
    }

    // Labels and overlapping distributed loads receive separate lanes. Identical
    // stations retain an individual selectable label even when arrows coincide.
    function allocate(lanes, lo, hi) {
        let lane = lanes.findIndex(spans => spans.every(([a, b]) => b + 8 < lo || hi + 8 < a));
        if (lane === -1) { lane = lanes.length; lanes.push([]); }
        lanes[lane].push([lo, hi]);
        return lane;
    }

    function draw(doc, v, { width = 750, selected = null, editable = false, intervalStart = null } = {}) {
        const left = Math.min(57, width * .12), right = width - left;
        const station = x => left + (right - left) * (x / v.length);
        const lanes = [], lower = [];
        const loads = (v.loads || []).map(([type, start, end, value], i) => {
            const a = station(start), b = station(end), id = v["load" + i];
            const unit = [v.forceUnit, v.intensityUnit, v.momentUnit][type];
            const label = id.slice(0, 10) + "  " + fmt(value) + " " + unit;
            const half = label.length * 3.65 + 7;
            const x = Math.max(half + 3, Math.min(width - half - 3, (a + b) / 2));
            const lane = allocate(lanes, Math.min(a - 10, x - half), Math.max(b + 10, x + half));
            return { type, a, b, value, id, label, half, x, lane };
        });
        const beamY = 120 + Math.max(0, lanes.length - 1) * 59;
        const supports = (v.supports || []).map(([type, position], i) => {
            const x = station(position), id = v["support" + i], reaction = v.reactions?.[i];
            const label = id.slice(0, 10) + " · " + fmt(position) + " " + v.lengthUnit;
            const half = Math.max(label.length, reaction ? 22 : 0) * 3.5 + 6;
            const tx = Math.max(half + 3, Math.min(width - half - 3, x));
            const lane = allocate(lower, tx - half, tx + half);
            return { type, x, id, reaction, label, half, tx, lane };
        });
        const dimY = beamY + (supports.length ? 97 : 66) + Math.max(0, lower.length - 1) * 55 + (v.reactions ? 28 : 0);
        const g = D.scene(doc, { size: [width, dimY + 50], label: "Beam elevation", title: "Beam elevation and loading",
            description: caption, className: "beam-elevation" });
        const svg = g.svg;
        svg.dataset.left = left;
        svg.dataset.right = right;
        svg.dataset.beamY = beamY;
        if (!Number.isFinite(v.length) || v.length <= 0) return svg;
        function object(id) {
            const attrs = editable ? { "data-object": id } : {};
            return g.group("beam-object" + (editable && selected === id ? " is-selected" : ""), attrs);
        }
        function badge(ctx, x, y, half, label, applied) {
            ctx.rect(x - half, y - 14, 2 * half, 23, "beam-tag", { rx: 4 });
            ctx.text(x, y + 2, label, { anchor: "middle", cls: "beam-tag-text" + (applied ? " beam-applied" : "") });
        }
        g.centerline(left - 14, beamY, right + 14, beamY);
        const beam = object("@beam");
        beam.rect(left, beamY - 5, right - left, 10, "beam-member", { rx: 1 });
        if (editable) beam.rect(left, beamY - 12, right - left, 24, "beam-hit");
        g.axes(left + 3, 30, "x", "y", 16);

        for (const l of loads) {
            const obj = object(l.id);
            const top = beamY - 59 - l.lane * 59;
            const down = l.value < 0;
            if (l.type === 0) {
                if (editable) obj.rect(l.a - 10, top, 20, beamY - top, "beam-hit");
                if (l.value) obj.arrow(l.a, down ? top : beamY - 6, l.a, down ? beamY - 6 : top, { kind: "force" });
            } else if (l.type === 1) {
                const bottom = top + 29;
                if (editable) obj.rect(l.a, top - 4, l.b - l.a, bottom - top + 8, "beam-hit");
                obj.construction(l.a, bottom, l.a, beamY - 6);
                obj.construction(l.b, bottom, l.b, beamY - 6);
                obj.line(l.a, top, l.b, top, "beam-load-line");
                const count = Math.max(1, Math.min(15, Math.round((l.b - l.a) / 29)));
                for (let i = 0; l.value && i <= count; i++) {
                    const x = l.a + (l.b - l.a) * i / count;
                    obj.arrow(x, down ? top : bottom, x, down ? bottom : top, { kind: "force" });
                }
                if (editable) {
                    for (const [handle, x] of [["start", l.a], ["end", l.b]]) {
                        const h = obj.group("beam-handle", { "data-handle": handle });
                        h.rect(x - 10, top - 11, 20, 22, "beam-hit");
                        h.rect(x - 4, top - 4, 8, 8, "beam-grip", { rx: 1 });
                    }
                }
            } else {
                obj.construction(l.a, top + 19, l.a, beamY - 6);
                if (editable) obj.rect(l.a - 21, top - 7, 42, 40, "beam-hit");
                if (l.value) obj.momentArrow(l.a, top + 10, 16, down ? 65 : -65, down ? -205 : 205);
            }
            badge(obj, l.x, top - 19, l.half, l.label, true);
        }

        for (const s of supports) {
            const obj = object(s.id);
            if (editable) obj.rect(s.x - 19, beamY + 5, 38, 34, "beam-hit");
            if (s.type === 0) obj.pinSupport(s.x, beamY + 5, 10);
            else if (s.type === 1) obj.rollerSupport(s.x, beamY + 5, 10);
            else obj.fixedSupport(s.x, beamY - 23, beamY + 23, s.x === left ? "left" : "right");
            const tagY = beamY + 55 + s.lane * 55;
            if (s.lane > 0) obj.construction(s.x, beamY + 35, s.tx, tagY - 13);
            badge(obj, s.tx, tagY, s.label.length * 3.65 + 7, s.label, false);
            if (s.reaction) {
                const [force, couple] = s.reaction;
                const rx = s.x + (s.x < width / 2 ? 24 : -24);
                if (force) obj.arrow(rx, force > 0 ? beamY + 36 : beamY + 6, rx, force > 0 ? beamY + 6 : beamY + 36, { kind: "reaction" });
                obj.text(s.tx, tagY + 25, "R  " + fmt(force) + " " + v.forceUnit, { anchor: "middle", cls: "beam-reaction" });
                if (s.type === 2) {
                    if (couple) {
                        const mark = obj.group("beam-reaction-couple");
                        mark.momentArrow(s.x, beamY, 23, couple > 0 ? -60 : 60, couple > 0 ? 175 : -175);
                    }
                    obj.text(s.tx, tagY + 40, "C  " + fmt(couple) + " " + v.momentUnit, { anchor: "middle", cls: "beam-reaction" });
                }
            }
        }
        if (intervalStart !== null) {
            const x = station(intervalStart);
            g.line(x, 40, x, beamY + 12, "beam-placement-line");
            g.circle(x, beamY, 5, "beam-grip");
        }
        g.dimension(left, beamY + 14, right, beamY + 14, "L = " + fmt(v.length) + " " + v.lengthUnit, { offset: dimY - beamY - 14, extensions: false });
        for (const x of [left, right]) g.line(x, dimY - 10, x, dimY + 5, "ff-extension");
        const divisions = width < 480 ? 4 : 8;
        for (let i = 0; i <= divisions; i++) {
            const x = left + (right - left) * i / divisions;
            g.line(x, dimY + 29, x, dimY + 34, "ff-construction");
            if (i % 2 === 0) g.text(x, dimY + 45, fmt(v.length * (i / divisions)), { anchor: "middle", cls: "beam-ruler" });
        }
        return svg;
    }

    // Works with viewBox letterboxing, SVG/CSS transforms, zoom and local scrolling.
    function local(svg, event) {
        const p = svg.createSVGPoint();
        p.x = event.clientX;
        p.y = event.clientY;
        return p.matrixTransform(svg.getScreenCTM().inverse());
    }
    function station(svg, event, length) {
        const point = local(svg, event);
        const left = Number(svg.dataset.left), right = Number(svg.dataset.right);
        return { x: (point.x - left) / (right - left) * length, pixel: point.x, y: point.y, left, right, beamY: Number(svg.dataset.beamY) };
    }
    const { T } = registry;
    const schema = { length: T.pos(), lengthUnit: T.pick(["m", "ft"]), forceUnit: T.pick(["kN", "lbf"]),
        intensityUnit: T.pick(["kN/m", "lbf/ft"]), momentUnit: T.pick(["kN·m", "lbf·ft"]),
        supports: T.rows(2, 2), loads: T.rows(20, 4), reactions: T.rows(2, 2) };
    for (let i = 0; i < 2; i++) schema["support" + i] = T.str(60);
    for (let i = 0; i < 20; i++) schema["load" + i] = T.str(60);
    function valid(v) {
        if (!v.length || !v.lengthUnit || !v.forceUnit || !v.intensityUnit || !v.momentUnit
            || !v.supports || !v.loads || !v.reactions || v.reactions.length !== v.supports.length) return false;
        const on = x => x >= 0 && x <= v.length;
        const ids = [...v.supports.map((_, i) => v["support" + i]), ...v.loads.map((_, i) => v["load" + i])];
        if (!ids.every(id => typeof id === "string" && /^[A-Za-z][A-Za-z0-9-]{0,59}$/.test(id)) || new Set(ids).size !== ids.length) return false;
        const supports = v.supports;
        const stable = supports.length === 1 ? supports[0][0] === 2 && [0, v.length].includes(supports[0][1])
            : supports.length === 2 && [0, 1].every(t => supports.some(([type]) => type === t))
            && Math.abs(supports[0][1] - supports[1][1]) > v.length * 1e-6;
        return stable && supports.every(([, x]) => on(x)) && v.loads.every(([type, a, b]) =>
            [0, 1, 2].includes(type) && on(a) && on(b) && (type === 1 ? b > a : a === b));
    }
    registry.register("beam-studio", { title: "Beam elevation and support reactions", caption, schema, validate: valid, build: (doc, v) =>
        valid(v) ? draw(doc, v) : D.scene(doc, { size: [600, 80], label: "Beam schematic unavailable" }).svg });
    root.BeamStudioDiagram = { describe, draw, station };
})(window);
