// Determinate, prismatic Euler–Bernoulli beam. All arguments and results are SI.
(function (root) {
    "use strict";

    const model = root.BeamStudioModel;
    const assumptions = [
        "Straight, slender, prismatic beam with uniform EI, small deflections, linear elasticity and ideal supports.",
        "Static applied loads only. Self-weight is excluded. Pin and clamp provide conventional axial restraint. Axial force is outside this calculation.",
        "Shear deformation, local and lateral-torsional buckling, fatigue, connection and support capacity are excluded. Verify uplift restraint independently.",
        "Yield strength divided by peak nominal bending stress is a static comparison. Code assessment requires separate analysis."
    ];
    const equations = [
        String.raw`W=w(b-a),\quad x_W=(a+b)/2,\quad \sum F_y=0,\quad\sum M_z=0`,
        String.raw`V'=w,\quad M'=V,\quad \Delta V=F,\quad \Delta M=-C`,
        String.raw`EI\,v''=M,\quad \theta=v',\quad v(A)=v(B)=0\ \text{or}\ v(A)=\theta(A)=0`,
        String.raw`\sigma=-Mc/I,\quad S_{\pm}=I/|c_{\pm}|,\quad n_y=S_y/\max|\sigma|`
    ];

    function loading(m) {
        const forces = [], couples = [], distributed = [];
        for (const load of m.loads) {
            if (load.type === "uniform") distributed.push(load);
            else (load.type === "point" ? forces : couples).push(load);
        }
        const resultants = forces.concat(distributed.map(({ start, end, value }) => ({
            x: start + (end - start) / 2, value: value * (end - start)
        })));
        const sumForce = resultants.reduce((sum, f) => sum + f.value, 0);
        const appliedCouple = couples.reduce((sum, c) => sum + c.value, 0);
        const momentAbout = x => resultants.reduce((sum, f) => sum + f.value * (f.x - x), appliedCouple);
        const [a, b] = m.supports;
        const reactions = b ? [
            { ...a, force: momentAbout(b.x) / (b.x - a.x), moment: 0 },
            { ...b, force: -momentAbout(a.x) / (b.x - a.x), moment: 0 }
        ] : [{ ...a, force: -sumForce, moment: -momentAbout(a.x) }];

        const residual = { force: sumForce, moment: momentAbout(0) };
        for (const r of reactions) {
            forces.push({ x: r.x, value: r.force });
            couples.push({ x: r.x, value: r.moment });
            residual.force += r.force;
            residual.moment += r.force * r.x + r.moment;
        }
        return { forces, couples, distributed, reactions, residual };
    }

    // Take the free body on the outer side of the interval. This avoids subtracting
    // nearly equal root moments to recover a small moment near a free end.
    function segment(left, right, outsideLeft, loads) {
        const origin = outsideLeft ? left : right;
        const sign = outsideLeft ? 1 : -1;
        const included = x => outsideLeft ? x <= origin : x >= origin;
        let shear = 0, moment = 0, intensity = 0;
        for (const f of loads.forces) {
            if (!included(f.x)) continue;
            shear += sign * f.value;
            moment += sign * f.value * (origin - f.x);
        }
        for (const c of loads.couples) {
            if (included(c.x)) moment -= sign * c.value;
        }
        for (const w of loads.distributed) {
            if (w.start <= left && w.end >= right) intensity += w.value;
            const a = outsideLeft ? w.start : Math.max(w.start, origin);
            const b = outsideLeft ? Math.min(w.end, origin) : w.end;
            if (a >= b) continue;
            const force = w.value * (b - a);
            shear += sign * force;
            moment += sign * force * ((origin - a) - (b - a) / 2);
        }
        return { left, right, origin, shear, moment, intensity };
    }

    function actions(s, x) {
        const d = x - s.origin;
        return { shear: s.shear + d * s.intensity, moment: s.moment + d * (s.shear + d * s.intensity / 2) };
    }

    function integrate(s, from, to, initial, EI) {
        const { shear, moment } = actions(s, from);
        const h = to - from;
        return {
            slope: initial.slope + h * (moment + h * (shear / 2 + h * s.intensity / 6)) / EI,
            displacement: initial.displacement + h * (initial.slope + h * (moment / 2 + h * (shear / 6 + h * s.intensity / 24)) / EI)
        };
    }

    function boundaryConditions(segments, supports, EI) {
        const [a, b] = supports;
        const zero = { displacement: 0, slope: 0 };
        let initial = zero;
        if (b) {
            let particular = zero;
            for (const s of segments.filter(s => s.left >= a.x && s.right <= b.x)) {
                particular = integrate(s, s.left, s.right, particular, EI);
            }
            initial = { displacement: 0, slope: -particular.displacement / (b.x - a.x) };
        }
        function walk(list, forward) {
            let state = initial;
            for (const s of list) {
                const from = forward ? s.left : s.right;
                if (from === b?.x) state = { ...state, displacement: 0 };
                s.anchor = from;
                s.initial = state;
                state = integrate(s, from, forward ? s.right : s.left, state, EI);
            }
        }
        walk(segments.filter(s => s.left >= a.x), true);
        walk(segments.filter(s => s.right <= a.x).reverse(), false);
    }

    function at(result, x, side = "right") {
        if (!Number.isFinite(x) || x < 0 || x > result.length || !["left", "right"].includes(side)) throw Error("Station must be on the beam.");
        const { segments, geometry } = result;
        const exterior = x === 0 && side === "left" || x === result.length && side === "right";
        const s = x === 0 ? segments[0] : x === result.length ? segments.at(-1)
            : segments.find(s => side === "left" ? x > s.left && x <= s.right : x >= s.left && x < s.right);
        const internal = exterior ? { shear: 0, moment: 0 } : actions(s, x);
        const elastic = integrate(s, s.anchor, x, s.initial, geometry.rigidity);
        if (result.reactions.some(r => r.x === x)) elastic.displacement = 0;
        return { x, side, ...internal, ...elastic };
    }

    function criticalPoints(r) {
        const candidates = [];
        const EI = r.geometry.rigidity;
        for (const s of r.segments) {
            const h = s.right - s.left;
            const left = at(r, s.left);
            // Coefficients of EI*theta on t=(x-left)/h. Its zeros include
            // every interior displacement extremum, even with overlapping UDLs.
            const fractions = root.FormulaFoundryPolynomial.interiorRoots([
                left.slope * EI, left.moment * h, left.shear * h ** 2 / 2, s.intensity * h ** 3 / 6
            ]);
            if (s.intensity !== 0) {
                const t = -left.shear / (s.intensity * h);
                if (t > 0 && t < 1) fractions.push(t);
            }
            candidates.push(left, ...fractions.map(t => at(r, s.left + h * t)), at(r, s.right, "left"));
        }
        return [at(r, 0, "left"), ...candidates, at(r, r.length)];
    }

    function extrema(points, key) {
        let min = points[0], max = min;
        for (const p of points) {
            if (p[key] < min[key]) min = p;
            if (p[key] > max[key]) max = p;
        }
        const record = p => ({ value: p[key], x: p.x, side: p.side });
        return { min: record(min), max: record(max), absolute: record(Math.abs(min[key]) > Math.abs(max[key]) ? min : max) };
    }

    function fiberStress(r, m) {
        const { positive, negative, inertia } = r.geometry;
        const fibers = [];
        for (const p of [r.extrema.moment.min, r.extrema.moment.max]) {
            for (const [c, fiber] of [[positive, m.axis === "x" ? "top" : "right"], [-negative, m.axis === "x" ? "bottom" : "left"]]) {
                fibers.push({ ...p, value: -p.value * c / inertia, fiber });
            }
        }
        const tension = fibers.reduce((p, q) => q.value > p.value ? q : p);
        const min = fibers.reduce((p, q) => q.value < p.value ? q : p);
        const compression = { ...min, value: Math.abs(min.value) };
        const absolute = compression.value > tension.value ? compression : tension;
        const yieldRatio = m.material.yieldStrength !== null && absolute.value > 0 ? m.material.yieldStrength / absolute.value : null;
        return { tension, compression, absolute, yieldRatio };
    }

    function solve(m) {
        const geometry = model.validate(m);
        const loads = loading(m);
        const supports = m.supports.slice().sort((a, b) => a.x - b.x);
        const stations = [...new Set([0, m.length, ...loads.forces.map(f => f.x), ...loads.couples.map(c => c.x),
            ...loads.distributed.flatMap(w => [w.start, w.end])])].sort((a, b) => a - b);
        const split = supports.length === 2 ? (supports[0].x + supports[1].x) / 2 : supports[0].x;
        const segments = stations.slice(1).map((right, i) => segment(stations[i], right, (right + stations[i]) / 2 <= split, loads));
        boundaryConditions(segments, supports, geometry.rigidity);
        const r = { length: m.length, reactions: loads.reactions, residual: loads.residual, geometry, segments, stations };
        const candidates = criticalPoints(r);
        r.extrema = Object.fromEntries(["shear", "moment", "displacement"].map(key => [key, extrema(candidates, key)]));
        r.stress = fiberStress(r, m);
        const finite = [r.residual.force, r.residual.moment, ...candidates.flatMap(p => [p.shear, p.moment, p.slope, p.displacement]),
            r.stress.absolute.value, r.stress.yieldRatio ?? 0];
        if (!finite.every(Number.isFinite)) throw Error("The beam response exceeds the supported numerical range.");
        return r;
    }

    // Repeated stations draw vertical jumps. The bounded profile includes load
    // boundaries and governing locations even when the display grid misses them.
    function profile(r, divisions = 64) {
        const important = Object.values(r.extrema).flatMap(e => [e.min.x, e.max.x]);
        const xs = new Set([...r.stations, ...important]);
        for (let i = 1; i < divisions; i++) xs.add(r.length * (i / divisions));
        return [...xs].sort((a, b) => a - b).flatMap(x => {
            const right = at(r, x);
            if (!r.stations.includes(x)) return [right];
            const left = at(r, x, "left");
            return left.shear === right.shear && left.moment === right.moment ? [right] : [left, right];
        });
    }

    function sweep(m, id, start, end, count) {
        if (!m.loads.some(o => o.type === "point" && o.id === id)) throw Error("Choose a point load for the position study.");
        if (![start, end].every(Number.isFinite) || start < 0 || end > m.length || start >= end
            || !Number.isInteger(count) || count < 2 || count > 30) throw Error("Use 2–30 stations over an increasing interval within the beam.");
        return Array.from({ length: count }, (_, i) => {
            const x = i === count - 1 ? end : start + (end - start) * i / (count - 1);
            const r = solve({ ...m, loads: m.loads.map(o => o.id === id ? { ...o, x } : o) });
            return { x, moment: Math.abs(r.extrema.moment.absolute.value), stress: r.stress.absolute.value,
                displacement: Math.abs(r.extrema.displacement.absolute.value) };
        });
    }

    root.BeamStudioCore = { solve, at, profile, sweep, equations, assumptions };
})(typeof window === "undefined" ? globalThis : window);
