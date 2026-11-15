# Review: physics, putting practice, Bluetooth, structure

All error figures come from the simulator (`python -m putterlab eval`). The simulator omits mounting error, shaft flex, impact vibration, temperature drift and magnetic effects. Real errors will be larger.

## 1. Physics and maths

| # | Finding | Evidence | Status |
|---|---|---|---|
| 1 | The sensor is not at the face centre. Path angle is a property of the face centre, so rotation of the head adds a velocity term `R (w x r)`. | 0.08 m lever, no correction: path-angle std 0.76 deg. With correction: 0.18 deg. A 20 mm error in the lever length gives 0.23 to 0.29 deg. | Fixed. Measure the lever to about 10 mm. |
| 2 | Gravity correction (Mahony) corrupted orientation. Horizontal stroke acceleration looks like tilt. | Path error grew several-fold. | Off by default (`kp=0`). Gyro only, bias set at address. |
| 3 | Path angle averaged over 4 samples before impact. On an arced path this biases the angle by about 0.2 deg. | Mean error fell from -0.25 to -0.12 deg. | Fixed. Uses the last sample before the spike. |
| 4 | Sensor bandwidth versus 200 Hz sampling. At 256 Hz the impact spike aliases. | 256 Hz: forward-time p95 49.8 ms, face yaw 0.48 deg, path 1.14 deg. 98 Hz: 5.6 ms, 0.08 deg, 0.40 deg. | Use about 98 Hz. `--configure` sets it, command unverified for your model. |
| 5 | Constant acceleration bias is fitted from address to top, then reused. Residual gyro bias makes tilt error ramp with time, so the real error is linear in time. | Gyro residual 0.1 deg/s over 1.5 s is 0.15 deg tilt, about 0.026 m/s2. | Accepted. Warm the sensor up and recalibrate at every address. |
| 6 | Top-of-backswing zero velocity holds only if body rotation rate is also near zero there. True for a pendulum stroke. Not for a stroke with a pause and a wrist turn. | Not simulated. | Documented. Test on real strokes. |
| 7 | Timing resolution is one sample. At 1 m/s, 5 ms is 5 mm of position at impact. | Forward-length p95 error about 10 mm. | Inherent at 200 Hz. |
| 8 | Dynamic loft needs an absolute reference. The sensor gives the change in face pitch. | `dynamic_loft_deg = static_loft + change`, assumes the sole is flat at address. | Documented. Calibrate with the sole flat on a table. |
| 9 | Face yaw is relative to the address pose. Sensor-to-face mounting yaw is not observable. | By definition. | Square the face to a reference line at address. |
| 10 | Torque is not measurable. An IMU gives rotation, not force. | n/a | Report twist angle and rate. |

Accuracy now (clean, 40 strokes, p95 absolute error): face yaw 0.08 deg, path angle 0.40 deg, impact speed 0.03 m/s, forward time 5.6 ms.

## 2. Mapping to putting practice

| Metric | Why it matters | Reference | Source |
|---|---|---|---|
| Face yaw at impact | Sets most of the start line | About 83 percent of start direction. One study 80 percent face, 17 percent path, 3 percent impact point. Other sources up to 90 percent or more. | SAM PuttLab via GolfWRX, a 2018 direction-consistency paper, MyGolfSpy |
| Path angle at impact | The remaining start-line share | About 17 percent | same |
| Start line estimate | `w * face + (1 - w) * path`, `w` = 0.83 (configurable) | n/a | same |
| Make window | Ball centre must stay inside the cup edge: (108 mm - 42.7 mm) / 2 = 32.7 mm | 0.62 deg at 3 m, 0.31 deg at 6 m | geometry, ignores break and speed |
| Tempo ratio | Speed control repeats when the ratio repeats | Tour about 1.8 to 2.2 backswing:forward. Pendulum model gives 2:1 | Trackman, Blast, "Resonance in Putting" |
| Impact speed and ball speed | Distance control | Impact ratio (ball/head) 1.62 to 1.72 for centre strikes on nine putters | Hurrion 2018 |
| Roll distance | Pace | `v_ball^2 / (2a)`, `a = v_release^2 / (2 * stimp)`. Release 6.4 ft/s. Deceleration varies with speed, so this is approximate. | USGA toolkit, Penn State |
| Dynamic loft | Skid before true roll | About 3 to 4 deg at impact. A well-struck putt skids about 14 to 20 percent of its distance | golf.com, Golf Monthly, patent literature |
| Acceleration at impact | Decelerating through the ball is a known fault | Flag below -0.5 m/s2 (my threshold, not a published one) | design choice |
| Impact location | Off-centre strikes lower ball speed and twist the face | Not measurable with these sensors. Use impact tape or video. | n/a |

Practice routines this supports:

1. **Face drill.** 10 putts at one distance. Track the mean and standard deviation of face yaw at impact. Compare the standard deviation with the make window. I have no published target for the spread, so set your own.
2. **Tempo drill.** Metronome at the stroke tempo. The sensor reports the achieved ratio.
3. **Distance ladder.** Targets at 2, 4, 6, 8 m. Check `head_speed_needed_m_s` against actual impact speed, and keep tempo constant while stroke length changes.
4. **Face-to-path check.** Large values mean the face and path disagree, which produces side spin.

## 3. Bluetooth

| Real-world flaw | What the code does |
|---|---|
| Packets arrive in bursts at connection events | The notification callback stamps `perf_counter_ns` first and does nothing else. |
| A missed connection event delays everything behind it | Lower-envelope time fit, not least squares. Delay is one-sided, so late bursts do not pull the fit. |
| Sensor clock differs from nominal 200 Hz | Rate estimated from the envelope with a step-robust Theil-Sen slope. |
| Lost samples or a dropped link | Detected as a persistent step in the envelope (2 or more samples). Strokes with a gap longer than 2 samples, or any gap within 3 samples of impact, are rejected. |
| A single lost sample | Not detectable from timestamps. Costs about 5 ms of timing. Needs sensor counters or a time output. |
| Split, garbled or shifted packets | Parser accepts a packet only if the next byte is 0x55, so header bytes inside data and lost bytes do not emit garbage. |
| Parallel connects fail on BlueZ and Windows | Devices connect one at a time with retries and exponential backoff. |
| Silent stalls | Watchdog forces a reconnect after 1 s without data. |
| Crash or power loss | Rows flushed every 0.5 s. Metadata and disconnect events saved. |
| Python GC pauses | GC disabled during capture. |
| Two sensors, two clocks | Aligned after capture by cross-correlating gyro magnitude. Low correlation skips the grip track. |

Fault results (40 strokes per row, p95 error over accepted strokes):

| Scenario | Timebase | Accepted | Forward time ms | Forward length mm | Grip lag ms |
|---|---|---|---|---|---|
| clean | least squares | 40/40 | 5.6 | 9.7 | 3.2 |
| clean | envelope | 40/40 | 5.6 | 9.8 | 1.6 |
| stalls, 5% of events | least squares | 40/40 | 9.5 | 11.7 | 16.5 |
| stalls, 5% of events | envelope | 40/40 | 5.6 | 9.7 | 3.3 |
| 0.2 s disconnect at address | least squares | 40/40 | 19.6 | 19.3 | 3.2 |
| 0.2 s disconnect at address | envelope | 40/40 | 5.8 | 10.5 | 1.7 |
| 0.12 s disconnect in stroke | least squares | 40/40 accepted, wrong | 88.5 | 136.4 | 3.6 |
| 0.12 s disconnect in stroke | envelope | 0/40 accepted | rejected | rejected | rejected |

The last row matters most. The old approach accepted every broken stroke with 7.8 deg path error. The new one rejects them.

Limits: on a laptop the OS sets the connection interval and you cannot change it. Phone apps differ (iOS and Android set different minimum intervals). The GATT UUIDs, packet layout and configuration commands are unverified for the WT9011DCL-BT50.

## 4. Structure and speed

```
putterlab/
  config.py      all tunables as dataclasses
  protocol.py    sensor adapter (add a new IMU here)
  capture/       transport (bleak or fake), recorder with supervision
  timebase.py    time reconstruction, gap detection, two-sensor sync
  kinematics.py  orientation (streaming class), ZUPT, lever arm
  phases.py      address, top, impact, end
  metrics.py     @metric registry (add a metric in 3 lines)
  coach.py       start line, make window, pace, flags
  pipeline.py    session -> StrokeResult
  sim.py         simulator with BLE faults
  viz.py         dashboard and replay
tests/test_all.py   12 tests, including capture through a fake transport
```

Extension points: new IMU (`ImuProtocol`), new radio or replay source (`Transport`), new metric (`@metric`), live mode (`StreamingOrientation` is the same class the batch path uses).

Speed: one stroke with two sensors takes about 26 ms. Time reconstruction takes 0.5 ms. The capture callback is O(1) per packet. I did not vectorise the orientation loop because it is not a bottleneck. Correctness and fault handling are where the risk is.

## 5. What to do on real hardware first

1. Static test: sensor still for 60 s. Check gyro bias drift and accelerometer noise against my assumptions.
2. Check the packet layout, UUIDs and config commands against the manual. Check the printed sample rate.
3. Measure the sensor-to-face lever with a ruler.
4. 20 strokes with a 240 fps video. Tap the head on the ball at the start of each recording for sync.
5. Look for whether the sensor can output a time or counter field. That removes the single-lost-sample blind spot.

## Sources

- https://golfwrx.com/210133/rethink-how-you-practice-your-putting/
- https://typeset.io/pdf/the-stroke-has-only-a-minor-influence-on-direction-1tvbs9ieny.pdf
- https://mygolfspy.com/news-opinion/instruction/what-zero-torque-putters-cant-fix/
- https://support.trackmangolf.com/hc/en-us/articles/39762233521691-Parameters-Tempo-Putting
- https://blastmotion.com/blog/what-is-golf-swing-tempo-ratio/
- https://arxiv.org/pdf/0903.1762
- https://www.paulhurrion.com/media/impact-ratio/
- https://www.usga.org/content/dam/usga/pdf/science-of-golf/high-school/Putting/putting_full_toolkit_HS.pdf
- https://www.me.psu.edu/sommer/workarea/WSCG_abstract.pdf
- https://golf.com/gear/putters/does-putter-loft-matter-gear-questions/
- https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10857432
