// Canonical SI inputs for one double-acting single-rod actuator.
(function (root) {
    "use strict";
    function example(mode = "hydraulic") {
        return {
            version: 1, mode,
            bore: .05, rod: .02, stroke: .15,
            hydraulic: { extensionWorking: 6e6, extensionOpposing: 3e5, retractionWorking: 6e6, retractionOpposing: 3e5,
                loss: 5e5, inlet: 0, atmosphere: 101325, efficiency: .8, motorEfficiency: null, pressureLimit: null, supplyLimit: null, returnLimit: null },
            pneumatic: { extensionWorking: 6e5, extensionOpposing: 5e4, retractionWorking: 6e5, retractionOpposing: 5e4,
                atmosphere: 101325, reference: 101325, temperature: 293.15, referenceTemperature: 293.15, pressureLimit: null, supplyLimit: null },
            extensionLoad: 0, retractionLoad: 0, friction: 0,
            motion: { basis: "time", extensionTime: .5, retractionTime: .4, extensionSpeed: .3, retractionSpeed: .375,
                extensionFlow: .0006, retractionFlow: .0006, extendedDwell: .3, retractedDwell: .3 },
            targets: { extensionTime: null, retractionTime: null, frequency: null },
            duration: null,
            sizing: { constraint: "fixed-rod", ratio: .4, candidates: [.032, .04, .05, .063, .08, .1] },
            structure: { enabled: false, material: "", modulus: null, yieldStrength: null, length: null,
                end: null, load: null, requiredRatio: null }
        };
    }

    const directions = ["extension", "retraction"];
    function material(id) {
        if (id !== "" && !getMaterialList().includes(id)) throw Error("Choose a material from the library or use a custom material.");
        function property(key) {
            if (!id || getMaterialPropertyBasis(id, key) === "unverified") return null;
            return getMaterialProperty(id, key) ?? null;
        }
        return { material: id, modulus: property("youngsModulus"), yieldStrength: property("yieldStrength") };
    }

    // Exact shape for the portable schema. Unknown fields (including saved results)
    // are never engineering inputs. Project metadata belongs to the outer envelope.
    function checkShape(value, template, path) {
        if (!value || typeof value !== "object" || Array.isArray(value)
            || Object.keys(value).length !== Object.keys(template).length) throw Error("Invalid " + path + " fields.");
        for (const key of Object.keys(template)) {
            if (!Object.hasOwn(value, key)) throw Error("Missing " + path + "." + key + ".");
            if (template[key] && typeof template[key] === "object" && !Array.isArray(template[key])) {
                checkShape(value[key], template[key], path + "." + key);
            }
        }
    }

    function validate(m) {
        checkShape(m, example(), "actuator");
        if (m.version !== 1 || !["hydraulic", "pneumatic"].includes(m.mode)) throw Error("Unsupported model version or operating mode.");
        const positive = (v, name) => requireEngineeringNumber(v, name);
        const nonnegative = (v, name) => requireEngineeringNumber(v, name, 0, true);
        function optional(v, name, check = nonnegative) { if (v !== null) check(v, name); }
        positive(m.rod, "Rod diameter");
        computeCylinderVolumes(m.bore, m.rod, m.stroke);
        for (const mode of ["hydraulic", "pneumatic"]) {
            for (const d of directions) {
                nonnegative(m[mode][d + "Working"], d + " working gauge pressure");
                nonnegative(m[mode][d + "Opposing"], d + " opposing gauge pressure");
            }
            optional(m[mode].supplyLimit, mode + " supply capacity");
        }
        const h = m.hydraulic;
        nonnegative(h.loss, "Supply path pressure loss");
        if (!Number.isFinite(h.inlet)) throw Error("Pump inlet gauge pressure must be finite.");
        positive(h.atmosphere, "Pump inlet atmospheric reference pressure");
        positive(h.atmosphere + h.inlet, "Absolute pump inlet pressure");
        // This studio models a pump with a nonnegative rise in both moving stages.
        for (const d of directions) {
            nonnegative(h[d + "Working"] + h.loss - h.inlet, d + " pump pressure rise");
        }
        const efficiency = (v, name) => {
            positive(v, name);
            if (v > 1) throw Error(name + " cannot exceed one.");
        };
        efficiency(h.efficiency, "Pump efficiency");
        optional(h.motorEfficiency, "Motor efficiency", efficiency);
        optional(h.pressureLimit, "Pump pressure rise capacity");
        optional(h.returnLimit, "Return flow capacity");
        const p = m.pneumatic;
        optional(p.pressureLimit, "Available air supply gauge pressure");
        positive(p.atmosphere, "Absolute atmospheric pressure");
        positive(p.reference, "Absolute reference pressure");
        positive(p.temperature, "Operating temperature (K)");
        positive(p.referenceTemperature, "Reference temperature (K)");

        for (const key of ["extensionLoad", "retractionLoad", "friction"]) nonnegative(m[key], key);
        const t = m.motion;
        if (!["time", "speed", "flow"].includes(t.basis) || (m.mode === "pneumatic" && t.basis === "flow")) {
            throw Error("Select travel time or speed for pneumatic motion. Hydraulic motion also supports inlet flow.");
        }
        for (const d of directions) {
            for (const k of ["Time", "Speed", "Flow"]) positive(t[d + k], d + " " + k.toLowerCase());
        }
        nonnegative(t.extendedDwell, "Extended dwell");
        nonnegative(t.retractedDwell, "Retracted dwell");
        for (const [k, v] of Object.entries(m.targets)) optional(v, "Target " + k);
        optional(m.duration, "Operating duration");
        const sizing = m.sizing;
        if (!["fixed-rod", "ratio"].includes(sizing.constraint)) throw Error("Choose fixed rod diameter or fixed rod-to-bore ratio.");
        if (!Number.isFinite(sizing.ratio) || !(sizing.ratio > 0 && sizing.ratio < 1)) throw Error("Rod-to-bore ratio must lie strictly between zero and one.");
        if (!Array.isArray(sizing.candidates) || sizing.candidates.length > 64) throw Error("Enter at most 64 nominal candidate bores.");
        for (const bore of sizing.candidates) positive(bore, "Candidate bore");
        const s = m.structure;
        if (typeof s.enabled !== "boolean" || (s.end !== null && (typeof s.end !== "string" || !Object.hasOwn(COLUMN_END_CONDITION_FACTORS, s.end)))) throw Error("Invalid rod assessment settings.");
        const preset = material(s.material);
        if (s.material && (s.modulus !== preset.modulus || s.yieldStrength !== preset.yieldStrength)) {
            throw Error("Material properties disagree with the library. Select custom material to enter other values.");
        }
        for (const k of ["modulus", "yieldStrength", "length", "requiredRatio"]) optional(s[k], "Rod " + k, positive);
        if (s.load !== null && !Number.isFinite(s.load)) throw Error("Rod axial load must be finite.");
        return m;
    }

    function pressureForce(areaIn, areaOut, working, opposing, load, friction) {
        const theoretical = working * areaIn - opposing * areaOut;
        const usable = theoretical - friction;
        return { working, opposing, theoretical, usable, load, margin: usable - load,
            ratio: load > 0 ? usable / load : null,
            requiredPressure: (load + friction + opposing * areaOut) / areaIn };
    }

    // Intersect affine half-lines in piston area, including upper bounds from
    // adverse pressure differences. A strict geometric boundary has no minimizer.
    function inverseSize(m) {
        const p = m[m.mode];
        const ratio = m.sizing.constraint === "ratio";
        const rodArea = Math.PI * m.rod ** 2 / 4;
        const floor = ratio ? 0 : rodArea;
        let lower = floor;
        let upper = Infinity;
        let impossible = false;
        const annularFraction = (1 - m.sizing.ratio) * (1 + m.sizing.ratio);
        function restrict(slope, offset, demand) {
            if (slope === 0) {
                if (offset < demand) impossible = true;
            } else {
                const bound = (demand - offset) / slope;
                if (slope > 0) lower = Math.max(lower, bound);
                else upper = Math.min(upper, bound);
            }
        }
        restrict(p.extensionWorking - p.extensionOpposing * (ratio ? annularFraction : 1),
            ratio ? 0 : p.extensionOpposing * rodArea, m.extensionLoad + m.friction);
        restrict(p.retractionWorking * (ratio ? annularFraction : 1) - p.retractionOpposing,
            ratio ? 0 : -p.retractionWorking * rodArea, m.retractionLoad + m.friction);

        function meets(bore) {
            const rod = ratio ? bore * m.sizing.ratio : m.rod;
            if (!Number.isFinite(bore) || !(rod > 0 && bore > rod)) return false;
            const { pistonArea: a, annularArea: b } = computeCylinderAreas(bore, rod);
            return directions.every(d => {
                const [inlet, outlet] = d === "extension" ? [a, b] : [b, a];
                const f = pressureForce(inlet, outlet, p[d + "Working"], p[d + "Opposing"], m[d + "Load"], m.friction);
                return Number.isFinite(f.margin) && f.margin >= 0;
            });
        }
        if (impossible || !Number.isFinite(lower) || upper < lower || upper <= floor) {
            return { minimum: null, candidate: null, verified: false, reason: "No physical bore satisfies both directional force inequalities." };
        }
        const candidates = [...m.sizing.candidates].sort((a, b) => a - b);
        const candidate = candidates.find(meets) ?? null;
        if (lower === floor) {
            return { minimum: null, candidate, verified: false, reason: ratio ?
                "Any sufficiently small positive bore is feasible. Zero bore is excluded." :
                "Bores arbitrarily close to the rod diameter are feasible. The annulus must remain positive." };
        }
        const root = 2 * Math.sqrt(lower / Math.PI);
        // A rounded root may lie just below its force boundary. Test upward-rounded
        // diameters using the same strict margins applied to the selected cylinder.
        const minimum = [root, root * (1 + Number.EPSILON), root * (1 + 2 * Number.EPSILON)].find(meets);
        if (minimum === undefined) return { minimum: null, candidate, verified: false, reason: "The limiting bore could not be verified at machine precision." };
        return { minimum, candidate, verified: true, reason: "" };
    }

    function cycleResult(m) {
        const { basis } = m.motion;
        const input = { bore: m.bore, rod: m.rod, stroke: m.stroke };
        for (const d of directions) {
            if (basis === "flow") input[d + "Flow"] = m.motion[d + "Flow"];
            else input[d + "Speed"] = basis === "speed" ? m.motion[d + "Speed"] : m.stroke / m.motion[d + "Time"];
        }
        const travel = computeCylinderCycle(input);
        if (basis === "time") {
            travel.extensionTime = m.motion.extensionTime;
            travel.retractionTime = m.motion.retractionTime;
        }
        // Compensated elapsed time avoids a spurious shortfall at exact cycle targets.
        const stages = [];
        let rounding = 0;
        function stage(id, duration, from, to) {
            const start = stages.length ? stages.at(-1).end : 0;
            const increment = duration === 0 ? 0 : duration - rounding;
            const end = start + increment;
            if (duration > 0) rounding = (end - start) - increment;
            if (duration > 0 && !(end > start)) throw Error("Stage durations differ too greatly to resolve the cycle boundaries.");
            stages.push({ id, start, end, duration, from, to, velocity: from === to ? 0 : (to - from) / duration });
        }
        stage("extension", travel.extensionTime, 0, m.stroke);
        stage("extended-dwell", m.motion.extendedDwell, m.stroke, m.stroke);
        stage("retraction", travel.retractionTime, m.stroke, 0);
        stage("retracted-dwell", m.motion.retractedDwell, 0, 0);
        const time = stages.at(-1).end;
        return { travel, cycle: { stages, time, frequency: 1 / time, perMinute: 60 / time, perHour: 3600 / time,
            duty: (travel.extensionTime + travel.retractionTime) / time } };
    }

    function sample(result, cursor) {
        if (!Number.isFinite(cursor)) throw Error("Cycle cursor must be finite.");
        const { stages, time: total } = result.cycle;
        const time = Math.max(0, Math.min(cursor, total));
        const stage = stages.find(s => time < s.end) || stages.at(-1);
        const position = Math.min(Math.max(stage.from, stage.to), Math.max(Math.min(stage.from, stage.to),
            stage.from + stage.velocity * (time - stage.start)));
        return { stage, time, position, fraction: position / stages[0].to, velocity: stage.velocity };
    }

    function supplyDuty(m, extension, retraction, geometry, cycle) {
        if (m.mode === "pneumatic") {
            const p = m.pneumatic;
            function demand(stage, volume) {
                const absolute = p.atmosphere + stage.working;
                const air = volume * (absolute / p.reference) * (p.referenceTemperature / p.temperature);
                return { absolute, air, flow: air / stage.time };
            }
            const ext = demand(extension, geometry.capVolume);
            const ret = demand(retraction, geometry.rodVolume);
            const airPerCycle = ext.air + ret.air;
            const averageFlow = airPerCycle / cycle.time;
            return { hydraulic: null, pneumatic: { extension: ext, retraction: ret, airPerCycle, averageFlow,
                periodAir: m.duration === null ? null : m.duration * averageFlow } };
        }
        const h = m.hydraulic;
        function pump(stage) {
            const rise = stage.working + h.loss - h.inlet;
            const { hydraulicPower, shaftPower } = computePressureDuty({ pressure: rise, flow: stage.inletFlow, efficiency: h.efficiency });
            return { rise, hydraulicPower, shaftPower, electricalPower: h.motorEfficiency === null ? null : shaftPower / h.motorEfficiency };
        }
        const ext = pump(extension);
        const ret = pump(retraction);
        const energy = ext.shaftPower * extension.time + ret.shaftPower * retraction.time;
        const averagePower = energy / cycle.time;
        return { pneumatic: null, hydraulic: { extension: ext, retraction: ret,
            peakSupply: Math.max(extension.inletFlow, retraction.inletFlow), peakReturn: Math.max(extension.outletFlow, retraction.outletFlow),
            averageFlow: geometry.totalVolume / cycle.time, peakPressure: Math.max(ext.rise, ret.rise),
            peakShaft: Math.max(ext.shaftPower, ret.shaftPower), energy, averagePower,
            periodEnergy: m.duration === null ? null : averagePower * m.duration } };
    }

    function rodAssessment(m, area) {
        const s = m.structure;
        if (!s.enabled) return null;
        const missing = [];
        if (s.modulus === null) missing.push("Young’s modulus");
        if (s.length === null) missing.push("unsupported length");
        if (s.end === null) missing.push("ideal end condition");
        if (s.load === null) missing.push("signed axial design load");
        if (missing.length) return { available: false, reason: "Enter " + missing.join(", ") + "." };
        const { inertiaM4: inertia, effectiveLengthM: effectiveLength, criticalLoadN: criticalLoad } =
            computeColumnBuckling({ sectionType: "solid", boundaryCondition: s.end, lengthM: s.length,
                outerDiameterM: m.rod, youngsModulusPa: s.modulus });
        const radius = Math.sqrt(inertia / area);
        const stress = s.load / area;
        const criticalStress = criticalLoad / area;
        const elastic = s.yieldStrength === null ? null : criticalStress < s.yieldStrength;
        const reason = elastic === false ? "Euler stress reaches or exceeds yield. Elastic column theory is outside its assumed range."
            : elastic === null ? "Material yield is unavailable. The elastic range has not been checked."
                : "Euler stress is below the entered yield strength. Ideal slender-column assumptions still apply.";
        return { available: true, reason, area, inertia, radius, effectiveLength, slenderness: effectiveLength / radius,
            criticalLoad, criticalStress, stress, elastic, eulerRatio: s.load > 0 ? criticalLoad / s.load : null,
            yieldRatio: stress !== 0 && s.yieldStrength !== null ? s.yieldStrength / Math.abs(stress) : null };
    }

    function assess(m, result) {
        const rows = [];
        function row(id, label, quantity, actual, limit, minimum) {
            if (limit === null) return;
            const margin = actual === null ? null : (minimum ? actual - limit : limit - actual);
            rows.push({ id, label, quantity, actual, limit, margin,
                status: margin === null ? "unavailable" : margin >= 0 ? "met" : "not met" });
        }
        for (const d of directions) {
            const label = d === "extension" ? "Extension" : "Retraction";
            row(d + "-force", label + " usable force", "force", result[d].usable, m[d + "Load"], true);
            row(d + "-time", label + " travel time", "time", result[d].time, m.targets[d + "Time"], false);
        }
        row("frequency", "Minimum production rate", "frequency", result.cycle.frequency, m.targets.frequency, true);
        if (result.hydraulic) {
            row("pressure", "Pump differential pressure", "pressure", result.hydraulic.peakPressure, m.hydraulic.pressureLimit, false);
            row("supply", "Peak supply flow", "flow", result.hydraulic.peakSupply, m.hydraulic.supplyLimit, false);
            row("return", "Peak return flow", "flow", result.hydraulic.peakReturn, m.hydraulic.returnLimit, false);
        } else {
            row("air-pressure", "Maximum working gauge pressure", "pressure", Math.max(result.extension.working, result.retraction.working), m.pneumatic.pressureLimit, false);
            row("air", "Cycle-average reference air supply", "flow", result.pneumatic.averageFlow, m.pneumatic.supplyLimit, false);
        }
        if (m.structure.enabled) {
            const rod = result.structure;
            row("rod-ratio", "Euler load ratio (elastic screening)", "ratio",
                rod.available && rod.elastic === true ? rod.eulerRatio : null, m.structure.requiredRatio, true);
        }
        return rows;
    }

    // Reject overflow before values can become misleading labels or JSON nulls.
    function checkFinite(record) {
        for (const value of Object.values(record)) {
            if (typeof value === "number" && !Number.isFinite(value)) throw Error("Engineering result exceeds the supported numerical range.");
            if (value && typeof value === "object") checkFinite(value);
        }
    }

    function solve(m) {
        validate(m);
        const { travel, cycle } = cycleResult(m);
        const { pistonArea, rodArea, annularArea, capVolume, rodVolume } = travel;
        if (![pistonArea, rodArea, annularArea, capVolume, rodVolume].every(x => x > 0)) throw Error("Cylinder dimensions are below the supported numerical range.");
        const geometry = { pistonArea, rodArea, annularArea, capVolume, rodVolume,
            areaRatio: pistonArea / annularArea, totalVolume: capVolume + rodVolume };
        const p = m[m.mode];
        function movingStage(d, inletArea, outletArea) {
            const force = pressureForce(inletArea, outletArea, p[d + "Working"], p[d + "Opposing"], m[d + "Load"], m.friction);
            const speed = travel[d + "Speed"];
            return { ...force, speed, time: travel[d + "Time"], inletFlow: travel[d + "Flow"], outletFlow: speed * outletArea,
                mechanicalPower: force.usable * speed, cylinderPower: force.theoretical * speed };
        }
        const extension = movingStage("extension", pistonArea, annularArea);
        const retraction = movingStage("retraction", annularArea, pistonArea);
        const result = { geometry, extension, retraction, cycle, ...supplyDuty(m, extension, retraction, geometry, cycle),
            structure: rodAssessment(m, rodArea), sizing: inverseSize(m) };
        result.requirements = assess(m, result);
        checkFinite(result);
        return result;
    }

    root.FluidPowerModel = Object.freeze({ example, validate, solve, sample, material, size(m) { return inverseSize(validate(m)); } });
})(globalThis);
