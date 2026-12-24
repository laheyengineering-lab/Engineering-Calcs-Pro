(function (root) {
    "use strict";

    function drawFluidPreview(document) {
        const diagram = root.FormulaFoundryDiagram.scene(document, {
            size: [420, 147],
            title: "Series pipe loop",
            label: "Illustrative closed-loop piping schematic",
            description: "A pump circulates liquid through two pipe segments in series. Dashed arrows show the direction of flow.",
            className: "workflow-card-preview"
        });
        diagram.polyline([[42, 57], [378, 57], [378, 119], [42, 119], [42, 57]]);
        diagram.circle(100, 57, 19, "ff-accent-body");
        diagram.polygon([[93, 48], [93, 66], [109, 57]], "ff-pivot");
        diagram.text(100, 98, "Pump", { anchor: "middle" });

        diagram.rect(159, 50, 78, 14);
        diagram.text(198, 41, "Segment 1", { anchor: "middle" });
        diagram.rect(270, 50, 78, 14);
        diagram.text(309, 41, "Segment 2", { anchor: "middle" });
        diagram.line(326, 46, 326, 68, "ff-outline-thin");
        diagram.line(332, 46, 332, 68, "ff-outline-thin");
        diagram.arrow(251, 86, 313, 86, { kind: "flow", label: "Flow", labelX: 282, labelY: 108 });
        return diagram.svg;
    }

    function drawShaftPreview(document) {
        const diagram = root.FormulaFoundryDiagram.scene(document, {
            size: [420, 147],
            title: "Shaft on two bearings",
            label: "Illustrative shaft and bearing schematic",
            description: "Two radial bearings support a uniform shaft. A transverse force acts between them.",
            className: "workflow-card-preview"
        });
        diagram.rect(73, 72, 274, 20);
        for (const [x, label] of [[73, "Bearing A"], [347, "Bearing B"]]) {
            diagram.rect(x - 14, 64, 28, 36, "ff-body-muted");
            diagram.groundHatch(x - 21, x + 21, 101);
            diagram.text(x, 129, label, { anchor: "middle" });
        }
        diagram.centerline(45, 82, 375, 82);
        diagram.arrow(210, 36, 210, 72, { kind: "force", label: "Transverse force", labelY: 26 });
        diagram.text(210, 116, "Uniform shaft", { anchor: "middle" });
        return diagram.svg;
    }

    function drawBeamPreview(document) {
        const g = root.FormulaFoundryDiagram.scene(document, {
            size: [420, 147], label: "Beam with point and distributed loading", title: "Beam elevation",
            description: "A pin and a roller support a beam under a downward point force and a partial uniform load.",
            className: "workflow-card-preview"
        });
        g.rect(42, 80, 336, 9);
        g.pinSupport(52, 89, 10);
        g.rollerSupport(368, 89, 10);
        g.arrow(157, 44, 157, 79, { kind: "force", label: "Point load", labelY: 31 });
        g.line(248, 45, 368, 45, "ff-outline-thin");
        for (let x = 248; x <= 368; x += 24) g.arrow(x, 45, x, 77, { kind: "force" });
        g.text(306, 31, "Uniform load", { anchor: "middle" });
        g.dimension(52, 100, 368, 100, "Support span", { offset: 22, extensions: false });
        return g.svg;
    }

    function drawActuatorPreview(document) {
        const g = root.FormulaFoundryDiagram.scene(document, {
            size: [420, 147], label: "Double-acting single-rod cylinder", title: "Actuator section",
            description: "The cap port supplies the full piston face during extension. Fluid leaves the rod-side port.",
            className: "workflow-card-preview"
        });
        g.rect(60, 54, 232, 48, "ff-body-muted");
        g.rect(66, 60, 118, 36, "ff-accent-body");
        g.rect(184, 60, 12, 36);
        g.rect(196, 72, 138, 12);
        g.line(79, 101, 79, 118, "ff-outline");
        g.line(271, 101, 271, 118, "ff-outline");
        g.text(80, 138, "Cap port", { anchor: "middle" });
        g.text(271, 138, "Rod port", { anchor: "middle" });
        g.arrow(255, 39, 329, 39, { kind: "force", label: "Extension", labelY: 24 });
        return g.svg;
    }

    function drawBuildingPreview(document) {
        const g = root.FormulaFoundryDiagram.scene(document, {size:[420,147], label:"Workshop envelope with two glazed openings",
            title:"Single conditioned zone", className:"workflow-card-preview"});
        g.polygon([[74,61],[235,84],[235,128],[74,105]],"ff-body");
        g.polygon([[235,84],[319,48],[319,92],[235,128]],"ff-body-muted");
        g.polygon([[74,61],[158,25],[319,48],[235,84]],"ff-section");
        for (const x of [100,156]) {
            const y=71+(x-100)/7;
            g.polygon([[x,y],[x+34,y+5],[x+34,y+26],[x,y+21]],"ff-accent-body");
        }
        g.arrow(267,87,318,109,{kind:"flow"});
        g.text(319,135,"Heat flow",{anchor:"middle"});
        return g.svg;
    }

    function drawJointPreview(document) {
        const g = root.FormulaFoundryDiagram.scene(document, {
            size: [420, 147], label: "Axial section of two clamped members and a through bolt",
            title: "Preloaded bolted joint", className: "workflow-card-preview"
        });
        for (const top of [43, 68]) {
            g.hatchRect(122, top, 76, 25);
            g.hatchRect(222, top, 76, 25);
        }
        g.rect(200, 43, 20, 50, "ff-accent-body");
        g.rect(182, 30, 56, 13, "ff-accent-body");
        g.rect(182, 93, 56, 13, "ff-accent-body");
        g.arrow(138, 40, 138, 15, { kind: "force" });
        g.arrow(138, 96, 138, 121, { kind: "force" });
        g.text(220, 132, "Concentric tensile loading", { anchor: "middle" });
        return g.svg;
    }

    function drawStackPreview(document) {
        const g = root.FormulaFoundryDiagram.scene(document, {
            size: [420, 147], label: "Two adding dimensions and one subtracting dimension",
            title: "Signed axial dimension chain", className: "workflow-card-preview"
        });
        g.centerline(85, 20, 85, 133);
        g.construction(239, 35, 239, 74);
        g.construction(337, 74, 337, 113);
        g.arrow(85, 35, 239, 35, { kind: "motion", label: "+", labelX: 155, labelY: 26 });
        g.arrow(239, 74, 337, 74, { kind: "motion", label: "+", labelX: 285, labelY: 65 });
        g.arrow(337, 113, 133, 113, { kind: "motion", label: "−", labelX: 232, labelY: 104 });
        g.dimension(85, 113, 133, 113, "Gap", { offset: 15 });
        return g.svg;
    }

    const previews = {
        "linear-tolerance-stack": drawStackPreview,
        "bolted-joint-studio": drawJointPreview,
        "building-thermal-studio": drawBuildingPreview,
        "fluid-power-studio": drawActuatorPreview,
        "beam-studio": drawBeamPreview,
        "fluid-system": drawFluidPreview,
        "shaft-bearing": drawShaftPreview
    };

    function render(container, workflows, { rootPath = "", expanded = false } = {}) {
        const document = container.ownerDocument;
        const cards = workflows.map((workflow) => {
            const card = document.createElement("article");
            card.className = expanded ? "workflow-card" : "workflow-card workflow-card--compact";
            card.dataset.workflowId = workflow.id;

            const discipline = document.createElement("p");
            discipline.className = "workflow-discipline";
            discipline.textContent = workflow.discipline;
            const heading = document.createElement(expanded ? "h2" : "h3");
            const workspaceLink = document.createElement("a");
            workspaceLink.href = rootPath + workflow.path;
            if (expanded) {
                heading.textContent = workflow.name;
                workspaceLink.textContent = "Open workspace";
                workspaceLink.setAttribute("aria-label", "Open workspace for " + workflow.name);
                workspaceLink.className = "workflow-open-link";
            } else {
                workspaceLink.textContent = workflow.name;
                heading.append(workspaceLink);
            }
            const description = document.createElement("p");
            description.className = "workflow-description";
            description.textContent = workflow.description;
            const summary = document.createElement("div");
            summary.className = "workflow-card-summary";
            summary.append(discipline, heading, description);
            card.append(summary);

            const preview = previews[workflow.id];
            if (preview) card.append(preview(document));
            if (expanded) {
                card.append(workspaceLink);
                appendDetails(document, card, workflow, rootPath);
            }
            return card;
        });
        container.classList.add("workflow-card-grid");
        container.replaceChildren(...cards);
    }

    function appendDetails(document, card, workflow, rootPath) {
        const capabilitiesHeading = document.createElement("h3");
        capabilitiesHeading.textContent = "Supported analysis";
        const capabilities = document.createElement("ul");
        for (const capability of workflow.capabilities) {
            const item = document.createElement("li");
            item.textContent = capability;
            capabilities.append(item);
        }
        const scopeHeading = document.createElement("h3");
        scopeHeading.textContent = "Model limits";
        const scope = document.createElement("p");
        scope.textContent = workflow.limits;
        const relatedHeading = document.createElement("h3");
        relatedHeading.textContent = "Related calculators";
        const related = document.createElement("ul");
        related.className = "workflow-related-calculators";
        for (const calculatorId of workflow.relatedCalculators) {
            const calculator = calculators.find(({ id }) => id === calculatorId);
            const item = document.createElement("li");
            const link = document.createElement("a");
            link.href = rootPath + calculator.path;
            link.textContent = calculator.name;
            item.append(link);
            related.append(item);
        }
        card.append(capabilitiesHeading, capabilities, scopeHeading, scope, relatedHeading, related);
    }

    root.FormulaFoundryWorkflowCards = { render };
    const hub = root.document.getElementById("workflowCards");
    if (hub) render(hub, root.FormulaFoundryWorkflows.WORKFLOWS, { rootPath: "../", expanded: true });
})(window);
