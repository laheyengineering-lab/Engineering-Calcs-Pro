// One steady-state sensible zone. Public functions accept canonical SI values and have no DOM dependency.
(function (root) {
    "use strict";
    const walls = ["south", "east", "north", "west"];
    const faces = [...walls, "roof", "floor"];
    const boundaries = { outdoor: "Outdoor air", unconditioned: "Adjacent unconditioned space",
        conditioned: "Adjacent conditioned space", specified: "Specified temperature", adiabatic: "Adiabatic" };
    const criteria = { heating: ["Maximum heating requirement", "power"], intensity: ["Maximum heating per floor area", "flux"],
        wallU: ["Maximum wall U", "u"], wallR: ["Minimum wall R", "r"], roofU: ["Maximum roof U", "u"],
        air: ["Maximum outward air-exchange load", "power"], energy: ["Maximum delivered heating energy", "energy"] };
    const fractionTolerance = 1e-9;
    const reference = "EnergyPlus 24.2.0, 5ZoneAirCooled.idf, ";
    const materials = [
        { name: "Gypsum board", conductivity: .16, source: reference + "GP01 (801 kg/m³). Representative simulation input." },
        { name: "Plywood sheathing", conductivity: .115, source: reference + "PW03 (545 kg/m³). Representative simulation input." },
        { name: "Cavity insulation", conductivity: .043, source: reference + "IN02 (10 kg/m³). Representative simulation input." }
    ];
    const exampleSource = "Illustrative workshop input, Example A.";
    function shape(value, keys, label) {
        if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== keys.length ||
            !keys.every(k => Object.hasOwn(value, k))) throw Error("Invalid " + label + " record.");
    }
    function string(value, label, max = 64, required = true) {
        if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw Error("Invalid " + label + ".");
    }
    function list(value, label, min, max) {
        if (!Array.isArray(value) || value.length < min || value.length > max)
            throw Error(label + " requires " + min + "–" + max + " entries.");
    }
    function validId(id) { return typeof id === "string" && /^[a-zA-Z][a-zA-Z0-9-]{0,63}$/.test(id); }
    function register(ids, id) {
        if (!validId(id) || ids.has(id)) throw Error("Invalid or duplicate object identifier.");
        ids.add(id);
    }
    const positive = (n, label) => requireEngineeringNumber(n, label);
    const nonnegative = (n, label) => requireEngineeringNumber(n, label, 0, true);
    function fraction(n, label) {
        nonnegative(n, label);
        if (n > 1) throw Error(label + " must be between zero and one.");
    }
    function finiteTree(value) {
        if (typeof value === "number" && !Number.isFinite(value)) throw Error("Calculation exceeds the finite numerical range.");
        if (value && typeof value === "object") Object.values(value).forEach(finiteTree);
        return value;
    }
    const materialLayer = (id, name, thickness, conductivity, source = exampleSource) =>
        ({ id, name, thickness, conductivity, source, notes: "" });
    const directLayer = (id, name, resistance, source = exampleSource) => ({ id, name, resistance, source, notes: "" });
    function example(kind = "workshop") {
        if (!["workshop", "upgrade", "framing", "empty"].includes(kind)) throw Error("Unknown building example.");
        const wall = { id: "wall-assembly", name: "Insulated wall", insideFilm: .13, outsideFilm: .04,
            insideLayers: [materialLayer("gypsum", "Gypsum board", .0125, .25)], outsideLayers: [],
            paths: [{ id: "cavity", name: "Insulated cavity", fraction: 1,
                layers: [materialLayer("insulation", "Cavity insulation", kind === "upgrade" ? .2 : .1, .04)] }] };
        if (kind === "framing") {
            wall.paths[0].fraction = .85;
            wall.paths.push({ id: "framing", name: "Timber framing", fraction: .15,
                layers: [materialLayer("timber", "Timber framing", .1, .12, "Illustrative framing input, Example C.")] });
        }
        const effective = (id, name, u) => ({ id: id + "-assembly", name, insideFilm: 0, outsideFilm: 0,
            insideLayers: [], outsideLayers: [], paths: [{ id: id + "-path", name: "Whole assembly", fraction: 1,
                layers: [directLayer(id + "-resistance", "Effective assembly incl. films", 1 / u)] }] });
        const openings = [["window-1", "South window 1", "south", 1], ["window-2", "South window 2", "south", 4],
            ["window-3", "East window", "east", 3], ["window-4", "North window", "north", 2]].map(([id, name, wall, x]) =>
            ({ id, name, wall, kind: "window", x, sill: .6, width: 2, height: 1.5, u: 1.6, source: exampleSource, notes: "" }));
        openings.push({ id: "door-1", name: "Workshop door", wall: "south", kind: "door", x: 8, sill: 0,
            width: 1, height: 2, u: 2, source: exampleSource, notes: "" });
        return { version: 1, id: "zone-1", geometry: { length: 10, width: 8, height: 2.5 }, indoor: 293.15, outdoor: 263.15,
            surfaces: faces.map(id => ({ id, name: ({roof: "Roof / ceiling", floor: "Floor"})[id] || id[0].toUpperCase() + id.slice(1) + " wall",
                assembly: (walls.includes(id) ? "wall" : id) + "-assembly", boundary: id === "floor" ? "unconditioned" : "outdoor",
                temperature: id === "floor" ? 283.15 : null })),
            assemblies: [wall, effective("roof", "Roof / ceiling assembly", .2), effective("floor", "Floor assembly", .3)],
            openings: kind === "empty" ? [] : openings,
            air: { mode: "separate", basis: "ach", rate: kind === "empty" ? 0 : .5 / 3600, ventilation: kind === "empty" ? 0 : 60 / 3600,
                recovery: kind === "empty" ? 0 : .75, density: 1.2, specificHeat: 1005 },
            period: { duration: kind === "empty" ? null : 86400, supply: "delivered", performance: null },
            requirements: Object.fromEntries(Object.keys(criteria).map(k => [k, null])) };
    }
    function layerGroups(a) { return [a.insideLayers, ...a.paths.map(p => p.layers), a.outsideLayers]; }
    function validateLayer(layer, ids) {
        const direct = Object.hasOwn(layer || {}, "resistance");
        shape(layer, ["id", "name", "source", "notes", ...(direct ? ["resistance"] : ["thickness", "conductivity"])], "layer");
        register(ids, layer.id);
        string(layer.name, "layer name"); string(layer.source, "layer property basis", 240); string(layer.notes, "layer notes", 240, false);
        if (direct) positive(layer.resistance, "Direct layer resistance");
        else {
            positive(layer.thickness, "Layer thickness");
            positive(layer.conductivity, "Thermal conductivity");
        }
    }
    function validateAssembly(a, ids) {
        shape(a, ["id", "name", "insideFilm", "outsideFilm", "insideLayers", "outsideLayers", "paths"], "assembly");
        register(ids, a.id); string(a.name, "assembly name");
        nonnegative(a.insideFilm, "Interior surface resistance"); nonnegative(a.outsideFilm, "Exterior surface resistance");
        list(a.paths, "Thermal paths", 1, 8);
        let total = 0;
        for (const path of a.paths) {
            shape(path, ["id", "name", "fraction", "layers"], "thermal path");
            register(ids, path.id); string(path.name, "thermal path name"); fraction(path.fraction, "Path fraction");
            total += path.fraction;
        }
        if (Math.abs(total - 1) > fractionTolerance) throw Error("Thermal path fractions must sum to 100% (tolerance 1e-9).");
        for (const group of layerGroups(a)) {
            list(group, "Ordered layers", 0, 64);
            group.forEach(layer => validateLayer(layer, ids));
        }
        if (a.paths.some(p => !p.layers.length && !a.insideLayers.length && !a.outsideLayers.length))
            throw Error("Each complete thermal path needs at least one layer.");
    }
    function assemblyResponse(a, inside, boundary) {
        const paths = a.paths.map(path => {
            const layers = [...a.insideLayers, ...path.layers, ...a.outsideLayers];
            const r = computeInsulation({ layers, insideFilm: a.insideFilm, outsideFilm: a.outsideFilm });
            const flux = (inside - boundary) * r.transmittance;
            let temperature = inside - flux * a.insideFilm;
            const innerSurface = temperature;
            const profile = layers.map((layer, i) => {
                temperature -= flux * r.resistances[i];
                return { id: layer.id, resistance: r.resistances[i], percent: r.contributions[i], temperature };
            });
            return { id: path.id, fraction: path.fraction, r: r.resistance, u: r.transmittance,
                materialR: r.materialResistance, flux, innerSurface, outerSurface: temperature, profile };
        });
        const u = paths.reduce((sum, p) => sum + p.fraction * p.u, 0);
        return finiteTree({ paths, u, r: 1 / u, flux: u * (inside - boundary) });
    }
    function solveAssembly(assembly, inside, boundary) {
        validateAssembly(assembly, new Set());
        positive(inside, "Indoor kelvin"); positive(boundary, "Boundary kelvin");
        return assemblyResponse(assembly, inside, boundary);
    }
    function span(geometry, wall) { return wall === "south" || wall === "north" ? geometry.length : geometry.width; }
    // Treat edges within four relative machine epsilons as coincident after unit conversion.
    function beyond(a, b) {
        return !Number.isFinite(a) || a - b > 4 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b));
    }
    function exceededEdge(g, o) {
        if (beyond(o.x + o.width, span(g, o.wall))) return "right";
        if (beyond(o.sill + o.height, g.height)) return "top";
        return null;
    }
    function contained(g, o) { return exceededEdge(g, o) === null; }
    function overlaps(p, o) {
        return p.wall === o.wall && beyond(o.x + o.width, p.x) && beyond(p.x + p.width, o.x)
            && beyond(o.sill + o.height, p.sill) && beyond(p.sill + p.height, o.sill);
    }
    function geometry(m) {
        const {length, width, height} = m.geometry;
        const footprint = length * width;
        const grossWalls = 2 * (length + width) * height;
        const openingArea = m.openings.reduce((v, o) => v + o.width * o.height, 0);
        return finiteTree({ footprint, volume: footprint * height, grossWalls, openingArea,
            opaqueWalls: grossWalls - openingArea, envelopeArea: grossWalls + 2 * footprint });
    }
    function validate(m) {
        shape(m, ["id", "version", "geometry", "indoor", "outdoor", "surfaces", "assemblies", "openings", "air", "period", "requirements"], "building");
        if (m.version !== 1) throw Error("Unsupported building model version.");
        const ids = new Set(["building", "air", "infiltration", "ventilation", "total-air"]);
        register(ids, m.id);
        shape(m.geometry, ["length", "width", "height"], "building geometry");
        Object.entries(m.geometry).forEach(([k, n]) => positive(n, "Building " + k));
        positive(m.indoor, "Indoor kelvin"); positive(m.outdoor, "Outdoor kelvin");
        list(m.assemblies, "Assemblies", 1, 24);
        m.assemblies.forEach(a => {
            validateAssembly(a, ids);
            // Unassigned reusable constructions must also be computable after import.
            assemblyResponse(a, m.indoor, m.indoor);
        });
        const totalLayers = m.assemblies.flatMap(layerGroups).reduce((sum, group) => sum + group.length, 0);
        if (totalLayers > 192) throw Error("Use at most 192 physical layers per configuration.");
        list(m.surfaces, "Envelope surfaces", 6, 6);
        for (const s of m.surfaces) {
            shape(s, ["id", "name", "assembly", "boundary", "temperature"], "surface");
            register(ids, s.id); string(s.name, "surface name");
            if (!faces.includes(s.id) || !m.assemblies.some(a => a.id === s.assembly)) throw Error("Unknown surface or assembly reference.");
            if (typeof s.boundary !== "string" || !Object.hasOwn(boundaries, s.boundary)) throw Error("Unknown thermal boundary.");
            if (["outdoor", "adiabatic"].includes(s.boundary)) {
                if (s.temperature !== null) throw Error("Only independent space boundaries accept a specified temperature.");
            } else positive(s.temperature, "Boundary kelvin");
        }
        list(m.openings, "Openings", 0, 64);
        const prior = [];
        for (const o of m.openings) {
            shape(o, ["id", "name", "kind", "wall", "width", "height", "sill", "x", "u", "source", "notes"], "opening");
            register(ids, o.id); string(o.name, "opening name"); string(o.source, "whole-product property basis", 240);
            string(o.notes, "opening notes", 240, false);
            if (!walls.includes(o.wall) || !["window", "door"].includes(o.kind)) throw Error("Choose a parent wall and opening type.");
            positive(o.width, "Opening width"); positive(o.height, "Opening height"); positive(o.u, "Whole-product U");
            nonnegative(o.x, "Left offset"); nonnegative(o.sill, "Sill height");
            const edge = exceededEdge(m.geometry, o);
            if (edge) throw Object.assign(Error(o.name + " extends beyond the " + edge + " edge of the " + o.wall + " wall."),
                {openingConflict:{wall:o.wall,openingId:o.id,edge}});
            const hit = prior.find(p => overlaps(p, o));
            if (hit) throw Object.assign(Error(o.name + " overlaps " + hit.name + "."),
                {openingConflict:{wall:o.wall,openingId:o.id,otherId:hit.id}});
            prior.push(o);
        }
        const a = m.air;
        shape(a, ["mode", "basis", "rate", "ventilation", "recovery", "density", "specificHeat"], "air exchange");
        if (!["total", "separate"].includes(a.mode) || !["ach", "flow"].includes(a.basis)) throw Error("Unknown outdoor-air accounting basis.");
        nonnegative(a.rate, "Outdoor-air rate"); nonnegative(a.ventilation, "Mechanical outdoor-air flow");
        fraction(a.recovery, "Sensible recovery"); positive(a.density, "Air density"); positive(a.specificHeat, "Air specific heat");
        if (a.mode === "total" && (a.ventilation !== 0 || a.recovery !== 0)) throw Error("Total outdoor air replaces both separate streams and has no recovery.");
        const period = m.period;
        shape(period, ["duration", "supply", "performance"], "constant-condition period");
        if (period.duration !== null) nonnegative(period.duration, "Duration");
        if (!["delivered", "efficiency", "cop"].includes(period.supply)) throw Error("Unknown heating energy basis.");
        if (period.supply === "delivered") {
            if (period.performance !== null) throw Error("Performance requires a purchased energy basis.");
        } else {
            positive(period.performance, "Heating efficiency or COP");
            if (period.supply === "efficiency") fraction(period.performance, "Heating efficiency");
        }
        shape(m.requirements, Object.keys(criteria), "design criteria");
        for (const [k, n] of Object.entries(m.requirements)) if (n !== null) nonnegative(n, criteria[k][0]);
        return m;
    }
    function component(id, name, kind, gross, area, u, inside, boundary) {
        const active = boundary !== null && area > 0;
        const watts = active ? computeWallHeatTransfer({area, transmittance: u, inside, outside: boundary, duration: 0}).heatRate : 0;
        const h = active ? u * area : 0;
        return { id, name, kind, gross, area, openingArea: gross - area, u, r: 1 / u, boundary,
            delta: boundary === null ? null : inside - boundary, h, componentR: h > 0 ? 1 / h : null, watts };
    }
    function solve(m) {
        validate(m);
        const g = geometry(m), components = [], assemblies = {};
        positive(g.footprint, "Representable footprint"); positive(g.volume, "Representable zone volume");
        const groups = { wall: 0, window: 0, door: 0, roof: 0, floor: 0 };
        for (const s of m.surfaces) {
            const wall = walls.includes(s.id);
            const gross = wall ? span(m.geometry, s.id) * m.geometry.height : g.footprint;
            const openings = m.openings.filter(o => o.wall === s.id);
            const net = Math.max(0, gross - openings.reduce((sum, o) => sum + o.width * o.height, 0));
            const boundary = s.boundary === "outdoor" ? m.outdoor : s.temperature;
            const a = m.assemblies.find(a => a.id === s.assembly);
            // For an insulated boundary there is no modeled normal flux or temperature drop.
            const response = assemblyResponse(a, m.indoor, boundary ?? m.indoor);
            assemblies[s.id] = response;
            components.push(component(s.id, s.name, wall ? "wall" : s.id, gross, net, response.u, m.indoor, boundary));
            for (const o of openings) components.push(component(o.id, o.name, o.kind, o.width*o.height, o.width*o.height, o.u, m.indoor, boundary));
        }
        g.transmittingArea = components.reduce((sum, c) => sum + (c.boundary === null ? 0 : c.area), 0);
        components.forEach(c => { groups[c.kind] += c.watts; });
        const transmission = components.reduce((sum, c) => sum + c.watts, 0);
        const a = m.air, delta = m.indoor - m.outdoor;
        const flow = a.basis === "ach" ? a.rate * g.volume : a.rate;
        const airHeat = a.density * a.specificHeat * delta;
        const totalMode = a.mode === "total";
        const streams = [{ id: totalMode ? "total-air" : "infiltration", name: totalMode ? "Total outdoor air" : "Infiltration", flow, watts: flow * airHeat }];
        if (!totalMode) streams.push({ id: "ventilation", name: "Mechanical ventilation", flow: a.ventilation,
            watts: a.ventilation * (1 - a.recovery) * airHeat });
        const air = streams.reduce((sum, s) => sum + s.watts, 0);
        const net = transmission + air, heating = Math.max(0, net), gain = Math.max(0, -net);
        const items = [...components, ...streams];
        const outward = items.reduce((sum, item) => sum + Math.max(0, item.watts), 0);
        const inward = items.reduce((sum, item) => sum + Math.max(0, -item.watts), 0);
        for (const item of items) item.outwardPercent = outward ? Math.max(0, item.watts) / outward * 100 : null;
        const duration = m.period.duration;
        const energy = duration === null ? null : net * duration;
        const delivered = duration === null ? null : heating * duration;
        const purchased = delivered !== null && m.period.performance !== null ? delivered / m.period.performance : null;
        const intensity = heating / g.footprint;
        const activeWalls = components.filter(c => c.kind === "wall" && c.h > 0);
        const actuals = { heating, intensity, air: Math.max(0, air), energy: delivered,
            wallU: activeWalls.length ? Math.max(...activeWalls.map(c => c.u)) : null,
            wallR: activeWalls.length ? Math.min(...activeWalls.map(c => c.r)) : null,
            roofU: components.find(c => c.id === "roof" && c.h > 0)?.u ?? null };
        const requirements = Object.entries(criteria).filter(([key]) => m.requirements[key] !== null).map(([key, [name, quantity]]) => {
            const limit = m.requirements[key], actual = actuals[key];
            const difference = key === "wallR" ? actual - limit : limit - actual;
            const rounding = 4 * Number.EPSILON * Math.max(Math.abs(actual), Math.abs(limit));
            const margin = actual === null ? null : Math.abs(difference) <= rounding ? 0 : difference;
            return { key, name, quantity, actual, limit, margin, status: margin === null ? "Unavailable" : margin >= 0 ? "Met" : "Not met" };
        });
        return finiteTree({ geometry: g, components, assemblies, groups, transmission, streams, air, net, heating, gain, outward, inward,
            intensity, energy, delivered, purchased, requirements });
    }
    root.BuildingThermalModel = { example, validate, solve, solveAssembly, span, geometry, contained, overlaps, layerGroups, materialLayer, directLayer,
        walls, faces, boundaries, materials, criteria, validId, fractionTolerance };
})(typeof window !== "undefined" ? window : globalThis);
