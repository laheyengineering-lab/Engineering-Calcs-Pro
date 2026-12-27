// Preliminary comparisons. Models receive unrounded calculator results.
// A positive margin always favors the requirement; equality uses floating-point roundoff only.
(function (root) {
    "use strict";

    function compare({ title, actual, requirement, unit = "", kind = "maximum", limits, inputs = {}, issue }) {
        const check = { title, actual: Number.isFinite(actual) ? actual : null,
            requirement: Number.isFinite(requirement) && requirement >= 0 ? requirement : null,
            unit, kind, limits, inputs, margin: null };
        if (issue) return { ...check, ...issue };
        if (requirement == null) return { ...check, status: "missing", reason: "Enter the governing requirement." };
        if (check.actual === null || check.requirement === null) {
            return { ...check, status: "invalid", reason: "Use finite values and a nonnegative requirement." };
        }
        const difference = actual - requirement;
        const tolerance = 16 * Number.EPSILON * Math.max(Math.abs(actual), Math.abs(requirement));
        const relation = Math.abs(difference) <= tolerance ? 0 : Math.sign(difference);
        const margin = relation === 0 ? 0 : (kind === "maximum" ? -difference : difference);
        if (!Number.isFinite(margin)) return { ...check, status: "invalid", reason: "The margin is outside the supported numeric range." };
        const status = relation === 0 ? "equal" : (relation > 0 ? "above" : "below");
        const reason = relation === 0 ? "Actual equals the requirement within numerical roundoff."
            : `Actual is ${status} the ${kind}. ${margin > 0 ? "Meets" : "Does not meet"} the entered requirement.`;
        return { ...check, status, reason, margin };
    }

    function issue(status, reason) {
        return { status, reason };
    }

    function applicable(scope) {
        if (scope === "yes") return undefined;
        return scope === "no" ? issue("unsupported", "The stated model assumptions do not apply.")
            : issue("missing", "Confirm that the stated model assumptions apply.");
    }

    function requiredNumbers(values) {
        if (values.some((value) => value === null)) return issue("missing", "Enter all governing values for this check.");
        if (values.some((value) => !Number.isFinite(value))) return issue("invalid", "Use finite numbers for this check.");
    }

    function beam({ span, actual, choice, custom, scope, unit }) {
        const limits = "Static small-deflection Euler–Bernoulli bending with constant EI and ideal supports. Use the applicable service load and governing deflection limit; L/360 is a selectable input.";
        const denominator = choice === "custom-span" ? custom : Number(choice);
        const absolute = choice === "custom-length";
        const requirement = !choice || custom === null && (absolute || choice === "custom-span") ? null
            : (absolute ? custom : span / denominator);
        const inputs = { "Serviceability criterion": !choice ? "Not selected" : absolute ? "Absolute deflection limit"
            : (requirement === null ? "Custom span ratio" : `L/${denominator}`) };
        const invalid = requirement !== null && (!(requirement > 0) || !Number.isFinite(requirement));
        return compare({ title: "Service deflection", actual: Math.abs(actual), requirement, unit, limits, inputs,
            issue: invalid ? issue("invalid", "Enter a positive deflection limit or span ratio.") : applicable(scope) });
    }

    function column({ criticalN, inertiaM4, diameterM, boreM, effectiveLengthM, compressionN, proportionalPa, yieldPa,
        scope, forceUnit, stressUnit, lengthUnit, asForce, asStress, asLength }) {
        const area = Math.PI / 4 * (diameterM - boreM) * (diameterM + boreM);
        const slenderness = effectiveLengthM / Math.sqrt(inertiaM4 / area);
        const eulerStress = criticalN / area;
        const elasticLimit = proportionalPa === null || yieldPa === null ? null : Math.min(proportionalPa, yieldPa);
        const limits = "Ideal straight prismatic circular column, concentric static compression, ideal end restraints, global elastic flexural buckling only. Local buckling, imperfections and code resistance factors are outside this model.";
        const inputs = { "Effective length KL": [asLength(effectiveLengthM), lengthUnit], "Slenderness KL/r": slenderness,
            "Compressive proportional limit": [proportionalPa === null ? null : asStress(proportionalPa), stressUnit],
            "Compressive yield strength": [yieldPa === null ? null : asStress(yieldPa), stressUnit] };
        let problem = requiredNumbers([proportionalPa, yieldPa]);
        if (!problem && (!(elasticLimit > 0) || proportionalPa > yieldPa)) {
            problem = issue("invalid", "Enter positive compressive limits with the proportional limit at or below yield.");
        }
        const validity = compare({ title: "Euler elastic regime", actual: asStress(eulerStress),
            requirement: elasticLimit === null ? null : asStress(elasticLimit), unit: stressUnit, limits, inputs,
            issue: problem || applicable(scope) });
        if (validity.status === "above") {
            validity.status = "unsupported";
            validity.reason = "The Euler stress exceeds the elastic limit. An inelastic column model is required.";
        }
        const supported = ["below", "equal"].includes(validity.status);
        const load = compare({ title: "Applied compression versus Euler load", actual: compressionN === null ? null : asForce(compressionN),
            requirement: supported ? asForce(criticalN) : null, unit: forceUnit, limits, inputs,
            issue: !supported ? issue(validity.status, validity.reason)
                : compressionN === null ? issue("missing", "Enter the applied axial compression.")
                    : compressionN < 0 ? issue("invalid", "Enter nonnegative axial compression.") : undefined });
        return [validity, load];
    }

    // Johnson (1985), equation 3.45 and chapter 4, p. 95: on the axis of circular contact,
    // Tresca equivalent stress is the difference between axial and radial principal stresses.
    // For nu=0.30 the axial maximum is bracketed by z/a=0.4 and 0.6.
    function hertzTrescaCoefficient() {
        function slope(x) {
            return 1.3 * (Math.atan(1 / x) - x / (1 + x * x)) - 3 * x / (1 + x * x) ** 2;
        }
        let low = 0.4;
        let high = 0.6;
        for (let iteration = 0; iteration < 48; iteration++) {
            const mid = (low + high) / 2;
            if (slope(mid) > 0) low = mid;
            else high = mid;
        }
        const x = (low + high) / 2;
        return { factor: 1.5 / (1 + x * x) - 1.3 * (1 - x * Math.atan(1 / x)), depthRatio: x };
    }

    const tresca = hertzTrescaCoefficient();

    function hertz({ pressure, allowable, yieldStrength, configuration, shape, nu1, nu2, radiusRatio, scope, ductile, unit }) {
        const limits = "Smooth homogeneous elastic bodies, normal static frictionless Hertz contact and a small patch relative to curvature and body dimensions. The yield screen is for ductile nonconformal circular contact with both Poisson ratios at 0.30; it covers onset of axial subsurface yielding only.";
        const inputs = { "Body 2 geometry": shape, "Poisson ratio of body 1": nu1, "Poisson ratio of body 2": nu2,
            "Contact radius / smallest body radius": radiusRatio };
        const pressureCheck = compare({ title: "Peak contact pressure", actual: pressure, requirement: allowable, unit, limits, inputs,
            issue: radiusRatio !== null && radiusRatio >= 1 ? issue("unsupported", "The contact patch is comparable to the body radius.") : applicable(scope) });
        const circular = configuration === "spheres" && shape !== "concave" && nu1 === 0.30 && nu2 === 0.30;
        const yieldCheck = compare({ title: "Subsurface Tresca yield screen", actual: circular ? tresca.factor * pressure : null,
            requirement: yieldStrength, unit, limits, inputs: { ...inputs, "Depth of axial maximum z/a": circular ? tresca.depthRatio : null },
            issue: !circular ? issue("unsupported", "Use convex circular contact or sphere-on-flat with both Poisson ratios equal to 0.30.")
                : (pressureCheck.status === "unsupported" ? issue("unsupported", pressureCheck.reason) : applicable(ductile) || applicable(scope)) });
        return [pressureCheck, yieldCheck];
    }

    function bearing({ basicHours, requiredHours, reliability, factor, modification, operatingFactor, viscosityRatio, contamination, source, scope, heavyLoad }) {
        const limits = "Constant equivalent dynamic load and speed in conventional rolling fatigue. Life is a statistical rating. Check minimum load, static load, speed, wear and mounting with the bearing manufacturer.";
        const adjusted = modification === "adjusted";
        const a1 = reliability === 90 ? 1 : factor;
        const aOperating = adjusted ? operatingFactor : 1;
        const inputs = { "Basic L10": [basicHours, "h"], "Target reliability": [reliability, "%"], "Reliability factor a₁": a1,
            "Operating model": adjusted ? "Supplier-adjusted" : "Basic operating conditions",
            "Operating factor": aOperating, "Viscosity ratio κ": viscosityRatio, "Contamination / lubricant context": contamination,
            "Factor source": source, "Load screen": heavyLoad ? "P ≥ C" : "P < C" };
        let problem = applicable(scope);
        if (heavyLoad || (reliability !== null && (reliability < 90 || reliability > 99))) {
            problem = issue("unsupported", heavyLoad ? "P ≥ C. Manufacturer load and applicability verification is required."
                : "This comparison supports reliability from 90% through 99%, with a supplier factor above 90%.");
        } else if (!problem && !modification) {
            problem = issue("missing", "Select the operating model to evaluate lubrication and contamination coverage.");
        } else if (!problem) {
            problem = requiredNumbers([reliability, a1, aOperating, ...(adjusted ? [viscosityRatio] : [])]);
            if (!problem && ((reliability > 90 && !(a1 > 0 && a1 < 1)) || !(aOperating > 0) || (adjusted && !(viscosityRatio > 0)))) {
                problem = issue("invalid", "Use a reliability factor between 0 and 1 above 90%, and positive operating and viscosity factors.");
            } else if (!problem && ((reliability !== 90 || adjusted) && !source || adjusted && !contamination)) {
                problem = issue("missing", "Enter the supplier factor source and, for adjusted life, lubrication and contamination context.");
            }
        }
        return compare({ title: "Required bearing life", actual: !problem ? basicHours * a1 * aOperating : null,
            requirement: requiredHours, unit: "h", kind: "minimum", limits, inputs, issue: problem });
    }

    function bolt({ preload, proofStrength, tensileArea, minimum, scatter, embedment, source, scope, unit, asForce, proofInput, areaInput, torque, torqueUnit }) {
        const limits = "Nominal target preload from torque control. Enter bounds covering tool and friction variation, and short-term embedment loss for this joint. Axial proof only; joint separation, thread stripping, combined torsion, service loads, creep and temperature effects require a separate analysis.";
        const inputs = { "Nominal target preload": [preload, unit], "Nominal torque": [torque, torqueUnit],
            "Entered proof stress": proofInput, "Entered tensile area": areaInput, "Proof stress / area source": source,
            "Initial preload scatter (±)": [scatter, "%"], "Embedment loss of minimum initial preload": [embedment, "%"] };
        let scatterIssue = requiredNumbers([scatter]);
        if (!scatterIssue && (scatter < 0 || scatter >= 100)) scatterIssue = issue("invalid", "Enter preload scatter from 0% to less than 100%.");
        let proofIssue = requiredNumbers([proofStrength, tensileArea]);
        if (!proofIssue && (!(proofStrength > 0) || !(tensileArea > 0))) proofIssue = issue("invalid", "Enter positive proof strength and thread tensile area.");
        if (!proofIssue && !source) proofIssue = issue("missing", "Identify the applicable proof stress and tensile area source.");
        let embedmentIssue = requiredNumbers([embedment]);
        if (!embedmentIssue && (embedment < 0 || embedment >= 100)) embedmentIssue = issue("invalid", "Enter embedment loss from 0% to less than 100%.");
        const minInitial = !scatterIssue ? preload * (1 - scatter / 100) : null;
        const maxInitial = !scatterIssue ? preload * (1 + scatter / 100) : null;
        return [
            compare({ title: "Upper initial preload versus axial proof load", actual: maxInitial,
                requirement: !proofIssue ? asForce(proofStrength * tensileArea) : null, unit, limits, inputs,
                issue: applicable(scope) || proofIssue || scatterIssue }),
            compare({ title: "Minimum retained preload", actual: !scatterIssue && !embedmentIssue ? minInitial * (1 - embedment / 100) : null,
                requirement: minimum, kind: "minimum", unit, limits, inputs: { ...inputs, "Lower initial preload": [minInitial, unit] },
                issue: applicable(scope) || scatterIssue || embedmentIssue })
        ];
    }

    function wire({ current, ampacity, material, size, insulation, installation, ambient, ambientUnit, source, scope }) {
        const limits = "Use an installation-specific ampacity after all corrections and terminal limits. Conductor temperature used for voltage drop is separate from ambient temperature. This comparison does not determine conductor sizing, protection, or code compliance.";
        const inputs = { "Conductor material": material, "Conductor size": size, "Insulation / temperature rating": insulation,
            "Installation / grouping / terminal limits": installation, "Ambient temperature": [ambient, ambientUnit], "Ampacity source": source };
        let problem = applicable(scope);
        if (ambient !== null && (!Number.isFinite(ambient) || ambient < (ambientUnit === "°F" ? -459.67 : -273.15)) ||
            ampacity !== null && !(ampacity > 0)) {
            problem = issue("invalid", "Enter positive ampacity and a physically valid ambient temperature.");
        } else if (scope !== "no" && (ampacity === null || ambient === null || !insulation || !installation || !source)) {
            problem = issue("missing", "No verified installed ampacity is available. Enter the corrected rating, insulation, installation, ambient temperature and applicable source.");
        }
        return compare({ title: "DC current versus installed ampacity", actual: current, requirement: ampacity, unit: "A", limits, inputs, issue: problem });
    }

    function weld({ capacity, load, unit, method, lengthRatio, angle, scope }) {
        const limits = "AISC 360-22 J2.2b and J2.4 weld-metal rupture screen. Single straight equal-leg weld, uniform direct concentric in-plane load with strain compatibility. Base-metal rupture, detailing, minimum weld size, fatigue and eccentric loads require separate checks.";
        const problem = lengthRatio < 4 || lengthRatio > 100
            ? issue("unsupported", "This unreduced length model covers L/w from 4 through 100. Verify effective weld size or length separately.")
            : applicable(scope);
        return compare({ title: "Direct fillet weld metal demand", actual: load, requirement: problem ? null : capacity, unit, limits,
            inputs: { "Load basis": method === "LRFD" ? "LRFD factored demand" : "ASD required demand", "Length / leg": lengthRatio,
                "Load angle to weld axis": [angle, "°"], "Model weld-metal capacity": [capacity, unit] },
            issue: problem || (load === null ? issue("missing", "Enter applied load on the selected LRFD or ASD basis.") : undefined) });
    }

    root.FormulaFoundryDecisionChecks = Object.freeze({ compare, applicable, beam, column, hertz, bearing, bolt, wire, weld });
})(typeof window !== "undefined" ? window : globalThis);
