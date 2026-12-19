"""Procedural civilian aircraft. Local +X is forward and +Z is up."""
from pxr import Gf, UsdGeom, UsdPhysics
from .usd_utils import ROOT, box, cylinder, mesh, prism, xform
from .controllers.flight_physics import AIRFRAMES, diagonal_inertia
from .twin_materials import physics_material, bind_physics

FLEET = ("Jet Trainer", "Twin-Prop", "eVTOL")
AIRCRAFT = ROOT + "/Fleet/Selected"


def fuselage(stage, path, length, radius, color):
    points = []
    stations = [(-0.5, 0.12), (-0.36, 0.65), (-0.15, 1.0),
                (0.24, 1.0), (0.42, 0.65), (0.5, 0.08)]
    import math
    for x, r in stations:
        for j in range(12):
            a = 2*math.pi*j/12
            points.append((length*x, radius*r*math.cos(a), radius*r*math.sin(a)))
    faces = [[i*12+j, i*12+(j+1)%12, (i+1)*12+(j+1)%12, (i+1)*12+j]
             for i in range(len(stations)-1) for j in range(12)]
    faces += [list(reversed(range(12))), list(range(60, 72))]
    return mesh(stage, path, points, faces, color)


def model(stage, path, kind, position=(0, 0, 1.15), rigid=False):
    if kind not in FLEET:
        raise ValueError(kind)
    root = xform(stage, path, position)
    length = 8.0 if kind == "Jet Trainer" else 9.0
    radius = 0.68 if kind == "Jet Trainer" else 0.75
    fuselage(stage, path + "/Fuselage", length, radius, "white")
    box(stage, path + "/Canopy", (length*.20, 0, radius*.72),
        (1.8, .95, .55), "glass")
    span = 4.1 if kind == "Jet Trainer" else 5.0
    z = .18 if kind == "Jet Trainer" else .65
    for sign, side in ((-1, "R"), (1, "L")):
        sweep = 1.2 if kind == "Jet Trainer" else .25
        prism(stage, path + "/Wing" + side,
              [(1, sign*.3, z), (-1.2, sign*.3, z),
               (-1.2-sweep, sign*span, z+.12),
               (.1-sweep, sign*span, z+.12)], .16, "white")
        prism(stage, path + "/Tailplane" + side,
              [(-length*.30, 0, .3), (-length*.48, 0, .3),
               (-length*.48, sign*1.65, .4),
               (-length*.39, sign*1.65, .4)], .1, "blue")
    mesh(stage, path + "/Fin",
         [(-length*.48, 0, .25), (-length*.24, 0, .35),
          (-length*.39, 0, 2.1), (-length*.49, 0, 2.1)],
         [[0, 1, 2, 3]], "blue")
    for i, (x, y) in enumerate(((2.1, 0), (-1.3, -1.1), (-1.3, 1.1))):
        box(stage, path + f"/Strut{i}", (x, y, -.76), (.12, .12, .65), "steel")
        cylinder(stage, path + f"/Wheel{i}", (x, y, -1.02), .17, .13, "dark", "Y")
    if kind == "Twin-Prop":
        for side, y in (("L", 2.4), ("R", -2.4)):
            cylinder(stage, path + "/Nacelle" + side, (.25, y, .55), .31, 1.8, "white", "X")
            rotor = xform(stage, path + "/Rotor" + side, (1.2, y, .55))
            rotor.AddRotateXOp().Set(0.0)
            box(stage, path + "/Rotor" + side + "/Blade", (0, 0, 0),
                (.05, .13, 2.0), "dark")
    if kind == "eVTOL":
        for i, (x, y) in enumerate(((-1.4, -3), (-1.4, 3), (1.1, -3), (1.1, 3))):
            cylinder(stage, path + f"/Motor{i}", (x, y, .85), .25, .35, "steel")
            tilt = xform(stage, path + f"/Tilt{i}", (x, y, 1.1))
            tilt.AddRotateYOp().Set(0.0)
            rotor = xform(stage, path + f"/Tilt{i}/Rotor")
            rotor.AddRotateZOp().Set(0.0)
            box(stage, path + f"/Tilt{i}/Rotor/Blade", (0, 0, 0), (1.8, .12, .04), "dark")
    if rigid:
        UsdPhysics.RigidBodyAPI.Apply(root.GetPrim())
        mass = UsdPhysics.MassAPI.Apply(root.GetPrim())
        mass.CreateMassAttr(AIRFRAMES[kind]["mass"])
        mass.CreateDiagonalInertiaAttr(Gf.Vec3f(*diagonal_inertia(kind)))
        mass.CreateCenterOfMassAttr(Gf.Vec3f(0, 0, 0))
        # Invisible convex proxies keep collision cost low.
        for name, pos, size in (
            ("Hull", (0, 0, 0), (length*.8, radius*1.5, radius*1.5)),
        ):
            proxy = box(stage, path + "/Collision" + name, pos, size, "dark", collision=True)
            UsdGeom.Imageable(proxy.GetPrim()).MakeInvisible()
        tire = physics_material(stage, "Tire", .8, .65)
        for i, (x, y) in enumerate(((2.1, 0), (-1.3, -1.1), (-1.3, 1.1))):
            wheel = cylinder(stage, path+f"/WheelCollider{i}", (x, y, -1.02),
                             .17, .13, "dark", "Y")
            UsdPhysics.CollisionAPI.Apply(wheel.GetPrim())
            bind_physics(wheel.GetPrim(), tire)
            UsdGeom.Imageable(wheel.GetPrim()).MakeInvisible()
        for name, pos in (("Chase", (-12, -6, 5)), ("Cockpit", (2.3, 0, .95))):
            cam = UsdGeom.Camera.Define(stage, path + "/Cameras/" + name)
            cam.AddTranslateOp().Set(Gf.Vec3d(*pos))
            # USD cameras look along -Z with +Y up. Aircraft looks along +X.
            rotation = Gf.Matrix4d().SetLookAt(
                Gf.Vec3d(*pos), Gf.Vec3d(pos[0]+10, pos[1]+(4 if name=="Chase" else 0),
                                        pos[2]-(3 if name=="Chase" else 0)),
                Gf.Vec3d(0, 0, 1)).GetInverse()
            rotation.SetRow(3, Gf.Vec4d(0, 0, 0, 1))
            cam.AddTransformOp().Set(rotation)
            cam.CreateFocalLengthAttr(24)
    return root
