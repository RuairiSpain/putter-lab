"""FastAPI app.

GET  /api/health
GET  /api/demo?n=10&seed=1&distance=3&stimp=10   simulated session
     Every endpoint also takes config=<JSON of nested overrides>, e.g. {"shot":{"face_weight":0.9}}
POST /api/analyse                                 body: CSV text from a capture
WS   /ws/demo?n=10&delay=1.5                      simulated strokes pushed one by one
Run: python -m putterlab.serve
"""
from __future__ import annotations

import asyncio
import copy
import json
import math
import tempfile

from fastapi import FastAPI, HTTPException, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware

from .. import coach, pipeline, sim
from ..config import Config, Putter, apply_overrides
from ..io import rows_to_session
from .convert import setup_from, stroke_to_model
from .models import HistoryOut, HistorySession, Player, RosterOut, SessionOut, StrokeSummary


SHOULDER_PIVOT_M = 1.3  # simulated players rock the putter about a point 1.3 m above the face


def _cfg(distance: float, stimp: float, config: str | None = None) -> Config:
    """Config from the query. `config` is JSON of nested overrides, for example {"shot": {"face_weight": 0.9}}."""
    c = Config()
    c.shot.distance_m = distance
    c.green.stimp_ft = stimp
    if config:
        try:
            apply_overrides(c, json.loads(config))
        except (ValueError, TypeError) as e:
            raise HTTPException(400, f"Bad config: {e}")
    return c


def _simulate(i: int, seed: int, cfg: Config, spread: float = 1.0):
    c = copy.deepcopy(cfg)
    needed = math.sqrt(2 * coach.green_deceleration(c) * c.shot.distance_m) / c.shot.impact_ratio
    o = sim.simulate(seed + i, 98, spread=spread, head_speed_target=needed, pivot_m=SHOULDER_PIVOT_M)
    if c.putter.sensor_to_face_m == Putter().sensor_to_face_m:  # the simulated offset, unless the user set one
        c.putter.sensor_to_face_m = o.extra["sensor_to_face_m"]
    return pipeline.analyse_session(rows_to_session(o.rows), c)


def _history_session(label: str, cfg: Config, seed: int, n: int, spread: float, sid: str) -> HistorySession:
    rs = [_simulate(i, seed, cfg, spread) for i in range(n)]
    return HistorySession(
        label=label, setup=setup_from(cfg),
        strokes=[StrokeSummary(id=f"{sid}-{i + 1}", valid=bool(r.quality.get("valid", True)),
                               metrics={a: float(b) for a, b in r.metrics.items()},
                               derived={a: float(b) for a, b in r.derived.items()}) for i, r in enumerate(rs)])


# Simulated players: (name, spread at first session, spread at last session). Lower spread is more consistent.
PLAYERS = [("Player A", 1.3, 0.6), ("Player B", 0.8, 0.8), ("Player C", 0.7, 1.3), ("Player D", 1.1, 0.9)]


def create_app() -> FastAPI:
    app = FastAPI(title="putterlab")
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

    @app.get("/api/health")
    def health():
        return {"ok": True}

    @app.get("/api/demo", response_model=SessionOut)
    def demo(n: int = 10, seed: int = 1, distance: float = 3.0, stimp: float = 10.0, config: str | None = None):
        from .. import metrics
        n = max(1, min(n, 40))
        cfg = _cfg(distance, stimp, config)
        strokes = [stroke_to_model(_simulate(i, seed, cfg), f"s{i + 1}") for i in range(n)]
        return SessionOut(setup=setup_from(cfg), units=metrics.units(), strokes=strokes)

    @app.get("/api/history", response_model=HistoryOut)
    def history(sessions: int = 6, n: int = 10, seed: int = 100, distance: float = 2.0, stimp: float = 10.0, config: str | None = None):
        """Simulated practice history. Spread shrinks from session to session so trends have something to show."""
        sessions, n = max(1, min(sessions, 12)), max(5, min(n, 20))
        cfg = _cfg(distance, stimp, config)
        out = []
        for k in range(sessions):
            spread = 1.3 - 0.7 * k / max(1, sessions - 1)
            out.append(_history_session(f"S{k + 1}", cfg, seed + 1000 * k, n, spread, f"s{k + 1}"))
        return HistoryOut(sessions=out)

    @app.get("/api/roster", response_model=RosterOut)
    def roster(sessions: int = 4, n: int = 8, seed: int = 500, distance: float = 2.0, stimp: float = 10.0, config: str | None = None):
        """Simulated group of players, each with a different trend, for the instructor view."""
        sessions, n = max(2, min(sessions, 8)), max(5, min(n, 15))
        cfg = _cfg(distance, stimp, config)
        players = []
        for p, (name, s0, s1) in enumerate(PLAYERS):
            ss = [_history_session(f"S{k + 1}", cfg, seed + 7919 * p + 1000 * k, n,
                                   s0 + (s1 - s0) * k / max(1, sessions - 1), f"p{p + 1}s{k + 1}") for k in range(sessions)]
            players.append(Player(id=f"p{p + 1}", name=name, sessions=ss))
        return RosterOut(players=players)

    @app.post("/api/analyse", response_model=SessionOut)
    async def analyse(request: Request, distance: float = 3.0, stimp: float = 10.0, lever_m: float = 0.08, config: str | None = None):
        from .. import metrics
        body = (await request.body()).decode("utf-8", "replace")
        if not body.strip():
            raise HTTPException(400, "Empty body. Send the capture CSV as text.")
        cfg = _cfg(distance, stimp)
        cfg.putter.sensor_to_face_m = (lever_m, 0.0, 0.0)
        if config:
            try:
                apply_overrides(cfg, json.loads(config))
            except (ValueError, TypeError) as e:
                raise HTTPException(400, f"Bad config: {e}")
        with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False) as f:
            f.write(body)
            path = f.name
        try:
            r = pipeline.analyse_file(path, cfg)
        except Exception as e:  # report analysis problems to the client
            raise HTTPException(422, f"Could not analyse capture: {e}")
        return SessionOut(setup=setup_from(cfg), units=metrics.units(), strokes=[stroke_to_model(r, "s1")])

    @app.websocket("/ws/demo")
    async def ws_demo(ws: WebSocket, n: int = 10, seed: int = 1, delay: float = 1.5,
                      distance: float = 3.0, stimp: float = 10.0, config: str | None = None):
        await ws.accept()
        try:
            cfg = _cfg(distance, stimp, config)
        except HTTPException as e:
            await ws.close(code=1008, reason=str(e.detail)[:120])
            return
        try:
            await ws.send_text(setup_from(cfg).model_dump_json())
            for i in range(max(1, min(n, 40))):
                s = await asyncio.to_thread(lambda i=i: stroke_to_model(_simulate(i, seed, cfg), f"s{i + 1}"))
                await ws.send_text(s.model_dump_json())
                await asyncio.sleep(delay)
            await ws.close()
        except Exception:
            return

    return app


app = create_app()
