// Physical inputs and their invariants. All dimensions and loads are canonical SI.
(function (root) {
    "use strict";
    const sections = root.BeamSectionProperties;
    const VERSION = 1;
    const MAX_LOADS = 20;
    const materialKeys = ["youngsModulus", "yieldStrength", "density"];
    const positive = value => Number.isFinite(value) && value > 0;
    const validId = value => typeof value === "string" && /^[A-Za-z][A-Za-z0-9-]{0,59}$/.test(value);
    const shortText = (value, limit) => typeof value === "string" && value.length <= limit;
    const shape = (value, keys) => value !== null && typeof value === "object" && !Array.isArray(value)
        && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
    const uid = () => "B-" + (root.crypto?.randomUUID?.() || Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
    const types = { pin: "Pin", roller: "Roller", fixed: "Fixed", point: "Point load", uniform: "Uniform load", moment: "Applied moment" };
    const isSupport = type => ["pin", "roller", "fixed"].includes(type);

    function preset(id) {
        if (id !== "" && !getMaterialList().includes(id)) throw Error("Choose a material from the reference library.");
        const data = { id, overrides: [] };
        for (const key of materialKeys) {
            const value = id ? getMaterialProperty(id, key) : null;
            data[key] = positive(value) && getMaterialPropertyBasis(id, key) !== "unverified" ? value : null;
        }
        return data;
    }

    function materialBasis(material, key) {
        if (material[key] === null) {
            if (material.overrides.includes(key)) return "Unavailable (cleared manually)";
            return material.id && getMaterialPropertyBasis(material.id, key) === "unverified" ? "Unavailable (unverified reference)" : "Unavailable";
        }
        if (!material.id || material.overrides.includes(key)) return "User-entered value";
        return MATERIAL_PROPERTY_BASES[getMaterialPropertyBasis(material.id, key)] || "Reference value";
    }

    function setProperty(material, key, value) {
        const overrides = new Set(material.overrides);
        if (preset(material.id)[key] === value) overrides.delete(key);
        else overrides.add(key);
        return { ...material, [key]: value, overrides: [...overrides] };
    }

    function blank() {
        return { id: uid(), version: VERSION, length: 4, section: { type: "rectangular", dimensions: { width: .08, height: .16 } },
            axis: "x", material: preset(""), supports: [], loads: [] };
    }

    function geometry(m) {
        const p = sections.calculate(m.section.type, m.section.dimensions);
        const aboutX = m.axis === "x";
        const inertia = aboutX ? p.inertiaX : p.inertiaY;
        const negative = aboutX ? p.centroidY : p.centroidX;
        const positive = (aboutX ? p.height : p.width) - negative;
        return { ...p, inertia, negative, positive, modulusNegative: inertia / negative, modulusPositive: inertia / positive,
            rigidity: m.material.youngsModulus === null ? null : inertia * m.material.youngsModulus,
            mass: m.material.density === null ? null : m.material.density * p.area * m.length };
    }

    // Drafts can lack a modulus or a second support. Every committed object is well formed.
    function validate(m, { complete = true } = {}) {
        if (!shape(m, ["id", "version", "length", "section", "axis", "material", "supports", "loads"])
            || m.version !== VERSION || !validId(m.id)) throw Error("Invalid beam identifier, structure or model version.");
        if (!positive(m.length)) throw Error("Beam length must be positive and finite.");
        if (!["x", "y"].includes(m.axis) || !shape(m.section, ["type", "dimensions"])
            || typeof m.section.type !== "string" || !Object.hasOwn(sections.defaults, m.section.type)
            || !shape(m.section.dimensions, Object.keys(sections.defaults[m.section.type]))) throw Error("Invalid section definition or bending axis.");
        const mat = m.material;
        if (!shape(mat, ["id", "overrides", ...materialKeys]) || !Array.isArray(mat.overrides)
            || new Set(mat.overrides).size !== mat.overrides.length || !mat.overrides.every(key => materialKeys.includes(key))) {
            throw Error("Invalid material definition or overrides.");
        }
        const reference = preset(mat.id);
        for (const key of materialKeys) {
            if ((mat[key] !== null && !positive(mat[key])) || (!mat.overrides.includes(key) && mat[key] !== reference[key])) {
                throw Error("Material properties require positive finite values and a valid property basis.");
            }
        }
        const g = geometry(m);
        if (Object.values(g).some(v => v !== null && !Number.isFinite(v))
            || !(g.negative > 0 && g.positive > 0) || (mat.youngsModulus !== null && !positive(g.rigidity))) {
            throw Error("The section or material exceeds the supported numerical range.");
        }
        if (!Array.isArray(m.supports) || m.supports.length > 2) throw Error("Use one end clamp or one pin and one roller.");
        if (!Array.isArray(m.loads) || m.loads.length > MAX_LOADS) throw Error("A model supports up to 20 applied loads.");
        const ids = new Set();
        const onBeam = x => Number.isFinite(x) && x >= 0 && x <= m.length;
        for (const [objects, support] of [[m.supports, true], [m.loads, false]]) {
            for (const obj of objects) {
                if (!obj || typeof obj.type !== "string" || !Object.hasOwn(types, obj.type) || isSupport(obj.type) !== support
                    || !validId(obj.id) || ids.has(obj.id)) throw Error("Each load and support needs a unique identifier and supported type.");
                ids.add(obj.id);
                const stations = obj.type === "uniform" ? ["start", "end"] : ["x"];
                const keys = ["id", "type", ...stations, ...(support ? [] : ["value", "name", "notes"])];
                if (!shape(obj, keys) || (!support && (!Number.isFinite(obj.value) || !shortText(obj.name, 50) || !shortText(obj.notes, 160)))) {
                    throw Error(obj.id + " has invalid properties.");
                }
                if (!stations.every(key => onBeam(obj[key]))) throw Error(obj.id + " lies outside the beam. Move or remove it before shortening the beam.");
                if (obj.type === "uniform" && obj.start >= obj.end) throw Error("Place the end of a uniform load after its start.");
                if (obj.type === "fixed" && obj.x !== 0 && obj.x !== m.length) throw Error("Place a fixed support at a beam end.");
            }
        }
        if (m.supports.length === 2) {
            if (!["pin", "roller"].every(t => m.supports.some(s => s.type === t))) throw Error("Two-support models require one pin and one roller.");
            if (Math.abs(m.supports[0].x - m.supports[1].x) <= m.length * 1e-6) throw Error("Separate the supports by more than one millionth of the beam length.");
        }
        if (complete) {
            if (!positive(mat.youngsModulus)) throw Error("Select a material or enter Young’s modulus.");
            if (m.supports.length < 2 && m.supports[0]?.type !== "fixed") throw Error("Place one pin and one roller, or one fixed support at an end.");
        }
        return g;
    }

    function makeObject(m, type, x, end) {
        const prefixes = { pin: "S", roller: "S", fixed: "S", point: "P", uniform: "W", moment: "M" };
        const ids = new Set([...m.supports, ...m.loads].map(obj => obj.id));
        let n = 1;
        while (ids.has(prefixes[type] + n)) n++;
        const base = { id: prefixes[type] + n, type };
        if (isSupport(type)) return { ...base, x };
        return { ...base, ...(type === "uniform" ? { start: x, end } : { x }), value: type === "moment" ? 1000 : -1000, name: "", notes: "" };
    }

    function example(key) {
        const m = blank();
        m.material = preset("carbon-steel");
        if (key === "mixed") {
            m.supports = [{ id: "S1", type: "pin", x: 0 }, { id: "S2", type: "roller", x: 4 }];
            m.loads = [{ ...makeObject(m, "point", 1.6), value: -8000 }, { ...makeObject(m, "uniform", 2.5, 4), value: -2000 }];
        } else if (key === "cantilever") {
            m.length = 2;
            m.supports = [{ id: "S1", type: "fixed", x: 0 }];
            m.loads = [{ ...makeObject(m, "point", 2), value: -3000 }, { ...makeObject(m, "moment", 2), value: -1200 }];
        } else throw Error("Unknown worked example.");
        return m;
    }

    root.BeamStudioModel = { VERSION, MAX_LOADS, types, materialKeys, isSupport, preset, materialBasis, setProperty,
        blank, geometry, validate, makeObject, example, uid, shape, shortText, validId };
})(typeof window === "undefined" ? globalThis : window);
