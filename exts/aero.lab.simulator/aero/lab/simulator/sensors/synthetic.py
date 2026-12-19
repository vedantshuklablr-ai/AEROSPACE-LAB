"""Isaac Sim 6.x RTX camera/LiDAR capture and labeled frame export."""
import json
from datetime import datetime, timezone
from pathlib import Path
import struct
import zlib

import numpy as np

from ..aircraft_builder import AIRCRAFT
from ..usd_utils import ROOT


def write_png(path, image):
    a = np.asarray(image, dtype=np.uint8)
    if a.ndim != 3 or a.shape[2] not in (3, 4):
        raise ValueError("Expected RGB or RGBA image")
    h, w, channels = a.shape
    def chunk(kind, data):
        return struct.pack(">I", len(data))+kind+data+struct.pack(">I", zlib.crc32(kind+data)&0xffffffff)
    raw = b"".join(b"\0"+row.tobytes() for row in a)
    header = struct.pack(">IIBBBBB", w, h, 8, 2 if channels == 3 else 6, 0, 0, 0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR", header)+
                     chunk(b"IDAT", zlib.compress(raw, 3))+chunk(b"IEND", b""))


class SyntheticSensors:
    def __init__(self, log_directory):
        self.directory = Path(log_directory)
        self.products = {}
        self.lidar = None
        self.lidar_product = None
        self.lidar_annotator = None
        self.lidar_path = None
        self.capture = False
        self.session = None
        self.frame = 0
        self.last_time = None
        self.point_count = 0

    def camera(self, name, enabled):
        if name in self.products:
            if enabled:
                return
            product, rgb, labels = self.products.pop(name)
            rgb.detach([product.path])
            labels.detach([product.path])
            product.destroy()
            return
        if not enabled:
            return
        import omni.replicator.core as rep
        path = AIRCRAFT+"/Cameras/"+name
        product = rep.create.render_product(path, (640, 480))
        rgb = rep.AnnotatorRegistry.get_annotator("rgb")
        labels = rep.AnnotatorRegistry.get_annotator("semantic_segmentation")
        rgb.attach([product.path])
        labels.attach([product.path])
        self.products[name] = (product, rgb, labels)

    def enable_lidar(self, stage):
        if self.lidar is not None:
            return
        import omni.kit.app
        import omni.replicator.core as rep
        manager = omni.kit.app.get_app().get_extension_manager()
        manager.set_extension_enabled_immediate("isaacsim.sensors.rtx.nodes", True)
        from isaacsim.sensors.experimental.rtx import Lidar
        path = AIRCRAFT+"/Sensors/RtxLidar"
        if stage.GetPrimAtPath(path):
            raise RuntimeError("LiDAR prim already exists; rebuild the aircraft")
        self.lidar = Lidar.create(path=path, config="Example_Rotary",
                                  translations=np.array([2.5, 0., .8]))
        self.lidar_path = path
        self.lidar_product = rep.create.render_product(path, (1, 1))
        self.lidar_annotator = rep.AnnotatorRegistry.get_annotator("IsaacExtractRTXSensorPointCloud")
        self.lidar_annotator.attach([self.lidar_product.path])

    def disable_lidar(self, stage=None):
        if self.lidar_annotator and self.lidar_product:
            self.lidar_annotator.detach([self.lidar_product.path])
        if self.lidar_product:
            self.lidar_product.destroy()
        if stage and self.lidar_path and stage.GetPrimAtPath(self.lidar_path):
            stage.RemovePrim(self.lidar_path)
        self.lidar = self.lidar_product = self.lidar_annotator = self.lidar_path = None
        self.point_count = 0

    def set_capture(self, enabled):
        self.capture = enabled
        self.last_time = None
        if enabled:
            stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S_%fZ")
            self.session = self.directory/"snapshots"/stamp
            self.session.mkdir(parents=True, exist_ok=False)
            self.frame = 0

    def update(self, time, imu, telemetry):
        """Read latest rendered products. Renderer and physics clocks may differ."""
        if self.last_time == time:
            return
        self.last_time = time
        cloud = None
        if self.lidar_annotator:
            data = self.lidar_annotator.get_data()
            cloud = data.get("data") if isinstance(data, dict) else data
            if isinstance(cloud, np.ndarray):
                self.point_count = len(cloud)
        if not self.capture or not self.session or not self.products:
            return
        frames = []
        for name, (_, rgb, labels) in self.products.items():
            image = rgb.get_data()
            segmentation = labels.get_data()
            if not isinstance(image, np.ndarray) or image.size == 0:
                continue
            frames.append((name, image.copy(), segmentation))
        if not frames:
            return
        folder = self.session/f"{self.frame:07d}"
        folder.mkdir()
        metadata = {"simulation_time_s": float(time), "imu": imu,
                    "telemetry": telemetry, "cameras": {}, "lidar_points": self.point_count}
        for name, image, segmentation in frames:
            write_png(folder/(name+".png"), image)
            info = segmentation.get("info", {}) if isinstance(segmentation, dict) else {}
            data = segmentation.get("data") if isinstance(segmentation, dict) else None
            if isinstance(data, np.ndarray):
                np.save(folder/(name+"_labels.npy"), data)
            metadata["cameras"][name] = info
        if isinstance(cloud, np.ndarray):
            np.save(folder/"lidar_points.npy", cloud)
        def convert(obj):
            if isinstance(obj, np.ndarray):
                return obj.tolist()
            if isinstance(obj, np.generic):
                return obj.item()
            return str(obj)
        (folder/"metadata.json").write_text(json.dumps(metadata, default=convert, indent=2),
                                            encoding="utf-8")
        self.frame += 1

    def close(self, stage=None):
        self.capture = False
        for name in list(self.products):
            self.camera(name, False)
        self.disable_lidar(stage)
