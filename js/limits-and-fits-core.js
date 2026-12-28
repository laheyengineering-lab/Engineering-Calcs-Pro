(function (root) {
    "use strict";

    const units = Object.freeze(["mm", "in"]);
    const fitLabels = Object.freeze({
        clearance: "Clearance",
        interference: "Interference",
        transition: "Transition",
        contact: "Exact contact throughout",
        minimumContact: "Clearance with contact at the minimum",
        maximumContact: "Interference with contact at the maximum"
    });
    const targetLabels = Object.freeze({
        guaranteed: "Guaranteed",
        sometimes: "Sometimes meets target",
        never: "Never meets target"
    });
    const assumptions = Object.freeze([
        "Independent worst-case size limits on rigid cylindrical features. Radial clearance assumes ideal coaxial circles.",
        "Positive signed clearance is a gap, negative is geometric interference, and zero is exact contact.",
        "Form, alignment, surface finish, thermal expansion, and elastic deformation are outside the size model."
    ]);
    const equations = Object.freeze([
        String.raw`C_{\min}=H_{\min}-S_{\max},\qquad C_{\max}=H_{\max}-S_{\min}`,
        String.raw`C_0=H_0-S_0,\qquad C_r=C/2`,
        String.raw`S_{\min}\ge H_{\max}-C_{t,\max},\qquad S_{\max}\le H_{\min}-C_{t,\min}`
    ]);
    const rangeError = "A dimension or result is outside the supported numerical range.";

    // Use the FF-005 convention: multiply the authored decimal by the shared
    // unit factor, then align powers of ten before subtracting or testing zero.
    function decimal(value, label) {
        const authored = typeof value === "number" || typeof value === "string" ? String(value) : "";
        const match = authored.length <= 1024 && authored.trim()
            .match(/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:e([+-]?\d+))?$/i);
        if (!match) throw new Error(label + " needs a finite decimal.");
        const [, sign, whole, trailing, leading, exponent = "0"] = match;
        const fraction = trailing ?? leading ?? "";
        const coefficient = BigInt(sign + (whole ?? "0") + fraction);
        if (coefficient === 0n) return { authored, coefficient, power: 0 };
        const power = Number(exponent) - fraction.length;
        if (!Number.isFinite(Number(authored)) || Number(authored) === 0 || Math.abs(power) > 1400) {
            throw new Error(rangeError);
        }
        return { authored, coefficient, power };
    }

    const factors = Object.fromEntries(units.map(unit => [unit, decimal(root.convertDistance(1, unit))]));
    const mmPower = factors.mm.power;

    function readUnit(unit, label) {
        if (!units.includes(unit)) throw new Error(label + " needs a supported unit (mm or in).");
        return unit;
    }

    function align(values) {
        const power = Math.min(...values.map(value => value.power));
        return [power, values.map(value => value.coefficient * 10n ** BigInt(value.power - power))];
    }

    function canonical(value, unit) {
        return {
            coefficient: value.coefficient * factors[unit].coefficient,
            power: value.power + factors[unit].power
        };
    }

    function exactText(coefficient, power) {
        if (coefficient === 0n) return "0";
        const negative = coefficient < 0n;
        const sign = negative ? "-" : "";
        const magnitude = String(negative ? -coefficient : coefficient);
        const digits = magnitude.replace(/0+$/, "");
        const point = magnitude.length + power;
        if (point < -5 || point > 12) {
            return sign + digits[0] + (digits.length > 1 ? "." + digits.slice(1) : "") + "e" + (point - 1);
        }
        if (point <= 0) return sign + "0." + "0".repeat(-point) + digits;
        if (point >= digits.length) return sign + digits.padEnd(point, "0");
        return sign + digits.slice(0, point) + "." + digits.slice(point);
    }

    function checkRange(coefficient, power) {
        const meters = Number(coefficient + "e" + power);
        const converted = [
            meters,
            Number(coefficient + "e" + (power - mmPower)),
            root.convertDistanceToUnit(meters, "in")
        ];
        if (converted.some(value => !Number.isFinite(value) || (value === 0 && coefficient !== 0n))) {
            throw new Error(rangeError);
        }
    }

    function readFeature(feature, label) {
        const { unit, mode } = feature ?? {};
        readUnit(unit, label);
        if (!["symmetric", "deviations", "limits"].includes(mode)) {
            throw new Error(label + " needs a supported entry mode.");
        }
        const optional = mode === "limits" && (feature.nominal == null || String(feature.nominal).trim() === "");
        const nominal = optional ? null : decimal(feature.nominal, label + " nominal diameter");
        if (nominal && nominal.coefficient <= 0n) throw new Error(label + " nominal diameter must be positive.");

        const [first, second] = mode === "limits"
            ? [decimal(feature.min, label + " minimum diameter"), decimal(feature.max, label + " maximum diameter")]
            : mode === "deviations"
                ? [decimal(feature.lower, label + " lower deviation"), decimal(feature.upper, label + " upper deviation")]
                : [null, decimal(feature.tolerance, label + " symmetric tolerance")];
        if (mode === "symmetric" && second.coefficient < 0n) {
            throw new Error(label + " symmetric tolerance must be nonnegative.");
        }
        const [power, [n, a, b]] = align([nominal ?? decimal(0), first ?? decimal(0), second]);
        const min = mode === "limits" ? a : n + (mode === "symmetric" ? -b : a);
        const max = mode === "limits" ? b : n + b;
        if (min > max) throw new Error(label + " minimum must not exceed its maximum.");
        if (min <= 0n) throw new Error(label + " limit diameters must be positive.");

        const authored = { mode, unit, ...(nominal ? { nominal: nominal.authored } : {}) };
        if (mode === "limits") Object.assign(authored, { min: first.authored, max: second.authored });
        else if (mode === "deviations") Object.assign(authored, { lower: first.authored, upper: second.authored });
        else authored.tolerance = second.authored;

        for (const coefficient of [n, a, b, min, max, max - min]) {
            if (!Number.isFinite(Number(coefficient + "e" + power))) throw new Error(rangeError);
            const value = canonical({ coefficient, power }, unit);
            checkRange(value.coefficient, value.power);
        }
        return { authored, power, nominal: nominal ? n : null, min, max };
    }

    function changeMode(input, mode) {
        const feature = readFeature(input, "Feature");
        const { min, max, power } = feature;
        let { nominal } = feature;
        const text = value => exactText(value, power);
        const values = { unit: input.unit, mode };
        if (mode === "limits") {
            return { ...values, nominal: feature.authored.nominal, min: text(min), max: text(max) };
        }
        const midpoint = exactText((min + max) * 5n, power - 1);
        if (mode === "symmetric" && (nominal === null || 2n * nominal !== min + max)) {
            return { ...values, nominal: midpoint, tolerance: exactText((max - min) * 5n, power - 1) };
        }
        if (nominal === null) {
            const [shiftedPower, [n, a, b]] = align([
                decimal(midpoint), { coefficient: min, power }, { coefficient: max, power }
            ]);
            return { ...values, nominal: midpoint, lower: exactText(a - n, shiftedPower), upper: exactText(b - n, shiftedPower) };
        }
        values.nominal = feature.authored.nominal;
        return mode === "symmetric"
            ? { ...values, tolerance: text(max - nominal) }
            : { ...values, lower: text(min - nominal), upper: text(max - nominal) };
    }

    function readTarget(target) {
        if (!target || target.mode === "none") return null;
        const { unit, mode } = target;
        readUnit(unit, "Target");
        if (mode !== "minimum" && mode !== "interval") throw new Error("Choose a supported target mode.");
        const min = decimal(target.min, "Target minimum");
        const max = mode === "interval" ? decimal(target.max, "Target maximum") : null;
        for (const value of max ? [min, max] : [min]) {
            const si = canonical(value, unit);
            checkRange(si.coefficient, si.power);
        }
        return { mode, unit, min, max };
    }

    function classification(min, max) {
        if (min > 0n) return "clearance";
        if (max < 0n) return "interference";
        if (min === 0n && max === 0n) return "contact";
        if (min === 0n) return "minimumContact";
        if (max === 0n) return "maximumContact";
        return "transition";
    }

    function solve(holeInput, shaftInput, targetInput) {
        const hole = readFeature(holeInput, "Hole");
        const shaft = readFeature(shaftInput, "Shaft");
        const target = readTarget(targetInput);
        const [power, [h0, hMin, hMax, s0, sMin, sMax, tMin, tMax]] = align([
            ...[hole, shaft].flatMap(feature => [feature.nominal ?? 0n, feature.min, feature.max]
                .map(coefficient => canonical({ coefficient, power: feature.power }, feature.authored.unit))),
            target ? canonical(target.min, target.unit) : decimal(0),
            target?.max ? canonical(target.max, target.unit) : decimal(0)
        ]);
        const mm = (coefficient, shift = 0) => {
            checkRange(coefficient, power + shift);
            return exactText(coefficient, power + shift - mmPower);
        };
        const interval = (min, max) => ({ min: mm(min), max: mm(max) });
        const featureResult = (feature, nominal, min, max) => {
            const text = value => exactText(value, feature.power);
            return {
                authored: feature.authored,
                native: {
                    nominal: feature.authored.nominal ?? null,
                    min: text(feature.min), max: text(feature.max), width: text(feature.max - feature.min)
                },
                mm: { ...interval(min, max), nominal: nominal === 0n ? null : mm(nominal), width: mm(max - min) }
            };
        };
        const min = hMin - sMax;
        const max = hMax - sMin;
        let assessment = null;
        if (target) {
            const bounded = target.mode === "interval";
            if (bounded && tMin > tMax) throw new Error("Target minimum must not exceed its maximum.");
            const below = min < tMin;
            const above = bounded && max > tMax;
            const impossible = max < tMin || (bounded && min > tMax);
            const lowerShaft = bounded ? hMax - tMax : null;
            const upperShaft = hMin - tMin;
            const feasible = upperShaft > 0n && (lowerShaft === null || lowerShaft <= upperShaft);
            assessment = {
                authored: { mode: target.mode, unit: target.unit, min: target.min.authored,
                    ...(bounded ? { max: target.max.authored } : {}) },
                state: impossible ? "never" : below || above ? "sometimes" : "guaranteed",
                below, above,
                shaft: {
                    feasible,
                    min: lowerShaft === null ? null : mm(lowerShaft),
                    max: mm(upperShaft)
                }
            };
        }

        return {
            hole: featureResult(hole, h0, hMin, hMax),
            shaft: featureResult(shaft, s0, sMin, sMax),
            fit: classification(min, max),
            nominal: h0 && s0 ? mm(h0 - s0) : null,
            clearance: interval(min, max),
            radial: { min: mm(min * 5n, -1), max: mm(max * 5n, -1) },
            interference: min < 0n ? interval(max < 0n ? -max : 0n, -min) : null,
            controlling: { min: ["Hole minimum", "Shaft maximum"], max: ["Hole maximum", "Shaft minimum"] },
            plot: { hole: interval(hMin - sMin, hMax - sMin), shaft: interval(0n, sMax - sMin) },
            target: assessment
        };
    }

    // Assembly templates combine signed radial and axial lengths at the same
    // decimal precision as the size checks. One extra digit permits exact halves.
    function lengthScale(entries) {
        const values = entries.map(([value, unit, label]) => {
            const length = canonical(decimal(value, label), readUnit(unit, label));
            checkRange(length.coefficient, length.power);
            return length;
        });
        const [power, coefficients] = align(values);
        return {
            lengths: coefficients.map(value => value * 10n),
            mm(value) {
                checkRange(value, power - 1);
                return exactText(value, power - 1 - mmPower);
            }
        };
    }

    root.LimitsAndFits = { lengthScale, units, fitLabels, targetLabels, assumptions, equations, solve, changeMode };
})(typeof window === "undefined" ? globalThis : window);
