// ======================================================
// Column Buckling Calculator (Euler)
// ======================================================

const bucklingSectionTypeSelect = document.getElementById("sectionType");
const bucklingMaterialSelect = document.getElementById("material");
const bucklingLengthInput = document.getElementById("length");
const bucklingLengthUnitSelect = document.getElementById("lengthUnit");
const bucklingOuterDiameterInput = document.getElementById("outerDiameter");
const bucklingOuterDiameterUnitSelect = document.getElementById("outerDiameterUnit");
const bucklingInnerDiameterInput = document.getElementById("innerDiameter");
const bucklingInnerDiameterUnitSelect = document.getElementById("innerDiameterUnit");
const bucklingBoundaryConditionSelect = document.getElementById("boundaryCondition");
const bucklingForceUnitSelect = document.getElementById("forceUnit");
const bucklingInertiaUnitSelect = document.getElementById("inertiaUnit");
const bucklingModulusUnitSelect = document.getElementById("modulusUnit");
const bucklingResultPanel = document.getElementById("result");
const bucklingReport = window.FormulaFoundryReport;
bucklingReport?.declareStructured();

function updateColumnBucklingMode() {
    bucklingReport?.clearResult();
    const isHollow = bucklingSectionTypeSelect.value === "hollow";
    document.getElementById("innerDiameterContainer").style.display = isHollow ? "block" : "none";
    bucklingResultPanel.innerHTML = "Ready to calculate.";
}

function calculateColumnBuckling() {
    bucklingReport?.clearResult();
    const sectionType = bucklingSectionTypeSelect.value;
    const material = bucklingMaterialSelect.value;
    const boundaryCondition = bucklingBoundaryConditionSelect.value;

    const length = Number(bucklingLengthInput.value);
    const outerDiameter = Number(bucklingOuterDiameterInput.value);

    if (!material) {
        window.FormulaFoundryCalculatorDiagramPage?.publish();
        bucklingResultPanel.innerHTML = "<h3>Invalid Input</h3><p>Please select a material.</p>";
        return;
    }

    if (!(boundaryCondition in COLUMN_END_CONDITION_FACTORS)) {
        window.FormulaFoundryCalculatorDiagramPage?.publish();
        bucklingResultPanel.innerHTML = "<h3>Invalid Input</h3><p>Please select a valid boundary condition.</p>";
        return;
    }

    if (!Number.isFinite(length) || !Number.isFinite(outerDiameter) || length <= 0 || outerDiameter <= 0) {
        window.FormulaFoundryCalculatorDiagramPage?.publish();
        bucklingResultPanel.innerHTML = "<h3>Invalid Input</h3><p>Please enter positive length and outer diameter values.</p>";
        return;
    }

    const youngsModulusPa = getMaterialProperty(material, "youngsModulus");
    if (!Number.isFinite(youngsModulusPa) || youngsModulusPa <= 0) {
        window.FormulaFoundryCalculatorDiagramPage?.publish();
        bucklingResultPanel.innerHTML = "<h3>Invalid Material Data</h3><p>Young's modulus is unavailable for the selected material.</p>";
        return;
    }

    try {
        const lengthM = convertDistance(length, bucklingLengthUnitSelect.value);
        const outerDiameterM = convertDistance(outerDiameter, bucklingOuterDiameterUnitSelect.value);

        let innerDiameterM = null;

        if (sectionType !== "solid") {
            const innerDiameter = Number(bucklingInnerDiameterInput.value);
            if (!Number.isFinite(innerDiameter) || innerDiameter <= 0) {
                window.FormulaFoundryCalculatorDiagramPage?.publish();
                bucklingResultPanel.innerHTML = "<h3>Invalid Input</h3><p>Please enter a positive inner diameter for hollow sections.</p>";
                return;
            }

            innerDiameterM = convertDistance(innerDiameter, bucklingInnerDiameterUnitSelect.value);
            if (innerDiameterM >= outerDiameterM) {
                window.FormulaFoundryCalculatorDiagramPage?.publish();
                bucklingResultPanel.innerHTML = "<h3>Invalid Input</h3><p>Inner diameter must be less than outer diameter.</p>";
                return;
            }
        }

        const { inertiaM4, kFactor, effectiveLengthM, criticalLoadN } = computeColumnBuckling({
            sectionType: sectionType === "solid" ? "solid" : "hollow",
            boundaryCondition, lengthM, outerDiameterM, innerDiameterM, youngsModulusPa
        });

        const forceUnit = bucklingForceUnitSelect.value;
        const inertiaUnit = bucklingInertiaUnitSelect.value;
        const modulusUnit = bucklingModulusUnitSelect.value;
        const lengthUnit = bucklingLengthUnitSelect.value;

        const criticalLoadOutput = convertForceToUnit(criticalLoadN, forceUnit);
        const inertiaOutput = convertAreaMomentInertiaToUnit(inertiaM4, inertiaUnit);
        const effectiveLengthOutput = convertDistanceToUnit(effectiveLengthM, bucklingLengthUnitSelect.value);
        const youngsModulusOutput = convertModulusToUnit(youngsModulusPa, modulusUnit);

        const materialData = getMaterial(material);
        const materialDisplay = materialData ? materialData.displayName : material;

        bucklingResultPanel.innerHTML = `
            <h3>Result</h3>
            <div class="result-value">P<sub>cr</sub> = ${formatEngineeringValue(criticalLoadOutput)} ${escapeHtml(forceUnit)}</div>
            <hr>
            <p><strong>Section Inertia:</strong> I = ${formatEngineeringValue(inertiaOutput)} ${escapeHtml(inertiaUnit)}</p>
            <p><strong>Effective Length:</strong> KL = ${formatEngineeringValue(effectiveLengthOutput)} ${escapeHtml(lengthUnit)}</p>
            <p><strong>Effective Length Factor:</strong> K = ${kFactor}</p>
            <p><strong>Selected Material:</strong> ${escapeHtml(materialDisplay)}</p>
            <p><strong>Young's Modulus:</strong> ${formatEngineeringValue(youngsModulusOutput)} ${escapeHtml(modulusUnit)}</p>
            <hr>
            <p><strong>Calculation Summary</strong></p>
            <p>P<sub>cr</sub> = π²EI / (KL)²</p>
            <p>P<sub>cr</sub> = π² × ${formatEngineeringValue(youngsModulusPa)} Pa × ${formatEngineeringValue(inertiaM4)} m⁴ / (${kFactor} × ${formatEngineeringValue(lengthM)} m)²</p>
            <p>= <strong>${formatEngineeringValue(criticalLoadOutput)} ${escapeHtml(forceUnit)}</strong></p>
        `;
        window.FormulaFoundryDecisionPage?.publish({
            criticalN: criticalLoadN, inertiaM4, diameterM: outerDiameterM, boreM: innerDiameterM ?? 0,
            effectiveLengthM, forceUnit, lengthUnit
        });
        window.FormulaFoundryCalculatorDiagramPage?.publish({ critical: criticalLoadOutput, forceUnit });
        if (bucklingReport) {
            const snapshot = bucklingReport.scrapeSnapshot();
            snapshot.outputs = [
                { label: "Critical buckling load", value: criticalLoadOutput, unit: forceUnit },
                { label: "Section inertia", value: inertiaOutput, unit: inertiaUnit },
                { label: "Effective length", value: effectiveLengthOutput, unit: lengthUnit },
                { label: "Effective length factor", value: kFactor },
                { label: "Young's modulus", value: youngsModulusOutput, unit: modulusUnit }
            ];
            snapshot.warnings = [];
            bucklingReport.recordResult(snapshot);
        }
    } catch (error) {
        window.FormulaFoundryCalculatorDiagramPage?.publish();
        bucklingResultPanel.innerHTML = `<h3>Calculation Error</h3><p>${escapeHtml(error.message)}</p>`;
    }
}

function resetColumnBucklingCalculator() {
    window.FormulaFoundryDecisionPage?.reset();
    bucklingSectionTypeSelect.value = "solid";
    bucklingMaterialSelect.value = "";
    bucklingLengthInput.value = "";
    bucklingOuterDiameterInput.value = "";
    bucklingInnerDiameterInput.value = "";
    bucklingBoundaryConditionSelect.value = "pinned-pinned";

    bucklingLengthUnitSelect.value = "m";
    bucklingOuterDiameterUnitSelect.value = "mm";
    bucklingInnerDiameterUnitSelect.value = "mm";
    bucklingForceUnitSelect.value = "kN";
    bucklingInertiaUnitSelect.value = "m⁴";
    bucklingModulusUnitSelect.value = "GPa";

    updateColumnBucklingMode();
    bucklingResultPanel.innerHTML = "Ready to calculate.";
}

document.addEventListener("DOMContentLoaded", function() {
    populateMaterialSelect(bucklingMaterialSelect);
    updateColumnBucklingMode();
});
