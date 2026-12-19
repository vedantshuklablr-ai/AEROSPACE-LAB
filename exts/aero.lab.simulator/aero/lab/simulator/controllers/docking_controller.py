"""Six-axis, body-mounted cold-gas RCS model for a simulated CubeSat."""

import numpy as np

from .uav_controller import limit_vector, quaternion_matrix, rotation_vector


CHASER_PATH = "/World/AeroLab/Chaser_CubeSat"
TARGET_PATH = "/World/AeroLab/Target_Sat"


class ColdGasRCS:
    """Six centerline thrusters and twelve thrusters forming torque couples.

    Each nozzle has a body-frame position, direction and nonnegative force.
    A requested wrench is allocated to opposing pairs with bounded throttle.
    """

    def __init__(self, max_thrust=0.15, arm=0.15):
        self.max_thrust = max_thrust
        self.arm = arm
        axes = np.eye(3)
        self.nozzles = []
        for axis in axes:
            for sign in (-1, 1):
                self.nozzles.append((np.zeros(3), sign*axis))
        for i, axis in enumerate(axes):
            lever = arm*axes[(i+1) % 3]
            tangent = axes[(i+2) % 3]
            for sign in (-1, 1):
                self.nozzles.extend(((lever, sign*tangent),
                                     (-lever, -sign*tangent)))
        self.wrench_matrix = np.column_stack([
            np.concatenate((direction, np.cross(position, direction)))
            for position, direction in self.nozzles
        ])

    def allocate(self, force_body, torque_body, dt):
        # Impulse commands in N*s. Each pair produces a pure torque.
        wrench_impulse = np.concatenate((force_body, torque_body))*dt
        impulses = np.zeros(len(self.nozzles))
        ceiling = self.max_thrust*dt
        for i in range(3):
            component = wrench_impulse[i]
            impulses[2*i + int(component >= 0)] = min(abs(component), ceiling)
            moment = wrench_impulse[i+3]
            pair = 6 + 4*i + 2*int(moment >= 0)
            impulses[pair:pair+2] = min(abs(moment)/(2*self.arm), ceiling)
        return self.wrench_matrix @ impulses, impulses


class DockingController:
    """Approach the target's +X port, then hold gently at the capture pose.

    Port offsets are local to the corresponding rigid-body origins, in metres.
    These defaults must match the authored spacecraft geometry.
    """

    def __init__(self):
        self.rcs = ColdGasRCS()
        self.target_port = np.array([0.5, 0.0, 0.0])
        self.chaser_tip = np.array([0.25, 0.0, 0.0])
        self.reset()

    def reset(self):
        self.phase = "ALIGN"
        self.standoff = 3.0
        self.capture_time = 0.0
        self.distance = None
        self.thrust_mag = 0.0

    def step(self, dt, chaser_pose, chaser_velocity, target_pose,
             target_velocity, mass):
        if dt <= 0 or not np.isfinite(dt) or mass <= 0:
            raise ValueError("Positive timestep and mass required")
        cp, cq = chaser_pose[:3], chaser_pose[3:7]
        tp, tq = target_pose[:3], target_pose[3:7]
        cv, cw = chaser_velocity[:3], chaser_velocity[3:]
        tv, tw = target_velocity[:3], target_velocity[3:]
        cr, tr = quaternion_matrix(cq), quaternion_matrix(tq)
        # The chaser's +X tip faces the target's outward +X port.
        desired_rotation = tr @ np.diag([-1.0, -1.0, 1.0])
        rotation_error = rotation_vector(desired_rotation @ cr.T)
        axis = tr[:, 0]
        port = tp + tr @ self.target_port
        tip = cp + cr @ self.chaser_tip
        tip_velocity = cv + np.cross(cw, cr @ self.chaser_tip)
        port_velocity = tv + np.cross(tw, tr @ self.target_port)
        self.distance = float(np.linalg.norm(tip-port))
        angular_error = float(np.linalg.norm(rotation_error))
        relative_speed = float(np.linalg.norm(tip_velocity-port_velocity))

        if self.phase == "ALIGN":
            staging_center = port + axis*3.0 - desired_rotation @ self.chaser_tip
            if (np.linalg.norm(staging_center-cp) < 0.12
                    and angular_error < 0.08 and relative_speed < 0.08):
                self.phase = "APPROACH"
        if self.phase == "APPROACH":
            # Freeze the reference if attitude or tracking deteriorates.
            if angular_error < 0.15:
                self.standoff = max(0.0, self.standoff - 0.12*dt)
            if self.distance < 0.04 and relative_speed < 0.05 and angular_error < 0.08:
                self.capture_time += dt
                if self.capture_time >= 0.5:
                    self.phase = "SOFT DOCK"
            else:
                self.capture_time = 0.0

        offset = 3.0 if self.phase == "ALIGN" else self.standoff
        desired_center = port + axis*offset - desired_rotation @ self.chaser_tip
        desired_velocity = tv + np.cross(tw, desired_center-tp)
        if self.phase == "APPROACH" and self.standoff > 0 and angular_error < 0.15:
            desired_velocity = desired_velocity - axis*0.12
        # Position/velocity PD with bounded acceleration and angular rate damping.
        acceleration = limit_vector(
            0.35*(desired_center-cp) + 0.9*(desired_velocity-cv), 0.5)
        force_world = mass*acceleration
        torque_world = limit_vector(0.08*rotation_error + 0.08*(tw-cw), 0.2)
        impulse, _ = self.rcs.allocate(cr.T @ force_world, cr.T @ torque_world, dt)
        # Tensor API accepts forces. Integrating these over dt yields the
        # allocated nozzle impulses for the current physics step.
        force = cr @ impulse[:3] / dt
        torque = cr @ impulse[3:] / dt
        self.thrust_mag = float(np.linalg.norm(force))
        return force.astype(np.float32), torque.astype(np.float32)
