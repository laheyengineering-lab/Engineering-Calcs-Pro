(function (root) {
    "use strict";

    const WORKFLOWS = [
        {
            id: "fluid-system",
            name: "Fluid System Designer",
            discipline: "Fluid Mechanics",
            description: "Size the pump duty for a series piping system and see how pipe sizes, fittings, and flow affect losses.",
            path: "workflows/fluid-system.html",
            keywords: ["pump", "piping", "hydraulic head", "Darcy–Weisbach", "reservoir transfer", "closed loop", "recirculation"],
            relatedCalculators: ["pipe-flow", "pipe-pressure-drop", "pump-hydraulic-power"],
            capabilities: [
                "Series piping for closed loops and reservoir transfers",
                "Friction, fitting, and system pressure and head losses",
                "Required pump head and power at a specified flow",
                "Configuration comparison and flow sensitivity"
            ],
            limits: "One steady, incompressible liquid path through full circular pipes. Branches, transients, pump operating points, and cavitation are outside the model."
        },
        {
            id: "shaft-bearing",
            name: "Shaft & Bearing System Designer",
            discipline: "Mechanical Engineering",
            description: "Analyze how transverse loads and transmitted torque affect a shaft and its two radial bearings.",
            path: "workflows/shaft-bearing.html",
            keywords: ["shaft", "bearing", "conveyor", "drive shaft", "torque transmission", "gear load", "static yield"],
            relatedCalculators: ["shaft-torsion", "beam-bending-stress", "beam-deflection", "bearing-life", "factor-of-safety"],
            capabilities: [
                "Transverse loads in two planes and both bearing reactions",
                "Shaft bending, torsion, deflection, and nominal static stress",
                "Basic L10 rating life for each radial bearing",
                "Configuration comparison and diameter sensitivity"
            ],
            limits: "Uniform circular shaft between two ideal radial supports. Axial loads, fatigue, stress concentrations, and rotor dynamics are outside the model."
        }
    ];

    function searchWorkflows(query = "") {
        const search = query.trim().toLowerCase();
        if (!search) return WORKFLOWS.slice();
        const terms = search.match(/[\p{L}\p{N}]+/gu);
        if (!terms) return [];
        return WORKFLOWS.filter((workflow) => {
            const searchable = [workflow.name, workflow.discipline, workflow.description,
                ...workflow.keywords, ...workflow.capabilities].join(" ").toLowerCase();
            return terms.every((term) => searchable.includes(term));
        });
    }

    function getWorkflow(id) {
        return WORKFLOWS.find((workflow) => workflow.id === id);
    }

    function getRelatedWorkflows(calculatorId) {
        return WORKFLOWS.filter((workflow) => workflow.relatedCalculators.includes(calculatorId));
    }

    const api = { WORKFLOWS, searchWorkflows, getWorkflow, getRelatedWorkflows };
    if (root) root.FormulaFoundryWorkflows = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : null);
