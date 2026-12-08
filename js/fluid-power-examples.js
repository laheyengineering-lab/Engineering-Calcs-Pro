// These are fixed worked solutions. The model editor constructs the two input
// sets independently and the known-answer tests verify their solved values.
(function () {
    "use strict";
    const host = document.getElementById("fluidPowerExamples");
    if (!host) return;
    host.innerHTML = String.raw`
<details id="hydraulic-example">
  <summary>Hydraulic indexing slide · force, return flow and shaft duty</summary>
  <button type="button" data-example="hydraulic">Load hydraulic example</button>
  <h3>Given</h3>
  <p>A double-acting slide has a 50 mm bore, 20 mm rod and 150 mm stroke. In both directions the working chamber is at 6 MPa gauge and the opposing chamber at 0.3 MPa gauge. The slide extends in 0.5 s, dwells for 0.3 s, returns in 0.4 s and dwells for 0.3 s. The supply line loses 0.5 MPa. Pump inlet pressure is zero gauge and pump efficiency is 80%. Friction and external force requirements are zero.</p>
  <h3>Find</h3><p>Available force in each travel direction, both port flows, uninterrupted cycle rate, pump shaft duty and motion-related shaft energy.</p>
  <h3>Solution</h3>
  <p>Use millimetres and MPa for the pressure forces (1 MPa = 1 N/mm²). The piston rod displaces part of the rod-side volume.</p>
  <div class="formula-box">\[\begin{aligned}
  A_p &= \pi(50)^2/4=1963.495408\ \mathrm{mm^2}\\
  A_r &= \pi(20)^2/4=314.159265\ \mathrm{mm^2}\\
  A_a &= A_p-A_r=1649.336143\ \mathrm{mm^2}\\
  V_c &= A_p(150)/10^6=0.294524311\ \mathrm L\\
  V_a &= A_a(150)/10^6=0.247400421\ \mathrm L
  \end{aligned}\]</div>
  <p>Take force as positive along each commanded stroke. The opposing pressure acts on a different effective area in each direction.</p>
  <div class="formula-box">\[\begin{aligned}
  F_e &= 6A_p-0.3A_a=11286.1716\ \mathrm N\\
  F_r &= 6A_a-0.3A_p=9306.9682\ \mathrm N\\
  T &=0.5+0.3+0.4+0.3=1.5\ \mathrm s\\
  n &=60/1.5=40\ \mathrm{cycles/min}\\
  f_{motion}&=(0.5+0.4)/1.5=0.60
  \end{aligned}\]</div>
  <div class="formula-box">\[\begin{aligned}
  v_e&=0.15/0.5=0.30\ \mathrm{m/s}\\
  |v_r|&=0.15/0.4=0.375\ \mathrm{m/s}\\
  Q_{e,in}&=60V_c/0.5=35.3429174\ \mathrm{L/min}\\
  Q_{e,out}&=60V_a/0.5=29.6880506\ \mathrm{L/min}\\
  Q_{r,in}&=60V_a/0.4=37.1100632\ \mathrm{L/min}\\
  Q_{r,out}&=60V_c/0.4=44.1786467\ \mathrm{L/min}
  \end{aligned}\]</div>
  <p>Pump discharge pressure includes the supply-line loss. Opposing chamber pressure has already entered the force calculation. With MPa and L/s, pressure times flow gives kW.</p>
  <div class="formula-box">\[\begin{aligned}
  \Delta p_p&=6+0.5-0=6.5\ \mathrm{MPa}\\
  P_{s,e}&=6.5(35.3429174/60)/0.80=4.7860201\ \mathrm{kW}\\
  P_{s,r}&=6.5(37.1100632/60)/0.80=5.0253211\ \mathrm{kW}\\
  E_{motion}&=4.7860201(0.5)+5.0253211(0.4)\\
  &=4.4031385\ \mathrm{kJ/cycle}\\
  \overline P_{motion}&=4.4031385/1.5=2.9354256\ \mathrm{kW}
  \end{aligned}\]</div>
  <h3>Result</h3><p>Available forces are 11.2862 kN extending and 9.3070 kN retracting. On return, each millimetre of piston travel displaces more liquid from the cap chamber than enters the annulus. The return path must pass 44.1786 L/min at the specified speed. Peak moving-stage shaft duty is 5.02532 kW.</p>
  <p><strong>Motion-only basis.</strong> The 2.93543 kW average spreads moving-stage shaft work over the full cycle. Actual power during dwell depends on standby, bypass, holding leakage and pump controls. The example supplies no dwell power model.</p>
</details>
<details id="pneumatic-example">
  <summary>Pneumatic transfer slide · directional force and reference-air demand</summary>
  <button type="button" data-example="pneumatic">Load pneumatic example</button>
  <h3>Given</h3><p>A 50 mm bore, 20 mm rod cylinder travels 150 mm. Extension, extended dwell, retraction and retracted dwell take 0.5, 0.3, 0.4 and 0.3 s. Both strokes use 600 kPa gauge working pressure and 50 kPa gauge opposing pressure. Atmospheric and reference absolute pressures are each explicitly set to 101.325 kPa. Operating and reference temperatures are each 293.15 K. Friction and external force requirements are zero.</p>
  <h3>Find</h3><p>Available directional forces, swept-chamber air per stroke and cycle expressed at reference conditions, and stroke-average and cycle-average reference flow.</p>
  <h3>Solution</h3>
  <div class="formula-box">\[\begin{aligned}
  A_p &=\pi(50)^2/4=1963.495408\ \mathrm{mm^2}\\
  A_a &=\pi(50^2-20^2)/4=1649.336143\ \mathrm{mm^2}\\
  F_e &=0.6A_p-0.05A_a=1095.630438\ \mathrm N\\
  F_r &=0.6A_a-0.05A_p=891.426915\ \mathrm N
  \end{aligned}\]</div>
  <p>Use absolute pressure and kelvin in the ideal-gas conversion. A litre of air in the working chamber corresponds to several litres at the reference pressure.</p>
  <div class="formula-box">\[\begin{aligned}
  p_{abs}&=p_{atm}+p_g=101.325+600=701.325\ \mathrm{kPa}\\
  \beta &= (701.325/101.325)(293.15/293.15)\\
  V_{e,ref}&=(1963.495408)(150)\beta/10^6=2.038561684\ \mathrm L\\
  V_{r,ref}&=(1649.336143)(150)\beta/10^6=1.712391814\ \mathrm L\\
  V_{cycle,ref}&=2.038561684+1.712391814=3.750953498\ \mathrm L
  \end{aligned}\]</div>
  <div class="formula-box">\[\begin{aligned}
  \overline Q_{e,ref}&=60(2.038561684)/0.5=244.6274020\ \mathrm{L/min}\\
  \overline Q_{r,ref}&=60(1.712391814)/0.4=256.8587722\ \mathrm{L/min}\\
  \overline Q_{cycle,ref}&=60(3.750953498)/1.5=150.0381399\ \mathrm{L/min}
  \end{aligned}\]</div>
  <h3>Result</h3><p>The actuator supplies 1095.63 N extending and 891.43 N retracting under the imposed pressures. It requires 3.75095 L per cycle at 101.325 kPa absolute and 293.15 K. The uninterrupted average is 150.038 L/min at those same conditions. The two moving-stage values are averages over the specified travel times. Instantaneous valve flow and achievable speed require a filling and exhaust model.</p>
  <p>The estimate covers swept chambers. Dead volume, line and valve volume, initial pressurization, residual gas, leakage, choked flow and thermal transients are excluded.</p>
</details>
<details id="rod-example">
  <summary>Rod under compression · ideal Euler check</summary>
  <h3>Given</h3><p>Consider the 20 mm solid rod separately. Specify 1.000 m unsupported length between ideal pinned ends and 3000 N compressive design load. Use example steel properties E = 200 GPa and yield strength 250 MPa from the shared A36 reference. Actual rod product properties and mounting restraints require independent confirmation.</p>
  <h3>Find</h3><p>Nominal direct stress, effective slenderness, ideal Euler critical load and ratios to the specified demand.</p>
  <h3>Solution</h3>
  <div class="formula-box">\[\begin{aligned}
  A &= \pi(20)^2/4=314.159265\ \mathrm{mm^2}\\
  I &= \pi(20)^4/64=7853.981634\ \mathrm{mm^4}\\
  r &=\sqrt{I/A}=5.000\ \mathrm{mm}\\
  L_e &=1.0(1000)=1000\ \mathrm{mm},\quad L_e/r=200\\
  \sigma&=3000/314.159265=9.549297\ \mathrm{MPa}\\
  P_{cr}&=\pi^2(200000)(7853.981634)/1000^2\\
  &=15503.13834\ \mathrm N\\
  \sigma_{cr}&=15503.13834/314.159265=49.34802\ \mathrm{MPa}\\
  P_{cr}/P&=15503.13834/3000=5.167713\\
  S_y/\sigma&=250/9.549297=26.17994
  \end{aligned}\]</div>
  <h3>Result</h3><p>Euler critical stress lies below the specified yield strength for this slender ideal column. The 5.168 critical-load ratio assumes straightness, concentric compression and ideal end restraint. Real-cylinder guides, eccentricity, side loading, inelasticity, thread roots, rod ends, mounting strength and fatigue require separate checks. Unsupported length and compression are independent inputs.</p>
</details>`;
})();
