"""Smoothness of the stroke from the head speed profile.

Speed is the integral of acceleration, so it is already smooth. Differentiating it with a
Savitzky-Golay filter gives along-path acceleration and jerk without differentiating raw
accelerometer noise twice. Compare values between strokes of the same player. Do not
compare absolute values with lab papers that used other sampling and filtering.
"""
from __future__ import annotations

import numpy as np
from scipy.signal import find_peaks, savgol_filter

from .results import Track

WINDOW = 15      # samples (75 ms at 200 Hz)
POLY = 4


def path_derivs(trk: Track) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Speed (m/s), along-path acceleration (m/s2) and jerk (m/s3)."""
    dt = float(np.median(np.diff(trk.t)))
    speed = np.linalg.norm(trk.vel[:, :2], axis=1)
    w = min(WINDOW, (len(speed) // 2) * 2 - 1)
    acc = savgol_filter(speed, w, POLY, deriv=1, delta=dt)
    jerk = savgol_filter(speed, w, POLY, deriv=2, delta=dt)
    return speed, acc, jerk


def normalised_jerk(jerk: np.ndarray, dt: float, length_m: float) -> float:
    """Dimensionless jerk cost, sqrt(0.5 * integral(j^2) * T^5 / L^2). Lower is smoother."""
    T = dt * (len(jerk) - 1)
    if T <= 0 or length_m <= 0:
        return float("nan")
    cost = 0.5 * float(np.sum(jerk**2) * dt) * T**5 / length_m**2
    return float(np.sqrt(cost))


def forward_slice(trk: Track) -> slice:
    """Top of backswing to just before impact. The filter smears the impact step over half a window, so stop short of it."""
    ph = trk.phases
    return slice(ph.i_top, ph.i_imp - WINDOW // 2)


def speed_peaks(speed: np.ndarray, rel_prominence: float = 0.05) -> int:
    """Local speed maxima in the forward stroke. One is smooth. More than one is a stutter."""
    if len(speed) < 3 or speed.max() <= 0:
        return 0
    pk, _ = find_peaks(np.r_[0.0, speed, 0.0], prominence=rel_prominence * speed.max())
    return int(len(pk))


def accel_sign_changes(acc: np.ndarray, rel_dead_band: float = 0.1) -> int:
    """Times acceleration changes sign, ignoring values under 10 percent of the peak."""
    if not len(acc):
        return 0
    a = acc[np.abs(acc) > rel_dead_band * np.abs(acc).max()]
    return int(np.sum(np.diff(np.sign(a)) != 0)) if len(a) > 1 else 0
