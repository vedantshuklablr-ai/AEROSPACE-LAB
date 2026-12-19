"""Simplified civilian flight dynamics for a single simulated rigid body.

The controller supplies a force and torque to PhysX. It is intended for
visual operations training, with approximate lift, drag and steering.
"""
import math
import numpy as np
from .uav_controller import quaternion_matrix, rotation_vector, euler_matrix, limit_vector


def wrap(a):
    return (a+math.pi) % (2*math.pi)-math.pi


class AircraftController:
    def __init__(self):
        self.reset("Jet Trainer")

    def reset(self, kind):
        self.kind = kind
        self.mode = "AUTO MISSION"
        self.phase = "FACTORY"
        self.throttle = 0.0
        self.keys = set()
        self.taxi_index = 0
        self.circuit_index = 0
        self.heading = 0.0
        self.telemetry = None
        self.started = False
        self.gust = 0.0
        self.elapsed = 0.0

    def set_mode(self, mode):
        self.mode = mode
        self.keys.clear()
        self.started = True

    def crosswind(self):
        self.gust = 1.0

    def step(self, dt, pose, velocity, mass, inertia):
        p, q = pose[:3], pose[3:7]
        v, w = velocity[:3], velocity[3:]
        r = quaternion_matrix(q)
        yaw = math.atan2(r[1, 0], r[0, 0])
        pitch = math.asin(float(np.clip(-r[2, 0], -1, 1)))
        roll = math.atan2(r[2, 1], r[2, 2])
        speed = float(np.linalg.norm(v))
        self.elapsed += dt
        ground = p[2] < 1.45 and v[2] < 1.5
        if not self.started:
            self.heading = yaw
        desired_yaw, desired_pitch, desired_roll = yaw, 0.0, 0.0
        brake = "B" in self.keys
        vertical = 0.0
        if self.mode == "MANUAL (WASD)":
            self.throttle = float(np.clip(self.throttle +
                (int("SPACE" in self.keys)-int("SHIFT" in self.keys))*.35*dt, 0, 1))
            desired_pitch = (int("S" in self.keys)-int("W" in self.keys))*.28
            desired_roll = (int("D" in self.keys)-int("A" in self.keys))*.65
            self.heading = wrap(self.heading+(int("E" in self.keys)-int("Q" in self.keys))*.6*dt)
            desired_yaw = self.heading
            self.phase = "TAXI" if ground and speed < 12 else "CRUISE"
            if not ground and p[2] < 5 and v[2] < 0:
                self.phase = "LANDING"
            elif ground and speed >= 12:
                self.phase = "TAKEOFF"
            if self.kind == "eVTOL":
                vertical = (self.throttle*2-1)*3
        elif self.started:
            taxi = [(-44,42), (-42,2), (-50,0)]
            circuit = [(125,0,32), (120,90,35), (-145,90,35),
                       (-175,0,18), (-85,0,5)]
            if self.phase in ("FACTORY", "TAXI"):
                self.phase = "TAXI"
                target = np.array(taxi[self.taxi_index], dtype=float)
                delta = target-p[:2]
                if np.linalg.norm(delta) < 2.5:
                    self.taxi_index += 1
                    if self.taxi_index >= len(taxi):
                        self.phase = "TAKEOFF"
                        self.taxi_index = len(taxi)-1
                    else:
                        delta = np.array(taxi[self.taxi_index])-p[:2]
                desired_yaw = math.atan2(delta[1], delta[0])
                self.throttle = .12 if abs(wrap(desired_yaw-yaw)) < .6 else .025
            if self.phase == "TAKEOFF":
                desired_yaw = 0
                self.throttle = 1.0
                if self.kind == "eVTOL":
                    vertical = 3
                    desired_pitch = .08
                    if p[2] > 8:
                        self.phase = "CRUISE"
                else:
                    desired_pitch = -.18 if speed > 22 else 0
                    if p[2] > 5:
                        self.phase = "CRUISE"
            if self.phase == "CRUISE":
                target = np.array(circuit[self.circuit_index])
                d = target-p
                desired_yaw = math.atan2(d[1], d[0])
                desired_roll = float(np.clip(-wrap(desired_yaw-yaw)*.8, -.65, .65))
                desired_pitch = float(np.clip(-d[2]*.035, -.22, .18))
                self.throttle = float(np.clip(.45+(25-speed)*.025, .15, .9))
                if self.kind == "eVTOL":
                    vertical = float(np.clip(d[2]*.6-v[2]*1.5, -3, 3))
                if np.linalg.norm(d[:2]) < 35:
                    self.circuit_index += 1
                    if self.circuit_index >= len(circuit):
                        self.phase = "LANDING"
            if self.phase == "LANDING":
                desired_yaw = float(np.clip(-p[1]*.08, -.4, .4))
                desired_pitch = .055 if p[2] > 2.0 else -.03
                self.throttle = .28 if speed < 22 else .12
                if self.kind == "eVTOL":
                    vertical = float(np.clip((1.15-p[2])*.6-v[2]*1.5, -2, 2))
                if ground:
                    self.throttle = 0
                    brake = True
        else:
            self.throttle = 0
        desired = euler_matrix(desired_roll, desired_pitch, desired_yaw)
        alpha = 8*rotation_vector(desired @ r.T)-4*w
        torque = inertia @ limit_vector(alpha, 3)
        forward = r[:, 0]
        thrust = mass*5*self.throttle*forward
        drag = -mass*(.035 if ground else .012)*speed*v
        force = thrust+drag
        if self.kind == "eVTOL":
            if self.started:
                force += np.array([0, 0, mass*(9.81+vertical)])
        elif not ground or speed > 12:
            # Lift rises with airspeed and positive angle of attack.
            air_forward = max(0, float(np.dot(v, forward)))
            aoa = pitch-math.atan2(v[2], max(air_forward, 1))
            cl = float(np.clip(.35+3*aoa, 0, 1.5))
            area = 18 if self.kind == "Jet Trainer" else 25
            force += r[:, 2]*(.5*1.225*air_forward**2*area*cl)
        if ground and brake:
            force[:2] -= mass*3*limit_vector(v[:2], 1)
        if self.gust > 0:
            force[1] += mass*2*self.gust
            self.gust = max(0, self.gust-dt*1.5)
        self.telemetry = {"airspeed": speed, "altitude": float(p[2]),
                          "pitch": math.degrees(pitch), "roll": math.degrees(roll),
                          "yaw": math.degrees(yaw), "phase": self.phase,
                          "throttle": self.throttle*100}
        return force.astype(np.float32), torque.astype(np.float32)
