"""bleak-specific CLI helpers."""
from __future__ import annotations

from ..protocol import WitMotionBLE5
from .session import Recorder, RecorderConfig
from .transport import BleTransport


async def scan(seconds: float = 6.0) -> None:
    from bleak import BleakScanner
    proto = WitMotionBLE5()
    print(f"Scanning {seconds:.0f} s ...")
    found = await BleakScanner.discover(timeout=seconds, return_adv=True)
    for addr, (dev, adv) in sorted(found.items(), key=lambda kv: -kv[1][1].rssi):
        mark = "  <-- WitMotion" if (dev.name or "").startswith(proto.scan_prefixes) else ""
        print(f"{addr}  rssi {adv.rssi:4d}  {dev.name}{mark}")


async def capture(a) -> None:
    proto = WitMotionBLE5()
    devices = {"head": BleTransport(a.head, proto.notify_uuid, proto.write_uuid, "head")}
    if a.grip:
        devices["grip"] = BleTransport(a.grip, proto.notify_uuid, proto.write_uuid, "grip")
    cfg = RecorderConfig(seconds=a.seconds, out=a.out, configure=a.configure,
                         bandwidth_hz=a.bandwidth, until_still=a.until_still)
    out = await Recorder(devices, proto, cfg).run()
    print(f"Wrote {out}. View it with: python -m putterlab view {out}")
