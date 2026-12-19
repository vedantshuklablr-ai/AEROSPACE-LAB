"""Timeline-driven factory machinery and assembly progression."""
import math
from pxr import Gf, UsdGeom
from ..factory_builder import FACTORY, STATIONS
from ..runway_builder import AIRFIELD


class FactoryOps:
    def __init__(self):
        self.enabled = False
        self.elapsed = 0.0

    def update(self, stage, dt):
        if dt <= 0:
            return
        self.elapsed += min(dt, .1)
        t = self.elapsed
        def prim(path):
            return stage.GetPrimAtPath(path)
        def attr(path, name, value):
            p = prim(path)
            if p:
                p.GetAttribute(name).Set(value)
        attr(AIRFIELD+"/Beacon", "xformOp:rotateZ", (t*110) % 360)
        if not self.enabled:
            return
        attr(FACTORY+"/Gantry", "xformOp:translate",
             Gf.Vec3d(-85+19*math.sin(t*.23), 42, 11.4))
        attr(FACTORY+"/InspectionArm/Joint", "xformOp:rotateX", 35+28*math.sin(t*1.4))
        attr(FACTORY+"/InspectionArm/Joint/Tip", "xformOp:rotateX", 30*math.cos(t*1.4))
        cycle = t % 12
        u = max(0, min(1, (cycle-5)/7))
        u = u*u*(3-2*u)
        for i in range(3):
            x = STATIONS[i][0]+15*u
            path = FACTORY+f"/Assembly/Vehicle{i}"
            attr(path, "xformOp:translate", Gf.Vec3d(x, 42, 1.15))
            p = prim(path)
            if p:
                image = UsdGeom.Imageable(p)
                if x > -61:
                    image.MakeInvisible()
                else:
                    image.MakeVisible()

    def reset(self):
        self.enabled = False
        self.elapsed = 0.0
