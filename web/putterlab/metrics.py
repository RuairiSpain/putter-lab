"""Stroke metrics. Add one with the @metric decorator, nothing else to wire up.

    @metric("my_metric", "mm")
    def _(trk, cfg): return ...

All lengths in the Track are metres, angles degrees. Metric values use mm, deg, ms.
"""
from __future__ import annotations

import numpy as np

from .config import Config
from . import smoothness as sm
from .results import Track

_REG: dict = {}


def metric(name: str, unit: str = ""):
    def deco(fn):
        _REG[name] = (fn, unit)
        return fn
    return deco


_GRIP: dict = {}


def grip_metric(name: str, unit: str = ""):
    """Like @metric, but the function gets the head track, the grip track and the config."""
    def deco(fn):
        _GRIP[name] = (fn, unit)
        return fn
    return deco


def units() -> dict:
    return {**{k: u for k, (_, u) in _REG.items()}, **{k: u for k, (_, u) in _GRIP.items()}}


def compute_grip(head: Track, grip: Track, cfg: Config) -> dict:
    out = {}
    for k, (fn, _) in _GRIP.items():
        v = float(fn(head, grip, cfg))
        if np.isfinite(v):
            out[k] = v
    return out


def compute_all(trk: Track, cfg: Config) -> dict:
    return {k: float(fn(trk, cfg)) for k, (fn, _) in _REG.items()}


# ---------------------------------------------------------------- helpers
def _v_pre(trk):
    # Velocity is an integral, so it is smooth. Use the last sample before the impact spike.
    # Averaging several samples biases the path angle on an arced path by about 0.2 degrees.
    return trk.vel[trk.phases.i_imp - 1]


def _t_start(trk):
    ph = trk.phases
    sp = np.linalg.norm(trk.vel[ph.i_s : ph.i_top, :2], axis=1)
    return trk.t[ph.i_s + int(np.argmax(sp > 0.02))]


def _speed(trk):
    return np.linalg.norm(trk.vel[:, :2], axis=1)


# ---------------------------------------------------------------- timing
@metric("backswing_time_ms", "ms")
def _(t, c): return 1e3 * (t.t[t.phases.i_top] - _t_start(t))


@metric("forward_time_ms", "ms")
def _(t, c): return 1e3 * (t.t[t.phases.i_imp] - t.t[t.phases.i_top])


@metric("tempo_ratio", "")
def _(t, c):
    return (t.t[t.phases.i_top] - _t_start(t)) / (t.t[t.phases.i_imp] - t.t[t.phases.i_top])


# ---------------------------------------------------------------- length and speed
@metric("backswing_length_mm", "mm")
def _(t, c): return 1e3 * (t.pos[t.phases.i_s, 0] - t.pos[t.phases.i_top, 0])


@metric("forward_length_mm", "mm")
def _(t, c): return 1e3 * (t.pos[t.phases.i_imp, 0] - t.pos[t.phases.i_top, 0])


@metric("impact_speed_m_s", "m/s")
def _(t, c): return np.linalg.norm(_v_pre(t)[:2])


@metric("peak_speed_m_s", "m/s")
def _(t, c): return _speed(t)[t.phases.i_s : t.phases.i_imp + 1].max()


@metric("impact_to_peak_speed", "")
def _(t, c): return np.linalg.norm(_v_pre(t)[:2]) / _speed(t)[t.phases.i_s : t.phases.i_imp + 1].max()


@metric("accel_at_impact_m_s2", "m/s2")
def _(t, c): return t.a_world[t.phases.i_imp - 8 : t.phases.i_imp - 2, 0].mean()


# ---------------------------------------------------------------- face
@metric("face_yaw_top_deg", "deg")
def _(t, c): return t.yaw[t.phases.i_top]


@metric("face_yaw_impact_deg", "deg")
def _(t, c): return t.yaw[t.phases.i_imp]


@metric("face_rotation_deg", "deg")
def _(t, c): return t.yaw[t.phases.i_imp] - t.yaw[t.phases.i_top]


@metric("loft_change_deg", "deg")
def _(t, c): return t.pitch[t.phases.i_imp] - t.pitch[t.phases.i_s]


@metric("dynamic_loft_deg", "deg")
def _(t, c):
    # Assumes the sole sits flat at address so address loft equals static loft.
    return c.putter.static_loft_deg + t.pitch[t.phases.i_imp] - t.pitch[t.phases.i_s]


# ---------------------------------------------------------------- path
@metric("path_angle_impact_deg", "deg")
def _(t, c):
    v = _v_pre(t)
    return np.degrees(np.arctan2(v[1], v[0]))


@metric("face_to_path_deg", "deg")
def _(t, c):
    v = _v_pre(t)
    return t.yaw[t.phases.i_imp] - np.degrees(np.arctan2(v[1], v[0]))


@metric("impact_offset_x_mm", "mm")
def _(t, c): return 1e3 * t.pos[t.phases.i_imp, 0]


@metric("impact_offset_y_mm", "mm")
def _(t, c): return 1e3 * t.pos[t.phases.i_imp, 1]


@metric("path_lateral_range_mm", "mm")
def _(t, c): return 1e3 * np.ptp(t.pos[t.phases.i_s : t.phases.i_imp + 1, 1])


# ---------------------------------------------------------------- lie, closure rate, smoothness
@metric("lie_change_deg", "deg")
def _(t, c):
    """Rotation about the face normal from address to impact. + raises the left side as seen from behind."""
    return t.roll[t.phases.i_imp] - t.roll[t.phases.i_s]


@metric("face_rotation_rate_impact_dps", "deg/s")
def _(t, c):
    i = t.phases.i_imp
    dt = float(np.median(np.diff(t.t)))
    return (t.yaw[i - 1] - t.yaw[i - 6]) / (5 * dt)


@metric("yaw_accel_range_impact_dps2", "deg/s2")
def _(t, c):
    """Range of face rotational acceleration within 100 ms before impact. Large values mean a jerky release."""
    from scipy.signal import savgol_filter
    i, dt = t.phases.i_imp, float(np.median(np.diff(t.t)))
    n = int(round(0.1 / dt))
    seg = t.yaw[max(0, i - n - 8) : i]
    if len(seg) < 9:
        return 0.0
    a = savgol_filter(seg, 9, 3, deriv=2, delta=dt)[-n:]
    return float(np.ptp(a))


@metric("jerk_norm_forward", "")
def _(t, c):
    _, _, j = sm.path_derivs(t)
    sl = sm.forward_slice(t)
    dt = float(np.median(np.diff(t.t)))
    length = abs(t.pos[sl.stop - 1, 0] - t.pos[sl.start, 0])
    return sm.normalised_jerk(j[sl], dt, length)


@metric("speed_peaks_forward", "")
def _(t, c):
    sp, _, _ = sm.path_derivs(t)
    return sm.speed_peaks(sp[sm.forward_slice(t)])


@metric("accel_sign_changes_forward", "")
def _(t, c):
    _, a, _ = sm.path_derivs(t)
    return sm.accel_sign_changes(a[sm.forward_slice(t)])


# ---------------------------------------------------------------- vertical path
@metric("lift_top_mm", "mm")
def _(t, c):
    """Head height above the set-up position at the top of the backswing. Estimated from the accelerometer,
    so expect about 3 mm of error. Height near impact is not reported because drift is as large as the signal."""
    return 1e3 * t.pos[t.phases.i_top, 2]


# ---------------------------------------------------------------- grip sensor
def _travel(trk, i0, i1):
    """Path length in metres over samples i0..i1."""
    return float(np.linalg.norm(np.diff(trk.pos[i0 : i1 + 1, :2], axis=0), axis=1).sum())


@grip_metric("handle_head_ratio", "")
def _(h, g, c):
    """How far the handle travels compared with the head in the forward stroke.
    About 1 means the whole putter is pushed along. About 0.35 is a shoulder rock. Near 0 is a wrist hinge."""
    ph = h.phases
    return _travel(g, ph.i_top, ph.i_imp) / max(_travel(h, ph.i_top, ph.i_imp), 1e-6)


@grip_metric("handle_speed_impact_m_s", "m/s")
def _(h, g, c): return np.linalg.norm(g.vel[h.phases.i_imp - 1, :2])


@grip_metric("handle_speed_loss_pct", "%")
def _(h, g, c):
    """Percentage the handle slowed between its forward-stroke peak and impact. Hands that stop early flip the head."""
    ph = h.phases
    sp = _speed(g)[ph.i_top : ph.i_imp]
    peak = sp.max()
    return 100.0 * (peak - sp[-1]) / peak if peak > 1e-6 else 0.0


@grip_metric("shaft_swing_deg", "deg")
def _(h, g, c):
    """Total shaft rotation about the sideways axis during the stroke. Zero for a pure push."""
    ph = h.phases
    return float(np.ptp(g.pitch[ph.i_s : ph.i_imp + 1]))


@grip_metric("grip_head_angle_gap_deg", "deg")
def _(h, g, c):
    """Largest disagreement between head and grip rotation since address. A rigid putter gives about 0.
    A large value means a loose sensor, a bent shaft or a bad sync."""
    ph = h.phases
    sl = slice(ph.i_s, ph.i_imp + 1)
    a = ph.i_a1
    dy = (g.yaw[sl] - g.yaw[a]) - (h.yaw[sl] - h.yaw[a])
    dp = (g.pitch[sl] - g.pitch[a]) - (h.pitch[sl] - h.pitch[a])
    return float(np.hypot(dy, dp).max())
