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
        },
        {
            id: "beam-studio",
            name: "Beam Design Studio",
            discipline: "Structural Mechanics",
            description: "Place supports and loads on a beam, then inspect support reactions, shear, bending stress and elastic deflection.",
            path: "workflows/beam-studio.html",
            keywords: ["beam", "overhang", "cantilever", "distributed load", "point load", "applied moment", "Euler–Bernoulli", "deflection"],
            relatedCalculators: ["beam-deflection", "beam-bending-stress", "moment"],
            capabilities: [
                "Graphical beam construction and numerical object editing",
                "Signed point forces, uniform loads and applied couples",
                "Reaction, shear, moment, displacement and extreme-fiber assessment",
                "Configuration comparison, point-load position study and report snapshots"
            ],
            limits: "Straight, prismatic, linear-elastic beams in one plane with an end clamp or one pin and one roller. Static transverse bending only."
        },
        {
            id: "fluid-power-studio",
            name: "Fluid Power System Designer",
            discipline: "Fluid Power",
            description: "Size a single-rod actuator and inspect chamber forces, cycle timing, hydraulic pump duty and pneumatic air demand.",
            path: "workflows/fluid-power.html",
            keywords: ["actuator", "cylinder", "hydraulic", "pneumatic", "pump", "machine cycle", "reference air", "buckling"],
            relatedCalculators: ["cylinder-force", "hydraulic-cylinder-speed", "pneumatic-air-consumption", "pump-hydraulic-power", "column-buckling"],
            capabilities: [
                "Sectional cylinder and synchronized motion cycle",
                "Directional force balance and inverse bore sizing",
                "Hydraulic supply and return flow, power and motion energy",
                "Pneumatic swept-volume demand at specified reference conditions",
                "Rod assessment, requirements, design alternatives and sensitivity"
            ],
            limits: "One double-acting cylinder with specified steady stroke conditions. Acceleration, valve dynamics, transient filling, dwell power and equipment performance curves are outside the model."
        },
        {
            id: "building-thermal-studio",
            name: "Building Thermal System Designer",
            discipline: "Thermal / HVAC",
            description: "Model a conditioned building envelope and assess how insulation, openings and outdoor air affect preliminary heating demand.",
            path: "workflows/building-thermal.html",
            keywords: ["building", "heating load", "HVAC", "envelope", "infiltration", "ventilation", "heat recovery", "insulation", "R-value", "U-factor", "wall heat loss"],
            relatedCalculators: ["multilayer-insulation", "wall-heat-loss"],
            capabilities: ["Selectable building surfaces and wall opening placement", "Multilayer construction and parallel framing paths",
                "Signed transmission and sensible outdoor-air loads", "Insulation and infiltration studies, independent alternatives and Project Reports"],
            limits: "One rectangular zone at steady design conditions. Ground coupling, solar and latent loads, annual weather, equipment sizing and code compliance are outside the model."
        },
        {
            id: "bolted-joint-studio",
            name: "Bolted Joint Design Studio",
            discipline: "Mechanical Engineering",
            description: "Assess bolt tension, member compression, separation and estimated tightening torque for a preloaded axial joint.",
            path: "workflows/bolted-joint.html",
            keywords: ["bolt", "fastener", "preload", "joint separation", "clamp load", "nut factor"],
            relatedCalculators: ["bolt-torque", "thread-strength"],
            capabilities: ["Selectable joint section and exact bolt and member inputs",
                "Nominal bolt stress and separation assessment", "Independent configurations, service-load sweeps and Project Reports"],
            limits: "One concentric linear-elastic joint through incipient separation. Thread engagement, prying, fatigue and compliance are outside the model."
        },
        {
            id: "linear-tolerance-stack",
            name: "Linear Tolerance Stack Studio",
            discipline: "Mechanical Engineering",
            description: "Calculate the worst-case axial gap of a rigid assembly from signed dimensions and their tolerance limits.",
            path: "workflows/linear-tolerance-stack.html",
            keywords: ["tolerance stack-up", "axial clearance", "interference", "dimensional chain", "exact contact"],
            relatedCalculators: ["press-fit"],
            capabilities: ["Ordered dimension chain with independent signed tolerances",
                "Nominal, minimum and maximum gap with controlling endpoints",
                "Baseline and alternative comparison, workflow JSON and Project Reports"],
            limits: "A deterministic one-axis rigid assembly with independent dimensions. Statistical, thermal, geometric and correlated effects are outside the model."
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
