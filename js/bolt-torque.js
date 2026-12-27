// Cache DOM elements for repeated access
const boltSizeSelect = document.getElementById("boltSize");
const clampLoadInput = document.getElementById("clampLoad");
const nutFactorInput = document.getElementById("nutFactor");
const resultPanel = document.getElementById("result");
const unitSystemSelect = document.getElementById("unitSystem");
const loadUnitSelect = document.getElementById("loadUnit");
const torqueUnitSelect = document.getElementById("torqueUnit");
const diameterDisplay = document.getElementById("diameterDisplay");
const diameterUnitDisplay = document.getElementById("diameterUnitDisplay");

function calculateBoltTorque() {
    const boltDiameter = getBoltDiameterFromSelection();
    const clampLoad = Number(clampLoadInput.value);
    const nutFactor = Number(nutFactorInput.value);

    if (!Number.isFinite(boltDiameter) || boltDiameter <= 0 || !Number.isFinite(clampLoad) || clampLoad <= 0 ||
        !Number.isFinite(nutFactor) || nutFactor <= 0) {

        resultPanel.innerHTML = `
            <h3>Invalid Input</h3>
            <p>Please select a bolt size, enter clamp load, and verify nut factor.</p>
        `;
        window.FormulaFoundryCalculatorDiagramPage?.publish();
        return;
    }

    const unitSystem = unitSystemSelect.value;
    const loadUnit = loadUnitSelect.value;
    const outputUnit = torqueUnitSelect.value;

    // Determine diameter unit based on system
    const diameterUnit = unitSystem === "metric" ? "mm" : "in";

    // Convert to base units (meters and Newtons)
    const diameterM = convertDistance(boltDiameter, diameterUnit);
    const loadN = convertForce(clampLoad, loadUnit);

    // T = K × D × F
    const { torqueNm } = computeBoltTorque({ diameterM, clampLoadN: loadN, nutFactor });

    // Convert to output unit
    const output = convertMomentToUnit(torqueNm, outputUnit);

    // Format values once, reuse them
    const formattedOutput = formatEngineeringValue(output);
    const formattedTorqueNm = formatEngineeringValue(torqueNm);
    const formattedDiameterM = formatEngineeringValue(diameterM);
    const formattedLoadN = formatEngineeringValue(loadN);

    resultPanel.innerHTML = `
        <h3>Result</h3>
        <div class="result-value">
            ${formattedOutput} ${outputUnit}
        </div>
        <hr>
        <p><strong>Calculation Summary</strong></p>
        <p>T = K × D × F</p>
        <p>T = ${nutFactor} × ${boltDiameter} ${diameterUnit} × ${clampLoad} ${loadUnit}</p>
        <p>T = ${nutFactor} × ${formattedDiameterM} m × ${formattedLoadN} N</p>
        <p>= <strong>${formattedTorqueNm} N·m</strong></p>
        <p>= <strong>${formattedOutput} ${outputUnit}</strong></p>
    `;
    window.FormulaFoundryDecisionPage?.publish({ loadN, unit: loadUnit, torque: output, torqueUnit: outputUnit });
    window.FormulaFoundryCalculatorDiagramPage?.publish({ torque: output, torqueUnit: outputUnit });
}

function updateDiameterDisplay() {
    const boltDiameter = getBoltDiameterFromSelection();
    const unitSystem = unitSystemSelect.value;

    if (boltDiameter) {
        diameterDisplay.textContent = boltDiameter.toFixed(3);
    } else {
        diameterDisplay.textContent = "--";
    }
}

function resetBoltTorqueCalculator() {
    window.FormulaFoundryDecisionPage?.reset();
    boltSizeSelect.value = "";
    clampLoadInput.value = "";
    nutFactorInput.value = "0.20";
    diameterDisplay.textContent = "--";
    resultPanel.innerHTML = "Ready to calculate.";
}

function resetTorqueCalculator() {
    resetBoltTorqueCalculator();
}

// Initialize on page load
document.addEventListener("DOMContentLoaded", function() {
    populateBoltSizes();
});
