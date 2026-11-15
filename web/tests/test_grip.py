"""Grip metric tests. Run: python3 tests/test_grip.py"""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import numpy as np

from putterlab import coach, metrics, pipeline, sim
from putterlab.config import Config
from putterlab.io import rows_to_session


def run(seed=1, pivot=1.3, grip=True):
    o = sim.simulate(seed, 98, with_grip=grip, pivot_m=pivot, pivot_sd=0.0)
    c = Config()
    c.putter.sensor_to_face_m = o.extra["sensor_to_face_m"]
    return pipeline.analyse_session(rows_to_session(o.rows), c)


def test_ratio_matches_geometry():
    # Grip is 0.85 m above the face, so a pivot P gives ratio 1 - 0.85 / P.
    for pivot in (1.0, 1.3, 2.0):
        m = run(pivot=pivot).metrics
        assert abs(m["handle_head_ratio"] - (1 - 0.85 / pivot)) < 0.06, (pivot, m["handle_head_ratio"])


def test_pure_push_gives_ratio_near_one():
    assert run(pivot=None).metrics["handle_head_ratio"] > 0.85


def test_swing_grows_as_pivot_gets_closer():
    assert run(pivot=1.0).metrics["shaft_swing_deg"] > run(pivot=2.0).metrics["shaft_swing_deg"] > 0


def test_rigid_putter_has_small_gap_and_no_flags():
    r = run()
    assert r.metrics["grip_head_angle_gap_deg"] < 1.5
    assert not [f for f in r.flags if f[0] in ("grip_rigid", "handle_decel")]


def test_no_grip_sensor_means_no_grip_metrics():
    r = run(grip=False)
    assert "handle_head_ratio" not in r.metrics and r.grip is None


def test_flags_fire_at_thresholds():
    base = dict(grip_head_angle_gap_deg=0.5, handle_speed_loss_pct=2.0)
    assert coach.grip_flags(base, Config()) == []
    assert coach.grip_flags({**base, "grip_head_angle_gap_deg": 2.0}, Config())[0][0] == "grip_rigid"
    assert coach.grip_flags({**base, "handle_speed_loss_pct": 30.0}, Config())[0][0] == "handle_decel"
    assert coach.grip_flags({"tempo_ratio": 2.0}, Config()) == []


def test_units_cover_grip_metrics():
    u = metrics.units()
    assert u["handle_head_ratio"] == "" and u["shaft_swing_deg"] == "deg" and u["handle_speed_loss_pct"] == "%"


if __name__ == "__main__":
    for k, f in list(globals().items()):
        if k.startswith("test_"):
            f(); print("ok", k)


def test_lift_tracks_true_height():
    """Estimated lift at the top follows the simulated height. Error about 3 mm against a 6 mm spread."""
    est, true = [], []
    for seed in range(1, 21):
        o = sim.simulate(seed, 98, pivot_m=1.3, pivot_sd=0.1)
        c = Config()
        c.putter.sensor_to_face_m = o.extra["sensor_to_face_m"]
        r = pipeline.analyse_session(rows_to_session(o.rows), c)
        fp, ref = o.ref["face_pos"], o.ref
        est.append(r.metrics["lift_top_mm"])
        true.append(1e3 * (fp[ref["i_top"], 2] - fp[ref["i_s"], 2]))
    est, true = np.array(est), np.array(true)
    assert np.corrcoef(est, true)[0, 1] > 0.85
    assert np.std(est - true) < 4.0


def test_flat_sim_has_no_lift():
    assert abs(run(pivot=None).metrics["lift_top_mm"]) < 6
