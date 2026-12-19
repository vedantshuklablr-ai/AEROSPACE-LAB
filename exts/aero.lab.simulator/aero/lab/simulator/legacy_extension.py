"""AeroLab Kit extension. Requires an existing Z-up, metre-scale USD scene."""

import carb
import carb.input
import numpy as np
import omni.appwindow
import omni.ext
import omni.kit.app
import omni.physics.tensors as tensors
import omni.physx
import omni.timeline
import omni.ui as ui
import omni.usd
from pxr import Gf, Usd, UsdGeom, UsdPhysics

from .controllers.uav_controller import (
    BODY_PATH, GATE_PATHS, GRAVITY_PRESETS, UAVController, quaternion_matrix,
)
from .controllers.docking_controller import CHASER_PATH, TARGET_PATH, DockingController
from .sensors.telemetry_logger import TelemetryLogger


class AeroLabExtension(omni.ext.IExt):
    def on_startup(self, ext_id):
        self.controller = UAVController()
        self.docking = DockingController()
        self.logger = TelemetryLogger()
        self.active = "UAV"
        self.telemetry = None
        self.target_body = None
        self.static_target = None
        self.monitor_sim = self.monitor_chaser = self.monitor_target = None
        self.monitor_static = None
        self.monitor_ready = False
        self.target_distance = None
        self.timeline = omni.timeline.get_timeline_interface()
        self.context = omni.usd.get_context()
        self.sim = self.body = None
        self.stage_id = None
        self.ready = False
        self.status = "Waiting for scene and playback"
        self.last_error = None
        self.models = {}
        self.keyboard = omni.appwindow.get_default_app_window().get_keyboard()
        self.input = carb.input.acquire_input_interface()
        self.key_map = {
            getattr(carb.input.KeyboardInput, key): key
            for key in ("W", "S", "A", "D", "Q", "E", "SPACE",
                        "LEFT_SHIFT", "RIGHT_SHIFT")
        }
        self._pressed = set()
        self.key_sub = self.input.subscribe_to_keyboard_events(
            self.keyboard, self._on_key)
        self.window = ui.Window("AeroLab Control Panel", width=460, height=450)
        self._build_panel()
        self.physics_sub = omni.physx.get_physx_interface().subscribe_physics_on_step_events(
            self._on_physics, True, 0)
        self.update_sub = omni.kit.app.get_app().get_update_event_stream().create_subscription_to_pop(
            self._on_update, name="AeroLab telemetry")
        self.timeline_sub = self.timeline.get_timeline_event_stream().create_subscription_to_pop(
            self._on_timeline, name="AeroLab timeline")
        self.stage_sub = self.context.get_stage_event_stream().create_subscription_to_pop(
            self._on_stage, name="AeroLab stage")

    def _build_panel(self):
        with self.window.frame:
            with ui.VStack(spacing=6):
                ui.Label("Flight mode", height=22)
                with ui.HStack(height=26, spacing=5):
                    ui.Button("Autonomous", clicked_fn=lambda: self._mode("AUTONOMOUS"))
                    ui.Button("Manual teleop", clicked_fn=lambda: self._mode("MANUAL TELEOP"))
                with ui.HStack(height=26, spacing=5):
                    ui.Button("Start Docking", clicked_fn=self._start_docking)
                    ui.Button("Stop Docking", clicked_fn=self._stop_docking)
                with ui.HStack(height=26, spacing=5):
                    ui.Button("Start CSV Recording", clicked_fn=self._start_recording)
                    ui.Button("Stop CSV Recording", clicked_fn=self._stop_recording)
                ui.Label("Gravity preset", height=22)
                with ui.HStack(height=26, spacing=4):
                    for gravity in GRAVITY_PRESETS:
                        ui.Button(f"{gravity:g}", clicked_fn=lambda g=gravity: self._gravity(g))
                ui.Label("W/S pitch · A/D roll · Q/E yaw · Space/Shift climb/descend", height=25)
                ui.Separator(height=8)
                ui.Label("Live Telemetry", height=24)
                for name in ("Position (X, Y, Z)", "Altitude", "Velocity", "Mode",
                             "Distance-to-Target (m)", "Recording", "Status"):
                    with ui.HStack(height=23):
                        ui.Label(name, width=130)
                        field = ui.StringField(read_only=True)
                        self.models[name] = field.model

    def _mode(self, mode):
        if self.active != "UAV":
            self._clear_physics()
        self.active = "UAV"
        self._pressed.clear()
        self.controller.set_mode(mode)

    def _start_docking(self):
        if self.active == "DOCK":
            return
        if not self._gravity(0.0):
            return
        self._clear_physics()
        self.active = "DOCK"
        self.status = "Waiting for docking bodies"

    def _stop_docking(self):
        if self.active == "DOCK":
            self.active = None
            self._clear_physics()
            self.status = "Docking stopped"

    def _start_recording(self):
        try:
            path = self.logger.start(self.timeline.get_current_time())
            self.status = f"Recording {path.name}"
        except Exception as exc:
            self.status = f"CSV: {exc}"
            carb.log_warn(f"AeroLab CSV: {exc}")

    def _stop_recording(self):
        try:
            self.logger.stop()
        except Exception as exc:
            carb.log_warn(f"AeroLab CSV close: {exc}")

    def _on_key(self, event):
        name = self.key_map.get(event.input)
        if name is None:
            return True
        if event.type == carb.input.KeyboardEventType.KEY_RELEASE:
            self._pressed.discard(name)
        elif (event.type in (carb.input.KeyboardEventType.KEY_PRESS,
                             carb.input.KeyboardEventType.KEY_REPEAT)
              and self.timeline.is_playing()
              and self.active == "UAV" and self.controller.mode == "MANUAL TELEOP"):
            self._pressed.add(name)
        self.controller.keys = {
            "SHIFT" if key in ("LEFT_SHIFT", "RIGHT_SHIFT") else key
            for key in self._pressed
        }
        return True

    def _scene(self):
        stage = self.context.get_stage()
        if stage is None:
            raise RuntimeError("Open a USD stage")
        scenes = [UsdPhysics.Scene(p) for p in stage.Traverse()
                  if p.IsA(UsdPhysics.Scene)]
        if len(scenes) != 1:
            raise RuntimeError("Scene must contain exactly one PhysicsScene")
        return stage, scenes[0]

    def _gravity(self, magnitude):
        try:
            stage, scene = self._scene()
            if abs(UsdGeom.GetStageMetersPerUnit(stage) - 1.0) > 1e-6 or \
                    UsdGeom.GetStageUpAxis(stage) != UsdGeom.Tokens.z:
                raise RuntimeError("Gravity presets require metre units and Z up")
            scene.CreateGravityDirectionAttr().Set(Gf.Vec3f(0, 0, -1))
            scene.CreateGravityMagnitudeAttr().Set(float(magnitude))
            if self.sim is not None and self.sim.check():
                self.sim.set_gravity(carb.Float3(0, 0, -float(magnitude)))
            self.status = f"Gravity set to {magnitude:g} m/s²"
            return True
        except Exception as exc:
            self.status = str(exc)
            carb.log_warn(f"AeroLab gravity: {exc}")
            return False

    def _clear_physics(self):
        self.body = self.sim = None
        self.target_body = self.static_target = None
        self.monitor_sim = self.monitor_chaser = self.monitor_target = None
        self.monitor_static = None
        self.monitor_ready = False
        self.target_distance = None
        self.telemetry = None
        self.ready = False
        self.stage_id = None
        self.controller.reset()
        self.controller.set_gates([])
        self.docking.reset()
        self._pressed.clear()

    def _on_timeline(self, event):
        if event.type in (int(omni.timeline.TimelineEventType.STOP),
                          int(omni.timeline.TimelineEventType.PAUSE)):
            self._pressed.clear()
            self.controller.keys.clear()
        if event.type == int(omni.timeline.TimelineEventType.STOP):
            self._clear_physics()
            self._stop_recording()
            if self.active == "DOCK":
                self.active = None
            self.status = "Stopped"

    def _on_stage(self, event):
        if event.type in (int(omni.usd.StageEventType.CLOSING),
                          int(omni.usd.StageEventType.OPENED)):
            self._clear_physics()
            self.status = "Waiting for playback"

    def _prepare_scene(self):
        stage, _ = self._scene()
        if abs(UsdGeom.GetStageMetersPerUnit(stage) - 1.0) > 1e-6:
            raise RuntimeError("Stage must use metres (metersPerUnit = 1)")
        if UsdGeom.GetStageUpAxis(stage) != UsdGeom.Tokens.z:
            raise RuntimeError("Stage must be Z-up")
        if self.active == "DOCK":
            chaser = stage.GetPrimAtPath(CHASER_PATH)
            target = stage.GetPrimAtPath(TARGET_PATH)
            if not chaser or not chaser.HasAPI(UsdPhysics.RigidBodyAPI):
                raise RuntimeError(f"Missing rigid body {CHASER_PATH}")
            if not target or not target.IsA(UsdGeom.Xformable):
                raise RuntimeError(f"Missing transformable target {TARGET_PATH}")
            if not target.HasAPI(UsdPhysics.RigidBodyAPI):
                transform = UsdGeom.XformCache().GetLocalToWorldTransform(target)
                q = transform.ExtractRotationQuat()
                self.static_target = np.array([
                    *transform.ExtractTranslation(), *q.GetImaginary(), q.GetReal()
                ], dtype=np.float32)
            self.ready = True
            return
        if self.active != "UAV":
            return
        body = stage.GetPrimAtPath(BODY_PATH)
        if not body or not body.HasAPI(UsdPhysics.RigidBodyAPI):
            raise RuntimeError(f"Missing rigid body {BODY_PATH}")
        cache = UsdGeom.XformCache(Usd.TimeCode.Default())
        gates = []
        for path in GATE_PATHS:
            prim = stage.GetPrimAtPath(path)
            if not prim or not prim.IsA(UsdGeom.Xformable):
                raise RuntimeError(f"Missing transformable gate {path}")
            transform = cache.GetLocalToWorldTransform(prim)
            center = np.array(transform.ExtractTranslation(), dtype=float)
            normal = np.array(transform.TransformDir(Gf.Vec3d(1, 0, 0)), dtype=float)
            if np.linalg.norm(normal) < 1e-8:
                raise RuntimeError(f"Degenerate gate transform {path}")
            gates.append((center, normal / np.linalg.norm(normal)))
        self.controller.set_gates(gates)
        self.ready = True

    def _prepare_monitor(self):
        stage = self.context.get_stage()
        if stage is None or abs(UsdGeom.GetStageMetersPerUnit(stage) - 1.0) > 1e-6:
            return
        chaser = stage.GetPrimAtPath(CHASER_PATH)
        target = stage.GetPrimAtPath(TARGET_PATH)
        if not chaser or not chaser.HasAPI(UsdPhysics.RigidBodyAPI) or not target:
            return
        if not target.HasAPI(UsdPhysics.RigidBodyAPI):
            if not target.IsA(UsdGeom.Xformable):
                return
            transform = UsdGeom.XformCache().GetLocalToWorldTransform(target)
            q = transform.ExtractRotationQuat()
            self.monitor_static = np.array([
                *transform.ExtractTranslation(), *q.GetImaginary(), q.GetReal()
            ], dtype=np.float32)
        self.monitor_ready = True

    def _monitor_distance(self):
        try:
            if self.monitor_sim is None or not self.monitor_sim.check():
                self.monitor_sim = tensors.create_simulation_view("numpy")
                self.monitor_chaser = self.monitor_sim.create_rigid_body_view(CHASER_PATH)
                if self.monitor_static is None:
                    self.monitor_target = self.monitor_sim.create_rigid_body_view(TARGET_PATH)
                if self.monitor_chaser.count != 1 or (
                        self.monitor_static is None and self.monitor_target.count != 1):
                    raise RuntimeError("Missing docking body")
            cp = self.monitor_chaser.get_transforms().reshape(-1, 7)[0]
            tp = (self.monitor_static if self.monitor_static is not None else
                  self.monitor_target.get_transforms().reshape(-1, 7)[0])
            tip = cp[:3] + quaternion_matrix(cp[3:7]) @ self.docking.chaser_tip
            port = tp[:3] + quaternion_matrix(tp[3:7]) @ self.docking.target_port
            self.target_distance = float(np.linalg.norm(tip-port))
        except Exception:
            self.monitor_sim = self.monitor_chaser = self.monitor_target = None
            self.target_distance = None

    def _on_physics(self, dt):
        if self.timeline.is_playing() and self.monitor_ready and dt > 0:
            self._monitor_distance()
        if (self.timeline.is_playing() and self.active is None and dt > 0
                and self.monitor_chaser is not None and self.target_distance is not None):
            pose = self.monitor_chaser.get_transforms().reshape(-1, 7)[0]
            velocity = self.monitor_chaser.get_velocities().reshape(-1, 6)[0]
            self.telemetry = {
                "position": tuple(pose[:3]), "velocity": tuple(velocity[:3]),
                "altitude": float(pose[2]), "mode": "STOPPED",
                "distance": self.target_distance,
            }
            try:
                self.logger.record(dt, pose[:3], velocity[:3], 0.0)
            except Exception as exc:
                self._stop_recording()
                carb.log_warn(f"AeroLab CSV write: {exc}")
        if (not self.timeline.is_playing() or not self.ready
                or self.active is None or dt <= 0):
            return
        try:
            if self.sim is None or not self.sim.check():
                self.sim = tensors.create_simulation_view("numpy")
                path = CHASER_PATH if self.active == "DOCK" else BODY_PATH
                self.body = self.sim.create_rigid_body_view(path)
                if self.body.count != 1:
                    raise RuntimeError(f"Expected exactly one rigid body at {path}")
                if self.active == "DOCK" and self.static_target is None:
                    self.target_body = self.sim.create_rigid_body_view(TARGET_PATH)
                    if self.target_body.count != 1:
                        raise RuntimeError("Expected one target rigid body")
                self.controller.reset()
                self.docking.reset()
            mass = float(self.body.get_masses().reshape(-1)[0])
            if self.active == "UAV" and abs(mass - 1.5) > 0.01:
                raise RuntimeError(f"Chassis mass must be 1.5 kg, got {mass:g}")
            pose = self.body.get_transforms().reshape(-1, 7)[0]
            velocity = self.body.get_velocities().reshape(-1, 6)[0]
            gravity = self.sim.get_gravity()
            if gravity is None:
                raise RuntimeError("Physics gravity unavailable")
            gravity = np.array([gravity[0], gravity[1], gravity[2]], dtype=float)
            distance = None
            if self.active == "DOCK":
                if np.linalg.norm(gravity) > 1e-4:
                    raise RuntimeError("Docking requires zero gravity")
                if self.static_target is not None:
                    target_pose = self.static_target
                    target_velocity = np.zeros(6, dtype=np.float32)
                else:
                    target_pose = self.target_body.get_transforms().reshape(-1, 7)[0]
                    target_velocity = self.target_body.get_velocities().reshape(-1, 6)[0]
                force, torque = self.docking.step(
                    dt, pose, velocity, target_pose, target_velocity, mass)
                distance = self.docking.distance
                mode = f"DOCKING · {self.docking.phase}"
            else:
                force, torque = self.controller.step(
                    dt, pose[:3], pose[3:7], velocity[:3], velocity[3:], gravity)
                mode = self.controller.mode
            local_com = self.body.get_coms().reshape(-1, 7)[0, :3]
            world_com = pose[:3] + quaternion_matrix(pose[3:7]) @ local_com
            self.body.apply_forces_and_torques_at_position(
                force.reshape(1, 3), torque.reshape(1, 3),
                world_com.astype(np.float32).reshape(1, 3),
                np.array([0], dtype=np.int32), True)
            self.telemetry = {
                "position": tuple(pose[:3]), "velocity": tuple(velocity[:3]),
                "altitude": float(pose[2]), "mode": mode, "distance": distance,
            }
            try:
                self.logger.record(dt, pose[:3], velocity[:3], np.linalg.norm(force))
            except Exception as exc:
                self._stop_recording()
                carb.log_warn(f"AeroLab CSV write: {exc}")
            if self.active == "DOCK":
                self.status = self.docking.phase
            else:
                self.status = (f"Gate {self.controller.gate_index + 1}/3"
                               if self.controller.mode == "AUTONOMOUS" and
                               self.controller.gate_index < 3 else "Running")
            self.last_error = None
        except Exception as exc:
            self.body = self.sim = None
            self.status = f"Physics: {exc}"
            if self.last_error != str(exc):
                carb.log_warn(f"AeroLab: {exc}")
                self.last_error = str(exc)

    def _on_update(self, event):
        if self.timeline.is_playing() and not self.monitor_ready:
            self._prepare_monitor()
        if self.timeline.is_playing() and not self.ready and self.active is not None:
            try:
                self._prepare_scene()
                self.status = "Waiting for physics"
            except Exception as exc:
                self.status = str(exc)
        data = self.telemetry
        if data is None:
            values = ("—", "—", "—")
        else:
            values = (
                ", ".join(f"{v:.2f}" for v in data["position"]),
                f'{data["altitude"]:.2f} m',
                ", ".join(f"{v:.2f}" for v in data["velocity"]) + " m/s",
            )
        for name, value in zip(("Position (X, Y, Z)", "Altitude", "Velocity"), values):
            self.models[name].set_value(value)
        self.models["Mode"].set_value(
            data["mode"] if data else
            ("DOCKING" if self.active == "DOCK" else
             self.controller.mode if self.active == "UAV" else "STOPPED"))
        distance = self.target_distance
        self.models["Distance-to-Target (m)"].set_value(
            f"{distance:.3f}" if distance is not None else "—")
        self.models["Recording"].set_value(
            f"ON · {self.logger.rows} rows" if self.logger.recording else "OFF")
        self.models["Status"].set_value(self.status)

    def on_shutdown(self):
        self._stop_recording()
        self.input.unsubscribe_to_keyboard_events(self.keyboard, self.key_sub)
        self.physics_sub = self.update_sub = self.timeline_sub = self.stage_sub = None
        self.body = self.sim = None
        self.window.destroy()
        self.window = None
