"""Map raw metrics to putting outcomes and coaching flags.

Sources behind the numbers (see REVIEW.md for links):
  * Start direction is mostly face angle. Published splits: about 83 percent face
    and 17 percent path (Pelz via SAM PuttLab), 80/17/3 with impact point in one
    study, and up to 90 percent or more in others.
  * Tour putting tempo is about 1.8 to 2.2 backswing:forward.
  * Impact loft of about 3 to 4 degrees is the commonly quoted window.
  * Stimpmeter release speed 6.4 ft/s (USGA toolkit). Rolling deceleration is
    speed dependent, so the constant-deceleration distance is approximate.
"""
from __future__ import annotations

import math

from .config import BALL_DIAMETER_M, CUP_DIAMETER_M, FT, Config


def make_tolerance_deg(distance_m: float) -> float:
    """Start-line error that still lets the ball centre fall inside the cup edge.

    Ignores break and the extra speed-dependent narrowing of the effective cup.
    """
    half = (CUP_DIAMETER_M - BALL_DIAMETER_M) / 2.0
    return math.degrees(math.atan(half / distance_m))


def green_deceleration(cfg: Config) -> float:
    v = cfg.green.release_speed_m_s
    return v * v / (2.0 * cfg.green.stimp_ft * FT)


def derive(m: dict, cfg: Config):
    s = cfg.shot
    d = s.distance_m
    start = s.face_weight * m["face_yaw_impact_deg"] + (1 - s.face_weight) * m["path_angle_impact_deg"]
    tol = make_tolerance_deg(d)
    a = green_deceleration(cfg)
    ball_v = s.impact_ratio * m["impact_speed_m_s"]
    roll = ball_v**2 / (2 * a)
    derived = dict(
        start_line_deg=start,
        start_line_miss_mm=1e3 * d * math.tan(math.radians(start)),
        start_line_tolerance_deg=tol,
        ball_speed_m_s=ball_v,
        roll_distance_m=roll,
        pace_error_m=roll - d,
        head_speed_needed_m_s=math.sqrt(2 * a * d) / s.impact_ratio,
        green_deceleration_m_s2=a,
    )
    b = cfg.bands
    flags = []
    if abs(start) > tol:
        flags.append(("start_line", "warn", f"Start line {start:+.2f} deg is outside the {tol:.2f} deg window for {d:.1f} m"))
    lo, hi = b.tempo
    if not lo <= m["tempo_ratio"] <= hi:
        flags.append(("tempo", "info", f"Tempo {m['tempo_ratio']:.2f}:1 is outside the {lo}-{hi} range"))
    lo, hi = b.dynamic_loft_deg
    if not lo <= m["dynamic_loft_deg"] <= hi:
        flags.append(("loft", "info", f"Dynamic loft {m['dynamic_loft_deg']:.1f} deg is outside {lo}-{hi}"))
    if m["accel_at_impact_m_s2"] < b.decel_at_impact_m_s2:
        flags.append(("decel", "warn", f"Head is decelerating at impact ({m['accel_at_impact_m_s2']:.1f} m/s2)"))
    if abs(derived["pace_error_m"]) > b.pace_tolerance_m:
        flags.append(("pace", "info", f"Predicted roll {roll:.1f} m vs target {d:.1f} m (model is approximate)"))
    return derived, flags


def grip_flags(m: dict, cfg: Config) -> list:
    """Flags from the grip metrics. Empty when there is no grip sensor."""
    out = []
    if "grip_head_angle_gap_deg" not in m:
        return out
    b = cfg.bands
    gap = m["grip_head_angle_gap_deg"]
    if gap > b.grip_gap_warn_deg:
        out.append(("grip_rigid", "warn", f"Head and grip angles disagree by {gap:.1f}\u00b0. Check the grip sensor is tight on the shaft."))
    loss = m["handle_speed_loss_pct"]
    if loss > b.handle_loss_warn_pct:
        out.append(("handle_decel", "warn", f"Hands slowed by {loss:.0f}% before impact. Keep them moving through the ball."))
    return out
