"""Config overrides from the settings screen. Run: python3 -m pytest tests/test_settings.py"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient

from putterlab import coach
from putterlab.config import Config, apply_overrides
from putterlab.serve.app import create_app

client = TestClient(create_app())


def test_nested_tuple_and_bool_overrides():
    c = apply_overrides(Config(), {"shot": {"face_weight": 0.9}, "bands": {"tempo": [1.7, 2.3]}, "use_lever_arm": False, "kp": 0.1})
    assert c.shot.face_weight == 0.9 and c.bands.tempo == (1.7, 2.3) and c.use_lever_arm is False and c.kp == 0.1


@pytest.mark.parametrize("bad", [
    {"nope": 1}, {"shot": {"nope": 1}}, {"shot": 3}, {"bands": {"tempo": [1.0]}}, {"kp": "x"}, {"kp": True}, {"_x": 1},
])
def test_bad_overrides_are_rejected(bad):
    with pytest.raises(ValueError):
        apply_overrides(Config(), bad)


def test_grip_flag_limits_come_from_config():
    m = {"grip_head_angle_gap_deg": 1.0, "handle_speed_loss_pct": 10.0}
    assert coach.grip_flags(m, Config()) == []
    strict = apply_overrides(Config(), {"bands": {"grip_gap_warn_deg": 0.5, "handle_loss_warn_pct": 5}})
    assert [f[0] for f in coach.grip_flags(m, strict)] == ["grip_rigid", "handle_decel"]


def demo(config=None, **q):
    params = dict(n=2, seed=3, distance=2, stimp=10, **q)
    if config is not None:
        params["config"] = json.dumps(config)
    return client.get("/api/demo", params=params)


def test_api_applies_overrides_to_setup_and_results():
    base = demo().json()
    new = demo({"shot": {"face_weight": 0.9, "impact_ratio": 1.5}, "bands": {"tempo": [1.5, 2.5]}}).json()
    assert new["setup"]["face_weight"] == 0.9 and new["setup"]["tempo_band"] == [1.5, 2.5]
    # A lower ball speed ratio means the head has to move faster for the same distance.
    assert new["strokes"][0]["derived"]["head_speed_needed_m_s"] > base["strokes"][0]["derived"]["head_speed_needed_m_s"]


def test_a_user_set_sensor_offset_beats_the_simulated_one():
    base = demo().json()["strokes"][0]["metrics"]["path_angle_impact_deg"]
    wrong = demo({"putter": {"sensor_to_face_m": [0.2, 0, 0]}}).json()["strokes"][0]["metrics"]["path_angle_impact_deg"]
    assert abs(base - wrong) > 0.01


def test_api_reports_a_bad_config():
    r = demo({"shot": {"nope": 1}})
    assert r.status_code == 400 and "Unknown setting: shot.nope" in r.json()["detail"]
    assert client.get("/api/demo", params=dict(config="{not json")).status_code == 400


def test_every_override_name_the_web_app_sends_is_accepted():
    """tests/ts_overrides.json is what the settings screen sends with every setting changed. Regenerate it when the schema changes."""
    import json
    from pathlib import Path
    from putterlab.config import Config, apply_overrides

    over = json.loads((Path(__file__).parent / "ts_overrides.json").read_text())
    cfg = apply_overrides(Config(), over)
    assert cfg.green.release_speed_m_s == 2.1
    assert cfg.detect.end_acc_m_s2 == 2.0
    assert cfg.bands.decel_at_impact_m_s2 == 0.0
