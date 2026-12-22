// Canonical quantities are N, N/mm, mm², MPa, m and N·m.
(function (root) {
    "use strict";

    const inputs = Object.freeze({
        kb: { label: "Effective bolt stiffness", quantity: "stiffness", group: "bolt" },
        km: { label: "Effective member stiffness", quantity: "stiffness", group: "members" },
        area: { label: "Tensile stress area", quantity: "area", group: "bolt" },
        preload: { label: "Installation preload", quantity: "force", group: "bolt", allowZero: true },
        service: { label: "Tensile service load", quantity: "force", group: "members", allowZero: true },
        proofStress: { label: "User proof / allowable stress", quantity: "stress", group: "bolt" },
        nutFactor: { label: "Nut factor", group: "bolt", optional: true },
        diameter: { label: "Nominal bolt diameter", quantity: "length", group: "bolt", optional: true }
    });
    const quantities = Object.freeze({
        share: { label: "Bolt load fraction C" },
        addedBolt: { label: "Additional bolt load", quantity: "force" },
        bolt: { label: "Total bolt force", quantity: "force" },
        compression: { label: "Remaining member compression", quantity: "force" },
        separation: { label: "Separation load", quantity: "force" },
        stress: { label: "Nominal bolt stress", quantity: "stress" },
        proofLoad: { label: "User proof / allowable load", quantity: "force" },
        torque: { label: "Estimated installation torque", quantity: "torque" }
    });
    const states = Object.freeze({
        closed: "Contact maintained",
        incipient: "Incipient separation",
        outside: "Above separation · outside model"
    });
    const assumptions = Object.freeze([
        "One representative preloaded axial joint. The bolt and clamped members are linear elastic springs with concentric tensile loading.",
        "Compression is reported as a positive magnitude. Load and stress assessment ends at incipient separation.",
        "The user supplies effective stiffnesses, tensile stress area and proof or allowable stress. Torque is an empirical nut-factor estimate.",
        "Thread engagement, prying, multibolt distribution, fatigue, nonlinear contact, FEA and compliance certification are outside this model."
    ]);
    const equations = Object.freeze([
        String.raw`C=\frac{k_b}{k_b+k_m},\quad \Delta F_b=CP,\quad F_b=F_i+CP`,
        String.raw`F_m=F_i-(1-C)P,\quad P_{\rm sep}=\frac{F_i}{1-C}`,
        String.raw`\sigma=F_b/A_t,\quad F_{\rm proof}=\sigma_{\rm proof} A_t,\quad T_{\rm est}=KF_i d`
    ]);

    function example() {
        return { kb: 100000, km: 400000, area: 58, preload: 10000, service: 5000,
            proofStress: 600, nutFactor: 0.20, diameter: 0.01 };
    }

    function solve(model) {
        const errors = {};
        for (const [key, field] of Object.entries(inputs)) {
            const value = model?.[key];
            if (field.optional && value === null) continue;
            if (!Number.isFinite(value) || value < 0 || (!field.allowZero && value === 0)) {
                errors[key] = field.label + " must be a finite " + (field.allowZero ? "nonnegative" : "positive") + " number.";
            }
        }
        if (!Object.keys(errors).length && (model.nutFactor === null) !== (model.diameter === null)) {
            const missing = model.nutFactor === null ? "nutFactor" : "diameter";
            errors[missing] = "Enter both nut factor and nominal diameter for torque, or clear both.";
        }

        const fail = () => {
            const error = new Error(Object.values(errors)[0]);
            error.fields = errors;
            throw error;
        };
        if (Object.keys(errors).length) fail();

        const { kb, km, area, preload, service, proofStress, nutFactor, diameter } = model;
        // Scale first to avoid overflowing kb + km. Compute the complementary share
        // directly so subtraction from a rounded C cannot erase small member stiffnesses.
        const scale = Math.max(kb, km);
        const b = kb / scale;
        const m = km / scale;
        const share = b / (b + m);
        const memberShare = m / (b + m);
        const separation = preload / memberShare;
        const proofLoad = proofStress * area;
        if (share === 0) errors.kb = "The stiffness ratio is outside the numerical range.";
        if (!Number.isFinite(separation)) errors.km = "The stiffness and preload produce an unrepresentable separation load.";
        if (!Number.isFinite(proofLoad) || proofLoad === 0) errors.proofStress = "The stress and area produce an unrepresentable proof load.";
        if (Object.keys(errors).length) fail();

        // Permit a few ulps for equivalent unit conversions. A joint with zero
        // preload has its boundary at exactly zero tensile load.
        const tolerance = 4 * Number.EPSILON * separation;
        const state = Math.abs(service - separation) <= tolerance ? "incipient"
            : service < separation ? "closed" : "outside";

        let torque = null;
        if (nutFactor !== null) {
            try {
                torque = preload === 0 ? 0 : computeBoltTorque({ diameterM: diameter, clampLoadN: preload, nutFactor }).torqueNm;
                if (preload > 0 && torque === 0) throw new RangeError();
            } catch {
                errors.nutFactor = "The nut factor, diameter and preload produce an unrepresentable torque estimate.";
            }
        }

        let addedBolt = null, bolt = null, compression = null, stress = null, withinProof = null;
        if (state !== "outside") {
            addedBolt = share * service;
            // Use equilibrium at incipient separation and avoid a negative residual from rounding.
            bolt = state === "incipient" ? separation : preload + addedBolt;
            compression = state === "incipient" ? 0 : Math.max(0, preload - memberShare * service);
            stress = bolt / area;
            if (!Number.isFinite(stress)) errors.area = "The area produces an unrepresentable nominal stress.";
            withinProof = stress <= proofStress;
        }
        if (Object.keys(errors).length) fail();
        return { state, share, addedBolt, bolt, compression, separation, stress, proofLoad, torque, withinProof };
    }

    function sweep(model, start, end, count) {
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start)
            throw new Error("Enter finite service-load bounds with 0 ≤ start < end.");
        if (!Number.isInteger(count) || count < 2 || count > 41)
            throw new Error("Enter 2–41 samples.");
        const { separation } = solve(model);
        const loads = new Set(Array.from({ length: count }, (_, i) =>
            i === count - 1 ? end : start + (end - start) * (i / (count - 1))));
        if (separation >= start && separation <= end) loads.add(separation);
        return [...loads].sort((a, b) => a - b).map(service => ({ service, ...solve({ ...model, service }) }));
    }

    root.BoltedJoint = { inputs, quantities, states, assumptions, equations, example, solve, sweep };
})(typeof window !== "undefined" ? window : globalThis);
