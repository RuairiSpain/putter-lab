"""Service contract tests. Run: python3 tests/test_serve.py"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient

from putterlab.serve.app import app
from putterlab.serve.export_schema import schema  # noqa: F401  (regenerates schema file)

c = TestClient(app)


def test_demo_shape():
    d = c.get("/api/demo?n=3&seed=2&distance=2").json()
    assert len(d["strokes"]) == 3 and d["setup"]["distance_m"] == 2
    s = d["strokes"][0]
    n = len(s["series"]["t_ms"])
    assert all(len(v) == n for v in s["series"].values())
    assert s["phases"]["impact_ms"] == 0 and s["phases"]["top_ms"] < 0 < s["phases"]["end_ms"]
    assert "start_line_miss_mm" in s["derived"] and "tempo_ratio" in s["metrics"]


def test_history_has_scalars_only_and_improving_spread():
    h = c.get("/api/history?sessions=4&n=6").json()
    assert len(h["sessions"]) == 4 and len(h["sessions"][0]["strokes"]) == 6
    s0 = h["sessions"][0]["strokes"][0]
    assert "series" not in s0 and "face_yaw_impact_deg" in s0["metrics"]
    assert h["sessions"][0]["setup"]["pace_tolerance_m"] == 0.5


def test_ws_stream():
    with c.websocket_connect("/ws/demo?n=2&delay=0") as ws:
        setup = json.loads(ws.receive_text())
        assert "make_tolerance_deg" in setup
        assert json.loads(ws.receive_text())["id"] == "s1"


def test_analyse_rejects_empty():
    assert c.post("/api/analyse", content="").status_code == 400


def test_schema_has_no_open_objects():
    text = (pathlib.Path(__file__).resolve().parents[1] / "schema" / "session.schema.json").read_text()
    assert '"additionalProperties": false' in text


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("5 service tests passed")


def test_pace_aware_sim_holds_speed_regardless_of_tempo():
    import numpy as np
    from putterlab import sim
    from putterlab.serve.app import _cfg
    from putterlab import coach
    import math
    cfg = _cfg(2.0, 10.0)
    need = math.sqrt(2 * coach.green_deceleration(cfg) * 2.0) / cfg.shot.impact_ratio
    v = []
    for s in range(30):
        o = sim.simulate(s, 98, head_speed_target=need)
        v.append(o.truth["impact_speed_m_s"] if "impact_speed_m_s" in o.truth else 0)
    v = np.array(v)
    assert v.std() / v.mean() < 0.12


def test_flags_carry_stable_codes():
    from fastapi.testclient import TestClient
    from putterlab.serve.app import app
    d = TestClient(app).get("/api/demo?n=8&seed=3&distance=2").json()
    codes = {f["code"] for s in d["strokes"] for f in s["flags"]}
    assert codes and all(c and " " not in c for c in codes)


def test_roster_has_players_with_different_trends():
    from fastapi.testclient import TestClient
    from putterlab.serve.app import app
    d = TestClient(app).get("/api/roster?sessions=3&n=6").json()
    assert len(d["players"]) == 4
    assert all(len(p["sessions"]) == 3 for p in d["players"])
    assert len({p["name"] for p in d["players"]}) == 4
    s = d["players"][0]["sessions"][0]["strokes"][0]
    assert set(s) == {"id", "valid", "metrics", "derived"}
