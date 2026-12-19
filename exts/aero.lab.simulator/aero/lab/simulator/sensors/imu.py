"""Differenced rigid-body IMU with body-frame specific force and gyro."""
import numpy as np


class SimulatedIMU:
    def __init__(self):
        self.previous_velocity = None
        self.reading = None

    def reset(self):
        self.previous_velocity = None
        self.reading = None

    def sample(self, dt, rotation, quaternion_xyzw, velocity, omega, gravity):
        if dt <= 0:
            return self.reading
        v = np.asarray(velocity, dtype=float)
        acceleration = (np.zeros(3) if self.previous_velocity is None
                        else (v-self.previous_velocity)/dt)
        valid = self.previous_velocity is not None
        self.previous_velocity = v.copy()
        q = np.asarray(quaternion_xyzw)
        self.reading = {
            "valid": valid,
            "specific_force_body_m_s2": (rotation.T @ (acceleration-gravity)).tolist(),
            "angular_velocity_body_rad_s": (rotation.T @ omega).tolist(),
            "attitude_wxyz": [float(q[3]), *map(float, q[:3])],
        }
        return self.reading
