"""High-bay factory and three assembly stations."""
from .usd_utils import ROOT, box, rect_light, xform
from .aircraft_builder import model

FACTORY = ROOT + "/Factory"
STATIONS = ((-100, 42, 1.15), (-85, 42, 1.15), (-70, 42, 1.15))


def build(stage):
    f = FACTORY
    box(stage, f+"/Floor", (-84, 42, -.12), (48, 24, .24), "floor")
    for y in (30, 54):
        box(stage, f+f"/Wall{y}", (-84, y, 7), (48, .3, 14), "wall", collision=True)
    box(stage, f+"/Back", (-108, 42, 7), (.3, 24, 14), "wall", collision=True)
    for y in (32, 52):
        box(stage, f+f"/DoorJamb{y}", (-60, y, 7), (.4, 4, 14), "steel", collision=True)
    box(stage, f+"/DoorHeader", (-60, 42, 11.5), (.4, 16, 5), "steel")
    box(stage, f+"/Roof", (-84, 42, 14), (48, 24, .25), "roof")
    for i, x in enumerate(range(-108, -59, 6)):
        for y in (30.4, 53.6):
            box(stage, f+f"/Pillar{i}_{int(y)}", (x, y, 7), (.3, .4, 14), "steel")
        box(stage, f+f"/Truss{i}", (x, 42, 13.3), (.22, 23, .35), "steel")
        rect_light(stage, f+f"/Light{i}", (x, 42, 12.8), 2.5, 1.2, 1800)
    for i in range(25):
        box(stage, f+f"/GridX{i}", (-108+i*2, 42, .006), (.025, 23, .008), "steel")
    for i in range(13):
        box(stage, f+f"/GridY{i}", (-84, 30+i*2, .008), (48, .025, .008), "steel")
    for y in (34, 50):
        box(stage, f+f"/Safety{y}", (-84, y, .025), (48, .18, .015), "yellow")
    for i, (x, _, _) in enumerate(STATIONS):
        for y in (36, 48):
            box(stage, f+f"/Station{i}Mark{y}", (x, y, .03), (8, .14, .02), "orange")
        box(stage, f+f"/Conveyor{i}", (x, 42, .06), (9, 2, .12), "dark")
    for y in (32, 52):
        box(stage, f+f"/Rail{y}", (-84, y, 11.7), (46, .25, .3), "steel")
    crane = xform(stage, f+"/Gantry", (-85, 42, 11.4))
    box(stage, f+"/Gantry/Bridge", (0, 0, 0), (.65, 20, .55), "yellow")
    box(stage, f+"/Gantry/Hoist", (0, 0, -1.1), (.8, .8, 2), "steel")
    base = xform(stage, f+"/InspectionArm", (-85, 36, .2))
    box(stage, f+"/InspectionArm/Base", (0, 0, .4), (1.1, 1.1, .8), "orange")
    joint = xform(stage, f+"/InspectionArm/Joint", (0, 0, .8))
    joint.AddRotateXOp().Set(0)
    box(stage, f+"/InspectionArm/Joint/Link", (0, 0, 1.5), (.35, .35, 3), "orange")
    tip = xform(stage, f+"/InspectionArm/Joint/Tip", (0, 0, 3))
    tip.AddRotateXOp().Set(0)
    box(stage, f+"/InspectionArm/Joint/Tip/Probe", (0, 0, .8), (.25, .25, 1.6), "steel")
    for i in range(3):
        model(stage, f+f"/Assembly/Vehicle{i}", "Jet Trainer", STATIONS[i])
    return f
