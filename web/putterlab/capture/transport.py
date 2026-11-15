"""Transports: the only code that touches a radio.

The recorder talks to the Transport interface, so the whole capture pipeline can
be tested with FakeTransport, with stalls, chunked packets and disconnects.
"""
from __future__ import annotations

import asyncio
import time
from abc import ABC, abstractmethod
from typing import Callable

OnData = Callable[[bytes, int], None]      # (payload, receive time in ns)


class Transport(ABC):
    name: str
    finite = False             # True when the stream ends by itself (replay)

    def __init__(self) -> None:
        self.disconnected = asyncio.Event()
        self.finished = asyncio.Event()

    @abstractmethod
    async def connect(self, timeout: float) -> None: ...
    @abstractmethod
    async def start(self, on_data: OnData) -> None: ...
    @abstractmethod
    async def stop(self) -> None: ...
    @abstractmethod
    async def disconnect(self) -> None: ...
    @abstractmethod
    async def write(self, data: bytes) -> None: ...


class BleTransport(Transport):
    """bleak backend.

    The notification callback does one thing: stamp the arrival time with
    perf_counter_ns as its first statement. Everything else happens elsewhere.
    """

    def __init__(self, address: str, notify_uuid: str, write_uuid: str | None, name: str = "") -> None:
        super().__init__()
        self.address, self.notify_uuid, self.write_uuid = address, notify_uuid, write_uuid
        self.name = name or address
        self._client = None

    def _on_disc(self, _client) -> None:
        self.disconnected.set()

    async def connect(self, timeout: float = 10.0) -> None:
        from bleak import BleakClient          # imported late so tests run without bleak
        self.disconnected.clear()
        self._client = BleakClient(self.address, disconnected_callback=self._on_disc, timeout=timeout)
        await self._client.connect()

    async def start(self, on_data: OnData) -> None:
        def cb(_char, data: bytearray) -> None:
            t = time.perf_counter_ns()
            on_data(bytes(data), t)
        await self._client.start_notify(self.notify_uuid, cb)

    async def stop(self) -> None:
        try:
            if self._client is not None and self._client.is_connected:
                await self._client.stop_notify(self.notify_uuid)
        except Exception:                       # noqa: BLE001  link may already be gone
            pass

    async def disconnect(self) -> None:
        try:
            if self._client is not None:
                await self._client.disconnect()
        except Exception:                       # noqa: BLE001
            pass

    async def write(self, data: bytes) -> None:
        await self._client.write_gatt_char(self.write_uuid, data, response=False)


class FakeTransport(Transport):
    """Replays (time_s, bytes) events. Used by tests and offline demos.

    outages: ((t_drop_s, outage_s), ...). At t_drop the link drops and the replay
    waits for the recorder to reconnect. Events inside the outage are lost.
    connect_failures: the first N connect() calls raise ConnectionError.
    """
    finite = True

    def __init__(self, events, name: str = "fake", outages=(), connect_failures: int = 0) -> None:
        super().__init__()
        self.name = name
        self.events = sorted(events, key=lambda e: e[0])
        self.outages = sorted(outages)
        self.connect_failures = connect_failures
        self.connects = 0
        self._on_data: OnData | None = None
        self._task: asyncio.Task | None = None
        self._reconnected = asyncio.Event()

    async def connect(self, timeout: float = 0.0) -> None:
        self.connects += 1
        if self.connect_failures > 0:
            self.connect_failures -= 1
            raise ConnectionError("simulated connect failure")
        self.disconnected.clear()
        self._reconnected.set()

    async def start(self, on_data: OnData) -> None:
        self._on_data = on_data
        if self._task is None:
            self._task = asyncio.create_task(self._replay())

    async def _replay(self) -> None:
        pending = list(self.outages)
        resume_after = None
        for t, payload in self.events:
            if pending and t >= pending[0][0]:
                t_drop, dur = pending.pop(0)
                self._reconnected.clear()
                self.disconnected.set()
                await self._reconnected.wait()
                resume_after = t_drop + dur
            if resume_after is not None and t < resume_after:
                continue                        # lost during the outage
            self._on_data(payload, int(t * 1e9))
            await asyncio.sleep(0)
        self.finished.set()

    async def stop(self) -> None:
        pass

    async def disconnect(self) -> None:
        self.disconnected.set()

    async def write(self, data: bytes) -> None:
        pass
