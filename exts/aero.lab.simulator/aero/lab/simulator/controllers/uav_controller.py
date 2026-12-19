"""Z-up, metre-based single rigid-body flight controller for PhysX tensors."""

import math

import numpy as np


BODY_PATH = "/World/AeroLab/UAV_Chassis"
GATE_PATHS = tuple(f"/World/AeroLab/Gate_{i}" for i in range(3))
GRAVITY_PRESETS = (9.81, 3.72, 1.62, 0.0)


def limit_vector(value, maximum):
    magnitude = float(np.linalg.norm(value))
    return value * min(1.0, maximum / max(magnitude, 1e-12))


def quaternion_matrix(q):
    """PhysX quaternion order is x, y, z, w."""
    x, y, z, w = q / max(float(np.linalg.norm(q)), 1e-12)
    return np.array([
        [1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
        [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
        [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)],
    ])


def rotation_vector(matrix):
    """Logarithm of a rotation, including rotations near 180 degrees."""
    trace = float(np.trace(matrix))
    if trace > 0:
        s = 2 * math.sqrt(max(trace + 1, 0))
        q = np.array([(matrix[2, 1]-matrix[1, 2])/s,
                      (matrix[0, 2]-matrix[2, 0])/s,
                      (matrix[1, 0]-matrix[0, 1])/s, s/4])
    else:
        i = int(np.argmax(np.diag(matrix)))
        j, k = (i+1) % 3, (i+2) % 3
        s = 2 * math.sqrt(max(1 + matrix[i, i] - matrix[j, j] - matrix[k, k], 0))
        q = np.zeros(4)
        q[i] = s/4
        q[j] = (matrix[j, i]+matrix[i, j])/s
        q[k] = (matrix[k, i]+matrix[i, k])/s
        q[3] = (matrix[k, j]-matrix[j, k])/s
    if q[3] < 0:
        q = -q
    length = float(np.linalg.norm(q[:3]))
    if length < 1e-9:
        return 2*q[:3]
    return q[:3] * (2*math.atan2(length, q[3])/length)


def desired_rotation(force, heading):
    z = force / np.linalg.norm(force)
    heading_axis = np.array([math.cos(heading), math.sin(heading), 0.0])
    y = np.cross(z, heading_axis)
    if np.linalg.norm(y) < 1e-5:
        y = np.cross(z, np.array([-math.sin(heading), math.cos(heading), 0.0]))
    y /= np.linalg.norm(y)
    return np.column_stack((np.cross(y, z), y, z))


def euler_matrix(roll, pitch, yaw):
    cr, sr = math.cos(roll), math.sin(roll)
    cp, sp = math.cos(pitch), math.sin(pitch)
    cy, sy = math.cos(yaw), math.sin(yaw)
    return np.array([
        [cy*cp, cy*sp*sr-sy*cr, cy*sp*cr+sy*sr],
        [sy*cp, sy*sp*sr+cy*cr, sy*sp*cr-cy*sr],
        [-sp, cp*sr, cp*cr],
    ])


class PID:
    def __init__(self, kp, ki, kd, integral_limit):
        self.kp, self.ki, self.kd = kp, ki, kd
        self.integral_limit = integral_limit
        self.integral = 0.0

    def reset(self):
        self.integral = 0.0

    def update(self, error, error_rate, dt):
        # Measured velocity supplies the derivative without setpoint kick.
        self.integral = float(np.clip(self.integral + error*dt,
                                      -self.integral_limit, self.integral_limit))
        return self.kp*error + self.ki*self.integral + self.kd*error_rate


class UAVController:
    """The caller owns the physics subscription and passes a live tensor view."""

    def __init__(self):
        self.mode = "AUTONOMOUS"
        self.keys = set()
        self.gates = []
        self.reset()

    def reset(self):
        self.altitude_pid = PID(3.0, 0.6, 2.8, 2.0)
        self.attitude_integral = np.zeros(3)
        self.altitude_target = None
        self.heading = None
        self.gate_index = 0
        self.previous_gate_position = None
        self.hover_target = None
        self.keys.clear()
        self.telemetry = None

    def set_mode(self, mode):
        if mode not in ("AUTONOMOUS", "MANUAL TELEOP"):
            raise ValueError("Unknown flight mode")
        if mode != self.mode:
            self.mode = mode
            self.reset()

    def set_gates(self, gates):
        # Each entry contains a world-space center and unit forward normal.
        self.gates = [(np.asarray(p, dtype=float), np.asarray(n, dtype=float))
                      for p, n in gates]
        self.gate_index = 0
        self.previous_gate_position = None
        self.hover_target = None

    def _waypoint(self, position):
        if self.gate_index >= len(self.gates):
            if self.hover_target is None:
                self.hover_target = position.copy()
            return self.hover_target
        center, normal = self.gates[self.gate_index]
        offset = position - center
        signed = float(np.dot(offset, normal))
        lateral = np.linalg.norm(offset - signed*normal)
        previous = self.previous_gate_position
        crossed = False
        if previous is not None:
            old = float(np.dot(previous-center, normal))
            if old < 0 <= signed:
                fraction = -old / max(signed-old, 1e-9)
                crossing = previous + fraction*(position-previous)
                crossed = np.linalg.norm(crossing-center) <= 0.65
        self.previous_gate_position = position.copy()
        if crossed:
            self.gate_index += 1
            self.previous_gate_position = None
            if self.gate_index == len(self.gates):
                self.hover_target = center + 1.0*normal
            return self._waypoint(position)
        # Approach from the negative side, then drive beyond the gate plane.
        if signed > 0.2 and lateral > 0.65:
            return center - 1.5*normal
        if signed > 0.2 and lateral <= 0.65:
            return center - 1.5*normal
        return center + 1.5*normal

    def step(self, dt, position, quaternion, velocity, omega, gravity):
        if not math.isfinite(dt) or dt <= 0:
            raise ValueError("Physics dt must be positive and finite")
        position = np.asarray(position, dtype=float)
        velocity = np.asarray(velocity, dtype=float)
        omega = np.asarray(omega, dtype=float)
        gravity = np.asarray(gravity, dtype=float)
        rotation = quaternion_matrix(np.asarray(quaternion, dtype=float))
        if self.heading is None:
            self.heading = math.atan2(rotation[1, 0], rotation[0, 0])
        if self.altitude_target is None:
            self.altitude_target = float(position[2])
        mass = 1.5
        if self.mode == "AUTONOMOUS":
            target = self._waypoint(position) if self.gates else position.copy()
            if not self.gates:
                if self.hover_target is None:
                    self.hover_target = position.copy()
                target = self.hover_target
            self.altitude_target = float(target[2])
            horizontal = limit_vector(
                1.8*(target[:2]-position[:2]) - 2.3*velocity[:2], 3.0)
            az = float(np.clip(self.altitude_pid.update(
                self.altitude_target-position[2], -velocity[2], dt), -4.0, 4.0))
            acceleration = np.array([horizontal[0], horizontal[1], az])
            force = mass*(acceleration-gravity)
            force = limit_vector(force, 30.0)
            desired = (desired_rotation(force, self.heading)
                       if np.linalg.norm(force) > 1e-6 else
                       euler_matrix(0, 0, self.heading))
        else:
            def key(name):
                return int(name in self.keys)
            self.heading += (key("E")-key("Q"))*1.4*dt
            roll = (key("D")-key("A"))*0.40
            pitch = (key("W")-key("S"))*0.40
            desired = euler_matrix(roll, pitch, self.heading)
            self.altitude_target += (key("SPACE")-key("SHIFT"))*1.5*dt
            az = float(np.clip(self.altitude_pid.update(
                self.altitude_target-position[2], -velocity[2], dt), -4.0, 4.0))
            # Compensate vertical thrust loss when tilted.
            magnitude = np.clip(mass*(az-gravity[2]) /
                                max(float(rotation[2, 2]), 0.35), 0.0, 30.0)
            force = rotation[:, 2]*magnitude

        # World-frame attitude error and angular damping.
        error = rotation_vector(desired @ rotation.T)
        self.attitude_integral = np.clip(self.attitude_integral + error*dt, -0.4, 0.4)
        torque = limit_vector(5.0*error + 0.35*self.attitude_integral - 2.2*omega, 8.0)
        # A single thrust axis cannot instantaneously produce lateral force.
        if self.mode == "AUTONOMOUS":
            force = rotation[:, 2]*max(0.0, float(np.dot(force, rotation[:, 2])))
        self.telemetry = {
            "position": tuple(float(x) for x in position),
            "velocity": tuple(float(x) for x in velocity),
            "altitude": float(position[2]),
            "mode": self.mode,
        }
        return force.astype(np.float32), torque.astype(np.float32)
