// Interior real roots on the normalized interval (0, 1).
(function (root) {
    "use strict";

    function polynomialValue(coefficients, x) {
        return coefficients.reduceRight((value, coefficient) => value * x + coefficient, 0);
    }

    // A polynomial is monotone between its derivative roots. Recursive isolation
    // handles all sign-changing roots without a plot grid, and also checks tangent roots.
    function interiorRoots(coefficients) {
        while (coefficients.length && coefficients.at(-1) === 0) coefficients.pop();
        const degree = coefficients.length - 1;
        if (degree < 1) return [];
        const scale = Math.max(...coefficients.map(Math.abs));
        if (scale === 0) return [];
        const normalized = coefficients.map(value => value / scale);
        if (degree === 1) {
            const root = -normalized[0] / normalized[1];
            return root > 0 && root < 1 ? [root] : [];
        }

        const derivative = normalized.slice(1).map((value, index) => value * (index + 1));
        const boundaries = [0, ...interiorRoots(derivative), 1];
        const roots = boundaries.slice(1, -1).filter(x => Math.abs(polynomialValue(normalized, x)) < 64 * Number.EPSILON);
        for (let i = 1; i < boundaries.length; i++) {
            let left = boundaries[i - 1];
            let right = boundaries[i];
            let leftValue = polynomialValue(normalized, left);
            const rightValue = polynomialValue(normalized, right);
            if (leftValue === 0 || rightValue === 0 || Math.sign(leftValue) === Math.sign(rightValue)) continue;
            while (right - left > 1e-12) {
                const midpoint = (left + right) / 2;
                const midValue = polynomialValue(normalized, midpoint);
                if (midValue === 0) {
                    left = right = midpoint;
                } else if (Math.sign(midValue) === Math.sign(leftValue)) {
                    left = midpoint;
                    leftValue = midValue;
                } else {
                    right = midpoint;
                }
            }
            roots.push((left + right) / 2);
        }
        return [...new Set(roots)].sort((a, b) => a - b);
    }

    root.FormulaFoundryPolynomial = { interiorRoots };
})(typeof window === "undefined" ? globalThis : window);
