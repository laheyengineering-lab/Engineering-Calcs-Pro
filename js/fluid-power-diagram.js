// View-only projections. Report reconstruction needs only this renderer and the shared SVG registry.
(function (root) {
    "use strict";
    const D = root.FormulaFoundryDiagram;
    const registry = root.FormulaFoundryCalculatorDiagrams;
    const names = { cylinder: "Cylinder", cap: "Cap chamber", rod: "Rod chamber", supply: "Supply", valve: "Directional valve",
        return: "Return or exhaust", load: "Mechanical load", extension: "Extension", "extended-dwell": "Extended dwell",
        retraction: "Retraction", "retracted-dwell": "Retracted dwell", preview: "Geometry preview" };
    const fmt = D.formatNumber;
    const caption = "Sectional view with bounded drawing proportions. Stroke fraction follows the ideal cycle. Port passages, clearances and rod-end details are exaggerated.";
    const clamped = (x, min, max) => Math.min(max, Math.max(min, x));

    // Convert only at the presentation boundary. A snapshot includes each unit with its converted value.
    function scales(units, pneumatic) {
        const us = String(units).toLowerCase() === "us";
        const len = us ? "in" : "mm", pressure = us ? "psi" : "MPa", force = us ? "lbf" : "kN";
        const flow = us ? (pneumatic ? "CFM" : "GPM") : "L/min", velocity = us ? "ft/s" : "m/s";
        return { len, pressure, force, flow, velocity, l: distanceUnits[len], p: stressUnits[pressure],
            f: forceUnits[force], q: fluidThermalUnits.flow[flow], v: fluidThermalUnits.velocity[velocity] };
    }
    function describe(m, result, options = {}) {
        const s = scales(options.units, m.mode === "pneumatic");
        const cursor = result ? root.FluidPowerModel.sample(result, options.time ?? 0) : null;
        const id = cursor?.stage.id ?? "preview";
        const stroke = result?.[id];
        const ext = id === "extension";
        const view = { mode: m.mode, bore: m.bore / s.l, rod: m.rod / s.l, stroke: m.stroke / s.l, lengthUnit: s.len,
            pressureUnit: s.pressure, forceUnit: s.force, flowUnit: s.flow, stage: id, fraction: cursor?.fraction ?? .45 };
        if (stroke && (ext || id === "retraction")) {
            view.capPressure = (ext ? stroke.working : stroke.opposing) / s.p;
            view.rodPressure = (ext ? stroke.opposing : stroke.working) / s.p;
            view.axialForce = (ext ? 1 : -1) * stroke.theoretical / s.f;
            view.resistingLoad = stroke.load / s.f;
            if (m.mode === "hydraulic") {
                view.capFlow = (ext ? stroke.inletFlow : stroke.outletFlow) / s.q;
                view.rodFlow = (ext ? stroke.outletFlow : stroke.inletFlow) / s.q;
            }
        }
        return view;
    }

    function figure(doc, size, label, description, cls, editable) {
        const g = D.scene(doc, { size, label, description, className: cls });
        if (editable) g.svg.setAttribute("role", "group");
        return g;
    }
    function object(g, id, options) {
        const selected = options.editable && options.selected === id;
        const attributes = options.editable ? { "data-object": id, "aria-label": names[id] } : {};
        return g.group("fp-object" + (selected ? " fp-picked" : ""), attributes);
    }
    function label(g, x, y, text, cls = "fp-drawing-label", anchor = "start") {
        return g.text(x, y, text, { cls, anchor });
    }

    function draw(doc, v, options = {}) {
        const compact = options.compact, width = compact ? 430 : 760;
        const height = compact ? 450 : 358;
        const g = figure(doc, [width, height], "Sectional cylinder and fluid paths", caption,
            "fp-section-view" + (compact ? " fp-compact" : ""), options.editable);
        if (!(v.bore > v.rod && v.rod > 0 && v.stroke > 0)) {
            label(g, 380, 170, "Enter valid cylinder dimensions to preview the section.", "fp-drawing-label", "middle");
            return g.svg;
        }
        // Both dimensions respond to the cylinder aspect ratio, with visual bounds for very short/long rods.
        const aspect = Math.sqrt(v.stroke / (3 * v.bore));
        const travel = compact ? clamped(85 * aspect, 62, 98) : clamped(194 * aspect, 140, 228);
        const h = clamped(72 * Math.sqrt(3 * v.bore / v.stroke), 50, 92);
        const y = 115, top = y - h / 2, bot = y + h / 2;
        const left = compact ? 91 : 119, first = left + 22, last = first + travel, right = last + 30;
        const px = first + travel * clamped(v.fraction, 0, 1), end = px + travel + (compact ? 45 : 78);
        const rodH = clamped(h * v.rod / v.bore, 7, h - 7);
        const ext = v.stage === "extension", ret = v.stage === "retraction", moving = ext || ret;
        const liquid = v.mode === "hydraulic";
        const capX = left + 10, rodX = right - 10;
        const chamberClass = active => moving ? (active ? "fp-charge" : "fp-discharge") : "fp-neutral";

        const section = object(g, "cylinder", options);
        const cap = object(g, "cap", options), rod = object(g, "rod", options);
        cap.rect(left, top, px - left, h, chamberClass(ext));
        rod.rect(px + 10, top, right - px - 10, h, chamberClass(ret));
        // Metal is drawn above the working medium; seal bands make the piston faces identifiable at either stop.
        const metal = object(g, "cylinder", options);
        metal.hatchRect(left - 12, top - 9, right - left + 25, 9);
        metal.hatchRect(left - 12, bot, right - left + 25, 9);
        metal.rect(left - 14, top - 13, 14, h + 26, "fp-head");
        metal.rect(right, top - 13, 15, h + 26, "fp-head");
        metal.rect(right + 2, y - rodH / 2 - 5, 17, rodH + 10, "fp-metal");
        for (const ey of [top - 6, bot + 6]) {
            metal.line(left - 12, ey, left - 3, ey, "fp-bolt");
            metal.line(right + 2, ey, right + 12, ey, "fp-bolt");
        }
        metal.rect(px, top + .5, 13, h - 1, "fp-piston");
        metal.rect(px + 2.5, top + 1, 2, h - 2, "fp-seal");
        metal.rect(px + 9, top + 1, 2, h - 2, "fp-seal");
        metal.rect(right - 4, y - rodH / 2 - 5, 6, rodH + 10, "fp-guide");
        metal.rect(px + 12, y - rodH / 2, end - px - 12, rodH, "fp-shaft");
        metal.line(px + 14, y - rodH * .24, end - 3, y - rodH * .24, "fp-shine");
        metal.centerline(left - 22, y, end + 22, y);

        const load = object(g, "load", options);
        load.rect(end - 3, y - rodH / 2 - 2, 8, rodH + 4, "fp-metal");
        load.circle(end + 13, y, 12, "fp-head");
        load.circle(end + 13, y, 5.2, "fp-hole");
        if (moving && v.axialForce !== 0) {
            const x = end + 28, x2 = x + 38;
            load.arrow(v.axialForce > 0 ? x : x2, y, v.axialForce > 0 ? x2 : x, y, { kind: "force" });
        }
        if (moving && v.resistingLoad > 0) {
            const x = end + 12, yLoad = y - rodH / 2 - 19;
            const direction = ext ? -1 : 1;
            load.arrow(x - 15 * direction, yLoad, x + 15 * direction, yLoad, { kind: "reaction" });
            label(load, x, yLoad - 10, fmt(v.resistingLoad) + " " + v.forceUnit + " load", "fp-external-load", "middle");
        }
        section.dimension(first, top - 10, last, top - 10, "", { offset: 33 - (top - 10) });
        label(section, (first + last) / 2, 25, "Stroke  " + fmt(v.stroke) + " " + v.lengthUnit, "fp-drawing-label", "middle");
        section.dimension(left - 14, top, left - 14, bot, "", { offset: 14 });
        label(section, left - 40, y - 3, "Bore Ø", "fp-drawing-key", "end");
        label(section, left - 40, y + 15, fmt(v.bore) + " " + v.lengthUnit, "fp-drawing-value", "end");
        const dx = right + 26;
        metal.line(dx, y + rodH / 2, dx + 14, bot + 18, "fp-leader");
        label(metal, dx + 18, bot + 23, "Rod Ø " + fmt(v.rod) + " " + v.lengthUnit, "fp-drawing-label");

        // One active directional-valve path. Dwell center condition is deliberately unspecified.
        const a = compact ? 148 : 220, b = a + 30, vt = 235, vb = 266;
        function port(group, x, valvePort, active) {
            group.rect(x - 4, bot + 1, 8, 13, chamberClass(active));
            const path = 'M ' + x + ' ' + (bot + 14) + ' V 201 H ' + valvePort + ' V ' + vt;
            group.path(path, "fp-pipe" + (moving && active ? " fp-charged-line" : ""));
            if (moving) {
                group.arrow(x, active ? 196 : 182, x, active ? 182 : 196, { kind: "flow" });
            }
        }
        port(cap, capX, a, ext);
        port(rod, rodX, b, ret);
        label(cap, a - 7, vt - 6, "A", "fp-port-id", "end");
        label(rod, b + 7, vt - 6, "B", "fp-port-id");
        const valve = object(g, "valve", options);
        valve.rect(a - 12, vt, b - a + 24, vb - vt, "fp-valve");
        if (moving) {
            const upperIn = ext ? a : b, upperOut = ext ? b : a;
            valve.arrow(a, vb - 3, upperIn, vt + 3, { kind: "pressure" });
            valve.arrow(upperOut, vt + 3, b, vb - 3, { kind: "stress" });
        } else {
            label(valve, (a + b) / 2, vt + 21, "···", "fp-drawing-value", "middle");
        }
        label(valve, b + 20, vt + 20, "Directional valve", "fp-drawing-label");
        const supply = object(g, "supply", options), outlet = object(g, "return", options);
        const pumpX = compact ? 96 : 138, drainX = compact ? 282 : 325;
        supply.path('M ' + a + ' ' + vb + ' V 291 H ' + (pumpX + 13), "fp-pipe");
        supply.circle(pumpX, 291, 13, "fp-valve");
        supply.polygon([[pumpX + 1, 285], [pumpX + 10, 291], [pumpX + 1, 297]], liquid ? "fp-symbol-fill" : "fp-symbol-open");
        label(supply, pumpX - 22, 296, liquid ? "Pump" : "Air supply", "fp-drawing-label", "end");
        label(supply, a - 6, vb + 14, "P", "fp-port-id", "end");
        outlet.path('M ' + b + ' ' + vb + ' V 291 H ' + drainX + ' V 300', "fp-pipe");
        if (liquid) outlet.path("M " + (drainX - 12) + " 294 v 10 h 24 v -10", "fp-pipe");
        else outlet.polygon([[drainX - 8, 299], [drainX + 8, 299], [drainX, 309]], "fp-symbol-open");
        label(outlet, b + 6, vb + 14, liquid ? "T" : "R", "fp-port-id");
        label(outlet, drainX + 19, 301, liquid ? "Return" : "Exhaust", "fp-drawing-label");

        const rows = [
            [cap, "A  Cap chamber", v.capPressure, ext, v.capFlow],
            [rod, "B  Rod chamber", v.rodPressure, ret, v.rodFlow]
        ];
        for (const [i, [obj, title, p, active, flow]] of rows.entries()) {
            const yy = compact ? 337 : 198 + i * 45;
            const readout = compact ? 20 + i * 212 : 505;
            obj.line(readout - 10, yy - 12, readout - 10, yy + 20,
                moving && active ? "fp-live-mark" : "fp-muted-mark");
            label(obj, readout, yy, title, "fp-drawing-key");
            label(obj, readout, yy + 17, moving ? fmt(p) + " " + v.pressureUnit + " gauge" : "Pressure unspecified", "fp-drawing-value");
            if (moving && liquid) label(obj, compact ? readout : 739, compact ? yy + 34 : yy + 17,
                fmt(flow) + " " + v.flowUnit + (active ? " in" : " out"), "fp-flow-value", compact ? "start" : "end");
        }
        label(load, compact ? 20 : 505, compact ? 398 : 292, "Axial pressure force", "fp-drawing-key");
        label(load, compact ? 215 : 505, compact ? 398 : 310, moving ? fmt(v.axialForce) + " " + v.forceUnit + "  (+ extension)" : "Unspecified", "fp-drawing-value");
        g.line(16, height - 34, width - 16, height - 34, "fp-rule");
        label(g, 18, height - 13, names[v.stage] + "  ·  " + fmt(100 * v.fraction, 3) + "% stroke", "fp-drawing-key");
        label(g, width - 18, height - 13, compact ? "Not to scale" : "Section and port details exaggerated", "fp-drawing-note", "end");
        g.svg.dataset.stage = v.stage;
        g.svg.dataset.positionFraction = String(v.fraction);
        return g.svg;
    }
    function schematic(doc, model, result, options = {}) {
        return draw(doc, describe(model, result, options), options);
    }

    // Null samples keep holding pressures, flow and power unspecified during dwell.
    function seriesFor(profile, model, result, s) {
        switch (profile) {
        case "pressure":
            return { unit: s.pressure + " gauge", series: [
                { label: "Cap pressure", value: st => st.id === "extension" ? result.extension.working / s.p : st.id === "retraction" ? result.retraction.opposing / s.p : null },
                { label: "Rod pressure", value: st => st.id === "extension" ? result.extension.opposing / s.p : st.id === "retraction" ? result.retraction.working / s.p : null }
            ] };
        case "force":
            return { unit: s.force, series: [{ label: "Signed pressure force", value: st => st.id === "extension" ? result.extension.theoretical / s.f :
                st.id === "retraction" ? -result.retraction.theoretical / s.f : null }] };
        case "flow":
            if (model.mode === "pneumatic") return { unit: s.flow + " at ref.", series: [
                { label: "Mean reference demand", value: st => result.pneumatic[st.id] ? result.pneumatic[st.id].flow / s.q : null }
            ] };
            return { unit: s.flow, series: [
                { label: "Inlet flow", value: st => result[st.id] ? result[st.id].inletFlow / s.q : null },
                { label: "Outlet flow", value: st => result[st.id] ? result[st.id].outletFlow / s.q : null }
            ] };
        default:
            return { unit: s.velocity, series: [{ label: "Signed velocity", value: st => st.velocity / s.v }] };
        }
    }
    function cycle(doc, m, result, options = {}) {
        const compact = options.compact, width = compact ? 450 : 760;
        const airFlow = options.profile === "flow" && m.mode === "pneumatic";
        const g = figure(doc, [width, compact && airFlow ? 284 : 266], "Position and cycle profiles versus time",
            "Rightward extension is positive. Position is continuous, velocity changes abruptly at stage boundaries. Select a stage or use the time slider.", "fp-cycle-view" + (compact ? " fp-compact" : ""), options.editable);
        if (!result) {
            label(g, width / 2, 133, "Calculate the cycle to display its profile.", "fp-drawing-label", "middle");
            return g.svg;
        }
        const stages = result.cycle.stages.filter(st => st.duration > 0);
        const s = scales(options.units, m.mode === "pneumatic");
        const {unit, series} = seriesFor(options.profile, m, result, s);
        const cursor = root.FluidPowerModel.sample(result, options.time ?? 0);
        const span = result.cycle.time;
        const left = compact ? 50 : 63, right = width - (compact ? 20 : 36);
        const x = t => left + (right - left) * t / span;
        const posY = position => 118 - 49 * position / m.stroke;
        g.svg.dataset.stage = cursor.stage.id;
        g.svg.dataset.time = String(cursor.time);
        const positions = [[left, posY(0)]];
        const stageShort = { extension: "Extension", retraction: "Retraction", "extended-dwell": "Hold out", "retracted-dwell": "Hold in" };
        for (const stage of stages) {
            const begin = x(stage.start), width = x(stage.end) - begin;
            const obj = object(g, stage.id, options);
            const isCurrent = stage.id === cursor.stage.id;
            obj.rect(begin, 4, width, 27, isCurrent ? "fp-stage-active" : "fp-stage");
            if (width > 72) label(obj, begin + width / 2, 22, stageShort[stage.id] + (width > 143 ? " · " + fmt(stage.duration) + " s" : ""),
                isCurrent ? "fp-stage-active-label" : "fp-stage-label", "middle");
            g.line(begin, 34, begin, 231, "fp-grid-line");
            positions.push([x(stage.end), posY(stage.to)]);
        }
        g.line(right, 34, right, 231, "fp-grid-line");
        label(g, left, 53, "Position  (" + s.len + ")", "fp-drawing-key");
        g.line(left, 118, right, 118, "fp-rule");
        g.line(left, 69, right, 69, "fp-grid-line");
        label(g, left - 9, 73, fmt(m.stroke / s.l), "fp-tick", "end");
        label(g, left - 9, 122, "0", "fp-tick", "end");
        g.polyline(positions, "fp-position-line");

        const values = series.flatMap(line => stages.map(line.value)).filter(Number.isFinite);
        const lo = Math.min(0, ...values), hi = Math.max(0, ...values);
        const y = v => hi > lo ? 219 - 54 * (v - lo) / (hi - lo) : 193;
        label(g, left, 149, series[0].label + "  (" + unit + ")", "fp-drawing-key");
        if (series.length > 1) {
            g.line(width * .56, 145, width * .56 + 18, 145, "fp-profile-secondary");
            label(g, width * .56 + 24, 149, series[1].label + "  (" + unit + ")", "fp-drawing-key");
        }
        for (const v of new Set([lo, 0, hi])) {
            g.line(left, y(v), right, y(v), v === 0 ? "fp-rule" : "fp-grid-line");
            label(g, left - 9, y(v) + 4, fmt(v, 3), "fp-tick", "end");
        }
        series.forEach((line, index) => {
            let previous = null;
            const cls = index ? "fp-profile-secondary" : "fp-profile-line";
            for (const stage of stages) {
                const value = line.value(stage);
                if (value !== null) {
                    if (previous !== null) g.line(x(stage.start), y(previous), x(stage.start), y(value), cls);
                    g.line(x(stage.start), y(value), x(stage.end), y(value), cls);
                }
                previous = value;
            }
        });
        g.line(left, 233, right, 233, "fp-rule");
        for (let i = 0; i <= 4; i++) {
            const t = span * i / 4;
            g.line(x(t), 233, x(t), 238, "fp-rule");
            label(g, x(t), 254, fmt(t) + " s", "fp-tick", "middle");
        }
        const cx = x(cursor.time);
        g.line(cx, 33, cx, 233, "fp-time-line");
        g.circle(cx, posY(cursor.position), 4.7, "fp-position-cursor");
        if (airFlow) {
            label(g, right, compact ? 277 : 149, "Ref. " + fmt(m.pneumatic.reference / 1000, 6) + " kPa abs · " + fmt(m.pneumatic.referenceTemperature, 5) + " K", "fp-drawing-key", "end");
        }
        return g.svg;
    }

    const T = registry.T;
    const fields = { bore: T.pos(), rod: T.pos(), stroke: T.pos(), fraction: T.num({ min: 0, max: 1 }),
        mode: T.pick(["hydraulic", "pneumatic"]), stage: T.pick(["extension", "extended-dwell", "retraction", "retracted-dwell"]),
        pressureUnit: T.pick(["MPa", "psi"]), lengthUnit: T.pick(["mm", "in"]), forceUnit: T.pick(["kN", "lbf"]),
        flowUnit: T.pick(["CFM", "GPM", "L/min"]), capPressure: T.nonneg(), rodPressure: T.nonneg(), axialForce: T.num(), resistingLoad: T.nonneg(),
        capFlow: T.nonneg(), rodFlow: T.nonneg() };
    function valid(v) {
        if (!(v.bore > v.rod && v.rod > 0 && v.stroke > 0 && Number.isFinite(v.fraction) && v.mode && v.stage &&
            v.lengthUnit && v.pressureUnit && v.forceUnit && v.flowUnit)) return false;
        if (v.stage === "extension" || v.stage === "retraction") {
            return [v.capPressure, v.rodPressure, v.axialForce].every(Number.isFinite)
                && (v.mode === "pneumatic" || [v.capFlow, v.rodFlow].every(Number.isFinite));
        }
        return true;
    }
    registry.register("fluid-power-studio", { title: "Sectional actuator and directional fluid paths", caption,
        schema: fields, validate: valid, build: (doc, view) => draw(doc, view) });
    root.FluidPowerDiagram = { describe, schematic, cycle };
})(window);
