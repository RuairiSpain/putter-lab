# BLE timing spike

Goal: find out whether a phone WebView can receive two WitMotion sensors at 200 Hz with timing good enough for the analysis.
The analysis tolerates late and bursty packets (it rebuilds sample times from the lower envelope of arrival times). It does not tolerate long stalls inside a stroke or a busy UI thread.

## What exists

- `src/ble/witmotion.ts`: packet parser, same rules as `putterlab/protocol.py`.
- `src/ble/recorder.ts`: stamps every notification on arrival, before parsing. Also measures UI thread lag.
- `src/ble/timingReport.ts`: the checks and their limits (`LIMITS`). Edit the limits there.
- `src/ble/links.ts`: Web Bluetooth link (works now) and a Capacitor link (written to the plugin's API, not run on hardware).
- `src/ble/BleSpike.tsx`: the screen, at `#/ble-spike`. "Simulated sensors" works anywhere and shows what a pass, warning and fail look like.
- `src/ble/pairSync.ts`: times the two sensors against each other (see below).
- Tests: `src/ble/spike.test.ts` runs simulated stalls, loss, split packets and a late grip sensor through the same code.

## Run 1: desktop Chrome (no build needed)

1. `npm run dev`, open `http://localhost:5173/#/ble-spike` in Chrome.
2. Source: Web Bluetooth. Pair the head sensor, then the grip sensor.
3. Record 10 s with the putter still. Then record again while making 5 strokes.
4. Download the log. It holds every notification time, so a bad run can be re-analysed.

This measures the sensors and the laptop radio. It says nothing about a phone WebView.

## Run 2: phone (Capacitor)

```
npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios @capacitor-community/bluetooth-le
npx cap init putterlab com.example.putterlab --web-dir dist
npm run build && npx cap add android && npx cap sync
```

In `src/main.tsx` of the shell, register the plugin before the app mounts:

```ts
import { BleClient } from '@capacitor-community/bluetooth-le'
import { registerBleClient } from './ble/links'
registerBleClient(BleClient)
```

- Android: the plugin docs list `BLUETOOTH_SCAN` and `BLUETOOTH_CONNECT` for Android 12 and later, and location for older versions.
- iOS: add `NSBluetoothAlwaysUsageDescription` to `Info.plist`.
- Open `#/ble-spike`, choose Native Capacitor, and repeat the two recordings.

## Two sensors together

Each sensor has its own clock, so the only shared clock is the phone's arrival time. The putter is rigid, so both gyros see the same rotation speed. The spike lines the two rotation-speed curves up (the same method as `timebase.estimate_lag` in Python) and reports:

| Check | Healthy | Meaning of a bad value |
|---|---|---|
| Sample rate difference | under 0.3% | The sensors drift apart during a stroke. Resolution is about 0.03 s divided by the record length, so record 10 s or more. |
| Time offset between sensors | under 5 ms | One sensor reads late against the other. Analysis removes a constant offset, so this mostly tells you how big the correction was. Above 15 ms, check the link. |

The offset needs a stroke to align on. With the putter still the tool says so and reports the rate check only. The limits are design choices (5 ms is about 1 cm of grip position at stroke speed).

When both sensors record, the recorded stroke is analysed with the grip metrics, and the log holds the raw samples so a run can be re-analysed offline.

## How to read the result

| Check | Healthy | Meaning of a bad value |
|---|---|---|
| Sample rate error | under 1% | Sensor not at 200 Hz. Check the rate command was accepted. |
| Longest gap | under 60 ms | Connection event stalls. A gap inside a stroke invalidates it. |
| Arrival jitter p95 | under 30 ms | One connection interval is normal. Larger means stalls. |
| Lost samples | 0 | Packets dropped. Strokes spanning them are rejected. |
| Bytes skipped | 0 | Parser lost sync. Often a small MTU splitting packets. |
| UI thread lag p99 | under 30 ms | The WebView is busy. Move work to the worker or lower the render rate. |

Decision rule: if two sensors at 200 Hz pass on the phone in five stroke recordings, keep the WebView plan. If not, move capture into a native module that timestamps in native code and hands the buffer to the same `LocalEngine`.

## Limits of this tool

- The Capacitor link has not been run on hardware. Treat the first run as a test of the link, not just of the timing.
- Timestamps are taken in JavaScript. On a phone this includes bridge delay. That is the point of the test, but it means the native timestamps may be better than what you see.
- Grip lag between sensors is not estimated here. Python has `estimate_lag`. It is not yet ported.
