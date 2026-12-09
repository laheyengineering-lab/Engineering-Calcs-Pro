"""Independent exact-arithmetic workshop worksheet. Run with python3; no app imports."""
from fractions import Fraction as F

floor = 10 * 8
volume = floor * F(5, 2)
opaque = 2 * (10 + 8) * F(5, 2) - 4 * 2 * F(3, 2) - 1 * 2
common = F(13, 100) + F("0.0125") / F("0.25") + F(4, 100)
cavity = common + F("0.1") / F("0.04")
upgrade = common + F("0.2") / F("0.04")
framing = common + F("0.1") / F("0.12")
u_parallel = F("0.85") / cavity + F("0.15") / framing

# Work in m³ per hour and watts. Delivered energy is independently in Wh.
other_transmission = 12 * F("1.6") * 30 + 2 * 2 * 30 + floor * (F("0.2") * 30 + F("0.3") * 10)
infiltration = F("1.2") * 1005 * 30 * volume / 2 / 3600
ventilation = F("1.2") * 1005 * 30 * 60 * F("0.25") / 3600
fixed = other_transmission + infiltration + ventilation
a = fixed + opaque * 30 / cavity
b = fixed + opaque * 30 / upgrade
assert a == F(231879, 68) and b == F(1046969, 348)
assert u_parallel == F(575, 1264)
for name, value in {
    "Opaque area": opaque, "Volume": volume, "R cavity": cavity, "U cavity": 1/cavity,
    "Wall W": a-fixed, "Transmission W": a-infiltration-ventilation,
    "Infiltration W": infiltration, "Recovered ventilation W": ventilation,
    "Heating W": a, "Heating BTU/h (IT)": a*3600/F("1055.05585262"), "24 h kWh": a*24/1000,
    "Upgrade R": upgrade, "Upgrade wall W": b-fixed, "Upgrade total W": b,
    "Reduction W": a-b, "Reduction %": (a-b)*100/a, "R framing": framing,
    "U parallel": u_parallel, "R parallel": 1/u_parallel,
    "Parallel increase %": (u_parallel*cavity-1)*100, "Parallel building W": fixed+opaque*30*u_parallel,
}.items():
    print(f"{name:26} {float(value):.10f}")
