"""Small procedural USD authoring helpers. All dimensions are metres."""
from pxr import Gf, Sdf, UsdGeom, UsdLux, UsdPhysics, UsdShade, Vt

ROOT = "/World/AeroLab/Operations"
COLORS = {
    "steel": (0.22, 0.29, 0.36), "wall": (0.42, 0.49, 0.55),
    "roof": (0.12, 0.19, 0.25), "glass": (0.08, 0.33, 0.43),
    "floor": (0.21, 0.24, 0.27), "asphalt": (0.075, 0.085, 0.10),
    "white": (0.9, 0.92, 0.88), "yellow": (1.0, 0.65, 0.04),
    "orange": (0.9, 0.24, 0.035), "blue": (0.06, 0.28, 0.65),
    "dark": (0.035, 0.045, 0.06), "grass": (0.18, 0.28, 0.17),
    "red": (0.9, 0.025, 0.015), "green": (0.015, 0.8, 0.25),
}


def xform(stage, path, position=(0, 0, 0)):
    obj = UsdGeom.Xform.Define(stage, path)
    obj.AddTranslateOp().Set(Gf.Vec3d(*position))
    return obj


def material(stage, color, emission=0.0):
    name = color + ("_lit" if emission else "")
    path = ROOT + "/Materials/" + name
    existing = stage.GetPrimAtPath(path)
    if existing:
        return UsdShade.Material(existing)
    rgb = Gf.Vec3f(*COLORS[color])
    mat = UsdShade.Material.Define(stage, path)
    shader = UsdShade.Shader.Define(stage, path + "/Surface")
    shader.CreateIdAttr("UsdPreviewSurface")
    shader.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).Set(rgb)
    shader.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(0.45)
    if emission:
        shader.CreateInput("emissiveColor", Sdf.ValueTypeNames.Color3f).Set(rgb * emission)
    mat.CreateSurfaceOutput().ConnectToSource(shader.ConnectableAPI(), "surface")
    return mat


def finish(stage, prim, color, emission=0.0):
    prim.CreateDisplayColorAttr([Gf.Vec3f(*COLORS[color])])
    UsdShade.MaterialBindingAPI.Apply(prim.GetPrim()).Bind(material(stage, color, emission))
    return prim


def box(stage, path, position, size, color, emission=0.0, collision=False):
    obj = UsdGeom.Cube.Define(stage, path)
    obj.CreateSizeAttr(1.0)
    obj.AddTranslateOp().Set(Gf.Vec3d(*position))
    obj.AddScaleOp().Set(Gf.Vec3f(*size))
    finish(stage, obj, color, emission)
    if collision:
        UsdPhysics.CollisionAPI.Apply(obj.GetPrim())
    return obj


def cylinder(stage, path, position, radius, height, color, axis="Z", emission=0):
    obj = UsdGeom.Cylinder.Define(stage, path)
    obj.CreateRadiusAttr(radius)
    obj.CreateHeightAttr(height)
    obj.CreateAxisAttr(axis)
    obj.AddTranslateOp().Set(Gf.Vec3d(*position))
    finish(stage, obj, color, emission)
    return obj


def mesh(stage, path, points, faces, color):
    obj = UsdGeom.Mesh.Define(stage, path)
    obj.CreatePointsAttr([Gf.Vec3f(*p) for p in points])
    obj.CreateFaceVertexCountsAttr([len(f) for f in faces])
    obj.CreateFaceVertexIndicesAttr([i for f in faces for i in f])
    obj.CreateSubdivisionSchemeAttr("none")
    obj.CreateDoubleSidedAttr(True)
    finish(stage, obj, color)
    return obj


def prism(stage, path, outline, thickness, color):
    n = len(outline)
    pts = [(x, y, z-thickness/2) for x, y, z in outline]
    pts += [(x, y, z+thickness/2) for x, y, z in outline]
    faces = [list(reversed(range(n))), list(range(n, 2*n))]
    faces += [[i, (i+1) % n, (i+1) % n+n, i+n] for i in range(n)]
    return mesh(stage, path, pts, faces, color)


def rect_light(stage, path, position, width, height, intensity):
    light = UsdLux.RectLight.Define(stage, path)
    light.CreateWidthAttr(width)
    light.CreateHeightAttr(height)
    light.CreateIntensityAttr(intensity)
    light.AddTranslateOp().Set(Gf.Vec3d(*position))
    return light


def camera(stage, path, eye, target, focal=28.0):
    cam = UsdGeom.Camera.Define(stage, path)
    transform = Gf.Matrix4d().SetLookAt(Gf.Vec3d(*eye), Gf.Vec3d(*target),
                                         Gf.Vec3d(0, 0, 1)).GetInverse()
    cam.AddTransformOp().Set(transform)
    cam.CreateFocalLengthAttr(focal)
    cam.CreateClippingRangeAttr(Gf.Vec2f(0.05, 2000))
    return cam
