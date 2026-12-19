"""AeroLab operations panel, scene lifecycle and physics integration."""
import carb
import carb.input
import numpy as np
import omni.physics.tensors as tensors
import omni.timeline
import omni.ui as ui
from pxr import Gf, UsdGeom, UsdPhysics

from .legacy_extension import AeroLabExtension as LegacyExtension
from . import aircraft_builder, factory_builder, runway_builder
from .controllers.aircraft_controller import AircraftController
from .controllers.factory_ops import FactoryOps
from .sensors.imu import SimulatedIMU
from .sensors.synthetic import SyntheticSensors
from .sensors.labels import label_tree
from .usd_utils import ROOT, camera, xform

OWNER = "aero.lab.simulator.operations"


class AeroLabExtension(LegacyExtension):
    def on_startup(self, ext_id):
        self.aircraft = AircraftController()
        self.imu = SimulatedIMU()
        self.imu_enabled = True
        self.sensors = SyntheticSensors(self._log_directory())
        self.sensor_status = "Sensors idle"
        self.sensor_models = {}
        self.factory = FactoryOps()
        self.air_sim = self.air_body = None
        self.kind = aircraft_builder.FLEET[0]
        self.camera_view = "Free"
        self.free_camera = None
        self.last_time = None
        self.air_models = {}
        self.ops_key_map = {}
        for key in ("W", "A", "S", "D", "Q", "E", "B", "SPACE",
                    "LEFT_SHIFT", "RIGHT_SHIFT"):
            self.ops_key_map[getattr(carb.input.KeyboardInput, key)] = (
                "SHIFT" if "SHIFT" in key else key)
        super().on_startup(ext_id)
        self.active = None
        self.status = "Build Factory + Airfield to begin"

    @staticmethod
    def _log_directory():
        import os
        from pathlib import Path
        return Path(os.environ.get("AEROLAB_LOG_DIR", Path(__file__).resolve().parents[4]/"demo_logs"))

    def _build_panel(self):
        self.window.width = 440
        self.window.height = 640
        with self.window.frame:
            with ui.ScrollingFrame():
                with ui.VStack(spacing=6):
                    ui.Label("Aerospace Operations Lab", height=28)
                    with ui.HStack(height=28, spacing=4):
                        ui.Button("Build Factory + Airfield", clicked_fn=self._build)
                        ui.Button("Reset All", clicked_fn=self._reset_all)
                    ui.Label("Aircraft selector", height=20)
                    self.air_combo = ui.ComboBox(0, *aircraft_builder.FLEET)
                    self.air_combo.model.get_item_value_model().add_value_changed_fn(
                        self._select_aircraft)
                    ui.Button("Spawn Selected Aircraft", height=28, clicked_fn=self._spawn)
                    self.factory_button = ui.Button(
                        "Toggle Factory Assembly Line: OFF", height=28, clicked_fn=self._toggle_factory)
                    ui.Label("Flight Mode", height=20)
                    with ui.HStack(height=28, spacing=4):
                        ui.Button("AUTO MISSION", clicked_fn=lambda: self._flight_mode("AUTO MISSION"))
                        ui.Button("MANUAL (WASD)", clicked_fn=lambda: self._flight_mode("MANUAL (WASD)"))
                    ui.Label("W/S pitch · A/D bank · Q/E yaw · Space/Shift throttle · B brake",
                             height=22)
                    ui.Label("Camera View", height=20)
                    self.cam_combo = ui.ComboBox(0, "Free", "ATC Tower", "Chase Cam", "Cockpit")
                    self.cam_combo.model.get_item_value_model().add_value_changed_fn(self._select_camera)
                    with ui.HStack(height=28, spacing=4):
                        ui.Button("Earth (9.81 m/s²)", clicked_fn=lambda: self._gravity(9.81))
                        ui.Button("Crosswind Gust", clicked_fn=self._gust)
                        ui.Button("Roof / Cutaway", clicked_fn=self._roof)
                    ui.Separator(height=8)
                    ui.Label("Live Telemetry", height=22)
                    for name in ("Airspeed", "Altitude", "Pitch / Roll / Yaw", "Flight Phase",
                                 "Throttle", "Status"):
                        with ui.HStack(height=23):
                            ui.Label(name, width=140)
                            self.air_models[name] = ui.StringField(read_only=True).model
                    ui.Separator(height=8)
                    ui.Label("Digital Twin Sensors", height=22)
                    with ui.HStack(height=28, spacing=4):
                        ui.Button("Chase RGB", clicked_fn=lambda: self._toggle_sensor("Chase"))
                        ui.Button("Cockpit RGB", clicked_fn=lambda: self._toggle_sensor("Cockpit"))
                        ui.Button("RTX LiDAR", clicked_fn=lambda: self._toggle_sensor("lidar"))
                    with ui.HStack(height=28, spacing=4):
                        ui.Button("Toggle IMU", clicked_fn=lambda: self._toggle_sensor("imu"))
                        ui.Button("Labeled Capture", clicked_fn=lambda: self._toggle_sensor("capture"))
                    for name in ("Sensor status", "IMU specific force", "LiDAR points", "Capture"):
                        with ui.HStack(height=23):
                            ui.Label(name, width=140)
                            self.sensor_models[name] = ui.StringField(read_only=True).model
                    ui.Separator(height=8)
                    ui.Label("UAV / CubeSat controls", height=22)
                    with ui.HStack(height=26, spacing=4):
                        ui.Button("UAV Auto", clicked_fn=lambda: self._mode("AUTONOMOUS"))
                        ui.Button("UAV Manual", clicked_fn=lambda: self._mode("MANUAL TELEOP"))
                    with ui.HStack(height=26, spacing=4):
                        ui.Button("Start Docking", clicked_fn=self._start_docking)
                        ui.Button("Stop Docking", clicked_fn=self._stop_docking)
                    with ui.HStack(height=26, spacing=4):
                        ui.Button("Start CSV Recording", clicked_fn=self._start_recording)
                        ui.Button("Stop CSV Recording", clicked_fn=self._stop_recording)
                    with ui.HStack(height=26, spacing=4):
                        for g in (3.72, 1.62, 0.0):
                            ui.Button(f"{g:g} m/s²", clicked_fn=lambda v=g: self._gravity(v))
                    for name in ("Position (X, Y, Z)", "Altitude", "Velocity", "Mode",
                                 "Distance-to-Target (m)", "Recording", "Status"):
                        with ui.HStack(height=23):
                            ui.Label(name, width=140)
                            self.models[name] = ui.StringField(read_only=True).model

    def _stage(self):
        stage = self.context.get_stage()
        if stage is None:
            raise RuntimeError("Open a USD stage first")
        if (abs(UsdGeom.GetStageMetersPerUnit(stage)-1) > 1e-6 or
                UsdGeom.GetStageUpAxis(stage) != UsdGeom.Tokens.z):
            raise RuntimeError("Use a Z-up stage with metersPerUnit = 1")
        return stage

    def _editable(self):
        if not self.timeline.is_stopped():
            raise RuntimeError("Stop the timeline before building, spawning or resetting")
        return self._stage()

    @staticmethod
    def _owned(stage):
        prim = stage.GetPrimAtPath(ROOT)
        return bool(prim and prim.GetCustomDataByKey("aerolabOwner") == OWNER)

    def _build(self):
        try:
            stage = self._editable()
            if stage.GetPrimAtPath(ROOT):
                if not self._owned(stage):
                    raise RuntimeError("Operations path already exists and is not owned by AeroLab")
                self.status = "Airfield already built"
                return
            xform(stage, ROOT).GetPrim().SetCustomDataByKey("aerolabOwner", OWNER)
            scenes = [p for p in stage.Traverse() if p.IsA(UsdPhysics.Scene)]
            if not scenes:
                scene = UsdPhysics.Scene.Define(stage, ROOT+"/PhysicsScene")
                scene.CreateGravityDirectionAttr(Gf.Vec3f(0, 0, -1))
                scene.CreateGravityMagnitudeAttr(9.81)
            elif len(scenes) != 1:
                raise RuntimeError("Use one PhysicsScene")
            runway_builder.build(stage)
            factory_builder.build(stage)
            label_tree(stage, runway_builder.AIRFIELD, "airfield")
            label_tree(stage, factory_builder.FACTORY, "factory")
            camera(stage, ROOT+"/Airfield/TowerCamera", (-12, 36, 13.5), (0, 0, 0))
            self.status = "Factory and airfield built"
            self._frame_scene()
        except Exception as exc:
            self.status = str(exc)
            carb.log_warn(f"AeroLab build: {exc}")

    def _frame_scene(self):
        try:
            from omni.kit.viewport.utility import get_active_viewport, frame_viewport_prims
            vp = get_active_viewport()
            if vp:
                frame_viewport_prims(vp, prims=[ROOT])
        except Exception as exc:
            carb.log_warn(f"AeroLab framing: {exc}")

    def _reset_all(self):
        try:
            stage = self._editable()
            if stage.GetPrimAtPath(ROOT) and not self._owned(stage):
                raise RuntimeError("Refusing to remove an unowned Operations prim")
            self._set_camera("Free")
            self.sensors.close(stage)
            self.imu.reset()
            if self._owned(stage):
                stage.RemovePrim(ROOT)
            self.air_sim = self.air_body = None
            self.aircraft.reset(self.kind)
            self.factory.reset()
            self.last_time = None
            self.active = None
            self.telemetry = None
            self.status = "Generated operations scene removed"
        except Exception as exc:
            self.status = str(exc)

    def _select_aircraft(self, model):
        index = model.get_value_as_int()
        if 0 <= index < len(aircraft_builder.FLEET):
            self.kind = aircraft_builder.FLEET[index]

    def _spawn(self):
        try:
            stage = self._editable()
            if not self._owned(stage):
                raise RuntimeError("Build Factory + Airfield first")
            self.sensors.close(stage)
            self.imu.reset()
            if stage.GetPrimAtPath(aircraft_builder.AIRCRAFT):
                stage.RemovePrim(aircraft_builder.AIRCRAFT)
            aircraft_builder.model(stage, aircraft_builder.AIRCRAFT, self.kind,
                                   (-70, 42, 1.15), rigid=True)
            label_tree(stage, aircraft_builder.AIRCRAFT, "aircraft")
            self._clear_physics()
            self.air_sim = self.air_body = None
            self.aircraft.reset(self.kind)
            self.active = "OPS"
            self.status = f"{self.kind} spawned. Select AUTO MISSION and press Play."
        except Exception as exc:
            self.status = str(exc)
            carb.log_warn(f"AeroLab spawn: {exc}")

    def _toggle_factory(self):
        self.factory.enabled = not self.factory.enabled
        self.factory_button.text = ("Toggle Factory Assembly Line: " +
                                    ("ON" if self.factory.enabled else "OFF"))

    def _flight_mode(self, mode):
        stage = self.context.get_stage()
        if not stage or not stage.GetPrimAtPath(aircraft_builder.AIRCRAFT):
            self.status = "Spawn an aircraft first"
            return
        self.active = "OPS"
        self.aircraft.set_mode(mode)
        self.status = mode

    def _gust(self):
        self.aircraft.crosswind()
        self.status = "Crosswind gust queued"

    def _toggle_sensor(self, name):
        try:
            stage = self.context.get_stage()
            if name == "imu":
                self.imu_enabled = not self.imu_enabled
                self.imu.reset()
                self.sensor_status = "IMU " + ("ON" if self.imu_enabled else "OFF")
            elif name == "capture":
                if not self.sensors.capture and not self.sensors.products:
                    raise RuntimeError("Enable an RGB camera first")
                self.sensors.set_capture(not self.sensors.capture)
                self.sensor_status = "Capture toggled"
            else:
                if not stage or not self._owned(stage) or not stage.GetPrimAtPath(aircraft_builder.AIRCRAFT):
                    raise RuntimeError("Spawn an aircraft first")
                if name == "lidar":
                    if self.sensors.lidar:
                        self.sensors.disable_lidar(stage)
                    else:
                        if not self.timeline.is_stopped():
                            raise RuntimeError("Stop timeline before creating LiDAR")
                        self.sensors.enable_lidar(stage)
                else:
                    self.sensors.camera(name, name not in self.sensors.products)
                self.sensor_status = "Sensor toggled"
        except Exception as exc:
            self.sensor_status = f"Sensor: {exc}"
            carb.log_warn(self.sensor_status)

    def _roof(self):
        stage = self.context.get_stage()
        prim = stage.GetPrimAtPath(factory_builder.FACTORY+"/Roof") if stage else None
        if prim:
            image = UsdGeom.Imageable(prim)
            if image.ComputeVisibility() == UsdGeom.Tokens.invisible:
                image.MakeVisible()
            else:
                image.MakeInvisible()

    def _select_camera(self, model):
        views = ("Free", "ATC Tower", "Chase Cam", "Cockpit")
        self._set_camera(views[model.get_value_as_int()])

    def _set_camera(self, view):
        try:
            from omni.kit.viewport.utility import get_active_viewport
            vp = get_active_viewport()
            if not vp:
                raise RuntimeError("No active viewport")
            if view == "Free":
                path = self.free_camera or "/OmniverseKit_Persp"
            else:
                path = {"ATC Tower": ROOT+"/Airfield/TowerCamera",
                        "Chase Cam": aircraft_builder.AIRCRAFT+"/Cameras/Chase",
                        "Cockpit": aircraft_builder.AIRCRAFT+"/Cameras/Cockpit"}[view]
                stage = self.context.get_stage()
                if not stage or not stage.GetPrimAtPath(path):
                    raise RuntimeError("Build or spawn the selected camera first")
                if self.camera_view == "Free":
                    self.free_camera = str(vp.camera_path)
            vp.camera_path = path
            self.camera_view = view
        except Exception as exc:
            self.status = str(exc)

    def _on_key(self, event):
        if self.active != "OPS":
            return super()._on_key(event)
        key = self.ops_key_map.get(event.input)
        if key:
            if event.type == carb.input.KeyboardEventType.KEY_RELEASE:
                self.aircraft.keys.discard(key)
            elif (self.timeline.is_playing() and event.type in
                  (carb.input.KeyboardEventType.KEY_PRESS, carb.input.KeyboardEventType.KEY_REPEAT)):
                self.aircraft.keys.add(key)
        return True

    def _on_physics(self, dt):
        if self.active != "OPS":
            result = super()._on_physics(dt)
            if self.active == "UAV" and self.imu_enabled and self.body is not None and self.timeline.is_playing() and dt > 0:
                try:
                    from .controllers.uav_controller import quaternion_matrix
                    pose = self.body.get_transforms().reshape(-1, 7)[0]
                    vel = self.body.get_velocities().reshape(-1, 6)[0]
                    gravity = self.sim.get_gravity()
                    if gravity is not None:
                        self.imu.sample(dt, quaternion_matrix(pose[3:7]), pose[3:7],
                                        vel[:3], vel[3:], np.array([gravity[i] for i in range(3)]))
                except Exception as exc:
                    self.sensor_status = f"IMU: {exc}"
            return result
        if not self.timeline.is_playing() or dt <= 0:
            return
        try:
            if self.air_sim is None or not self.air_sim.check():
                self.air_sim = tensors.create_simulation_view("numpy")
                self.air_body = self.air_sim.create_rigid_body_view(aircraft_builder.AIRCRAFT)
                if self.air_body.count != 1:
                    raise RuntimeError("Aircraft rigid body unavailable")
            pose = self.air_body.get_transforms().reshape(-1, 7)[0]
            vel = self.air_body.get_velocities().reshape(-1, 6)[0]
            mass = float(self.air_body.get_masses().reshape(-1)[0])
            from .controllers.uav_controller import quaternion_matrix
            r = quaternion_matrix(pose[3:7])
            ib = self.air_body.get_inertias().reshape(-1, 3, 3)[0].T
            iw = r @ ib @ r.T
            if self.imu_enabled:
                gravity = self.air_sim.get_gravity()
                g = np.array([gravity[i] for i in range(3)], dtype=float) if gravity is not None else np.array([0., 0., -9.81])
                self.imu.sample(dt, r, pose[3:7], vel[:3], vel[3:], g)
            force, torque = self.aircraft.step(dt, pose, vel, mass, iw)
            com = self.air_body.get_coms().reshape(-1, 7)[0, :3]
            world_com = (pose[:3] + r @ com).astype(np.float32).reshape(1, 3)
            self.air_body.apply_forces_and_torques_at_position(
                force.reshape(1, 3), torque.reshape(1, 3), world_com,
                np.array([0], dtype=np.int32), True)
            self.telemetry = {"position": tuple(pose[:3]), "velocity": tuple(vel[:3]),
                              "altitude": float(pose[2]), "mode": self.aircraft.mode}
            try:
                self.logger.record(dt, pose[:3], vel[:3], self.aircraft.telemetry["thrust"],
                                   self.aircraft.telemetry)
            except Exception as exc:
                self._stop_recording()
                carb.log_warn(f"AeroLab CSV: {exc}")
        except Exception as exc:
            self.air_sim = self.air_body = None
            self.status = f"Aircraft physics: {exc}"
            if self.last_error != str(exc):
                carb.log_warn(f"AeroLab: {exc}")
                self.last_error = str(exc)

    def _on_update(self, event):
        if self.timeline.is_playing():
            t = self.timeline.get_current_time()
            dt = 0 if self.last_time is None else max(0, t-self.last_time)
            self.last_time = t
            stage = self.context.get_stage()
            if stage and self._owned(stage):
                self.factory.update(stage, dt)
                if self.active == "OPS":
                    self._spin_rotors(stage, t)
                    try:
                        self.sensors.update(t, self.imu.reading if self.imu_enabled else None,
                                            self.aircraft.telemetry)
                    except Exception as exc:
                        self.sensor_status = f"Capture: {exc}"
                        self.sensors.capture = False
                        carb.log_warn(self.sensor_status)
        else:
            self.last_time = None
        if self.active != "OPS":
            super()._on_update(event)
        else:
            data = self.telemetry
            for name, value in (("Mode", self.aircraft.mode), ("Status", self.status),
                                ("Recording", "ON" if self.logger.recording else "OFF")):
                self.models[name].set_value(value)
            for name, value in zip(("Position (X, Y, Z)", "Altitude", "Velocity"),
                (((", ".join(f"{v:.2f}" for v in data["position"]),
                   f'{data["altitude"]:.2f} m',
                   ", ".join(f"{v:.2f}" for v in data["velocity"])+" m/s")
                  if data else ("—", "—", "—")))):
                self.models[name].set_value(value)
            self.models["Distance-to-Target (m)"].set_value("—")
        d = self.aircraft.telemetry if self.active == "OPS" else None
        values = {
            "Airspeed": f'{d["airspeed"]:.1f} m/s' if d else "—",
            "Altitude": f'{d["altitude"]:.1f} m' if d else "—",
            "Pitch / Roll / Yaw": (f'{d["pitch"]:.1f} / {d["roll"]:.1f} / {d["yaw"]:.1f}°' if d else "—"),
            "Flight Phase": d["phase"] if d else "FACTORY",
            "Throttle": f'{d["throttle"]:.0f}%' if d else "0%",
            "Status": self.status,
        }
        for name, value in values.items():
            self.air_models[name].set_value(value)
        reading = self.imu.reading if self.imu_enabled else None
        force = reading.get("specific_force_body_m_s2") if reading and reading["valid"] else None
        for name, value in {
            "Sensor status": self.sensor_status,
            "IMU specific force": ", ".join(f"{v:.2f}" for v in force)+" m/s²" if force else "Waiting" if self.imu_enabled else "OFF",
            "LiDAR points": str(self.sensors.point_count) if self.sensors.lidar else "OFF",
            "Capture": (f"ON · {self.sensors.frame} frames" if self.sensors.capture else "OFF")
                       + " | RGB: " + (", ".join(self.sensors.products) or "OFF"),
        }.items():
            self.sensor_models[name].set_value(value)

    @staticmethod
    def _spin_rotors(stage, time):
        for suffix, attr in (("/RotorL", "xformOp:rotateX"), ("/RotorR", "xformOp:rotateX")):
            prim = stage.GetPrimAtPath(aircraft_builder.AIRCRAFT+suffix)
            if prim:
                prim.GetAttribute(attr).Set(float((time*2400) % 360))
        for i in range(4):
            prim = stage.GetPrimAtPath(aircraft_builder.AIRCRAFT+f"/Tilt{i}/Rotor")
            if prim:
                prim.GetAttribute("xformOp:rotateZ").Set(float((time*1800) % 360))
                tilt = stage.GetPrimAtPath(aircraft_builder.AIRCRAFT+f"/Tilt{i}")
                tilt.GetAttribute("xformOp:rotateY").Set(float(
                    65*self.aircraft.throttle if self.aircraft.phase == "CRUISE" else 0))

    def _on_timeline(self, event):
        super()._on_timeline(event)
        if event.type in (int(omni.timeline.TimelineEventType.STOP),
                          int(omni.timeline.TimelineEventType.PAUSE)):
            self.aircraft.keys.clear()
        if event.type == int(omni.timeline.TimelineEventType.STOP):
            self.imu.reset()
            self.air_sim = self.air_body = None
            if self.active == "OPS":
                self.aircraft.reset(self.kind)
            self.last_time = None

    def _on_stage(self, event):
        import omni.usd
        if event.type == int(omni.usd.StageEventType.CLOSING):
            self.sensors.close(self.context.get_stage())
        super()._on_stage(event)
        if event.type not in (int(omni.usd.StageEventType.CLOSING),
                              int(omni.usd.StageEventType.OPENED)):
            return
        self.air_sim = self.air_body = None
        self.factory.reset()
        self.imu.reset()
        self.aircraft.reset(self.kind)
        self.active = None
        self.camera_view = "Free"
        self.free_camera = None
        self.last_time = None

    def on_shutdown(self):
        self.sensors.close(self.context.get_stage())
        if self.camera_view != "Free":
            self._set_camera("Free")
        self.air_sim = self.air_body = None
        super().on_shutdown()
