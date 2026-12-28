(function (root) {
    "use strict";

    const units = Object.freeze(["mm", "in"]);
    const maximumRows = 12;
    const states = Object.freeze({
        clearance: "Positive clearance",
        interference: "Interference",
        crossing: "Possible sign change",
        contact: "Exact contact throughout",
        minimumContact: "Exact contact at minimum",
        maximumContact: "Exact contact at maximum"
    });
    const assumptions = Object.freeze([
        "The named dimensions are independent, collinear lengths of rigid parts. Each may reach either endpoint simultaneously with any other dimension.",
        "A positive signed gap is clearance. A negative signed gap is interference. Zero is exact contact.",
        "The limits are deterministic worst cases. The model excludes statistical variation, thermal effects, geometric tolerancing (GD&T), and correlated dimensions."
    ]);
    const equations = Object.freeze([
        String.raw`g_0=\sum_i s_i x_i`,
        String.raw`g_{\min}=\sum_i\min\bigl(s_i(x_i+l_i),s_i(x_i+u_i)\bigr)`,
        String.raw`g_{\max}=\sum_i\max\bigl(s_i(x_i+l_i),s_i(x_i+u_i)\bigr)`
    ]);

    // Use the shortest decimal representation of each finite input and the shared
    // SI factor. Align decimal exponents before summing so zero is tested exactly.
    function decimal(value) {
        const [mantissa, power = "0"] = String(value).split("e");
        const [integer, fraction = ""] = mantissa.split(".");
        return { coefficient: BigInt(integer + fraction), power: Number(power) - fraction.length };
    }

    const metersPerUnit = Object.fromEntries(units.map(unit => [unit, decimal(root.convertDistance(1, unit))]));

    function canonical(value, unit) {
        const input = decimal(value);
        const factor = metersPerUnit[unit];
        return { coefficient: input.coefficient * factor.coefficient, power: input.power + factor.power };
    }

    function validateRow(row, index) {
        const label = "Dimension " + (index + 1);
        if (!row || typeof row.name !== "string" || !row.name.trim() || row.name.length > 60) {
            throw new Error(label + " needs a name of 1–60 characters.");
        }
        if (row.direction !== 1 && row.direction !== -1) throw new Error(label + " needs an explicit + or − direction.");
        if (!units.includes(row.unit)) throw new Error(label + " needs a supported input unit.");
        if (![row.nominal, row.lower, row.upper].every(Number.isFinite)) {
            throw new Error(label + " needs a finite nominal length and two finite deviations.");
        }
        if (row.lower > row.upper) throw new Error(label + " has a lower deviation greater than its upper deviation.");
    }

    function stateOf(minimum, maximum) {
        if (minimum > 0n) return "clearance";
        if (maximum < 0n) return "interference";
        if (minimum === 0n && maximum === 0n) return "contact";
        if (minimum === 0n) return "minimumContact";
        if (maximum === 0n) return "maximumContact";
        return "crossing";
    }

    // Also used with explicit limits at the assembly solver's integer scale.
    function signedBounds(low, high, direction) {
        return direction === 1 ? [low, high] : [-high, -low];
    }

    function solveLimits(terms) {
        return terms.reduce(([minimum, maximum], { min, max, direction }) => {
            const [low, high] = signedBounds(min, max, direction);
            return [minimum + low, maximum + high];
        }, [0n, 0n]);
    }

    function solve(rows) {
        if (!Array.isArray(rows) || rows.length < 1 || rows.length > maximumRows) {
            throw new Error("Enter between 1 and " + maximumRows + " dimensions.");
        }

        const values = Array.from(rows, (row, index) => {
            validateRow(row, index);
            return [row.nominal, row.lower, row.upper].map(value => canonical(value, row.unit));
        });
        const scale = Math.min(...values.flat().map(value => value.power));
        const meters = value => {
            const result = Number(value + "e" + scale);
            if ((result === 0 && value !== 0n) || !units.every(unit => Number.isFinite(root.convertDistanceToUnit(result, unit)))) {
                throw new Error("The stack contains a length outside the supported numerical range.");
            }
            return result;
        };

        let nominal = 0n;
        let minimum = 0n;
        let maximum = 0n;
        const details = values.map((rowValues, index) => {
            const [length, lower, upper] = rowValues.map(value => value.coefficient * 10n ** BigInt(value.power - scale));
            if (length < 0n || length + lower < 0n || length + upper < 0n) {
                throw new Error("Dimension " + (index + 1) + " must have nonnegative nominal and endpoint lengths.");
            }
            const direction = rows[index].direction;
            const from = nominal;
            nominal += BigInt(direction) * length;
            const lowerLength = length + lower;
            const upperLength = length + upper;
            const [minTerm, maxTerm] = signedBounds(lowerLength, upperLength, direction);
            minimum += minTerm;
            maximum += maxTerm;
            const fixed = lower === upper;
            return {
                from: meters(from), to: meters(nominal),
                minTerm: meters(minTerm), maxTerm: meters(maxTerm), width: meters(upper - lower),
                minEndpoint: fixed ? "Both" : direction === 1 ? "Lower" : "Upper",
                maxEndpoint: fixed ? "Both" : direction === 1 ? "Upper" : "Lower"
            };
        });
        return { nominal: meters(nominal), minimum: meters(minimum), maximum: meters(maximum),
            state: stateOf(minimum, maximum), details };
    }

    function example() {
        return [
            { name: "Opening A", direction: 1, unit: "mm", nominal: 10, lower: -0.10, upper: 0.20 },
            { name: "Opening B", direction: 1, unit: "mm", nominal: 5, lower: -0.05, upper: 0.05 },
            { name: "Insert", direction: -1, unit: "mm", nominal: 14, lower: -0.20, upper: 0.30 }
        ];
    }

    root.LinearToleranceStack = { units, maximumRows, states, assumptions, equations, solve, solveLimits, example };
})(typeof window !== "undefined" ? window : globalThis);
