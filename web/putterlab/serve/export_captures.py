"""Write raw simulated captures for the TypeScript engine's parity test and replay demo.

    python -m putterlab.serve.export_captures web/src/fixtures/raw-captures.json
"""
from __future__ import annotations

import json
import math
import sys

from .. import coach, sim
from .app import SHOULDER_PIVOT_M, _cfg


def main(path: str, n: int = 12, seed: int = 3, distance: float = 2.0, stimp: float = 10.0) -> None:
    cfg = _cfg(distance, stimp)
    needed = math.sqrt(2 * coach.green_deceleration(cfg) * distance) / cfg.shot.impact_ratio
    caps = []
    for i in range(n):
        o = sim.simulate(seed + i, 98, spread=1.0, head_speed_target=needed, pivot_m=SHOULDER_PIVOT_M)
        rows = [r for r in o.rows if r[0] == "head"]
        grip = [r for r in o.rows if r[0] == "grip"]
        caps.append(dict(
            grip=dict(
                hostT=[round(float(r[1]), 5) for r in grip],
                acc=[[round(float(v), 5) for v in r[2:5]] for r in grip],
                gyro=[[round(float(v), 3) for v in r[5:8]] for r in grip],
            ),
            sensorToFaceM=list(o.extra["sensor_to_face_m"]),
            hostT=[round(float(r[1]), 5) for r in rows],
            acc=[[round(float(v), 5) for v in r[2:5]] for r in rows],
            gyro=[[round(float(v), 3) for v in r[5:8]] for r in rows],
        ))
    with open(path, "w") as f:
        json.dump(dict(distanceM=distance, stimpFt=stimp, captures=caps), f, separators=(",", ":"))


if __name__ == "__main__":
    main(sys.argv[1])
