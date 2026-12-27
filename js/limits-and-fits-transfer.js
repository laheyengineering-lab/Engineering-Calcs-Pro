(function (root) {
    "use strict";

    // One explicit, single-use tab-local handoff, like the fluid calculator chain.
    const key = "formulaFoundry.limitsAndFitsTransfer.v1";
    const marker = "limits-and-fits";
    const labels = Object.freeze({
        minimum: "minimum interference (largest hole and smallest shaft)",
        maximum: "maximum interference (smallest hole and largest shaft)"
    });

    function send(endpoint, millimeters) {
        root.sessionStorage.setItem(key, JSON.stringify({ endpoint, millimeters }));
        root.location.assign("press-fit.html?from=" + marker + "#workbench-inputs");
    }

    function receive() {
        if (new URLSearchParams(root.location.search).get("from") !== marker) return;
        try {
            const raw = root.sessionStorage.getItem(key);
            root.sessionStorage.removeItem(key);
            const data = JSON.parse(raw);
            if (!data || !Object.hasOwn(labels, data.endpoint) || typeof data.millimeters !== "string"
                || !/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(data.millimeters)
                || !Number.isFinite(Number(data.millimeters)) || Number(data.millimeters) <= 0) return;

            const field = root.document.getElementById("diametralInterference");
            for (const id of ["interfaceDiameter", "hubOuterDiameter", "shaftBoreDiameter", "engagementLength"]) {
                root.document.getElementById(id).value = "";
            }
            root.document.getElementById("interferenceUnit").value = "mm";
            field.value = data.millimeters;
            const notice = root.document.createElement("p");
            notice.className = "notice";
            notice.textContent = "Limits and Fits transferred " + labels[data.endpoint] + ": " + data.millimeters
                + " mm. Enter the matching interface, hub and shaft diameters and engagement length. Confirm material and friction inputs before calculating.";
            root.document.getElementById("interfaceDiameter").closest(".input-row").previousElementSibling.before(notice);
            root.FormulaFoundryCalculatorDiagramPage?.update();
        } catch {
            // A stale, unavailable or malformed packet leaves the normal page available.
        }
    }

    root.LimitsAndFitsTransfer = { send, receive };
    if (root.document.getElementById("diametralInterference")) {
        root.document.addEventListener("DOMContentLoaded", receive);
    }
})(window);
