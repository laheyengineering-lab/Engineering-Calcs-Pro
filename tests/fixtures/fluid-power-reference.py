"""Independent worked-example worksheet. Run with Python 3, without application code."""
from decimal import Decimal, getcontext

getcontext().prec = 45
D = Decimal
pi = D("3.1415926535897932384626433832795028841971693993751")
bore, rod, stroke = D(50), D(20), D(150)  # mm
full_area = pi * bore**2 / 4
rod_area = pi * rod**2 / 4
annulus = full_area - rod_area
chambers = [full_area * stroke / 10**6, annulus * stroke / 10**6]  # L
times = [D(".5"), D(".4")]
period = sum(times) + D(".6")
inlet = [v / t for v, t in zip(chambers, times)]  # L/s
outlet = [v / t for v, t in zip(reversed(chambers), times)]


def directional_forces(working, opposing):
    # Start with the pressure difference on full bore, then correct the rod area.
    full_balance = (working - opposing) * full_area  # MPa × mm² = N
    return full_balance + opposing * rod_area, full_balance - working * rod_area


def verify(label, value, published):
    rounded = value.quantize(D(published))
    assert rounded == D(published), (label, value, published)
    print(f"{label:<38} {rounded}")


verify("Piston area (mm²)", full_area, "1963.495408")
verify("Annular area (mm²)", annulus, "1649.336143")
verify("Cap volume (L)", chambers[0], "0.294524311")
verify("Annular volume (L)", chambers[1], "0.247400421")
forces = directional_forces(D(6), D(".3"))
verify("Extension (kN)", forces[0] / 1000, "11.2861716")
verify("Retraction (kN)", forces[1] / 1000, "9.3069682")
verify("Extension inlet (L/min)", inlet[0] * 60, "35.3429174")
verify("Extension outlet (L/min)", outlet[0] * 60, "29.6880506")
verify("Retraction inlet (L/min)", inlet[1] * 60, "37.1100632")
verify("Retraction outlet (L/min)", outlet[1] * 60, "44.1786467")
verify("Cycle duration (s)", period, "1.5")
verify("Production (cycles/min)", 60 / period, "40")
rise = D(6) + D(".5") - 0
shaft_work = rise * sum(chambers) / D(".80")  # MPa × L = kJ
verify("Pump differential (MPa)", rise, "6.5")
verify("Extension shaft power (kW)", rise * inlet[0] / D(".80"), "4.7860201")
verify("Retraction shaft power (kW)", rise * inlet[1] / D(".80"), "5.0253211")
verify("Motion shaft work (kJ)", shaft_work, "4.4031385")
verify("Motion shaft average (kW)", shaft_work / period, "2.9354256")

forces = directional_forces(D(".6"), D(".05"))
verify("Air extension (N)", forces[0], "1095.630438")
verify("Air retraction (N)", forces[1], "891.426915")
absolute = D(101325) + D(600000)
verify("Working absolute pressure (Pa)", absolute, "701325")
# Introduce moles as an intermediate. Pa × L / (J/mol/K × K) needs 10^-3.
gas_constant = D("8.31446261815324")
moles = [absolute * v / 1000 / gas_constant / D("293.15") for v in chambers]
reference = [n * gas_constant * D("293.15") / D(101325) * 1000 for n in moles]
verify("Air per cycle (L ref)", sum(reference), "3.750953498")
verify("Full-cycle demand (L/min ref)", sum(reference) * 60 / period, "150.0381399")
verify("Extension mean (L/min ref)", reference[0] * 60 / times[0], "244.6274020")
verify("Retraction mean (L/min ref)", reference[1] * 60 / times[1], "256.8587722")

inertia = pi * rod**4 / 64
radius = (inertia / rod_area).sqrt()
stress = 3000 / rod_area
slenderness = 1000 / radius  # pinned–pinned, actual unsupported length 1000 mm
critical_stress = pi**2 * 200000 / slenderness**2  # MPa
critical_load = critical_stress * rod_area
verify("Rod inertia (mm⁴)", inertia, "7853.981634")
verify("Radius of gyration (mm)", radius, "5.000")
verify("Slenderness", slenderness, "200")
verify("Direct stress (MPa)", stress, "9.549297")
verify("Euler load (N)", critical_load, "15503.13834")
verify("Euler critical stress (MPa)", critical_stress, "49.34802")
verify("Euler / compressive demand", critical_load / 3000, "5.167713")
verify("Yield / nominal stress", 250 / stress, "26.17994")
