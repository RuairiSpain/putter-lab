"""Stroke segmentation: address, top of backswing, impact, end."""
from __future__ import annotations

import numpy as np

from .config import Detect
from .results import Phases


def find_address(t, acc, gyro, det: Detect):
    fs = 1.0 / np.median(np.diff(t))
    n0 = int(0.3 * fs)
    g0, a0 = np.median(gyro[:n0], 0), np.median(acc[:n0], 0)
    moving = (np.linalg.norm(gyro - g0, axis=1) > det.still_gyro_dps) | \
             (np.linalg.norm(acc - a0, axis=1) > det.still_acc_g)
    run = moving[:-2] & moving[1:-1] & moving[2:]
    idx = np.flatnonzero(run)
    if not len(idx):
        raise ValueError("No motion found. Was the stroke recorded?")
    onset = int(idx[0])
    i0, i1 = int(0.1 * fs), onset - int(det.onset_pad_s * fs)
    if (i1 - i0) / fs < det.min_still_s:
        raise ValueError(f"Need at least {det.min_still_s:.1f} s still at address, got {(i1 - i0) / fs:.2f} s")
    return i0, i1


def detect_phases(t, gyro, gbias, a_w, v_raw, i_a0, i_a1, det: Detect) -> Phases:
    """v_raw is velocity from a first integration, with drift, starting at i_a1."""
    fs = 1.0 / np.median(np.diff(t))
    i_s, N = i_a1, len(t)
    vx = v_raw[:, 0]
    j_pk = int(np.argmax(vx))
    below = np.flatnonzero(vx[:j_pk] <= 0)
    if not len(below):
        raise ValueError("No backswing found (forward velocity never negative).")
    j_top = int(below[-1])
    w = int(0.04 * fs)
    lo, hi = max(1, j_top - w), min(len(vx) - 1, j_top + w)
    j_top = lo + int(np.argmin(np.linalg.norm(v_raw[lo:hi, :2], axis=1)))
    i_top, i_pk = i_s + j_top, i_s + j_pk
    lo, hi = max(i_pk - 5, i_top + 1), min(i_pk + 9, N - 1)
    i_imp = lo + int(np.argmin(a_w[lo:hi, 0]))
    still = (np.linalg.norm(gyro - gbias, axis=1) < det.end_gyro_dps) & \
            (np.linalg.norm(a_w, axis=1) < det.end_acc_m_s2)
    m = int(det.end_still_s * fs)
    i_end = N - 1
    for k in range(i_imp + 3, N - m):
        if still[k : k + m].all():
            i_end = k
            break
    return Phases(i_a0, i_a1, i_s, i_top, i_imp, i_end)
