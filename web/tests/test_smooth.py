"""Smoothness and lie metrics. Run: python3 tests/test_smooth.py"""
import pathlib
import sys

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from putterlab import pipeline, sim
from putterlab import smoothness as sm
from putterlab.config import Config
from putterlab.io import rows_to_session


def test_min_jerk_cost_is_known():
    # Minimum-jerk reach: normalised jerk = sqrt(360) = 18.97
    T, L, n = 1.0, 1.0, 2001
    tau = np.linspace(0, 1, n)
    jerk = L / T**3 * (60 - 360 * tau + 360 * tau**2)
    assert abs(sm.normalised_jerk(jerk, T / (n - 1), L) - np.sqrt(360)) < 0.1


def test_stutter_has_two_speed_peaks_and_sign_changes():
    t = np.linspace(0, 1, 200)
    smooth = np.sin(np.pi * t / 2)
    stutter = smooth * (1 - 0.25 * np.exp(-((t - 0.55) / 0.05) ** 2))
    assert sm.speed_peaks(smooth) == 1
    assert sm.speed_peaks(stutter) == 2
    assert sm.accel_sign_changes(np.gradient(stutter)) >= 2
    assert sm.accel_sign_changes(np.gradient(smooth)) == 0


def test_stutter_raises_jerk_cost():
    n, dt = 80, 0.005
    t = np.arange(n) * dt
    smooth = np.sin(np.pi * t / (2 * t[-1]))
    stutter = smooth * (1 - 0.2 * np.exp(-((t - 0.6 * t[-1]) / 0.03) ** 2))
    cost = lambda v: sm.normalised_jerk(np.gradient(np.gradient(v, dt), dt), dt, float(np.sum(v) * dt))
    assert cost(stutter) > 1.5 * cost(smooth)


def test_lie_change_matches_truth_and_jerk_is_stable():
    errs, nj = [], []
    for seed in range(10):
        o = sim.simulate(seed, 98)
        c = Config()
        c.putter.sensor_to_face_m = o.extra["sensor_to_face_m"]
        m = pipeline.analyse_session(rows_to_session(o.rows), c).metrics
        errs.append(abs(m["lie_change_deg"] - o.truth["lie_change_deg"]))
        nj.append(m["jerk_norm_forward"])
        assert m["speed_peaks_forward"] == 1
    assert max(errs) < 0.15, errs
    assert 3 < min(nj) and max(nj) < 20, nj


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("4 smoothness tests passed")
