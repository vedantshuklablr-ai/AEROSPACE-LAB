"""Engineering estimates for civilian aircraft, in SI units.

These coefficients require calibration against the particular airframe.
Body +X is forward and +Z is up.
"""
import math
import numpy as np

AIRFRAMES = {
    "Jet Trainer": dict(mass=900., length=8., span=8.2, area=18., cd0=.035, k=.065),
    "Twin-Prop": dict(mass=1400., length=9., span=10., area=25., cd0=.045, k=.06),
    "eVTOL": dict(mass=750., length=9., span=10., area=20., cd0=.05, k=.07),
}


def diagonal_inertia(kind):
    a = AIRFRAMES[kind]
    m, length, span = a["mass"], a["length"], a["span"]
    # Uniform equivalent box, with a 1.5 m vertical extent.
    return (m*(span**2+1.5**2)/12, m*(length**2+1.5**2)/12,
            m*(length**2+span**2)/12)


def aerodynamic_force(kind, rotation, velocity, wind, density=1.225):
    """World-frame lift and drag using a bounded quasi-steady polar."""
    a = AIRFRAMES[kind]
    air = np.asarray(velocity)-np.asarray(wind)
    speed = float(np.linalg.norm(air))
    if speed < .1:
        return np.zeros(3)
    body_air = rotation.T @ air
    alpha = math.atan2(-body_air[2], max(body_air[0], .1))
    cl = float(np.clip(.35+3.8*alpha, -1.2, 1.5))
    # Reduce lift in reverse flow and beyond the nominal stall angle.
    cl *= max(0., min(1., (1.1-abs(alpha))/.6))
    cd = a["cd0"] + a["k"]*cl*cl
    q_area = .5*density*speed*speed*a["area"]
    drag = -q_area*cd*air/speed
    lift_dir = rotation[:, 2] - air*(np.dot(rotation[:, 2], air)/(speed*speed))
    length = np.linalg.norm(lift_dir)
    lift = q_area*cl*lift_dir/max(length, 1e-8)
    return lift+drag
