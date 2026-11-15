"""Run with:  python -m pytest -q   or   python tests/test_all.py"""
import asyncio
import math
import os
import sys
import tempfile

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from putterlab import coach, pipeline, sim, timebase                      # noqa: E402
from putterlab.capture import FakeTransport, Recorder, RecorderConfig      # noqa: E402
from putterlab.config import Config                                        # noqa: E402
from putterlab.io import load_session, rows_to_session                     # noqa: E402
from putterlab.protocol import Sample, WitMotionBLE5                       # noqa: E402

PROTO = WitMotionBLE5()


def _pkt(a=(0.01, -0.02, 1.0), g=(1.5, -2.5, 30.0)):
    return PROTO.encode(Sample(a, g, (1.0, 2.0, 3.0)))


# ------------------------------------------------------------------ protocol
def test_parser_split_and_junk():
    p, pkt = PROTO.new_parser(), _pkt()
    out = p.feed(b"\x00\x01" + pkt[:7]) + p.feed(pkt[7:] + pkt) + p.flush()
    assert len(out) == 2
    assert np.allclose(out[0].gyro, (1.5, -2.5, 30.0), atol=0.07)


def test_parser_lost_byte_does_not_emit_garbage():
    p = PROTO.new_parser()
    pk = [_pkt(g=(i, i, i)) for i in (10, 20, 30, 40)]
    stream = pk[0] + pk[1][:9] + pk[1][10:] + pk[2] + pk[3]     # one byte lost inside packet 2
    out = p.feed(stream) + p.flush()
    gyros = [round(s.gyro[0]) for s in out]
    assert gyros == [10, 30, 40], gyros
    assert p.stats["false_headers"] >= 1


def test_parser_header_bytes_inside_data():
    p = PROTO.new_parser()
    tricky = PROTO.encode(Sample((24917 * 16 / 32768, 0, 1.0), (0, 0, 0), (0, 0, 0)))   # 0x6155 in data
    out = p.feed(tricky * 5) + p.flush()
    assert len(out) == 5


# ------------------------------------------------------------------ timebase
def _arrivals(n, rng, eps=0.0, stall=0.0, lose=(), ci=0.015):
    dt = 0.005 * (1 + eps)
    t = np.arange(n) * dt
    keep = np.ones(n, bool)
    for s, k in lose:
        keep[s : s + k] = False
    ev = np.ceil((t + 0.002 + rng.uniform(0, 0.002, n)) / ci).astype(int)
    if stall:
        sh = {e: (int(rng.integers(3, 12)) if rng.random() < stall else 0) for e in np.unique(ev)}
        ev = ev + np.array([sh[e] for e in ev])
    arr = np.maximum.accumulate(ev * ci + rng.normal(0, 5e-4, n))
    return t[keep], arr[keep]


def test_timebase_recovers_times_with_stalls_and_rate_error():
    rng = np.random.default_rng(0)
    t, a = _arrivals(700, rng, eps=0.004, stall=0.04)
    fit = timebase.reconstruct_times(a)
    err = fit.t - fit.t[0] - (t - t[0])
    assert np.percentile(np.abs(err), 95) < 0.003
    assert abs(fit.rate_hz / (1 / 0.005 / 1.004) - 1) < 5e-4
    assert fit.n_lost == 0


def test_timebase_detects_a_gap():
    rng = np.random.default_rng(1)
    t, a = _arrivals(700, rng, lose=[(300, 12)])
    fit = timebase.reconstruct_times(a)
    assert len(fit.lost) == 1 and abs(fit.lost[0][1] - 12) <= 1 and abs(fit.lost[0][0] - 300) < 20


# ------------------------------------------------------------------ physics / coach
def test_make_tolerance():
    assert abs(coach.make_tolerance_deg(3.0) - 0.62) < 0.01
    assert abs(coach.make_tolerance_deg(6.0) - 0.31) < 0.01


def test_green_deceleration_stimp10():
    a = coach.green_deceleration(Config())
    assert 0.55 < a < 0.7


def test_lever_arm_reduces_path_error():
    e = {}
    for use in (True, False):
        errs = []
        for s in range(12):
            o = sim.simulate(s, 98)
            r = pipeline.analyse_session(rows_to_session(o.rows), Config(use_lever_arm=use))
            errs.append(r.metrics["path_angle_impact_deg"] - o.truth["path_angle_impact_deg"])
        e[use] = np.std(errs)
    assert e[True] < 0.5 * e[False]


def test_end_to_end_accuracy():
    for seed in (1, 2, 3):
        o = sim.simulate(seed, 98)
        r = pipeline.analyse_session(rows_to_session(o.rows), Config())
        m, t = r.metrics, o.truth
        assert r.quality["valid"]
        assert abs(m["face_yaw_impact_deg"] - t["face_yaw_impact_deg"]) < 0.3
        assert abs(m["path_angle_impact_deg"] - t["path_angle_impact_deg"]) < 1.0
        assert abs(m["tempo_ratio"] - t["tempo_ratio"]) < 0.15
        assert abs(r.timing["grip_lag_ms"] - o.extra["grip_lag_ms"]) < 6


def test_gap_in_stroke_is_rejected():
    o0 = sim.simulate(2, 98, with_grip=False)
    f = sim.Faults(disconnects=((o0.extra["t_top"] - 0.05, 0.12),))
    o = sim.simulate(2, 98, faults=f)
    r = pipeline.analyse_session(rows_to_session(o.rows), Config())
    assert not r.quality["valid"]


# ------------------------------------------------------------------ capture
def _events(o, label, rng):
    ev = []
    for r in o.rows:
        if r[0] != label:
            continue
        pkt = PROTO.encode(Sample(tuple(r[2:5]), tuple(r[5:8]), (0, 0, 0)))
        if rng.random() < 0.3:
            k = int(rng.integers(1, 19))
            ev += [(r[1], pkt[:k]), (r[1], pkt[k:])]
        else:
            ev.append((r[1], pkt))
    return ev


async def _record(o, outages=()):
    rng = np.random.default_rng(1)
    d = {"head": FakeTransport(_events(o, "head", rng), "head", outages=outages, connect_failures=2),
         "grip": FakeTransport(_events(o, "grip", rng), "grip")}
    out = os.path.join(tempfile.mkdtemp(), "s.csv")
    logs = []
    await Recorder(d, PROTO, RecorderConfig(out=out, seconds=30, backoff_s=0.01, log=logs.append)).run()
    return out, logs


def test_capture_pipeline_with_chunking_and_connect_retries():
    o = sim.simulate(5, 98)
    out, logs = asyncio.run(_record(o))
    s = load_session(out)
    assert len(s.sensors["head"].host_t) == sum(1 for r in o.rows if r[0] == "head")
    assert any("connect attempt 2 failed" in l for l in logs)
    r1 = pipeline.analyse_session(s, Config())
    r0 = pipeline.analyse_session(rows_to_session(o.rows), Config())
    assert abs(r1.metrics["face_yaw_impact_deg"] - r0.metrics["face_yaw_impact_deg"]) < 0.01


def test_capture_survives_disconnect_and_flags_the_stroke():
    o = sim.simulate(5, 98)
    t_first = min(r[1] for r in o.rows)
    out, logs = asyncio.run(_record(o, outages=((t_first + o.extra["t_top"] - 0.05, 0.12),)))
    assert any("reconnect" in l for l in logs)
    r = pipeline.analyse_session(load_session(out), Config())
    assert not r.quality["valid"]
    assert os.path.exists(os.path.splitext(out)[0] + ".meta.json")


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for fn in fns:
        fn()
        print("ok  ", fn.__name__)
    print(f"{len(fns)} tests passed")
