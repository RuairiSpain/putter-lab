"""Command line.

    python -m putterlab scan
    python -m putterlab capture --head ADDR [--grip ADDR] [--seconds 12 | --until-still] --out stroke.csv
    python -m putterlab view stroke.csv [--distance 3 --stimp 10 --lever 0.08]
    python -m putterlab demo [--seed 3]
    python -m putterlab eval [--n 40]
"""
from __future__ import annotations

import argparse
import asyncio
import sys

from .config import Config


def _cfg(a) -> Config:
    c = Config()
    c.shot.distance_m = a.distance
    c.green.stimp_ft = a.stimp
    c.putter.sensor_to_face_m = (a.lever, 0.0, 0.0)
    c.putter.static_loft_deg = a.loft
    return c


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(prog="putterlab")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("scan")
    p = sub.add_parser("capture")
    p.add_argument("--head", required=True)
    p.add_argument("--grip")
    p.add_argument("--seconds", type=float, default=12.0)
    p.add_argument("--until-still", action="store_true")
    p.add_argument("--out", default="stroke.csv")
    p.add_argument("--configure", action="store_true")
    p.add_argument("--bandwidth", type=int, default=98, choices=[256, 188, 98, 42])
    for name in ("view", "demo"):
        q = sub.add_parser(name)
        if name == "view":
            q.add_argument("csv")
        q.add_argument("--out", default="report")
        q.add_argument("--seed", type=int, default=3)
        q.add_argument("--distance", type=float, default=3.0)
        q.add_argument("--stimp", type=float, default=10.0)
        q.add_argument("--lever", type=float, default=0.08, help="sensor to face distance (m)")
        q.add_argument("--loft", type=float, default=3.5, help="static loft (deg)")
    e = sub.add_parser("eval")
    e.add_argument("--n", type=int, default=40)
    a = ap.parse_args(argv)

    if a.cmd == "scan":
        from .capture.cli import scan
        asyncio.run(scan())
    elif a.cmd == "capture":
        from .capture.cli import capture
        asyncio.run(capture(a))
    elif a.cmd in ("view", "demo"):
        from . import viz
        viz.run_cli(a, _cfg(a))
    elif a.cmd == "eval":
        from . import evaluate
        evaluate.main(a.n)


if __name__ == "__main__":
    main()
