(function (root) {
    "use strict";

    const stack = root.LinearToleranceStack;
    const id = root.LinearToleranceStackProject.workflowId;
    const quantities = [["Nominal gap", "nominal"], ["Minimum gap", "minimum"], ["Maximum gap", "maximum"]];
    const names = { baseline: "Baseline", alternative: "Alternative" };
    const precision = "Inputs use finite browser numbers. Their decimal values and the shared mm/in conversion factors are summed exactly in meters before classification. Displayed results are rounded to six significant digits.";

    const directionLabel = direction => direction === 1 ? "+ (adds)" : "− (subtracts)";
    const value = (meters, unit) => root.FormulaFoundryReport.formatValue(root.convertDistanceToUnit(meters, unit));
    const quantity = (meters, unit) => value(meters, unit) + " " + unit;
    const intervalModel = ({ minimum, maximum, nominal }) => ({ minimum, maximum, nominal });

    function endpointSummary(detail, unit) {
        return [
            detail.minEndpoint + " · " + quantity(detail.minTerm, unit),
            detail.maxEndpoint + " · " + quantity(detail.maxTerm, unit),
            quantity(detail.width, unit)
        ];
    }

    function snapshot(project, result) {
        const unit = project.displayUnit;
        const name = names[project.active];
        const rows = project[project.active];
        const dimensionLabel = (row, index) => (index + 1) + ". " + row.name;
        return {
            calculatorId: id,
            calculatorName: "Linear Tolerance Stack Studio",
            path: "workflows/linear-tolerance-stack.html",
            title: "Linear Tolerance Stack · " + name,
            inputs: [{ label: "Configuration", value: name }, { label: "Result unit", value: unit }],
            outputs: [
                { label: "Gap classification", value: stack.states[result.state] },
                ...quantities.map(([label, key]) => ({ label, value: value(result[key], unit), unit }))
            ],
            equations: stack.equations,
            assumptions: [...stack.assumptions, precision],
            method: "For each dimension, use the smaller signed endpoint for the minimum gap and the larger signed endpoint for the maximum. A subtracting dimension reverses which physical endpoint controls. Width is the difference between signed endpoints.",
            tables: [{
                caption: "Ordered dimensions",
                columns: ["Dimension", "Direction", "Unit", "Nominal", "Lower deviation", "Upper deviation"],
                rows: rows.map((row, index) => [
                    dimensionLabel(row, index), directionLabel(row.direction), row.unit,
                    String(row.nominal), String(row.lower), String(row.upper)
                ])
            }, {
                caption: "Controlling endpoints and contribution widths",
                columns: ["Dimension", "Min contribution", "Max contribution", "Width"],
                rows: rows.map((row, index) => [
                    dimensionLabel(row, index), ...endpointSummary(result.details[index], unit)
                ])
            }],
            diagram: { type: "calc-diagram", id, model: intervalModel(result) }
        };
    }

    root.LinearToleranceStackResults = { quantities, names, precision, directionLabel, quantity, intervalModel, endpointSummary, snapshot };
})(window);
