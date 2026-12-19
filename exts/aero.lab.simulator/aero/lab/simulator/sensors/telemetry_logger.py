"""Buffered CSV flight-data recorder. Call record once per physics step."""

import csv
from datetime import datetime, timezone
import os
from pathlib import Path


class TelemetryLogger:
    def __init__(self, directory=None):
        default = Path(__file__).resolve().parents[4] / "demo_logs"
        self.directory = Path(directory or os.environ.get("AEROLAB_LOG_DIR", default))
        self.file = None
        self.writer = None
        self.path = None
        self.time = 0.0
        self.rows = 0

    @property
    def recording(self):
        return self.file is not None

    def start(self, simulation_time=0.0):
        if self.recording:
            return self.path
        self.directory.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S_%fZ")
        path = self.directory / f"aerolab_{stamp}.csv"
        handle = path.open("x", newline="", encoding="utf-8")
        try:
            writer = csv.writer(handle)
            writer.writerow(("time", "x", "y", "z", "vx", "vy", "vz", "thrust_mag",
                             "airspeed_m_s", "altitude_m", "pitch_deg", "roll_deg",
                             "yaw_deg", "throttle_pct", "phase"))
            handle.flush()
        except Exception:
            handle.close()
            raise
        self.file, self.writer, self.path = handle, writer, path
        self.time = float(simulation_time)
        self.rows = 0
        return path

    def record(self, dt, position, velocity, thrust_mag, details=None):
        if not self.recording:
            return
        d = details or {}
        self.writer.writerow((f"{self.time:.6f}", *map(float, position),
                              *map(float, velocity), float(thrust_mag),
                              *(d.get(k, "") for k in ("airspeed", "altitude", "pitch",
                                "roll", "yaw", "throttle", "phase"))))
        self.time += float(dt)
        self.rows += 1
        if self.rows % 60 == 0:
            self.file.flush()

    def stop(self):
        handle = self.file
        self.file = self.writer = None
        if handle is not None:
            handle.close()
