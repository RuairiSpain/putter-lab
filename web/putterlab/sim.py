"""Synthetic putting stroke generator with a two-sensor model and BLE faults.

Modelled: rigid putter, head sensor offset from the face centre, grip sensor on
the shaft, sensor bias and noise, internal low-pass bandwidth, +-16 g clipping,
int16 quantisation, 200 Hz sampling, BLE connection-event batching, per-sensor
latency, connection stalls with head-of-line blocking, sample loss, disconnects.

Not modelled: mounting misalignment, shaft flex, impact vibration, temperature
drift, magnetic effects.

Ground truth is the FACE CENTRE path, using the metric names in metrics.py.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
from scipy.signal import butter, sosfilt

from .config import G

FS_D = 2000.0
FS_S = 200.0
ACC_Q = 16.0 / 32768.0
GYR_Q = 2000.0 / 32768.0


@dataclass
class Faults:
    stall_prob: float = 0.0          # per connection event
    stall_events: tuple = (3, 12)    # stall length range, in events
    loss_prob: float = 0.0           # per sample
    disconnects: tuple = ()          # ((start_s, duration_s), ...) in stroke time


@dataclass
class SimOut:
    rows: list
    truth: dict
    extra: dict
    ref: dict
    meta: dict = field(default_factory=dict)


def _rz(a):
    c, s = np.cos(a), np.sin(a)
    R = np.zeros((len(a), 3, 3)); R[:, 0, 0] = c; R[:, 0, 1] = -s; R[:, 1, 0] = s; R[:, 1, 1] = c; R[:, 2, 2] = 1
    return R


def _ry(a):
    c, s = np.cos(a), np.sin(a)
    R = np.zeros((len(a), 3, 3)); R[:, 0, 0] = c; R[:, 0, 2] = s; R[:, 2, 0] = -s; R[:, 2, 2] = c; R[:, 1, 1] = 1
    return R


def _rx(a):
    c, s = np.cos(a), np.sin(a)
    R = np.zeros((len(a), 3, 3)); R[:, 1, 1] = c; R[:, 1, 2] = -s; R[:, 2, 1] = s; R[:, 2, 2] = c; R[:, 0, 0] = 1
    return R


def _smooth(u):
    u = np.clip(u, 0, 1)
    return 3 * u**2 - 2 * u**3


def _sensor(f_ms2, w_dps, bw, rng, acc_bias_g, gyr_bias_dps):
    sos = butter(2, bw, fs=FS_D, output="sos")
    pad = 600

    def lp(x):
        return sosfilt(sos, np.vstack([np.repeat(x[:1], pad, 0), x]), axis=0)[pad:]

    acc = lp(f_ms2 / G) + acc_bias_g
    gyr = lp(w_dps) + gyr_bias_dps
    step = int(FS_D / FS_S)
    idx = np.arange(int(rng.integers(0, step)), len(acc), step)
    acc = acc[idx] + rng.normal(0, 0.003, (len(idx), 3))
    gyr = gyr[idx] + rng.normal(0, 0.12, (len(idx), 3))
    acc = np.round(np.clip(acc, -16, 16 - ACC_Q) / ACC_Q) * ACC_Q
    gyr = np.round(np.clip(gyr, -2000, 2000 - GYR_Q) / GYR_Q) * GYR_Q
    return idx, acc, gyr


def ble_arrivals(t_s, rng, extra_latency, host_offset, faults: Faults, ci=0.015):
    """Arrival time of each sample plus a keep mask (False = lost).

    Packets are delivered at connection events. A stalled event delays itself and
    everything behind it (in-order delivery), so packets arrive in a late burst.
    """
    n = len(t_s)
    phase = rng.uniform(0, ci)
    proc = 0.002 + rng.uniform(0, 0.002, n)
    ev = np.ceil((t_s + proc - phase) / ci).astype(int)
    if faults.stall_prob > 0:
        shift = {}
        for e in np.unique(ev):
            shift[e] = int(rng.integers(*faults.stall_events)) if rng.random() < faults.stall_prob else 0
        ev = ev + np.array([shift[e] for e in ev])
    arr = ev * ci + phase + rng.normal(0, 0.0005, n) + extra_latency + host_offset
    arr = np.maximum.accumulate(arr)
    keep = np.ones(n, bool)
    if faults.loss_prob > 0:
        keep &= rng.random(n) > faults.loss_prob
    for start, dur in faults.disconnects:
        keep &= ~((t_s >= start) & (t_s < start + dur))
    return arr, keep


def simulate(seed: int = 0, bandwidth: int = 98, with_grip: bool = True,
             faults: Faults | None = None, sensor_offset_m=(-0.08, 0.0, 0.015), spread: float = 1.0,
             head_speed_target: float | None = None, pace_sd: float = 0.04,
             pivot_m: float | None = None, pivot_sd: float = 0.1) -> SimOut:
    """spread scales stroke-to-stroke variability (face, loft, tempo, strike). 1.0 is the original behaviour.

    head_speed_target (m/s) models a golfer who sizes the stroke to the putt: impact speed is the target times
    (1 + N(0, pace_sd)) whatever the tempo. None keeps the original random stroke length and backswing time.

    pivot_m models a rocking stroke: the putter rotates about a point this far above the face (a shoulder pivot
    is about 1.3 m). The grip then travels 1 - grip_height/pivot_m times as far as the head. Each stroke draws its
    own pivot with relative spread pivot_sd. None keeps the original, almost pure translation.
    """
    faults = faults or Faults()
    rng = np.random.default_rng(seed)
    dt = 1.0 / FS_D
    t = np.arange(0, 3.4, dt)

    t0 = rng.uniform(1.0, 1.4)
    Lb = rng.uniform(0.12, 0.25)
    Tb = rng.uniform(0.55, 0.9)
    tempo = 2.0 + (rng.uniform(1.7, 2.3) - 2.0) * spread
    Tf = Tb / tempo
    x_imp = rng.normal(0, 0.006) * spread
    if head_speed_target is not None:
        pr = np.random.default_rng(seed + 20_000)
        Tb = 0.72 * (1 + 0.05 * pr.standard_normal())
        Tf = Tb / tempo
        Lb = head_speed_target * (1 + pace_sd * spread * pr.standard_normal()) * 2 * Tf / np.pi
    D = Lb + x_imp
    v_imp = D * np.pi / (2 * Tf)
    keep_speed = 0.79                       # head speed kept after impact
    Tft = 0.4
    slope = np.tan(np.deg2rad(rng.normal(0, 1.5)))
    arc_k = rng.uniform(0.1, 0.4)
    kappa = np.deg2rad(rng.uniform(-15, 15))
    yaw_err = np.deg2rad(rng.normal(0, 1.2) * spread)
    lam = np.deg2rad(rng.uniform(-6, 6))
    if pivot_m is not None:
        # pitch grows with distance travelled: 1/P radians per metre. Own generator keeps the main stream unchanged.
        lam = 1.0 / (pivot_m * (1 + pivot_sd * np.random.default_rng(seed + 30_000).standard_normal()))
    loft_err = np.deg2rad(rng.normal(0, 0.8) * spread)
    p0, r0 = np.deg2rad(4.0), np.deg2rad(8.0)

    t_top, t_imp = t0 + Tb, t0 + Tb + Tf
    v = np.zeros_like(t)
    tau = t - t0
    m = (tau >= 0) & (tau < Tb)
    v[m] = -Lb * np.pi / (2 * Tb) * np.sin(np.pi * tau[m] / Tb)
    tau = t - t_top
    m = (tau >= 0) & (tau < Tf)
    v[m] = D * np.pi / (2 * Tf) * np.sin(np.pi * tau[m] / (2 * Tf))
    tau = t - t_imp
    m = (tau >= 0) & (tau < Tft)
    v[m] = keep_speed * v_imp * (1 + np.cos(np.pi * tau[m] / Tft)) / 2
    x = np.concatenate([[0], np.cumsum(0.5 * (v[1:] + v[:-1]) * dt)])
    vy = (slope + 2 * arc_k * x) * v
    y = np.concatenate([[0], np.cumsum(0.5 * (vy[1:] + vy[:-1]) * dt)])
    z0 = np.zeros_like(v)
    z, vz = z0, z0
    if pivot_m is not None:
        # The head swings on a circle of radius P about the pivot, so it rises on both sides of its low point.
        # Height is measured from the set-up position. The low point sits a few millimetres either side of the ball.
        P = 1.0 / lam
        x_low = 0.025 * np.random.default_rng(seed + 40_000).standard_normal()
        z = x * (x - 2 * x_low) / (2 * P)
        vz = (x - x_low) / P * v
    pos_f = np.column_stack([x, y, z])           # face centre
    vel_f = np.column_stack([v, vy, vz])
    acc_f = np.column_stack([np.gradient(v, dt), np.gradient(vy, dt), np.gradient(vz, dt)])

    s = _smooth((t - t_top) / Tf)
    yaw = kappa * x + yaw_err * s
    pitch = lam * x + loft_err * s
    lie_err = np.deg2rad(np.random.default_rng(seed + 10_000).normal(0, 0.7))
    roll = np.deg2rad(0.5) * x / Lb + lie_err * s
    R = _rz(yaw) @ _ry(-(p0 + pitch)) @ _rx(r0 + roll)
    Rrel = np.einsum("nji,njk->nik", R[:-1], R[1:])
    S = 0.5 * (Rrel - np.swapaxes(Rrel, 1, 2))
    w = np.column_stack([S[:, 2, 1], S[:, 0, 2], S[:, 1, 0]]) / dt
    w_dps = np.degrees(np.vstack([w, w[-1]]))

    # sensor positions: head sensor offset from face centre, grip up the shaft
    sens = {"head": np.asarray(sensor_offset_m, float), "grip": np.array([0.0, 0.0, 0.85])}
    f_body, pos_s = {}, {}
    for name, off_b in sens.items():
        if name == "grip" and not with_grip:
            continue
        off = np.einsum("nij,j->ni", R, off_b)
        a_s = acc_f + np.gradient(np.gradient(off, dt, axis=0), dt, axis=0)
        f_body[name] = np.einsum("nji,nj->ni", R, a_s + np.array([0, 0, G]))
        pos_s[name] = pos_f + off - off[0]

    rows, delay_floor, fault_log = [], {}, {}
    host_offset = rng.uniform(2, 5)
    for name, fb in f_body.items():
        idx, acc, gyr = _sensor(fb, w_dps, bandwidth, rng, rng.normal(0, 0.02, 3), rng.normal(0, 2.0, 3))
        extra = rng.uniform(0.010, 0.060)
        arr, keep = ble_arrivals(t[idx], rng, extra, host_offset, faults)
        delay_floor[name] = float(np.percentile(arr - t[idx], 2))
        fault_log[name] = dict(lost=int((~keep).sum()))
        for k in np.flatnonzero(keep):
            rows.append((name, arr[k], *acc[k], *gyr[k], 0.0, 0.0, 0.0))
    rows.sort(key=lambda r: r[1])

    sp = np.hypot(vel_f[:, 0], vel_f[:, 1])
    i_start = int(np.argmax(sp > 0.02))
    i_top, i_imp, i_s = int(round(t_top / dt)), int(round(t_imp / dt)), int(round(t0 / dt))
    vpre = vel_f[i_imp - 1]
    path = np.degrees(np.arctan2(vpre[1], vpre[0]))
    yaw_d, pitch_d = np.degrees(yaw), np.degrees(pitch + p0)
    seg = slice(i_s, i_imp + 1)
    truth = dict(
        backswing_time_ms=1e3 * (t_top - t[i_start]),
        forward_time_ms=1e3 * (t_imp - t_top),
        tempo_ratio=(t_top - t[i_start]) / (t_imp - t_top),
        backswing_length_mm=1e3 * (pos_f[i_s, 0] - pos_f[i_top, 0]),
        forward_length_mm=1e3 * (pos_f[i_imp, 0] - pos_f[i_top, 0]),
        impact_speed_m_s=float(np.hypot(vpre[0], vpre[1])),
        peak_speed_m_s=float(sp[seg].max()),
        face_yaw_top_deg=float(yaw_d[i_top]),
        face_yaw_impact_deg=float(yaw_d[i_imp]),
        face_rotation_deg=float(yaw_d[i_imp] - yaw_d[i_top]),
        loft_change_deg=float(pitch_d[i_imp] - pitch_d[i_s]),
        lie_change_deg=float(np.degrees(roll[i_imp] - roll[i_s])),
        path_angle_impact_deg=float(path),
        face_to_path_deg=float(yaw_d[i_imp] - path),
        impact_offset_x_mm=1e3 * float(pos_f[i_imp, 0]),
        impact_offset_y_mm=1e3 * float(pos_f[i_imp, 1]),
        path_lateral_range_mm=1e3 * float(np.ptp(pos_f[seg, 1])),
    )
    extra_truth = dict(
        grip_lag_ms=1e3 * (delay_floor.get("grip", 0.0) - delay_floor["head"]),
        t_start=float(t[i_start]), t_top=float(t_top), t_imp=float(t_imp),
        sensor_to_face_m=tuple(-np.asarray(sensor_offset_m)),
    )
    ref = dict(t=t, face_pos=pos_f, sensor_pos=pos_s, i_s=i_s, i_imp=i_imp, i_top=i_top)
    return SimOut(rows=rows, truth=truth, extra=extra_truth, ref=ref, meta=dict(faults=fault_log))
