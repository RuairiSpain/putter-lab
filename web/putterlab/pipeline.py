"""Raw session -> StrokeResult."""
from __future__ import annotations

import numpy as np

from . import coach, metrics, timebase
from .config import Config
from .io import Session, load_session
from .kinematics import (cumtrapz, face_point, initial_rotation, integrate_orientation,
                         world_accel, zupt_integrate)
from .phases import detect_phases, find_address
from .results import Phases, StrokeResult, Track


def analyse_track(t, acc, gyro, cfg: Config, phases: Phases | None = None, r_face=None) -> Track:
    if phases is None:
        i_a0, i_a1 = find_address(t, acc, gyro, cfg.detect)
    else:
        i_a0, i_a1 = phases.i_a0, phases.i_a1
    gbias = gyro[i_a0:i_a1].mean(0)
    a0 = acc[i_a0:i_a1].mean(0)
    g_mag = float(np.linalg.norm(a0))
    R = integrate_orientation(t, gyro - gbias, acc, g_mag, initial_rotation(a0), i_a1, cfg.kp)
    a_w = world_accel(R, acc, g_mag)
    a_w[:i_a1] = 0.0
    if phases is None:
        v_raw = cumtrapz(a_w[i_a1:], t[i_a1:])
        phases = detect_phases(t, gyro, gbias, a_w, v_raw, i_a0, i_a1, cfg.detect)
    vel, pos, bias, resid = zupt_integrate(t, a_w, phases.i_s, phases.i_top, phases.i_imp, phases.i_end)
    if r_face is not None:
        pos, vel = face_point(R, pos, vel, np.deg2rad(gyro - gbias), r_face, phases.i_s)
    fs = 1.0 / np.median(np.diff(t))
    quality = dict(
        address_still_s=(i_a1 - i_a0) / fs,
        gravity_g=g_mag,
        accel_bias_m_s2=float(np.linalg.norm(bias)),
        end_residual_speed_m_s=float(np.linalg.norm(resid)),
        acc_clipped=bool(np.abs(acc).max() > 15.9),
        gyro_clipped=bool(np.abs(gyro).max() > 1990),
    )
    return Track(t=t, pos=pos, vel=vel,
                 yaw=np.degrees(np.arctan2(R[:, 1, 0], R[:, 0, 0])),
                 pitch=np.degrees(np.arcsin(np.clip(R[:, 2, 0], -1, 1))),
                 a_world=a_w, phases=phases, quality=quality,
                 roll=np.degrees(np.arctan2(R[:, 2, 1], R[:, 2, 2])))


def _times(stream, cfg: Config):
    if cfg.robust_time:
        return timebase.reconstruct_times(stream.host_t, cfg.rate_hz)
    return timebase.sample_times_ls(stream.host_t)


def analyse_session(sess: Session, cfg: Config | None = None) -> StrokeResult:
    cfg = cfg or Config()
    if "head" not in sess.sensors:
        raise ValueError("Session needs a 'head' sensor")
    head = sess.sensors["head"]
    fit_h = _times(head, cfg)
    th, (acc_h, gyr_h), gap_strict = timebase.resample_uniform(fit_h.t, [head.acc, head.gyro], cfg.rate_hz)
    gap_h = timebase.gap_mask(fit_h.t, th, cfg.rate_hz, tolerate=2)
    timing = dict(head=dict(rate_hz=fit_h.rate_hz, jitter_p95_ms=fit_h.jitter_p95_ms,
                            max_delay_ms=fit_h.max_delay_ms, n_lost=fit_h.n_lost, notes=fit_h.notes))
    r_face = cfg.putter.sensor_to_face_m if cfg.use_lever_arm else None
    trk = analyse_track(th, acc_h, gyr_h, cfg, r_face=r_face)
    ph = trk.phases
    m = metrics.compute_all(trk, cfg)
    derived, flags = coach.derive(m, cfg)

    quality = dict(trk.quality)
    quality["valid"] = True
    stroke_gap = bool(gap_h[ph.i_s : ph.i_end + 1].any() or gap_strict[ph.i_imp - 3 : ph.i_imp + 4].any())
    if stroke_gap:
        quality["valid"] = False
        flags.append(("lost_in_stroke", "error", "Samples were lost during the stroke. Discard this stroke."))
    elif fit_h.n_lost:
        flags.append(("lost_outside", "info", f"{fit_h.n_lost} samples lost outside the stroke"))
    if not 0.5 < m["tempo_ratio"] < 6.0 or not ph.i_top < ph.i_imp < ph.i_end:
        quality["valid"] = False
        flags.append(("phase", "error", "Phase detection looks implausible"))
    if quality["acc_clipped"]:
        flags.append(("clipped", "warn", "Accelerometer clipped at 16 g"))
    if quality["end_residual_speed_m_s"] > 0.15:
        flags.append(("residual_speed", "warn", "Large end-of-stroke residual speed. Post-impact data is unreliable"))
    if fit_h.notes:
        flags.extend(("note", "info", n) for n in fit_h.notes)

    grip = None
    if "grip" in sess.sensors:
        g = sess.sensors["grip"]
        fit_g = _times(g, cfg)
        lag, score = timebase.estimate_lag(fit_h.t, head.gyro, fit_g.t, g.gyro)
        timing.update(grip=dict(rate_hz=fit_g.rate_hz, n_lost=fit_g.n_lost, jitter_p95_ms=fit_g.jitter_p95_ms),
                      grip_lag_ms=1e3 * lag, grip_corr=score)
        if score < 0.6:
            flags.append(("grip_sync", "warn", f"Grip sync correlation {score:.2f} is low. Grip track skipped."))
        else:
            _, (acc_g, gyr_g), _ = timebase.resample_uniform(fit_g.t - lag, [g.acc, g.gyro], cfg.rate_hz,
                                                             t0=th[0], t1=th[-1] + 1e-9)
            n = min(len(th), len(acc_g))
            if n == len(th):
                grip = analyse_track(th, acc_g, gyr_g, cfg, phases=ph)
                m.update(metrics.compute_grip(trk, grip, cfg))
                flags.extend(coach.grip_flags(m, cfg))
    return StrokeResult(head=trk, grip=grip, metrics=m, derived=derived, flags=flags,
                        quality=quality, timing=timing, cfg=cfg)


def analyse_file(path: str, cfg: Config | None = None) -> StrokeResult:
    return analyse_session(load_session(path), cfg)
