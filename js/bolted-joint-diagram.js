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
            size: [510, 278], label: "Axial section of a preloaded bolted joint",
            description: "Schematic section with outward service forces on the members, inward member compression and tensile preload in the bolt.",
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
        for (const top of [92, 132]) {
            members.hatchRect(150, top, 88, 40);
            members.hatchRect(272, top, 88, 40);
        }
        const bolt = component("bolt", "Bolt");
        bolt.rect(241, 92, 28, 80, "ff-accent-body");
        bolt.rect(223, 76, 64, 16, "ff-accent-body");
        bolt.rect(221, 172, 68, 18, "ff-accent-body");
        scene.centerline(255, 63, 255, 200);

        annotate(scene, data);
        return { svg: scene.svg, update(next) {
            scene.svg.querySelector("[data-forces]").remove();
            annotate(scene, next);
        } };
    }

    function annotate(scene, data) {
        const marks = scene.group("joint-forces", { "data-forces": "", "pointer-events": "none" });
        function arrows(x, inward, kind) {
            const intervals = inward ? [[54, 88], [213, 176]] : [[88, 54], [176, 213]];
            for (const [from, to] of intervals) marks.arrow(x, from, x, to, { kind });
        }
        if (data.service > 0) arrows(160, false, "force");
        if (data.preload > 0) arrows(255, false, "stress");
        if (data.compression > 0) arrows(350, true, "reaction");
        const unit = data.unit;
        const force = value => root.FormulaFoundryDiagram.formatNumber(value) + " " + unit;
        const label = (x, y, value) => marks.text(x, y, value, { anchor: "middle" });
        label(106, 24, "Service tension");
        label(106, 44, force(data.service));
        label(255, 24, "Bolt preload");
        label(255, 44, force(data.preload));
        label(408, 24, "Compression");
        label(408, 44, data.compression === undefined ? "—" : force(data.compression));
        label(255, 241, states[data.state]);
        label(255, 266, "Schematic · arrows show force direction");
    }

    const t = registry.T;
    registry.register(id, {
        title: "Preloaded bolted joint section",
        caption: "The arrows show axial load directions. The saved force labels give the magnitudes. The section is schematic.",
        schema: { service: t.nonneg(), preload: t.nonneg(), compression: t.nonneg(),
            unit: t.pick(["N", "kN", "lbf"]), state: t.pick(["closed", "incipient", "outside", "pending"]) },
        validate: data => [data.service, data.preload].every(Number.isFinite) && Boolean(data.unit) && Boolean(data.state)
            && (data.state === "closed" ? data.compression >= 0 : data.state === "incipient"
                ? data.compression === 0 : data.compression === undefined),
        build: (document, data) => draw(document, data).svg
    });
    root.BoltedJointDiagram = { draw };
})(window);
