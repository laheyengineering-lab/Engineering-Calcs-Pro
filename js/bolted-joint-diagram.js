(function (root) {
    "use strict";
    const registry = root.FormulaFoundryCalculatorDiagrams;
    const id = "bolted-joint-studio";
    const states = {
        closed: "Contact maintained", incipient: "Incipient separation",
        outside: "Above separation · outside model", pending: "Solve for member compression"
    };

    function draw(document, data, select) {
        const scene = root.FormulaFoundryDiagram.scene(document, {
            size: [440, 355], label: "Axial section of a preloaded bolted joint",
            description: "A hex-head bolt passes through two clamped plates and seats on washers and a hex nut. Axial arrows show outward service forces, tensile bolt preload and inward member compression.",
            className: "bolted-joint-section"
        });
        if (select) scene.svg.setAttribute("role", "group");

        function component(key, label) {
            if (!select) return scene.group("joint-component");
            const group = scene.group("joint-component", {
                "data-component": key, tabindex: "0", role: "button", "aria-label": label, "aria-pressed": "false"
            });
            group.parent.addEventListener("click", () => select(key));
            group.parent.addEventListener("keydown", event => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                select(key);
            });
            return group;
        }
        const members = component("members", "Clamped members");
        for (const top of [128, 168]) {
            members.hatchRect(106, top, 92, 40);
            members.hatchRect(242, top, 92, 40);
        }

        const bolt = component("bolt", "Bolt");
        bolt.polygon([[202, 120], [179, 120], [179, 101], [187, 91], [253, 91], [261, 101],
            [261, 120], [238, 120], [238, 255], [232, 262], [208, 262], [202, 255]], "ff-body-muted")
            .setAttribute("data-bolt-body", "");
        bolt.polyline([[179, 102], [191, 106], [249, 106], [261, 102]], "ff-outline-thin");
        bolt.line(191, 106, 191, 120, "ff-outline-thin");
        bolt.line(249, 106, 249, 120, "ff-outline-thin");

        for (const y of [120, 208]) {
            bolt.rect(171, y, 31, 8, "ff-body-muted");
            bolt.rect(238, y, 31, 8, "ff-body-muted");
        }
        bolt.hatchPath("M 202 216 H 182 L 176 222 V 239 L 182 245 H 202 Z");
        bolt.hatchPath("M 238 216 H 258 L 264 222 V 239 L 258 245 H 238 Z");
        for (let y = 204; y <= 252; y += 8) {
            bolt.line(202, y + 5, 238, y, "ff-thread-line");
        }

        const leaders = scene.group("joint-leaders", { "pointer-events": "none" });
        leaders.centerline(220, 84, 220, 267);
        leaders.leader(253, 98, 279, 80, "Hex head");
        leaders.leader(106, 173, 72, 173, "Plates");
        leaders.leader(258, 237, 282, 263, "Hex nut");

        annotate(scene, data);
        return { svg: scene.svg, update(next) {
            scene.svg.querySelector("[data-forces]").remove();
            annotate(scene, next);
        } };
    }

    function annotate(scene, data) {
        const marks = scene.group("joint-forces", { "data-forces": "", "pointer-events": "none" });
        if (data.service > 0) {
            marks.arrow(133, 124, 133, 87, { kind: "force" });
            marks.arrow(133, 212, 133, 249, { kind: "force" });
        }
        if (data.preload > 0) {
            marks.arrow(220, 87, 220, 61, { kind: "stress" });
            marks.arrow(220, 269, 220, 295, { kind: "stress" });
        }
        if (data.compression > 0) {
            marks.arrow(310, 94, 310, 124, { kind: "reaction" });
            marks.arrow(310, 249, 310, 212, { kind: "reaction" });
        }

        const label = (x, y, value) => marks.text(x, y, value, { anchor: "middle" });
        for (const [x, name, key] of [[76, "Service tension", "service"], [220, "Bolt preload", "preload"],
            [364, "Compression", "compression"]]) {
            label(x, 24, name);
            label(x, 49, forceLabel(data[key], data.unit)).setAttribute("data-joint-force", key);
        }
        label(220, 319, states[data.state]);
        label(220, 342, "Schematic · arrows show force direction");
    }

    function forceLabel(value, unit) {
        if (!Number.isFinite(value)) return "—";
        const notation = value !== 0 && (value < 1e-4 || value >= 1e8) ? "scientific" : "standard";
        const precision = notation === "scientific" ? 6 : 8;
        const rounded = Number(value.toPrecision(precision));
        const text = new Intl.NumberFormat("en-US", { notation, maximumSignificantDigits: precision }).format(value);
        return (rounded === value ? "" : "≈ ") + text + " " + unit;
    }

    const t = registry.T;
    registry.register(id, {
        title: "Preloaded bolted joint section",
        caption: "The arrows show axial load directions. The saved force labels give the magnitudes. The symbol ≈ marks a rounded label. The section is schematic.",
        schema: { service: t.nonneg(), preload: t.nonneg(), compression: t.nonneg(),
            unit: t.pick(["N", "kN", "lbf"]), state: t.pick(["closed", "incipient", "outside", "pending"]) },
        validate: data => [data.service, data.preload].every(Number.isFinite) && Boolean(data.unit) && Boolean(data.state)
            && (data.state === "closed" ? data.compression >= 0 : data.state === "incipient"
                ? data.compression === 0 : data.compression === undefined),
        build: (document, data) => draw(document, data).svg
    });
    root.BoltedJointDiagram = { draw };
})(window);
