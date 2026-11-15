"""Turn bursty BLE arrival times into sample times, and align two sensors.

Why not a least-squares line through arrival times
--------------------------------------------------
BLE delivers packets in bursts at connection events, and a missed event delays
everything behind it. Delay is one-sided: a packet can arrive late, never early.
A least-squares line is dragged by every late burst. The lower envelope of
(arrival - n * dt) is set by the packets that were NOT late, so it follows the
true sample clock.

Lost samples show up as a persistent upward step of the lower envelope of about
k * dt. A stall shows up as a transient bump that returns. The two are told apart
by persistence over several blocks.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np


@dataclass
class TimeFit:
    t: np.ndarray                      # estimated sample times, seconds (host clock domain)
    dt: float
    rate_hz: float
    lost: list = field(default_factory=list)   # [(sample_index, n_missing)]
    n_lost: int = 0
    jitter_p95_ms: float = 0.0
    max_delay_ms: float = 0.0
    notes: list = field(default_factory=list)


def _theil_sen(x: np.ndarray, y: np.ndarray, max_span: float | None = None) -> float:
    """Median pairwise slope. max_span limits pairs to a local window.

    A step in the data (lost samples) changes the slope of every pair that spans it.
    With all pairs, a mid-record step can pull the median. Local pairs keep the
    spanning fraction small, so the median ignores the step.
    """
    n = len(x)
    if n < 2:
        return 0.0
    i, j = np.triu_indices(n, 1)
    if max_span is not None:
        keep = (x[j] - x[i]) <= max_span
        if keep.any():
            i, j = i[keep], j[keep]
    if len(i) > 20000:
        sel = np.random.default_rng(0).choice(len(i), 20000, replace=False)
        i, j = i[sel], j[sel]
    return float(np.median((y[j] - y[i]) / (x[j] - x[i])))


def sample_times_ls(host_t: np.ndarray) -> TimeFit:
    """Naive baseline: least-squares line through arrival times."""
    n = np.arange(len(host_t))
    b, a = np.polyfit(n, host_t, 1)
    t = a + b * n
    d = host_t - t
    return TimeFit(t=t, dt=b, rate_hz=1 / b, jitter_p95_ms=1e3 * float(np.percentile(np.abs(d), 95)),
                   max_delay_ms=1e3 * float(d.max()), notes=["least-squares fit"])


def reconstruct_times(host_t, nominal_hz: float = 200.0, block: int = 20,
                      tol_s: float = 0.0025, confirm: int = 4) -> TimeFit:
    a = np.asarray(host_t, float)
    N = a.size
    dt0 = 1.0 / nominal_hz
    if N < 8 * block:
        fit = sample_times_ls(a)
        fit.notes.append("record too short for envelope fit")
        return fit
    n = np.arange(N)
    o = a - n * dt0
    nb = N // block
    starts = np.arange(nb) * block
    ends = starts + block
    ends[-1] = N
    cen = (starts + ends - 1) / 2.0
    m = np.array([o[s:e].min() for s, e in zip(starts, ends)])
    slope = _theil_sen(cen, m, max_span=8 * block)     # coarse clock rate error, s per sample
    o2, m2 = o - slope * n, m - slope * cen

    # The envelope is quantised to one sample period, because the last packet of each
    # connection event is one of a few fixed sample phases. So a single lost sample cannot
    # be told from that quantisation. Steps of 2 or more samples that persist are losses.
    level = float(m2[:4].min())
    events: list[tuple[int, int]] = []
    last_s = 0
    j = 0
    while j < nb:
        d = m2[j] - level
        if d < 0:
            level = m2[j]
        elif d > 0.6 * dt0 and j + confirm <= nb:
            win = m2[j : j + confirm]
            plateau = float(win.min())
            k = int(round((plateau - level) / dt0))
            if k >= 2 and np.all((win >= plateau - 0.3 * dt0) & (win <= plateau + 1.3 * dt0)):
                lo = starts[j - 1] if j > 0 else 0
                low = np.flatnonzero(o2[lo : starts[j]] <= level + 0.6 * dt0)
                s = lo + (int(low[-1]) + 1 if low.size else starts[j] - lo)
                s = max(int(s), last_s + 1)
                events.append((s, k))
                last_s = s
                level = plateau
                j += confirm - 1
            # otherwise a transient stall or quantisation: leave the level alone
        j += 1

    L = np.zeros(N)
    for s, k in events:
        L[s:] += k
    idx = n + L
    o3 = a - idx * dt0
    m3 = np.array([o3[s:e].min() for s, e in zip(starts, ends)])
    x = np.array([idx[int(c)] for c in cen])
    slope2 = _theil_sen(x, m3)
    dt = dt0 + slope2
    c0 = float(np.median(m3 - slope2 * x))
    t = c0 + idx * dt

    delay = a - t
    delay -= np.percentile(delay, 2)
    notes = []
    n_lost = int(sum(k for _, k in events))
    if n_lost:
        notes.append(f"{n_lost} samples missing in {len(events)} gap(s). Single lost samples are not detectable")
    if abs(1 / dt / nominal_hz - 1) > 0.03:
        notes.append(f"sample rate {1 / dt:.1f} Hz differs from nominal {nominal_hz:.0f} Hz")
    return TimeFit(t=t, dt=dt, rate_hz=1 / dt, lost=events, n_lost=n_lost,
                   jitter_p95_ms=1e3 * float(np.percentile(delay, 95)),
                   max_delay_ms=1e3 * float(delay.max()), notes=notes)


def gap_mask(t_est: np.ndarray, grid: np.ndarray, rate_hz: float, tolerate: int = 0) -> np.ndarray:
    """True where a grid point lies inside a span with more than `tolerate` missing samples."""
    dt = 1.0 / rate_hz
    mask = np.zeros(len(grid), bool)
    for g in np.flatnonzero(np.diff(t_est) > (tolerate + 1.5) * dt):
        mask |= (grid > t_est[g]) & (grid < t_est[g + 1])
    return mask


def resample_uniform(t_est: np.ndarray, arrays: list[np.ndarray], rate_hz: float,
                     t0: float | None = None, t1: float | None = None):
    """Linear resampling onto a uniform grid. Returns (grid, resampled list, strict gap mask)."""
    dt = 1.0 / rate_hz
    lo = t_est[0] if t0 is None else t0
    hi = t_est[-1] if t1 is None else t1
    grid = np.arange(lo, hi, dt)
    out = []
    for arr in arrays:
        arr = np.asarray(arr, float)
        out.append(np.column_stack([np.interp(grid, t_est, arr[:, c]) for c in range(arr.shape[1])]))
    return grid, out, gap_mask(t_est, grid, rate_hz, 0)


def _gyro_mag(t, gyro):
    n0 = max(5, int(np.searchsorted(t, t[0] + 0.4)))
    return np.linalg.norm(gyro - gyro[:n0].mean(0), axis=1)


def estimate_lag(ta, ga, tb, gb, max_lag: float = 0.25, dt: float = 0.001):
    """Lag L such that sensor B reads at t+L what sensor A read at t.

    Both sensors sit on one rigid putter, so their gyro magnitudes are equal.
    Returns (lag_s, normalised correlation at the peak). A low correlation means
    the stroke has too little rotation to align on. Do not trust the lag then.
    """
    ma, mb = _gyro_mag(ta, ga), _gyro_mag(tb, gb)
    lo = max(ta[0], tb[0]) + max_lag
    hi = min(ta[-1], tb[-1]) - max_lag
    grid = np.arange(lo, hi, dt)
    A = np.interp(grid, ta, ma)
    A -= A.mean()
    lags = np.arange(-max_lag, max_lag + dt / 2, dt)
    sc = np.empty(len(lags))
    na = np.linalg.norm(A) + 1e-12
    for i, L in enumerate(lags):
        B = np.interp(grid + L, tb, mb)
        B -= B.mean()
        sc[i] = (A @ B) / (na * (np.linalg.norm(B) + 1e-12))
    k = int(np.argmax(sc))
    off = 0.0
    if 0 < k < len(lags) - 1:
        y0, y1, y2 = sc[k - 1], sc[k], sc[k + 1]
        den = y0 - 2 * y1 + y2
        off = 0.5 * (y0 - y2) / den if den != 0 else 0.0
    return float(lags[k] + off * dt), float(sc[k])
