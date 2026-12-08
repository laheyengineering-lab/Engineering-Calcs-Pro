// A single projection supplies live engineering tables and the bounded schema-v1 report.
(function (root) {
    "use strict";
    const P = root.FluidPowerProject;
    const stageNames = { extension: "Extension", "extended-dwell": "Extended dwell", retraction: "Retraction", "retracted-dwell": "Retracted dwell" };
    const table = (id, caption, columns, rows) => ({ id, caption, columns, rows });
    const pair = (id, caption, rows) => table(id, caption, ["Quantity", "Value"], rows);
    function tables(c) {
        if (!c.result) return [];
        const m = c.model, r = c.result, g = r.geometry;
        const q = (value, key) => P.quantity(value, key, c.units);
        const sides = (label, key, field, source = r) =>
            [label, q(source.extension[field], key), q(source.retraction[field], key)];
        const directions = ["Quantity", "Extension · cap inlet", "Retraction · rod inlet"];
        const geometry = pair("geometry", "Cylinder geometry", [
            ["Selected bore", q(m.bore, "dimension")], ["Rod diameter", q(m.rod, "dimension")], ["Stroke", q(m.stroke, "dimension")],
            ["Piston area", q(g.pistonArea, "area")], ["Rod area", q(g.rodArea, "area")], ["Annular area", q(g.annularArea, "area")],
            ["Piston / annular area", q(g.areaRatio)], ["Cap swept volume", q(g.capVolume, "volume")],
            ["Annular swept volume", q(g.rodVolume, "volume")], ["Total swept volume", q(g.totalVolume, "volume")]
        ]);
        const sizing = pair("sizing", "Bore required by directional forces", [
            ["Geometric constraint", m.sizing.constraint === "fixed-rod" ? "Fixed rod diameter · " + q(m.rod, "dimension") : "Fixed rod / bore ratio · " + q(m.sizing.ratio)],
            ["Minimum theoretical bore", q(r.sizing.minimum, "dimension")],
            ["Smallest qualifying candidate", q(r.sizing.candidate, "dimension")],
            ["Candidate bores", m.sizing.candidates.map(n => q(n, "dimension")).join(", ") || "None specified"],
            ["Selected design bore", q(m.bore, "dimension")],
            ["Forward check", r.sizing.reason || (r.sizing.verified ? "Directional force requirements verified at the calculated bore." : "Unavailable")]
        ]);
        const forces = table("forces", "Directional force balance", directions, [
            sides("Working gauge pressure", "pressure", "working"), sides("Opposing gauge pressure", "pressure", "opposing"),
            sides("Theoretical pressure force", "force", "theoretical"), ["Resisting friction", q(m.friction, "force"), q(m.friction, "force")],
            sides("Estimated usable force", "force", "usable"), sides("Required resisting load", "force", "load"),
            sides("Usable force margin", "force", "margin"), sides("Usable force / demand", "ratio", "ratio"),
            sides("Required working gauge pressure", "pressure", "requiredPressure")
        ]);
        const cycle = table("cycle", "Machine cycle · constant-speed travel", ["Stage", "Start", "Duration", "End position", "Velocity"],
            r.cycle.stages.map(s => [stageNames[s.id], q(s.start, "time"), q(s.duration, "time"), q(s.to, "dimension"), q(s.velocity, "speed")]));
        const production = pair("production", "Uninterrupted cycle", [
            ["Total duration", q(r.cycle.time, "time")], ["Cycles per minute", q(r.cycle.frequency, "frequency")],
            ["Cycles per hour", q(r.cycle.perHour)], ["Motion duty", q(r.cycle.duty, "percent")]
        ]);
        const requirements = table("requirements", "Design requirements", ["Requirement", "Calculated", "Required / available", "Margin", "Status"],
            r.requirements.map(req => {
                const key = r.pneumatic && req.quantity === "flow" ? "referenceFlow" : req.quantity;
                return [req.label, q(req.actual, key), q(req.limit, key), q(req.margin, key), req.status];
            }));
        const output = [geometry, forces, cycle, production];
        if (r.hydraulic) {
            const h = r.hydraulic;
            const rows = [sides("Inlet flow", "flow", "inletFlow"), sides("Displaced return flow", "flow", "outletFlow"),
                sides("Pump differential pressure", "pressure", "rise", h), sides("Net cylinder pressure power", "power", "cylinderPower"),
                sides("Usable actuator mechanical power", "power", "mechanicalPower"), sides("Pump hydraulic power", "power", "hydraulicPower", h),
                sides("Pump shaft power", "power", "shaftPower", h)];
            if (m.hydraulic.motorEfficiency !== null) rows.push(sides("Motor electrical input", "power", "electricalPower", h));
            output.push(table("hydraulic", "Hydraulic moving-stage duty", directions, rows));
            const summary = [["Peak supply flow", q(h.peakSupply, "flow")], ["Peak return flow", q(h.peakReturn, "flow")],
                ["Ideal cycle-average supply flow", q(h.averageFlow, "flow")], ["Maximum pressure rise", q(h.peakPressure, "pressure")],
                ["Maximum moving-stage shaft power", q(h.peakShaft, "power")], ["Motion-only shaft energy per cycle", q(h.energy, "energy")],
                ["Motion-related shaft power averaged over full cycle", q(h.averagePower, "power")]];
            if (m.duration !== null) summary.push(["Motion shaft energy in " + q(m.duration, "duration"), q(h.periodEnergy, "energy")]);
            output.push(pair("supply-summary", "Hydraulic supply · dwell power unspecified", summary));
        } else {
            const air = r.pneumatic, p = m.pneumatic;
            const basis = q(p.reference, "absolutePressure") + " absolute, " + q(p.referenceTemperature, "temperature");
            output.push(table("pneumatic", "Moving-stage air consumption · referenced to " + basis, directions, [
                sides("Working absolute pressure", "absolutePressure", "absolute", air), sides("Swept volume at chamber conditions", "volume", "air", {
                    extension: { air: g.capVolume }, retraction: { air: g.rodVolume } }),
                sides("Stroke-average chamber volume rate", "flow", "inletFlow"),
                sides("Reference volume per stroke", "referenceVolume", "air", air), sides("Stage-average reference flow", "referenceFlow", "flow", air)
            ]));
            const summary = [["Atmospheric absolute pressure", q(p.atmosphere, "absolutePressure")], ["Operating temperature", q(p.temperature, "temperature")],
                ["Reference basis", basis], ["Reference air per cycle", q(air.airPerCycle, "referenceVolume")],
                ["Cycle-average reference demand", q(air.averageFlow, "referenceFlow")]];
            if (m.duration !== null) summary.push(["Reference air in " + q(m.duration, "duration"), q(air.periodAir, "referenceVolume")]);
            output.push(pair("supply-summary", "Reference-air demand", summary));
        }
        output.push(sizing, requirements);
        if (m.structure.enabled) {
            const s = r.structure, input = m.structure;
            const rows = [["Material", input.material ? getMaterial(input.material).displayName : "Manual properties"],
                ["Young’s modulus", q(input.modulus, "modulus")], ["Yield strength", q(input.yieldStrength, "stress")],
                ["Unsupported length", q(input.length, "dimension")], ["Ideal end condition", input.end || "Unspecified"],
                ["Design load (+ compression)", q(input.load, "force")]];
            if (s?.available) {
                rows.push(["Area", q(s.area, "area")], ["Second moment", q(s.inertia, "inertia")], ["Radius of gyration", q(s.radius, "dimension")],
                    ["Effective length", q(s.effectiveLength, "dimension")], ["Slenderness", q(s.slenderness)], ["Direct axial stress", q(s.stress, "stress")],
                    ["Euler critical load", q(s.criticalLoad, "force")], ["Euler critical stress", q(s.criticalStress, "stress")],
                    ["Nominal yield ratio", q(s.yieldRatio)], ["Euler load ratio (compression only)", q(s.eulerRatio)],
                    ["Elastic applicability", s.elastic === false ? "Euler critical stress reaches or exceeds material yield." :
                        s.elastic === true ? "Euler critical stress is below the entered yield strength." : "Yield comparison unavailable."]);
            } else rows.push(["Assessment", s?.reason || "Additional rod data required."]);
            output.push(pair("structure", "Preliminary rod assessment", rows));
        }
        return output;
    }

    function comparison(p, system = "si") {
        const configs = p.configurations;
        const rows = [
            ["Mode", c => c.model.mode], ["Calculation", c => c.status],
            ["Selected bore", c => c.model.bore, "dimension"], ["Rod diameter", c => c.model.rod, "dimension"], ["Stroke", c => c.model.stroke, "dimension"],
            ["Extension working gauge pressure", c => c.model[c.model.mode].extensionWorking, "pressure"],
            ["Retraction working gauge pressure", c => c.model[c.model.mode].retractionWorking, "pressure"],
            ["Swept volume / cycle", c => c.result?.geometry.totalVolume, "volume"],
            ["Usable extension force", c => c.result?.extension.usable, "force"], ["Extension force margin", c => c.result?.extension.margin, "force"],
            ["Usable retraction force", c => c.result?.retraction.usable, "force"], ["Retraction force margin", c => c.result?.retraction.margin, "force"],
            ["Total cycle time", c => c.result?.cycle.time, "time"], ["Uninterrupted rate", c => c.result?.cycle.frequency, "frequency"]
        ];
        if (configs.some(c => c.model.mode === "hydraulic")) rows.push(
            ["Hydraulic peak inlet flow", c => c.result?.hydraulic?.peakSupply, "flow"], ["Hydraulic peak return flow", c => c.result?.hydraulic?.peakReturn, "flow"],
            ["Moving-stage shaft power, maximum", c => c.result?.hydraulic?.peakShaft, "power"],
            ["Motion shaft energy / cycle", c => c.result?.hydraulic?.energy, "energy"]);
        if (configs.some(c => c.model.mode === "pneumatic")) rows.push(
            ["Air reference basis", c => c.model.mode === "pneumatic" ? P.quantity(c.model.pneumatic.reference, "absolutePressure", system)
                + " abs · " + P.quantity(c.model.pneumatic.referenceTemperature, "temperature", system) : "—"],
            ["Reference air / cycle", c => c.result?.pneumatic?.airPerCycle, "referenceVolume"], ["Average reference flow", c => c.result?.pneumatic?.averageFlow, "referenceFlow"]);
        if (configs.some(c => c.model.structure.enabled)) rows.push(["Rod Euler load ratio", c => c.result?.structure?.eulerRatio, "ratio"],
            ["Nominal rod yield ratio", c => c.result?.structure?.yieldRatio, "ratio"]);
        return table("comparison", "Independent design configurations",
            ["Quantity", ...configs.map(c => c.name + (c.id === p.baselineId ? " (baseline)" : ""))],
            rows.map(([label, read, key]) => [label, ...configs.map(c => {
                const value = read(c);
                return key ? (Number.isFinite(value) ? P.quantity(value, key, system) : "—") : value;
            })]));
    }

    function snapshot(project) {
        const c = project.configurations.find(item => item.id === project.activeId);
        if (!c?.result || c.status !== "solved") return null;
        const m = c.model, r = c.result, u = c.units, hydraulic = m.mode === "hydraulic";
        const all = tables(c);
        const find = id => all.find(t => t.id === id);
        const item = (label, value, key) => key
            ? { label, value: P.fromSI(value, key, u), unit: P.unit(key, u) }
            : { label, value };
        const inputs = [
            item("Project identifier", project.id), item("Configuration", c.name), item("Configuration identifier", c.id),
            item("Operating mode", hydraulic ? "Hydraulic" : "Pneumatic"), item("Motion specified by", m.motion.basis),
            item("Bore", m.bore, "dimension"), item("Rod", m.rod, "dimension"), item("Stroke", m.stroke, "dimension")
        ];
        for (const direction of ["extension", "retraction"]) {
            const key = { time: "Time", speed: "Speed", flow: "Flow" }[m.motion.basis];
            inputs.push(item("Specified " + direction + " " + m.motion.basis, m.motion[direction + key], m.motion.basis));
        }
        if (hydraulic) {
            inputs.push(item("Supply line pressure loss", m.hydraulic.loss, "pressure"),
                item("Pump inlet gauge pressure", m.hydraulic.inlet, "pressure"),
                item("Pump inlet atmospheric reference", m.hydraulic.atmosphere, "absolutePressure"),
                item("Pump efficiency", m.hydraulic.efficiency, "percent"));
            if (m.hydraulic.motorEfficiency !== null) inputs.push(item("Motor efficiency", m.hydraulic.motorEfficiency, "percent"));
        }
        if (m.sizing.candidates.length) inputs.push(item("Candidate bores",
            m.sizing.candidates.map(d => P.quantity(d, "dimension", u)).join(", ")));
        if (m.duration !== null) inputs.push(item("Operating duration", m.duration, "duration"));
        const outputs = [item("Usable extension force", r.extension.usable, "force"), item("Usable retraction force", r.retraction.usable, "force"),
            item("Complete cycle", r.cycle.time, "time"), item("Uninterrupted production rate", r.cycle.frequency, "frequency")];
        if (hydraulic) outputs.push(item("Peak supply flow", r.hydraulic.peakSupply, "flow"),
            item("Peak return flow", r.hydraulic.peakReturn, "flow"), item("Motion-only shaft energy per cycle", r.hydraulic.energy, "energy"));
        else outputs.push(item("Cycle-average air at specified reference conditions", r.pneumatic.averageFlow, "referenceFlow"));
        // The public report schema admits five tables and one line chart. Combine
        // the compatible directional columns, and retain the other quantities by subject.
        const stageDuty = find(m.mode);
        const technical = all.filter(t => t.columns.length === 2);
        const sections = [
            table("stage-duty", stageDuty.caption + " and force balance", stageDuty.columns, [...find("forces").rows, ...stageDuty.rows]),
            find("cycle"), find("requirements"),
            table("details", "Engineering details", ["Subject", "Quantity", "Value"],
                technical.flatMap(t => t.rows.filter(([label]) => label !== "Candidate bores").map(([label, value]) => [t.caption, label, value])))
        ];
        if (project.configurations.length > 1) sections.push(comparison(project, u));
        const equations = [
            String.raw`A_p=\pi D^2/4,\quad A_r=\pi d^2/4,\quad A_a=A_p-A_r,\quad V_c=A_p L,\; V_a=A_a L`,
            String.raw`F_e=p_{c,e}A_p-p_{r,e}A_a,\qquad F_r=p_{r,r}A_a-p_{c,r}A_p`,
            String.raw`F_u=F-F_f,\quad M=F_u-F_{req},\quad p_{work,req}=(F_{req}+F_f+p_{opp}A_{out})/A_{in}`,
            String.raw`t_i=L/v_i,\quad T=t_e+t_{do}+t_r+t_{di},\qquad n=60/T`
        ];
        equations.push(...(hydraulic ? [
            String.raw`Q_{in}=v A_{in},\quad Q_{out}=v A_{out},\quad \Delta p_{pump}=p_{work}+p_{line}-p_{inlet}`,
            String.raw`P_h=Q_{in}\Delta p_{pump},\quad P_s=P_h/\eta_p,\quad E_{motion}=P_{s,e}t_e+P_{s,r}t_r,\quad \bar P_{motion}=E_{motion}/T`
        ] : [
            String.raw`p_{abs,i}=p_{atm}+p_{work,i},\quad V_{ref,i}=V_i\frac{p_{abs,i}}{p_{ref}}\frac{T_{ref}}{T_{work}}`,
            String.raw`\bar Q_{ref,i}=V_{ref,i}/t_i,\qquad \bar Q_{ref,cycle}=(V_{ref,e}+V_{ref,r})/T`
        ]));
        const assumptions = [
            "One double-acting, single-rod actuator. Each pressure is a specified moving-stage condition. Positive usable force acts in the commanded direction. Friction resists either stroke.",
            "Constant-speed travel with instantaneous stage changes. Production assumes uninterrupted repeated cycles. Switching, acceleration, impacts and real throughput are outside the calculation.",
            "Candidate bores are editable trial dimensions. Component ratings and availability require separate verification.",
            hydraulic ? "Incompressible fluid. The pump supplies the specified inlet flow at the required differential pressure during motion. Shaft work excludes standby, relief, unloading and holding leakage during dwell."
                : "Ideal gas, swept volume only. Air demand uses the stated atmospheric and reference absolute pressures and temperatures. Dead volumes, tubing, leakage, initial filling, residual gas, choked flow and thermal transients are excluded. Stroke-average demand does not establish peak valve flow or achievable speed."
        ];
        if (m.structure.enabled) {
            equations.push(String.raw`I=\pi d^4/64,\quad L_e=KL_u,\quad r_g=\sqrt{I/A_r},\quad P_{cr}=\pi^2 EI/L_e^2,\quad \sigma=N/A_r`);
            assumptions.push("Ideal straight, slender elastic column under concentric compression with specified end conditions. Imperfections, guides, side loads, threads, fatigue, hardware and manufacturer limits require separate checks.");
            if (m.structure.material) assumptions.push("Material basis · " + getMaterialMetadata(m.structure.material).condition);
        }
        if (project.description) assumptions.push("Application · " + project.description);
        if (project.notes) assumptions.push("Engineering notes · " + project.notes);
        const points = [{ x: 0, y: 0 }, ...r.cycle.stages.filter(s => s.duration > 0).map(s =>
            ({ x: s.end, y: P.fromSI(s.to, "dimension", u) }))];
        return {
            calculatorId: "fluid-power-studio", calculatorName: "Fluid Power System Designer", path: "workflows/fluid-power.html",
            title: (project.title || "Actuator project") + " — " + c.name, inputs, outputs,
            tables: sections.map(({caption, columns, rows}) => ({caption, columns, rows})),
            diagram: { type: "calc-diagram", id: "fluid-power-studio", model: root.FluidPowerDiagram.describe(m, r, {units: u, time: r.extension.time / 2}) },
            chart: { type: "line", title: "Commanded piston position", xLabel: "Cycle time (s)",
                yLabel: "Position (" + P.unit("dimension", u) + ")", points }, equations, assumptions,
            method: "Balance the two gauge-pressure forces on their effective areas, subtract resisting friction, and compare with the directional load. Calculate the four-stage timeline from one motion basis. Sum the moving-stage supply demands over the complete cycle."
        };
    }
    root.FluidPowerReport = { tables, comparison, snapshot };
})(window);
