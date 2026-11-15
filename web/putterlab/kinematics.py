"""Orientation and position estimation. Pure functions plus one streaming class."""
from __future__ import annotations

import numpy as np

from .config import G


def skew(w):
    return np.array([[0, -w[2], w[1]], [w[2], 0, -w[0]], [-w[1], w[0], 0]])


def expm_so3(w):
    th = np.linalg.norm(w)
    K = skew(w)
    if th < 1e-9:
        return np.eye(3) + K
    K = K / th
    return np.eye(3) + np.sin(th) * K + (1 - np.cos(th)) * (K @ K)


def initial_rotation(a0):
    """World<-body rotation at address.

    z = up from gravity. x = horizontal projection of the sensor X axis, so the
    target line is wherever the face points at address.
    """
    up = a0 / np.linalg.norm(a0)
    xb = np.array([1.0, 0.0, 0.0])
    xw = xb - (xb @ up) * up
    xw /= np.linalg.norm(xw)
    return np.vstack([xw, np.cross(up, xw), up])


class StreamingOrientation:
    """Incremental gyro integrator. The batch path and a live path share this class."""

    def __init__(self, R0, g_mag: float = 1.0, kp: float = 0.0, gate: float = 0.08):
        self.R = np.array(R0, float)
        self.g_mag, self.kp, self.gate = g_mag, kp, gate
        self._n = 0

    def update(self, omega_rad, acc=None, dt: float = 0.005):
        om = omega_rad
        if self.kp > 0 and acc is not None:
            na = np.linalg.norm(acc)
            if abs(na - self.g_mag) < self.gate:
                om = om + self.kp * np.cross(acc / na, self.R[2, :])
        self.R = self.R @ expm_so3(om * dt)
        self._n += 1
        if self._n % 256 == 0:
            u, _, vt = np.linalg.svd(self.R)
            self.R = u @ vt
        return self.R


def integrate_orientation(t, gyro_dps, acc, g_mag, R0, i0, kp=0.0):
    N = len(t)
    R = np.empty((N, 3, 3))
    R[: i0 + 1] = R0
    w = np.deg2rad(gyro_dps)
    so = StreamingOrientation(R0, g_mag, kp)
    for k in range(i0, N - 1):
        R[k + 1] = so.update(0.5 * (w[k] + w[k + 1]), acc[k + 1], t[k + 1] - t[k])
    return R


def world_accel(R, acc_g, g_mag):
    """Specific force in g -> world acceleration in m/s^2 with gravity removed.

    Scaling by G / g_mag cancels a common accelerometer scale error.
    """
    return np.einsum("nij,nj->ni", R, acc_g) * (G / g_mag) - np.array([0.0, 0.0, G])


def cumtrapz(y, t):
    out = np.zeros_like(y, dtype=float)
    out[1:] = np.cumsum(0.5 * (y[1:] + y[:-1]) * np.diff(t)[:, None], axis=0)
    return out


def zupt_integrate(t, a_w, i_s, i_top, i_imp, i_end):
    """Integrate with zero-velocity updates.

    Velocity is zero at i_s (address) and i_top (end of backswing). A constant
    acceleration bias, fitted from that first segment, is removed everywhere.
    After impact the sampled spike is under-resolved, so the post-impact segment
    is closed with a linear ramp that forces zero velocity at i_end. Post-impact
    output is indicative only.
    """
    N = len(t)
    v_raw = cumtrapz(a_w[i_s:], t[i_s:])
    bias = v_raw[i_top - i_s] / (t[i_top] - t[i_s])
    v = cumtrapz(a_w[i_s:] - bias, t[i_s:])
    j_imp, j_end = i_imp - i_s, i_end - i_s
    resid = v[j_end].copy()
    ramp = np.zeros(len(v))
    if j_end > j_imp:
        ramp[j_imp + 1 : j_end + 1] = np.linspace(0, 1, j_end - j_imp + 1)[1:]
    ramp[j_end + 1 :] = 1.0
    v = v - ramp[:, None] * v[j_end]
    v[j_end:] = 0.0
    p = cumtrapz(v, t[i_s:])
    vel = np.zeros((N, 3)); vel[i_s:] = v
    pos = np.zeros((N, 3)); pos[i_s:] = p
    return vel, pos, bias, resid


def face_point(R, pos, vel, omega_rad, r_b, i_s):
    """Move position and velocity from the sensor to the face centre.

    r_b is the sensor-to-face vector in the sensor frame. For a rigid body:
        p_f = p_s + R r,   v_f = v_s + R (omega x r)
    The path that matters for ball direction is the face centre path.
    """
    r_b = np.asarray(r_b, float)
    off = np.einsum("nij,j->ni", R, r_b)
    pos_f = pos + off - off[i_s]
    pos_f[:i_s] = 0.0
    vel_f = vel + np.einsum("nij,nj->ni", R, np.cross(omega_rad, r_b))
    return pos_f, vel_f
