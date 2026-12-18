(function (root) {
    "use strict";
    const systems = {
        metric: { force: "N", length: "mm", area: "mm²", stress: "MPa", torque: "N·m" },
        kilonewtons: { force: "kN", length: "mm", area: "cm²", stress: "MPa", torque: "N·m" },
        customary: { force: "lbf", length: "in", area: "in²", stress: "ksi", torque: "lbf·in" }
    };
    const canonical = { ...systems.metric, length: "m" };
    const factors = { force: forceUnits, length: distanceUnits, area: areaUnits, stress: stressUnits, torque: momentUnits };
    function ratio(quantity, system) {
        if (!quantity) return 1;
        const display = systems[system];
        if (quantity === "stiffness") {
            return (forceUnits[display.force] / distanceUnits[display.length]) / (forceUnits.N / distanceUnits.mm);
        }
        return factors[quantity][display[quantity]] / factors[quantity][canonical[quantity]];
    }
    function unit(quantity, system) {
        const display = systems[system];
        return quantity === "stiffness" ? display.force + "/" + display.length : display[quantity] || "";
    }
    function numeric(value) {
        return new Intl.NumberFormat("en-US", {
            notation: value !== 0 && (Math.abs(value) < 1e-4 || Math.abs(value) >= 1e8) ? "scientific" : "standard",
            maximumFractionDigits: 6
        }).format(value);
    }
    function fromModel(value, quantity, system) {
        return value / ratio(quantity, system);
    }
    function format(value, quantity, system) {
        if (value === null) return "—";
        const suffix = unit(quantity, system);
        return numeric(fromModel(value, quantity, system)) + (suffix ? " " + suffix : "");
    }
    root.BoltedJointUnits = { unit, format, fromModel, toModel: (value, quantity, system) => value * ratio(quantity, system) };
})(window);
