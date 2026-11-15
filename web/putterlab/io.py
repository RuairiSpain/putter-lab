"""Session storage: one CSV of raw samples plus an optional JSON of metadata/events."""
from __future__ import annotations

import csv
import json
import os
from dataclasses import dataclass, field

import numpy as np

COLUMNS = ["sensor", "host_t", "ax", "ay", "az", "gx", "gy", "gz", "roll", "pitch", "yaw"]


@dataclass
class RawStream:
    host_t: np.ndarray
    acc: np.ndarray      # g
    gyro: np.ndarray     # deg/s


@dataclass
class Session:
    sensors: dict
    meta: dict = field(default_factory=dict)


def meta_path(csv_path: str) -> str:
    return os.path.splitext(csv_path)[0] + ".meta.json"


def rows_to_session(rows, meta: dict | None = None) -> Session:
    buckets: dict[str, list] = {}
    for r in rows:
        buckets.setdefault(r[0], []).append(r[1:8])
    sensors = {}
    for k, v in buckets.items():
        a = np.array(v, float)
        order = np.argsort(a[:, 0], kind="stable")
        a = a[order]
        sensors[k] = RawStream(a[:, 0], a[:, 1:4], a[:, 4:7])
    return Session(sensors, meta or {})


def load_session(path: str) -> Session:
    with open(path, newline="") as f:
        rows = [(r["sensor"], *[float(r[c]) for c in COLUMNS[1:8]]) for r in csv.DictReader(f)]
    meta = {}
    mp = meta_path(path)
    if os.path.exists(mp):
        with open(mp) as f:
            meta = json.load(f)
    return rows_to_session(rows, meta)


def write_rows(path: str, rows) -> None:
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(COLUMNS)
        w.writerows(rows)
