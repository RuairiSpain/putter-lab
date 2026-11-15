"""StrokeResult to wire models."""
from __future__ import annotations

import numpy as np

from .. import metrics
from .. import smoothness
from ..coach import make_tolerance_deg
from ..config import BALL_DIAMETER_M, CUP_DIAMETER_M, Config
from ..results import StrokeResult
from .models import Flag, PhaseTimes, Series, SessionOut, Setup, Stroke


def _num(v):
    if isinstance(v, (bool, str)):
        return v
    f = float(v)
    return f if np.isfinite(f) else 0.0


def stroke_to_model(r: StrokeResult, sid: str, pre_ms: float = 150.0, post_ms: float = 120.0) -> Stroke:
    trk = r.head
    ph = trk.phases
    t_imp = trk.t[ph.i_imp]
    i0 = max(0, int(np.searchsorted(trk.t, trk.t[ph.i_s] - pre_ms * 1e-3)))
    i1 = min(len(trk.t) - 1, int(np.searchsorted(trk.t, trk.t[ph.i_end] + post_ms * 1e-3)))
    sl = slice(i0, i1 + 1)
    _, acc_path, jerk = smoothness.path_derivs(trk)
    i_a = ph.i_s
    rel_ms = lambda i: float(1e3 * (trk.t[i] - t_imp))
    series = Series(
        t_ms=(1e3 * (trk.t[sl] - t_imp)).round(2).tolist(),
        speed_m_s=np.linalg.norm(trk.vel[sl, :2], axis=1).round(4).tolist(),
        accel_m_s2=acc_path[sl].round(3).tolist(),
        jerk_m_s3=jerk[sl].round(2).tolist(),
        face_yaw_deg=(trk.yaw[sl] - trk.yaw[i_a]).round(3).tolist(),
        face_pitch_deg=(trk.pitch[sl] - trk.pitch[i_a]).round(3).tolist(),
        face_roll_deg=(trk.roll[sl] - trk.roll[i_a]).round(3).tolist(),
        x_mm=(1e3 * trk.pos[sl, 0]).round(2).tolist(),
        y_mm=(1e3 * trk.pos[sl, 1]).round(2).tolist(),
        z_mm=(1e3 * trk.pos[sl, 2]).round(2).tolist(),
        grip_x_mm=None if r.grip is None else (1e3 * r.grip.pos[sl, 0]).round(2).tolist(),
        grip_y_mm=None if r.grip is None else (1e3 * r.grip.pos[sl, 1]).round(2).tolist(),
    )
    return Stroke(
        id=sid,
        valid=bool(r.quality.get("valid", True)),
        metrics={k: _num(v) for k, v in r.metrics.items()},
        derived={k: _num(v) for k, v in r.derived.items()},
        flags=[Flag(code=c, level=a, text=b) for c, a, b in r.flags],
        phases=PhaseTimes(start_ms=rel_ms(ph.i_s), top_ms=rel_ms(ph.i_top), impact_ms=0.0, end_ms=rel_ms(ph.i_end)),
        series=series,
        quality={k: _num(v) for k, v in r.quality.items() if isinstance(v, (bool, int, float, np.floating, np.bool_, str))},
    )


def setup_from(cfg: Config) -> Setup:
    d = cfg.shot.distance_m
    return Setup(
        distance_m=d, stimp_ft=cfg.green.stimp_ft, face_weight=cfg.shot.face_weight,
        make_tolerance_deg=make_tolerance_deg(d), pace_tolerance_m=cfg.bands.pace_tolerance_m,
        cup_diameter_mm=1e3 * CUP_DIAMETER_M, ball_diameter_mm=1e3 * BALL_DIAMETER_M,
        tempo_band=list(cfg.bands.tempo), dynamic_loft_band_deg=list(cfg.bands.dynamic_loft_deg),
    )


def session_to_model(results: list[StrokeResult], cfg: Config) -> SessionOut:
    return SessionOut(setup=setup_from(cfg), units=metrics.units(),
                      strokes=[stroke_to_model(r, f"s{i + 1}") for i, r in enumerate(results)])
