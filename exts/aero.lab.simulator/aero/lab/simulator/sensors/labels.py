"""Author class labels for Replicator semantic segmentation."""
from pxr import Usd, UsdGeom


def label_tree(stage, path, label):
    root = stage.GetPrimAtPath(path)
    if not root:
        return
    from pxr import UsdSemantics
    for prim in Usd.PrimRange(root):
        if prim.IsA(UsdGeom.Gprim):
            api = UsdSemantics.LabelsAPI.Apply(prim, "class")
            api.CreateLabelsAttr().Set([label])
