(function (root) {
    "use strict";
    const P = root.BeamStudioProject, C = root.BeamStudioCore, R = root.BeamStudioReport;
    const node = root.BeamStudioInspector.node, D = root.FormulaFoundryDiagram;
    const $ = id => document.getElementById(id);
    const format = n => D.formatNumber(n, 5);

    function table(data) {
        const wrap = node("div", undefined, "beam-table-wrap"), t = node("table");
        t.append(node("caption", data.caption));
        const head = t.createTHead().insertRow();
        data.columns.forEach(text => { const th = node("th", text); th.scope = "col"; head.append(th); });
        const body = t.createTBody();
        for (const row of data.rows) {
            const tr = body.insertRow();
            row.forEach(value => { tr.insertCell().textContent = typeof value === "number" ? format(value) : value; });
        }
        wrap.append(t);
        return wrap;
    }
    function metrics(c) {
        const r = c.result, q = (v, k) => R.quantity(v, k, c.units);
        const e = r.extrema.moment.absolute, v = r.extrema.displacement.absolute, s = r.stress.absolute;
        const cells = [
            ["Peak |moment|", q(Math.abs(e.value), "moment"), "x = " + q(e.x, "length")],
            ["Peak |displacement|", q(Math.abs(v.value), "dimension"), "x = " + q(v.x, "length")],
            ["Peak nominal |stress|", q(s.value, "stress"), s.fiber + " fiber at " + q(s.x, "length")],
            ["Nominal yield ratio", q(r.stress.yieldRatio), r.stress.yieldRatio !== null ? "Static bending · Sᵧ / |σ|" : "Requires yield and nonzero stress"]
        ];
        $("metrics").replaceChildren(...cells.map(([name, val, detail]) => {
            const div = node("div"); div.append(node("dt", name), node("dd", val), node("dd", detail, "beam-metric-note")); return div;
        }));
    }
    function plots(c) {
        const host = $("plots"), r = c.result, u = c.units;
        host.replaceChildren();
        const width = Math.max(300, host.clientWidth || 750), h = 132, left = width < 470 ? 48 : 60, right = width - 24;
        const xs = x => left + x / r.length * (right - left);
        const points = C.profile(r, 90);
        for (const [key, title, group] of [["shear", "Shear force", "force"], ["moment", "Bending moment", "moment"], ["displacement", "Elastic deflection", "dimension"]]) {
            const e = r.extrema[key];
            const min = Math.min(0, e.min.value), max = Math.max(0, e.max.value), span = max - min;
            const ys = value => span === 0 ? 57 : 95 - 75 * ((value - min) / span);
            const figure = node("figure", undefined, "beam-plot");
            const cap = node("figcaption"), peak = e.absolute;
            cap.append(node("strong", title + " (" + P.unit(group, u) + ")"), node("span", "Peak  " + R.quantity(peak.value, group, u) + " at " + R.quantity(peak.x, "length", u)));
            const g = D.scene(document, { size: [width, h], label: title, title: title + " along the beam", description: key === "displacement" ? "Displacement drawn on an exaggerated vertical scale." : "Repeated stations show one-sided limits." });
            for (const value of new Set([min, 0, max])) {
                g.line(left, ys(value), right, ys(value), value === 0 ? "beam-zero" : "beam-chart-grid");
                g.text(left - 6, ys(value) + 4, format(P.fromSI(value, group, u)), { anchor: "end", cls: "beam-ruler" });
            }
            const count = width < 500 ? 4 : 8;
            for (let i = 0; i <= count; i++) {
                const x = r.length * i / count;
                g.line(xs(x), 13, xs(x), 100, "beam-chart-grid");
                g.text(xs(x), 116, format(P.fromSI(x, "length", u)), { anchor: "middle", cls: "beam-ruler" });
            }
            const path = points.map(p => [xs(p.x), ys(p[key])]);
            g.polygon([[left, ys(0)], ...path, [right, ys(0)]], "beam-plot-area");
            g.polyline(path, "beam-plot-line");
            g.circle(xs(peak.x), ys(peak.value), 4, "beam-plot-peak");
            const cursor = g.line(left, 10, left, 99, "beam-cursor");
            cursor.dataset.left = left; cursor.dataset.right = right;
            g.svg.dataset.plot = key;
            figure.append(cap, g.svg);
            figure.append(node("small", (key === "displacement" ? "Vertical displacement scale exaggerated · " : "") + "x (" + P.unit("length", u) + ")"));
            host.append(figure);
        }
    }

    function inspect(c, x) {
        const r = c.result, u = c.units;
        if (!r) return;
        x = Math.max(0, Math.min(r.length, x));
        const before = C.at(r, x, "left"), after = C.at(r, x);
        const changed = (a, b) => Math.abs(a - b) > 32 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b), Number.MIN_VALUE);
        const split = changed(before.shear, after.shear) || changed(before.moment, after.moment);
        $("station").value = x / r.length;
        $("station").setAttribute("aria-valuetext", R.quantity(x, "length", u));
        $("stationExact").value = Number(P.fromSI(x, "length", u).toPrecision(14));
        $("stationExact").min = 0; $("stationExact").max = P.fromSI(r.length, "length", u);
        $("stationUnit").textContent = P.unit("length", u);
        $("stationValues").replaceChildren(table({ caption: "Response at x = " + R.quantity(x, "length", u),
            columns: ["Limit", "Shear V", "Moment M", "Slope θ", "Displacement v"],
            rows: (split ? [before, after] : [after]).map(p => [split ? p.side : "Continuous", R.quantity(p.shear, "force", u),
                R.quantity(p.moment, "moment", u), R.quantity(p.slope, "slope", u), R.quantity(p.displacement, "dimension", u)]) }));
        document.querySelectorAll(".beam-cursor").forEach(line => {
            const left = Number(line.dataset.left), right = Number(line.dataset.right);
            const pixel = left + (right - left) * x / r.length;
            line.setAttribute("x1", pixel); line.setAttribute("x2", pixel);
        });
    }

    function render(c, x) {
        const r = c.result;
        $("resultBody").hidden = !r;
        $("addReport").disabled = !r;
        $("reportStatus").textContent = r ? "Capture this configuration, its reactions, response profile and design comparison." : "Solve the active model to capture a report entry.";
        if (!r) {
            $("resultStatus").textContent = c.status === "edited" ? "Model edited. Solve again to see the current response." : "Solve the model to inspect reactions, internal forces and elastic displacement.";
            for (const id of ["metrics", "plots", "detailTables", "stationValues"]) $(id).replaceChildren();
            return;
        }
        $("resultStatus").textContent = "Solved · " + c.name + " · force residual " + R.quantity(r.residual.force, "force", c.units)
            + " · moment residual " + R.quantity(r.residual.moment, "moment", c.units);
        metrics(c); plots(c); inspect(c, x);
        const tables = R.sections(c);
        $("detailTables").replaceChildren(...Object.values(tables).map(table));
    }

    function study(samples, c) {
        const host = $("sweepOutput");
        host.replaceChildren();
        if (!samples) return;
        const u = c.units, q = (v, k) => P.fromSI(v, k, u);
        host.append(root.FormulaFoundryChart.createLineChart(document, { title: "Peak displacement vs. point-load station",
            xLabel: "Load station (" + P.unit("length", u) + ")", yLabel: "Peak |v| (" + P.unit("dimension", u) + ")",
            points: samples.map(s => ({ x: q(s.x, "length"), y: q(s.displacement, "dimension") })) }));
        host.append(table({ caption: "Independent solves at each load position", columns: ["Load station", "Peak |M|", "Peak |σ|", "Peak |v|"],
            rows: samples.map(s => [R.quantity(s.x, "length", u), R.quantity(s.moment, "moment", u),
                R.quantity(s.stress, "stress", u), R.quantity(s.displacement, "dimension", u)]) }));
    }
    root.BeamStudioResults = { table, plots, inspect, render, study };
})(window);
