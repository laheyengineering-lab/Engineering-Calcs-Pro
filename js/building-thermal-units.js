(function (root) {
    "use strict";
    const t = fluidThermalUnits;
    const units = {
        length: ["m", "ft", distanceUnits], thickness: ["mm", "in", distanceUnits],
        area: ["m²", "ft²", t.area], volume: ["m³", "ft³", t.volume],
        temperature: ["°C", "°F"], delta: ["K", "°F", t.temperatureInterval],
        r: ["m²·K/W", "h·ft²·°F/BTU", t.resistance], u: ["W/(m²·K)", "BTU/(h·ft²·°F)", t.transmittance],
        k: ["W/(m·K)", "BTU/(h·ft·°F)", t.conductivity], power: ["W", "BTU/h", t.heatRate],
        conductance: ["W/K", "BTU/(h·°F)", {"W/K":1, "BTU/(h·°F)":t.heatRate["BTU/h"]*1.8}],
        overallR: ["K/W", "h·°F/BTU", {"K/W":1, "h·°F/BTU":1/(t.heatRate["BTU/h"]*1.8)}],
        flux: ["W/m²", "BTU/(h·ft²)", {"W/m²": 1, "BTU/(h·ft²)": t.heatRate["BTU/h"] / t.area["ft²"]}],
        flow: ["m³/h", "cfm", {"m³/h": 1 / 3600, cfm: t.flow.CFM}],
        ach: ["ACH", "ACH", {ACH: 1 / 3600}], density: ["kg/m³", "lb/ft³", t.density],
        cp: ["J/(kg·K)", "BTU/(lb·°F)", {"J/(kg·K)": 1, "BTU/(lb·°F)": t.energy.BTU * 1.8 / .45359237}],
        duration: ["h", "h", t.duration], energy: ["kWh", "BTU", t.energy],
        percent: ["%", "%", {"%": .01}], ratio: ["", "", {"": 1}]
    };
    const unit = (key, system) => units[key][system === "us" ? 1 : 0];
    function fromSI(value, key, system) {
        const symbol = unit(key, system);
        return key === "temperature" ? convertAbsoluteTemperatureToUnit(value, symbol) : value / units[key][2][symbol];
    }
    function toSI(value, key, system) {
        const symbol = unit(key, system);
        return key === "temperature" ? convertAbsoluteTemperature(value, symbol) : value * units[key][2][symbol];
    }
    function quantity(value, key, system = "si", digits = 6) {
        if (!Number.isFinite(value)) return "—";
        return (Number(fromSI(value, key, system).toPrecision(digits)) + " " + unit(key, system)).trim();
    }
    root.BuildingThermalUnits = { unit, fromSI, toSI, quantity };
})(typeof window !== "undefined" ? window : globalThis);
