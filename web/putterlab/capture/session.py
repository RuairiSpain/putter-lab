"""Recorder: supervises one or more sensors and writes a raw session.

Design rules for real-world Bluetooth
-------------------------------------
* The notification callback only stamps time and appends. No disk, no numpy.
* Connect devices one at a time. BlueZ and Windows both fail on parallel connects.
* Start all notification streams together, so the streams share a start time.
* A watchdog treats silence as a dead link and reconnects with exponential backoff.
* A disconnect is logged as an event. Lost samples are found later by timebase.py.
* Rows are flushed to disk twice a second, so a crash loses at most 0.5 s.
* The Python garbage collector is paused during capture to avoid pause spikes.
"""
from __future__ import annotations

import asyncio
import gc
import json
import math
import os
import time
from dataclasses import dataclass, field

from ..io import COLUMNS, meta_path
from ..protocol import ImuProtocol
from .transport import Transport


@dataclass
class RecorderConfig:
    seconds: float = 12.0
    out: str = "stroke.csv"
    connect_timeout_s: float = 10.0
    connect_retries: int = 5
    backoff_s: float = 0.5
    backoff_max_s: float = 5.0
    watchdog_s: float = 1.0
    flush_s: float = 0.5
    configure: bool = False
    rate_hz: int = 200
    bandwidth_hz: int = 98
    until_still: bool = False       # stop after the stroke, once the putter is still again
    settle_s: float = 1.0
    motion_dps: float = 30.0
    log: callable = print


class DeviceRunner:
    def __init__(self, label: str, transport: Transport, protocol: ImuProtocol, rec: "Recorder") -> None:
        self.label, self.t, self.proto, self.rec = label, transport, protocol, rec
        self.parser = protocol.new_parser()
        self.count = 0
        self.last_rx_ns = 0
        self.last_t_ns = 0
        self.streaming = False
        self._reconnect_req = asyncio.Event()

    # data path -----------------------------------------------------------
    def on_data(self, data: bytes, t_ns: int) -> None:
        self.last_rx_ns = time.perf_counter_ns()
        self.last_t_ns = t_ns
        samples = self.parser.feed(data)
        if samples:
            self.count += len(samples)
            self.rec.add(self.label, t_ns, samples)

    # connection ----------------------------------------------------------
    async def connect(self) -> None:
        cfg, delay = self.rec.cfg, self.rec.cfg.backoff_s
        for attempt in range(1, cfg.connect_retries + 1):
            try:
                await self.t.connect(cfg.connect_timeout_s)
                return
            except Exception as e:                      # noqa: BLE001
                cfg.log(f"{self.label}: connect attempt {attempt} failed ({e!r})")
                await asyncio.sleep(delay)
                delay = min(delay * 2, cfg.backoff_max_s)
        raise ConnectionError(f"{self.label}: could not connect after {cfg.connect_retries} attempts")

    async def configure(self) -> None:
        cfg = self.rec.cfg
        for cmd in self.proto.setup_commands(cfg.rate_hz, cfg.bandwidth_hz):
            await self.t.write(cmd)
            await asyncio.sleep(0.2)
        cfg.log(f"{self.label}: sent {cfg.rate_hz} Hz / {cfg.bandwidth_hz} Hz bandwidth setup")

    async def start(self) -> None:
        self.last_rx_ns = time.perf_counter_ns()
        await self.t.start(self.on_data)
        self.streaming = True

    async def _reconnect(self, why: str, stop: asyncio.Event) -> None:
        cfg = self.rec.cfg
        self.streaming = False
        self.rec.event(self.label, "disconnect", why)
        await self.t.stop()
        await self.t.disconnect()
        self.parser = self.proto.new_parser()          # drop any half packet
        delay = cfg.backoff_s
        while not stop.is_set():
            try:
                await self.t.connect(cfg.connect_timeout_s)
                await self.start()
                self.rec.event(self.label, "reconnect", "")
                self._reconnect_req.clear()
                return
            except Exception as e:                      # noqa: BLE001
                cfg.log(f"{self.label}: reconnect failed ({e!r})")
                await asyncio.sleep(delay)
                delay = min(delay * 2, cfg.backoff_max_s)

    async def supervise(self, stop: asyncio.Event) -> None:
        while not stop.is_set():
            waits = [asyncio.create_task(x.wait()) for x in
                     (self.t.disconnected, self._reconnect_req, stop, self.t.finished)]
            done, pending = await asyncio.wait(waits, return_when=asyncio.FIRST_COMPLETED)
            for p in pending:
                p.cancel()
            if stop.is_set() or self.t.finished.is_set():
                return
            await self._reconnect("link lost" if self.t.disconnected.is_set() else "watchdog", stop)

    def watchdog(self, now_ns: int) -> None:
        if self.streaming and not self.t.finite:
            if (now_ns - self.last_rx_ns) * 1e-9 > self.rec.cfg.watchdog_s:
                self._reconnect_req.set()


class Recorder:
    def __init__(self, devices: dict, protocol: ImuProtocol, cfg: RecorderConfig | None = None) -> None:
        """devices: {label: Transport}"""
        self.cfg = cfg or RecorderConfig()
        self.proto = protocol
        self.runners = {k: DeviceRunner(k, t, protocol, self) for k, t in devices.items()}
        self.rows: list = []
        self.events: list = []
        self._t0_ns: int | None = None
        self._written = 0
        self._motion_seen = False
        self._last_motion_t = 0.0
        self._stop = asyncio.Event()

    # called from notification callbacks: keep it tiny ------------------------
    def add(self, label: str, t_ns: int, samples) -> None:
        if self._t0_ns is None:
            self._t0_ns = t_ns
        t = (t_ns - self._t0_ns) * 1e-9
        rows = self.rows
        for s in samples:
            rows.append((label, t, *s.acc, *s.gyro, *s.angle))
        if self.cfg.until_still and label == "head":
            g = samples[-1].gyro
            if math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]) > self.cfg.motion_dps:
                self._motion_seen, self._last_motion_t = True, t
            elif self._motion_seen and t - self._last_motion_t > self.cfg.settle_s:
                self._stop.set()

    def event(self, label: str, kind: str, detail: str) -> None:
        t = 0.0 if self._t0_ns is None else (time.perf_counter_ns() - self._t0_ns) * 1e-9
        self.events.append(dict(t=t, sensor=label, kind=kind, detail=detail))
        self.cfg.log(f"[{t:7.2f}s] {label}: {kind} {detail}")

    # writer and watchdog tasks ---------------------------------------------
    async def _writer(self, f) -> None:
        import csv
        w = csv.writer(f)
        while True:
            await asyncio.sleep(self.cfg.flush_s)
            self._flush(w, f)

    def _flush(self, w, f) -> None:
        chunk = self.rows[self._written:]
        if chunk:
            w.writerows(chunk)
            f.flush()
            self._written += len(chunk)

    async def _watchdog(self) -> None:
        while True:
            await asyncio.sleep(0.25)
            now = time.perf_counter_ns()
            for r in self.runners.values():
                r.watchdog(now)

    # main -------------------------------------------------------------------
    async def run(self) -> str:
        import csv
        cfg = self.cfg
        gc.collect()
        gc.disable()
        try:
            for r in self.runners.values():                 # sequential connects
                await r.connect()
                cfg.log(f"{r.label}: connected")
                if cfg.configure:
                    await r.configure()
            os.makedirs(os.path.dirname(os.path.abspath(cfg.out)), exist_ok=True)
            with open(cfg.out, "w", newline="") as f:
                w = csv.writer(f)
                w.writerow(COLUMNS)
                tasks = [asyncio.create_task(self._writer(f)), asyncio.create_task(self._watchdog())]
                cfg.log("Hold still at address, then stroke.")
                await asyncio.gather(*(r.start() for r in self.runners.values()))
                supers = [asyncio.create_task(r.supervise(self._stop)) for r in self.runners.values()]
                finite = [asyncio.create_task(r.t.finished.wait()) for r in self.runners.values() if r.t.finite]
                timer = asyncio.create_task(asyncio.sleep(cfg.seconds))
                waiters = [timer, asyncio.create_task(self._stop.wait())]
                if len(finite) == len(self.runners):
                    waiters.append(asyncio.ensure_future(asyncio.gather(*finite)))
                await asyncio.wait(waiters, return_when=asyncio.FIRST_COMPLETED)
                self._stop.set()
                for t in tasks + supers + waiters + finite:
                    t.cancel()
                await asyncio.gather(*tasks, *supers, return_exceptions=True)
                for r in self.runners.values():
                    for s in r.parser.flush():
                        self.add(r.label, r.last_t_ns, [s])
                    await r.t.stop()
                    await r.t.disconnect()
                self._flush(w, f)
        finally:
            gc.enable()
        self._write_meta()
        return cfg.out

    def _write_meta(self) -> None:
        dur = self.rows[-1][1] - self.rows[0][1] if self.rows else 0.0
        meta = dict(
            created=time.strftime("%Y-%m-%dT%H:%M:%S"), protocol=self.proto.name,
            nominal_rate_hz=self.proto.nominal_rate_hz, duration_s=dur,
            devices={k: dict(samples=r.count, parser=r.parser.stats,
                             mean_rate_hz=(r.count / dur if dur else 0.0)) for k, r in self.runners.items()},
            events=self.events,
        )
        with open(meta_path(self.cfg.out), "w") as f:
            json.dump(meta, f, indent=2)
        for k, d in meta["devices"].items():
            flag = "" if abs(d["mean_rate_hz"] / self.proto.nominal_rate_hz - 1) < 0.03 else "  <-- check rate"
            self.cfg.log(f"{k}: {d['samples']} samples, {d['mean_rate_hz']:.1f} Hz, {d['parser']}{flag}")
