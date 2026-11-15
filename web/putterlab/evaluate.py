"""Monte Carlo evaluation against simulated ground truth, with BLE fault scenarios.

    python -m putterlab eval --n 40
"""
from __future__ import annotations

import numpy as np

from . import pipeline, sim
from .config import Config
from .io import rows_to_session

KEYS = ["face_yaw_impact_deg", "path_angle_impact_deg", "face_to_path_deg", "impact_speed_m_s",
        "forward_time_ms", "backswing_length_mm", "forward_length_mm", "impact_offset_y_mm"]

SCENARIOS = {
    "clean": sim.Faults(),
    "stalls 2% of events": sim.Faults(stall_prob=0.02),
    "stalls 5% of events": sim.Faults(stall_prob=0.05),
    "0.3% random sample loss": sim.Faults(loss_prob=0.003),
    "0.2 s disconnect at address": sim.Faults(disconnects=((0.3, 0.2),)),
    "0.12 s disconnect in stroke": sim.Faults(stall_prob=0.0),   # placed per seed below
}


def run_scenario(name, faults, n, robust, bandwidth=98, cfg_kwargs=None):
    errs = {k: [] for k in KEYS}
    lag, valid, failed = [], 0, 0
    for seed in range(n):
        f = faults
        if name.startswith("0.12 s disconnect in stroke"):
            probe = sim.simulate(seed, bandwidth, with_grip=False)
            # drop point in sensor-true time, 50 ms before the top of the backswing
            f = sim.Faults(disconnects=((probe.extra["t_top"] - 0.05, 0.12),))
        o = sim.simulate(seed, bandwidth, faults=f)
        cfg = Config(robust_time=robust, **(cfg_kwargs or {}))
        try:
            r = pipeline.analyse_session(rows_to_session(o.rows), cfg)
        except Exception:                                     # noqa: BLE001
            failed += 1
            continue
        if not r.quality["valid"]:
            continue
        valid += 1
        for k in KEYS:
            errs[k].append(r.metrics[k] - o.truth[k])
        if "grip_lag_ms" in r.timing:
            lag.append(r.timing["grip_lag_ms"] - o.extra["grip_lag_ms"])
    return errs, lag, valid, failed


def p95(x):
    return float(np.percentile(np.abs(x), 95)) if len(x) else float("nan")


def main(n: int = 40) -> None:
    show = ["face_yaw_impact_deg", "path_angle_impact_deg", "forward_time_ms", "forward_length_mm"]
    print(f"{n} strokes per cell. p95 absolute error over strokes the pipeline accepted.\n")
    head = f"{'scenario':32s} {'timebase':9s} {'accepted':>8s} " + " ".join(f"{k[:18]:>18s}" for k in show) + f" {'lag ms':>7s}"
    print(head)
    for name, f in SCENARIOS.items():
        for robust in (False, True):
            errs, lag, valid, failed = run_scenario(name, f, n, robust)
            row = f"{name:32s} {'envelope' if robust else 'lsq':9s} {valid:4d}/{n:<3d} "
            row += " ".join(f"{p95(errs[k]):18.2f}" for k in show) + f" {p95(lag):7.1f}"
            print(row)


if __name__ == "__main__":
    main()
