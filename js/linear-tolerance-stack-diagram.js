(function (root) {
    "use strict";

    const diagram = root.FormulaFoundryDiagram;
    const registry = root.FormulaFoundryCalculatorDiagrams;
    const id = "linear-tolerance-stack";

    function axis(values, left, right) {
        const scale = Math.max(...values.map(Math.abs)) || 1;
        const scaled = values.map(value => value / scale);
        const low = Math.min(0, ...scaled);
        const high = Math.max(0, ...scaled);
        return value => low === high ? (left + right) / 2 : left + (right - left) * (value / scale - low) / (high - low);
    }

    function chain(document, rows, result, selected) {
        const height = 48 + rows.length * 34;
        const scene = diagram.scene(document, {
            size: [400, height], label: "Ordered axial dimension chain", className: "stack-chain",
            description: "Each lane follows one signed nominal length from the previous endpoint. The dashed line marks the start at zero. The dimension buttons identify the rows."
        });
        const positions = axis(result.details.flatMap(({ from, to }) => [from, to]), 126, 372);
        const zero = positions(0);
        scene.centerline(zero, 24, zero, height - 6);
        scene.text(zero, 18, "Start · 0", { anchor: "middle" });
        result.details.forEach(({ from, to }, index) => {
            const y = 42 + index * 34;
            const direction = rows[index].direction;
            const group = scene.group("stack-lane" + (index === selected ? " is-selected" : ""), { "data-stack-lane": index });
            group.rect(4, y - 15, 390, 30, "stack-lane-background");
            group.text(18, y + 5, String(index + 1));
            group.text(53, y + 5, direction === 1 ? "+ →" : "− ←");
            if (index < rows.length - 1) group.construction(positions(to), y, positions(to), y + 34);
            if (!group.arrow(positions(from), y, positions(to), y, { kind: "motion" })) {
                group.circle(positions(to), y, 3, "ff-outline");
            }
        });
        return scene.svg;
    }

    function interval(document, data) {
        const scene = diagram.scene(document, {
            size: [400, 114], label: "Signed gap interval with zero reference",
            description: "A dashed line marks exact contact at zero. The filled band shows minimum to maximum gap, and the diamond marks nominal gap."
        });
        const { minimum, maximum, nominal } = data;
        if (![minimum, maximum, nominal].every(Number.isFinite)) return scene.svg;
        const position = axis([minimum, maximum, nominal], 48, 352);
        const low = position(minimum);
        const high = position(maximum);
        const zero = position(0);
        const center = position(nominal);
        scene.line(26, 52, 374, 52, "ff-outline-thin");
        scene.centerline(zero, 9, zero, 72);
        scene.rect(low, 48, high - low, 8, "ff-accent-body");
        scene.line(low, 40, low, 60);
        scene.line(high, 44, high, 66);
        scene.polygon([[center - 5, 52], [center, 47], [center + 5, 52], [center, 57]], "ff-pivot");
        scene.text(low, 32, "Min", { anchor: "middle" });
        scene.text(high, 84, "Max", { anchor: "middle" });
        scene.text(zero, 102, "0 · Contact", { anchor: "middle" });
        return scene.svg;
    }

    const t = registry.T;
    registry.register(id, {
        caption: "Saved minimum and maximum gap, with the nominal gap marked by a diamond and the zero reference marked by a dashed line.",
        schema: { minimum: t.num(), maximum: t.num(), nominal: t.num() },
        validate: ({ minimum, maximum, nominal }) => [minimum, maximum, nominal].every(Number.isFinite) && minimum <= maximum,
        build: interval
    });

    root.LinearToleranceStackDiagram = { chain };
})(window);
