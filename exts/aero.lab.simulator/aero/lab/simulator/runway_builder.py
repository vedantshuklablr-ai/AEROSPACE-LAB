"""Procedural airfield, lighting, apron and tower."""
from pxr import Gf, UsdGeom, UsdLux
from .usd_utils import ROOT, box, cylinder, xform
from .twin_materials import physics_material, bind_physics

AIRFIELD = ROOT + "/Airfield"


def build(stage):
    a = AIRFIELD
    # One continuous collider supports the factory, taxiway and runway.
    ground = box(stage, a+"/Ground", (0, 15, -.55), (340, 190, 1), "grass", collision=True)
    bind_physics(ground.GetPrim(), physics_material(stage, "Airfield", .75, .6))
    box(stage, a+"/Runway", (0, 0, -.025), (120, 14, .05), "asphalt")
    for side, y in enumerate((-6.6, 6.6)):
        box(stage, a+f"/Edge{side}", (0, y, .012), (118, .16, .02), "white")
    for x in range(-42, 43, 6):
        box(stage, a+f"/Center{x+50}", (x, 0, .018), (3, .18, .025), "white")
    for end in (-1, 1):
        for j in range(8):
            y = -5.25+j*1.5
            box(stage, a+f"/Threshold{end+1}_{j}", (end*55, y, .02),
                (4, .65, .025), "white")
        for x in (39, 44):
            for y in (-4, 4):
                box(stage, a+f"/Touch{end+1}_{x}_{int(y+4)}",
                    (end*x, y, .02), (2, .7, .025), "white")
    for i in range(21):
        x = -60+i*6
        for side in (-1, 1):
            cylinder(stage, a+f"/EdgeLight{i}_{side+1}", (x, side*7.4, .12),
                     .13, .2, "white", emission=8)
    for end in (-1, 1):
        for i in range(9):
            y = -6+i*1.5
            cylinder(stage, a+f"/ThresholdLight{end+1}_{i}", (end*59, y, .12),
                     .15, .2, "green", emission=10)
            cylinder(stage, a+f"/EndLight{end+1}_{i}", (end*60.8, y, .12),
                     .15, .2, "red", emission=10)
        for j in range(3):
            for i in range(3):
                cylinder(stage, a+f"/Approach{end+1}_{j}_{i}",
                         (end*(63+j*3), (i-1)*1.5, .12), .13, .2, "white", emission=8)
    # Seven-segment runway designators, facing the respective approach.
    segments = {
        "a": (0, 1.5, 1.4, .22), "b": (.7, .75, .22, 1.5),
        "c": (.7, -.75, .22, 1.5), "d": (0, -1.5, 1.4, .22),
        "e": (-.7, -.75, .22, 1.5), "f": (-.7, .75, .22, 1.5),
        "g": (0, 0, 1.4, .22),
    }
    digits = {"0": "abcdef", "9": "abcdfg", "2": "abged", "7": "abc"}
    for end, text in ((-1, "09"), (1, "27")):
        for j, digit in enumerate(text):
            for s in digits[digit]:
                u, v, w, h = segments[s]
                # Local horizontal maps to Y and local vertical to X.
                x = end*48 + end*v
                y = end*((j-.5)*2.3+u)
                box(stage, a+f"/Number{end+1}_{j}_{s}", (x, y, .035),
                    (h, w, .02), "white")
    # Taxiway joins the rollout door to the runway at its west end.
    box(stage, a+"/TaxiNorth", (-51, 42, -.02), (20, 9, .06), "asphalt")
    box(stage, a+"/TaxiSouth", (-42, 21, -.02), (9, 42, .06), "asphalt")
    box(stage, a+"/TaxiLineN", (-51, 42, .025), (20, .15, .02), "yellow")
    box(stage, a+"/TaxiLineS", (-42, 21, .03), (.15, 42, .02), "yellow")
    box(stage, a+"/Apron", (-25, 25, -.03), (25, 20, .07), "floor")
    for i in range(3):
        x = -34+i*8
        box(stage, a+f"/Parking{i}", (x, 25, .025), (.14, 15, .02), "yellow")
    box(stage, a+"/TowerBase", (-12, 36, .4), (7, 7, .8), "floor")
    box(stage, a+"/TowerShaft", (-12, 36, 5), (3, 3, 10), "wall")
    box(stage, a+"/TowerCab", (-12, 36, 11), (6, 6, 3), "glass")
    box(stage, a+"/TowerRoof", (-12, 36, 12.7), (7, 7, .5), "roof")
    beacon = xform(stage, a+"/Beacon", (-12, 36, 13.2))
    beacon.AddRotateZOp().Set(0)
    box(stage, a+"/Beacon/Lamp", (.6, 0, 0), (1, .4, .35), "green", 10)
    cylinder(stage, a+"/WindPole", (10, 13, 3), .09, 6, "steel")
    sock = xform(stage, a+"/Windsock", (10, 13, 6))
    sock.AddRotateZOp().Set(0)
    cylinder(stage, a+"/Windsock/Sock", (1, 0, 0), .28, 2, "orange", "X")
    sun = UsdLux.DistantLight.Define(stage, a+"/Sun")
    sun.CreateIntensityAttr(2500)
    sun.AddRotateXYZOp().Set(Gf.Vec3f(35, -35, 0))
    return a
