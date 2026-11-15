"""Sensor protocol adapters.

To support another IMU, subclass ImuProtocol and StreamParser. Nothing else in
the package knows about packet layouts or GATT UUIDs.
"""
from __future__ import annotations

import struct
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(slots=True)
class Sample:
    acc: tuple      # g
    gyro: tuple     # deg/s
    angle: tuple    # deg (roll, pitch, yaw), informational only


class StreamParser(ABC):
    stats: dict

    @abstractmethod
    def feed(self, data: bytes) -> list[Sample]: ...

    def flush(self) -> list[Sample]:
        return []


class ImuProtocol(ABC):
    name: str
    nominal_rate_hz: float
    notify_uuid: str
    write_uuid: str | None
    scan_prefixes: tuple = ()

    @abstractmethod
    def new_parser(self) -> StreamParser: ...

    def setup_commands(self, rate_hz: int, bandwidth_hz: int) -> list[bytes]:
        return []

    def encode(self, s: Sample) -> bytes:
        raise NotImplementedError


# ------------------------------------------------------------------ WitMotion
ACC_SCALE = 16.0 / 32768.0
GYR_SCALE = 2000.0 / 32768.0
ANG_SCALE = 180.0 / 32768.0
PACKET_LEN = 20
_HDR = b"\x55\x61"


class WitMotionParser(StreamParser):
    """Reassembles 20-byte packets from a BLE byte stream.

    Real streams split packets across notifications, drop bytes, and can contain
    the header bytes inside data. A packet is only accepted when the next byte
    after it is the 0x55 start of another packet. The last packet is released
    by flush().
    """

    def __init__(self) -> None:
        self.buf = bytearray()
        self.stats = dict(packets=0, skipped_bytes=0, false_headers=0)

    def feed(self, data: bytes) -> list[Sample]:
        self.buf += data
        return self._drain(final=False)

    def flush(self) -> list[Sample]:
        return self._drain(final=True)

    def _drain(self, final: bool) -> list[Sample]:
        out: list[Sample] = []
        buf, st = self.buf, self.stats
        while True:
            i = buf.find(_HDR)
            if i < 0:
                keep = 1 if buf.endswith(b"\x55") else 0
                st["skipped_bytes"] += len(buf) - keep
                del buf[: len(buf) - keep]
                break
            if i:
                st["skipped_bytes"] += i
                del buf[:i]
            if len(buf) < PACKET_LEN:
                break
            if len(buf) > PACKET_LEN:
                if buf[PACKET_LEN] != 0x55:       # next packet not where expected
                    del buf[0]
                    st["false_headers"] += 1
                    continue
            elif not final:
                break                             # cannot verify yet
            v = struct.unpack("<9h", bytes(buf[2:PACKET_LEN]))
            del buf[:PACKET_LEN]
            st["packets"] += 1
            out.append(Sample(
                acc=tuple(x * ACC_SCALE for x in v[0:3]),
                gyro=tuple(x * GYR_SCALE for x in v[3:6]),
                angle=tuple(x * ANG_SCALE for x in v[6:9]),
            ))
        if len(buf) > 4096:                       # runaway guard
            del buf[:-PACKET_LEN]
        return out


class WitMotionBLE5(ImuProtocol):
    name = "witmotion-ble5"
    nominal_rate_hz = 200.0
    # UUIDs and commands follow the WitMotion BLE 5.0 protocol. Verify for your model.
    notify_uuid = "0000ffe4-0000-1000-8000-00805f9a34fb"
    write_uuid = "0000ffe9-0000-1000-8000-00805f9a34fb"
    scan_prefixes = ("WT", "BWT")
    _UNLOCK = bytes([0xFF, 0xAA, 0x69, 0x88, 0xB5])
    _SAVE = bytes([0xFF, 0xAA, 0x00, 0x00, 0x00])
    _RATE = {200: 0x0B, 100: 0x09, 50: 0x08}
    _BW = {256: 0x00, 188: 0x01, 98: 0x02, 42: 0x03}

    def new_parser(self) -> StreamParser:
        return WitMotionParser()

    def setup_commands(self, rate_hz: int = 200, bandwidth_hz: int = 98) -> list[bytes]:
        return [
            self._UNLOCK, bytes([0xFF, 0xAA, 0x03, self._RATE[rate_hz], 0x00]),
            self._UNLOCK, bytes([0xFF, 0xAA, 0x1F, self._BW[bandwidth_hz], 0x00]),
            self._SAVE,
        ]

    def encode(self, s: Sample) -> bytes:
        def q(v, sc):
            return max(-32768, min(32767, int(round(v / sc))))
        vals = ([q(v, ACC_SCALE) for v in s.acc] + [q(v, GYR_SCALE) for v in s.gyro]
                + [q(v, ANG_SCALE) for v in s.angle])
        return _HDR + struct.pack("<9h", *vals)
