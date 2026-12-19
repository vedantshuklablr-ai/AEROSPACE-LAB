"""PhysX-compatible friction materials authored under the lab root."""
from pxr import UsdPhysics, UsdShade
from .usd_utils import ROOT


def physics_material(stage, name, static, dynamic):
    path = ROOT+"/PhysicsMaterials/"+name
    prim = stage.GetPrimAtPath(path)
    if prim:
        return UsdShade.Material(prim)
    mat = UsdShade.Material.Define(stage, path)
    api = UsdPhysics.MaterialAPI.Apply(mat.GetPrim())
    api.CreateStaticFrictionAttr(static)
    api.CreateDynamicFrictionAttr(dynamic)
    api.CreateRestitutionAttr(0.0)
    return mat


def bind_physics(prim, material):
    UsdShade.MaterialBindingAPI.Apply(prim).Bind(
        material, UsdShade.Tokens.weakerThanDescendants, "physics")
