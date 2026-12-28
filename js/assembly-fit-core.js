(function (root) {
    "use strict";
    const fits = root.LimitsAndFits;
    const stack = root.LinearToleranceStack;
    const names = {
        single: "Single pin in bore", plates: "Pin through two plates",
        stepped: "Stepped pin in stepped bore", axial: "Advanced axial chain"
    };
    const labels = {
        hole: "Bore Ø", pin: "Pin Ø", first: "Plate 1 Ø", second: "Plate 2 Ø", offset: "Center offset",
        entrance: "Entrance Ø", pilot: "Pilot Ø", land: "Shoulder land Ø", tip: "Tip Ø",
        reach: "Entrance length", length: "Land length", depth: "Blind depth", projection: "Tip projection"
    };
    const pair = (min, max = min) => ({ min, max, unit: "mm" });
    function example(type) {
        switch (type) {
            case "single": return { type, features: {
                hole: { ...pair("10.000", "10.020"), nominal: "10.000" },
                pin: { ...pair("9.970", "9.990"), nominal: "9.980" }
            }, target: { mode: "interval", ...pair("0.010", "0.050") } };
            case "plates": return { type, placement: "free", features: {
                first: pair("10.20"), second: pair("10.10"), pin: pair("10.00"), offset: pair("0.12")
            }, target: "0" };
            case "stepped": return { type, direction: "tip-first", features: {
                entrance: pair("10.04", "10.06"), pilot: pair("6.03", "6.05"),
                land: pair("10.00", "10.02"), tip: pair("6.00", "6.01"),
                reach: pair("8"), length: pair("8"), depth: pair("11.90", "12.10"), projection: pair("11.75", "11.85")
            }, target: "0" };
            case "axial": return { type, rows: stack.example().map((row, i) => ({
                ...row, name: ["Shaft span", "Shoulder offset", "Spacer"][i], id: "a" + (i + 1)
            })), displayUnit: "mm" };
            default: throw new Error("Unsupported assembly template.");
        }
    }

    function fields(value, model) {
        if (!value || typeof value !== "object" || Array.isArray(value)
            || Object.keys(value).length !== Object.keys(model).length
            || !Object.keys(model).every(key => Object.hasOwn(value, key))) {
            throw new Error("Unsupported topology or missing input fields.");
        }
    }

    const minOf = values => values.reduce((a, b) => a < b ? a : b);
    const verdict = (low, high, threshold = 0n) =>
        low >= threshold ? "Guaranteed" : high >= threshold ? "Conditional" : "Impossible";
    const contact = (low, high) => low === 0n && high === 0n ? "Exact contact throughout"
        : low === 0n ? "Contact at worst" : high === 0n ? "Contact at best"
        : low > 0n ? "Positive throughout" : high < 0n ? "Negative throughout" : "Crosses zero";
    const assumptions = [
        "Rigid ideal circles with independent size limits. One physical pin at both interfaces. Zero margin means geometric contact only.",
        "No tilt, angular misalignment, bore form, positional correlations, deformation, thermal effects or insertion friction."
    ];

    function checkEntry(value, label) {
        if (!["number", "string"].includes(typeof value) || String(value).length > 80) {
            throw new Error(label + " requires decimal entries of up to 80 characters.");
        }
    }

    function readDimensions(data, template) {
        fields(data.features, template.features);
        const ids = Object.keys(template.features);
        const entries = ids.flatMap(id => {
            const feature = data.features[id];
            fields(feature, template.features[id]);
            for (const [key, value] of Object.entries(feature)) {
                if (key !== "unit") checkEntry(value, labels[id]);
            }
            return [feature.min, feature.max].map(value => [value, feature.unit, labels[id]]);
        });
        if (data.type === "single") return;
        checkEntry(data.target, "Required minimum");
        entries.push([data.target, "mm", "Required minimum"]);
        const { lengths, mm } = fits.lengthScale(entries);
        const dimensions = {};
        ids.forEach((id, i) => {
            const [min, max] = lengths.slice(i * 2, i * 2 + 2);
            if (min < 0n || (id !== "offset" && min === 0n)) {
                throw new Error(labels[id] + (id === "offset" ? " must be nonnegative." : " must be positive."));
            }
            if (max < min) throw new Error(labels[id] + " minimum exceeds maximum.");
            dimensions[id] = { min, max };
        });
        const target = lengths.at(-1);
        if (target < 0n) throw new Error("Required minimum must be nonnegative.");
        return { dimensions, mm, target };
    }

    function single(data) {
        const { hole, pin } = data.features;
        const { target } = data;
        if (!["minimum", "interval"].includes(target?.mode)) throw new Error("Choose a clearance target mode.");
        fields(target, target.mode === "minimum" ? { mode: "", min: "", unit: "" } : example("single").target);
        checkEntry(target.min, "Target minimum");
        if (target.mode === "interval") checkEntry(target.max, "Target maximum");
        const result = fits.solve({ ...hole, mode: "limits" }, { ...pin, mode: "limits" }, target);
        const { clearance, radial, fit, interference, nominal } = result;
        const allowed = result.target.shaft;
        return {
            state: fits.fitLabels[fit], range: [clearance.min, clearance.max], metric: "Diametral clearance",
            target: fits.targetLabels[result.target.state], mode: "Ideal coaxial size check",
            control: "Bore minimum − pin maximum / bore maximum − pin minimum",
            facts: [
                ...(result.target.below ? [["Minimum violation", "Smallest clearance is below target"]] : []),
                ...(result.target.above ? [["Maximum violation", "Largest clearance exceeds target"]] : []),
                ["Radial clearance", radial.min + " to " + radial.max, "mm"],
                ...(nominal ? [["Nominal clearance", nominal, "mm"]] : []),
                ...(interference ? [["Warning · interference", interference.min + " to " + interference.max, "mm"]] : []),
                ["Allowable pin limits", allowed.feasible
                    ? (allowed.min === null || Number(allowed.min) <= 0 ? "Positive size" : "Min ≥ " + allowed.min + " mm")
                        + ", max ≤ " + allowed.max + " mm" : "No positive range guarantees this target"]
            ],
            assumptions: [...fits.assumptions, "Size limits alone cannot establish insertion feasibility."],
            diagram: { type: "single", hole: +result.hole.mm.min, pin: +result.shaft.mm.max, control: "hole pin" }
        };
    }

    function plates(data, { dimensions: f, mm, target }) {
        if (!["free", "first"].includes(data.placement)) throw new Error("Unsupported pin constraint.");
        const free = data.placement === "free";
        function endpoint(size, adverse) {
            const pin = f.pin[adverse], d = f.offset[adverse];
            const a = (f.first[size] - pin) / 2n, b = (f.second[size] - pin) / 2n;
            const capacity = free ? a + b : b;
            const terms = free ? [a, b, capacity - d] : [a, b - d];
            const margin = minOf(terms);
            const ids = free ? ["first", "second", "offset"] : ["first", "offset"];
            const control = ids.filter((id, i) => terms[i] === margin);
            const difference = a > b ? a - b : b - a;
            const relation = a < 0n || b < 0n ? "Local interference · empty region"
                : d === 0n && a === b ? "Coincident" : d > a + b ? "Separated"
                : d === a + b ? "Externally tangent" : d === difference ? "Internally tangent"
                : d < difference ? "Contained" : "Overlapping";
            // Pick a witness on the line of centers, midway through the common interval.
            const left = d - b > -a ? d - b : -a;
            const right = d + b < a ? d + b : a;
            const center = !free ? 0 : margin < 0n ? +mm(d) / 2 : +mm(left) / 2 + +mm(right) / 2;
            return { margin, control, relation, center, radii: [a, b], capacity };
        }
        const worst = endpoint("min", "max"), best = endpoint("max", "min");
        const low = worst.margin, high = best.margin;
        const controlling = new Set(worst.control);
        if (worst.radii[0] < 0n) controlling.add("first");
        if (worst.radii[1] < 0n || (!free && controlling.has("offset"))) controlling.add("second");
        const limiting = point => point.control.map(id => id === "offset"
            ? (free ? "disc overlap" : "plate 2 at first center") : labels[id]).join(" + ");
        return {
            state: verdict(low, high) + " geometric accommodation", metric: "Radial assembly margin",
            range: [mm(low), mm(high)], target: verdict(low, high, target),
            mode: free ? "Laterally free" : "Fixed to first center",
            control: "Worst · " + limiting(worst) + " / Best · " + limiting(best),
            facts: [
                ["Boundary", contact(low, high)],
                ...[worst, best].flatMap((point, i) => {
                    const side = i ? "Best" : "Worst";
                    return [
                        [side + " · r1 / r2", point.radii.map(r => mm(r)).join(" / "), "mm"],
                        [side + " · offset capacity", point.radii.some(r => r < 0n) ? "None" : mm(point.capacity),
                            point.radii.some(r => r < 0n) ? "" : "mm"],
                        [side + " · center discs", point.relation]
                    ];
                })
            ],
            assumptions: [...assumptions,
                free ? "Margin is the least of r1, r2 and r1 + r2 − offset." : "Margin is the lesser of r1 and r2 − offset.",
                "Straight parallel axes. Offset is measured or bounded center displacement, independent of sizes. No GD&T interpretation.",
                "Worst uses both smallest holes, largest shared pin and greatest offset. Best reverses all four limits."],
            diagram: { type: "plates", first: +mm(f.first.min), second: +mm(f.second.min), pin: +mm(f.pin.max),
                offset: +mm(f.offset.max), radii: worst.radii.map(r => +mm(r)), center: worst.center,
                placement: data.placement, feasible: low >= 0n ? 1 : 0, control: Array.from(controlling).join(" ") }
        };
    }

    function stepped(data, { dimensions: f, mm, target }) {
        if (data.direction !== "tip-first" || f.entrance.min <= f.pilot.max || f.land.min <= f.tip.max) {
            throw new Error("Unsupported path. Require a larger entrance and land throughout, straight tip-first insertion only.");
        }
        if (f.land.min <= f.pilot.max) throw new Error("Unsupported shoulder seat. Land must overlap the pilot rim at every limit.");
        // Registers ordered from mouth to blind end. A section crosses every
        // preceding segment and stops in its own register at the shoulder datum.
        const registers = [["land", "entrance"], ["tip", "pilot"]];
        const checks = registers.flatMap(([pin], index) =>
            registers.slice(0, index + 1).map(([, hole], stage) => ({
                pin, hole, name: stage === index ? (index ? "Tip / pilot" : "Land / entrance") : "Tip / entrance throat",
                min: f[hole].min - f[pin].max, max: f[hole].max - f[pin].min
            })));
        const [bottomMin, bottomMax] = stack.solveLimits([{ ...f.depth, direction: 1 }, { ...f.projection, direction: -1 }]);
        const low = minOf(checks.map(check => check.min)), high = minOf(checks.map(check => check.max));
        const clearance = (min, max) => mm(min) + " to " + mm(max);
        const governing = checks.filter(check => check.min === low || check.min < 0n);
        const bottomControls = bottomMin <= 0n || bottomMin < target;
        const seat = bottomMax < 0n ? "Bottom-out before seat" : bottomMax === 0n ? "At best simultaneous bottom contact"
            : bottomMin < 0n ? "Possible bottom-out" : bottomMin === 0n ? "Possible simultaneous bottom contact" : "Positive bottom gap";
        // Diametral contact is admissible geometrically. A seated part needs a
        // strictly positive bottom gap even when the additional minimum is zero.
        function assessment(required) {
            if (high < 0n || bottomMax <= 0n || bottomMax < required) return "Impossible";
            if (low < 0n || bottomMin <= 0n || bottomMin < required) return "Conditional";
            return "Guaranteed";
        }
        return {
            state: assessment(0n) + " path with positive bottom gap", metric: "Bottom clearance",
            range: [mm(bottomMin), mm(bottomMax)], target: assessment(target), mode: "Tip-first · shoulder datum",
            control: "Worst diameter · " + governing.map(check => check.name).join(", ") + " / " + seat,
            facts: [
                ...checks.map(check => [check.name + " · diametral", clearance(check.min, check.max) + " mm · "
                    + contact(check.min, check.max) + (check.min < 0n ? " · obstruction" : "")]),
                ["Shoulder seat", "Land overlaps pilot rim · face contact intended"],
                ["Bottom boundary", contact(bottomMin, bottomMax)]
            ],
            assumptions: ["Two coaxial cylindrical steps, open rear, independent positive lengths. Land may protrude. Depth and projection start at the seat.",
                "Worst pairs smallest bores and shallowest depth with largest pin sections and longest projection. Best reverses these limits.",
                "Rigid geometry only. No interference insertion, friction, flexure, form, chamfer guidance, tilt, threads or press force."],
            diagram: { type: "stepped", ...Object.fromEntries(Object.keys(f).map(id =>
                [id, +mm(f[id][["entrance", "pilot", "depth", "reach"].includes(id) ? "min" : "max"])])),
                control: [...governing.flatMap(check => [check.pin, check.hole]), ...(bottomControls ? ["depth", "projection"] : [])].join(" ") }
        };
    }

    function axial(data) {
        if (!stack.units.includes(data.displayUnit)) throw new Error("Unsupported display unit.");
        const result = stack.solve(data.rows);
        const ids = new Set();
        for (const row of data.rows) {
            fields(row, { ...stack.example()[0], id: "" });
            if (typeof row.id !== "string" || !/^a[1-9]\d{0,9}$/.test(row.id) || ids.has(row.id)) throw new Error("Invalid or duplicate dimension identity.");
            ids.add(row.id);
        }
        const unit = data.displayUnit;
        const format = value => String(+root.convertDistanceToUnit(value, unit).toPrecision(12));
        const widest = Math.max(...result.details.map(part => part.width));
        return {
            state: stack.states[result.state], mode: "Signed chain · advanced", metric: "Axial gap", unit,
            range: [format(result.minimum), format(result.maximum)], target: verdict(result.minimum, result.maximum, 0),
            control: "Largest variation · " + data.rows.filter((_, i) => result.details[i].width === widest).map(row => row.name).join(", "),
            facts: [["Nominal gap", format(result.nominal), unit], ...result.details.map((part, i) => [
                data.rows[i].name + " · min / max", part.minEndpoint + " " + format(part.minTerm) + " / " + part.maxEndpoint + " " + format(part.maxTerm), unit
            ])], assumptions: [...stack.assumptions, "Browser numbers, exact decimal sums before display rounding to 12 significant digits."],
            diagram: { minimum: result.minimum, maximum: result.maximum, nominal: result.nominal }, chain: result
        };
    }

    function solve(data) {
        const template = example(data?.type);
        fields(data, template);
        if (data.type === "axial") return axial(data);
        const sizes = readDimensions(data, template);
        if (data.type === "single") return single(data);
        return data.type === "plates" ? plates(data, sizes) : stepped(data, sizes);
    }
    root.AssemblyFit = { names, labels, example, solve };
})(window);
