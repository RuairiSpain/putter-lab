# putterlab web

React, TypeScript and Vite. Runs on a laptop now. Capacitor wraps it for a phone later.

## Run
    # terminal 1, from the project root
    pip install fastapi uvicorn
    python -m putterlab.serve            # http://127.0.0.1:8000
    # terminal 2
    cd web && npm install && npm run dev  # http://localhost:5173

The app uses the service when it answers, otherwise the bundled fixture. Force the fixture with `?engine=fixture`.
Routes: `#/live` (phone layout), `#/dashboard` (laptop layout), `#/gallery` (every visual in its edge cases).

## Checks
    npm run typecheck && npm test && npm run build

## Layers
| Folder | Role |
|---|---|
| `contract/` | TypeScript types generated from `../schema/session.schema.json`. Regenerate with `npm run gen:types` after `python -m putterlab.serve.export_schema` |
| `engine/` | `Engine` interface. `PythonServiceEngine` (now), `FixtureEngine` (offline). A `LocalEngine` (TypeScript in a Web Worker plus native BLE) is the phone step |
| `state/` | Zustand store, one per engine, provided by context |
| `lib/` | Pure functions: translation lines, make window, status, stats, beeswarm. All unit tested |
| `visuals/` | Presentational components. Typed props only. No store, no engine |
| `layouts/` | Container panels that read the store, and the Live and Dashboard compositions |
| `design/` | Tokens (light, dark, colour never the only signal) |

## Visuals
| Visual | Shows |
|---|---|
| CupView | Where each start line arrives, cup at true scale |
| FaceGauge | Face angle at impact, session mean and history |
| TempoBars, PaceBar | Rhythm and distance control |
| StrokeStrip | One tile per stroke |
| SetupImpactCard | Set-up vs impact on open/closed, loft and twist |
| ProfileStrips | Speed, acceleration and jerk with phase bands and other strokes behind |
| FaceCurve | Face angle through the stroke at set-up, top, impact and finish |
| OverheadPath | Path from above, coloured by speed, with face and path direction |
| TimeSeriesPlot | Generic time plot used by the two above |

## Add a visual
1. Add `visuals/MyVisual.tsx` with typed props and export it from `visuals/index.ts`.
2. Add its edge cases to `layouts/Gallery.tsx` and a test.
3. Add a panel in `layouts/Panels.tsx` and place it in `Layouts.tsx`.

## Add an engine
Implement `Engine` (`loadDemo`, `stream`) and pass it to `createSessionStore`.

## Phone tabs and consistency (v5)

- Routes: `#/live`, `#/stroke`, `#/session`, `#/trends` (phone), `#/dashboard`, `#/gallery`. The top nav hides under 700 px and a bottom tab bar replaces it.
- `lib/consistency.ts`: score = 100·exp(−k·(spread/target)²), k chosen so a spread on target scores 80. Needs 5 valid strokes per axis and 3 scored axes for an overall score. Targets are derived from the setup. The smoothness target (15% CV of normalised jerk) is a design choice.
- `lib/ellipse.ts`: 95% covariance ellipse and the face share of start line spread (covariance ignored).
- Visuals: `FaceVsPathScatter`, `ConsistencyRadar`, `ConsistencyTable`, `TrendSparklines`. All are in the gallery with edge cases.
- Engines gained `loadHistory` (`GET /api/history`, or the bundled `demo-history.json`).

## Local engine, BLE spike and instructor view (v6)

- `src/local/`: the analysis in TypeScript (fusion, phases, ZUPT, metrics, smoothness, BLE time reconstruction). `LocalEngine` runs it in a Web Worker behind the same `Engine` interface. Try it with `?engine=local`, which replays recorded captures with no server.
- Parity: `local/parity.test.ts` compares every metric against Python on 12 raw captures. `local/faults.test.ts` does the same with BLE stalls, sample loss and a mid-stroke disconnect. Regenerate the data with `python -m putterlab.serve.export_captures src/fixtures/raw-captures.json`.
- Speed: about 4 ms per stroke in Node on the build machine. Not measured on a phone.
- Known differences from Python: Theil-Sen takes an evenly spaced subset above 20000 pairs (NumPy used a seeded random one). Orientation is re-orthonormalised by Gram-Schmidt, not SVD. Grip sensor lag estimation is not ported.
- `BLE-SPIKE.md`: how to measure BLE timing on a phone. The screen is at `#/ble-spike`.
- Instructor view at `#/instructor`: players sorted by need, trend per player, any two sessions compared. Flags: a fall of 10 points between sessions, or any skill under 60.
- Flags now carry a `code`. The service also serves `/api/roster`.

## Run chart, length against speed, replay (v7)

All three need only the head sensor.

- **Stroke by stroke** (`RunChart`, `lib/drift.ts`): one metric per stroke, mean line and one-SD band. The drift sentence compares the first and second half and needs 8 strokes.
- **Length against speed** (`LengthSpeedPlot`): forward length against impact speed with a least-squares fit. The green band is the speed range that rolls within the pace tolerance (roll goes with speed squared). A length is suggested only when r² is at least 0.3 and the slope is positive.
- **Replay** (`StrokeReplay`, `lib/replay.ts`): top-down playback with scrubber and 0.25×, 0.5×, 1× speeds. Sideways distance is magnified (stated in the caption) and the face angle is shown ×8.

Stroke tab: replay. Session tab: run chart and length against speed. All three are on the laptop dashboard and in the gallery with edge cases.

## Grip metrics (v8)

These need a second sensor on the shaft. The local (serverless) engine reads the head sensor only, so it does not report them.

| Metric | Meaning |
|---|---|
| `handle_head_ratio` | Handle travel divided by head travel in the forward stroke. About 1 is an arms push, about 0.35 a shoulder rock, near 0 a wrist hinge. |
| `shaft_swing_deg` | Total shaft rotation about the sideways axis. Zero for a pure push. |
| `handle_speed_impact_m_s` | Handle speed at impact. |
| `handle_speed_loss_pct` | Handle slowdown from its forward-stroke peak to impact. Flag `handle_decel` above 15%. |
| `grip_head_angle_gap_deg` | Largest head and grip rotation disagreement since address. Flag `grip_rigid` above 1.5°. |

The simulator has a `pivot_m` option. A pivot P above the face gives a ratio of 1 − 0.85 / P (the grip is 0.85 m up). The demo uses 1.3 m, so the ratio is about 0.35. A Python test checks this.

Zone edges (0.2 and 0.7), the steadiness thresholds and both flag limits are design choices, not published standards.

## Hands in the score and the replay (v9)

- **Hands axis** in the consistency score and radar. It appears only when strokes carry grip metrics. One SD of 0.05 in the hands ÷ head ratio scores 80. This target is a design choice.
- **Handle in the replay.** The contract has optional `series.grip_x_mm` and `series.grip_y_mm`. The replay draws the handle as a square, its path, and a dotted line to the head. Without a grip sensor it is unchanged.

## Two-sensor timing and the side view (v10)

- **BLE spike, two sensors:** pair report with sample rate difference and time offset, a "Grip arrives N ms late" fault in the simulator, and grip metrics for the recorded stroke. See `BLE-SPIKE.md`.
- **Local engine now reads the grip sensor.** `Capture.grip` is optional. TypeScript matches Python on the five grip metrics, and flags `grip_sync`, `grip_rigid` and `handle_decel`.
- **Side view** (`VerticalPath`): head height against distance along the target line. New metric `lift_top_mm` and optional `series.z_mm`. Height is estimated from the accelerometer. On simulated strokes the error is about 3 mm against a 6 mm spread. Height near impact and attack angle are not reported, because their drift is as large as the signal (attack angle error was 0.9° against a 0.9° spread). The simulator's vertical arc exists only with `pivot_m`.

## Settings screen (v11)

Open it from the Settings link (top bar, or the header on a phone) or `#/settings`. About 70 values sit in eight tabs: Putt, Putter, Targets, Detection, Scoring, Hands, Views and Bluetooth. A ninth tab, Fixed, lists values the code treats as constant (ball and hole size, gravity, the demo pivot).

Each row has an explanation, a source badge, a typical range, the default, a reset button and a note on when it applies. Where the source is not a published standard, the range is labelled as my estimate.

- `src/settings/schema.ts` is the one place to add or change a setting. A test checks every default sits inside its range.
- Analysis settings (those with a `path`) go to the engine as nested overrides. Only changed values are sent. The Python service takes them as snake_case JSON in `?config=`. The local engine merges them into `defaultConfig`. The fixture engine ignores them and the screen says so.
- Scoring, hands and view settings are read at call time through `tv(key)` in `src/settings/tuning.ts`, so they apply straight away. Bluetooth limits are read when a report is built.
- Values are saved in `localStorage` on the device. Only values that differ from the default are stored.
- `tests/ts_overrides.json` holds the names the screen sends with every setting changed. The Python test `test_every_override_name_the_web_app_sends_is_accepted` checks the service accepts them. Regenerate it when the schema changes.

## Ready to putt (v12)

`#/ready` is a checklist for the first real session: charge and label, mount both sensors, measure sensor to face, match the sample rate, set distance and Stimp, run the Bluetooth timing test and pick one target. Ticks are saved on the device. Steps show the current setting values and link to the matching tab.

Below the steps, `lib/readiness.ts` checks the strokes in the session: enough strokes, share accepted, a loose grip sensor, error flags. The levels (Good, Check, Fix) use my cut-offs of 80% and 50% accepted and 30% loose, which are design choices. On the bundled demo the checks describe simulated data.

## Align and record (v13)

`#/align` (an Align link in the top bar and the phone header). Choose a mode before the session: Alignment only (the default), Video only, or Both. The choice is saved.

**Alignment**
1. Pick distance (m or ft) and Stimp.
2. Phone face down, camera end towards the hole. It beeps after about 1.5 s still. Turn it about half a turn on the spot. It beeps again.
3. `lib/slope.ts` solves the slope from the two readings and the turn the gyro measured: `s = (I - R(-psi))^-1 (r1 - r2)`. Any offset fixed in the phone frame (sensor bias, a case lip) cancels, so the turn need not be exactly 180°. Turns under 120° are refused. If the two readings disagree by more than the offset limit, or a reading is not steady, the phone asks for a repeat.
4. `lib/puttPlan.ts` rolls a ball over that slope to give the aim offset, the ball speed and a "plays like" distance. The model is mine: Stimp sets rolling resistance and the slope pull is scaled by 5/7. For 2% cross slope at 3 m, Stimp 10, it aims about 4.6° off the hole.
5. The screen then shows the start line (long arrow) and the hole line, tilted by the aim angle. Turn the phone until the hole line points at the hole.
6. The putter tap on the bottom edge is found from the phone's accelerometer. A tap that turns the phone more than the limit is rejected. The tap captures the head yaw as square (`lib/alignRef.ts`). Back inside the angle and still, the phone flashes green (within 0.5°) or amber (within 1°).
7. Put away is the default. Record is available at the same point.

**Video** (`layouts/VideoCapture.tsx`) opens the front camera, reports the frame rate it really gives and warns below the rate set for ball speed. It records and saves a clip. Ball speed, smash factor and roll analysis are not built.

**Not done or not tried**
- Everything here has run on simulated sensors only. The phone motion adapter (`lib/phoneMotion.ts`) has not been tried on a real phone. iOS reports gravity with the opposite sign to Android and the adapter flips it. Check that first.
- The head sensor link is not wired into this screen. The tap reference and the flash use a simulated putter angle.
- Yaw drift between the tap and the next stroke is estimated at 0.2 to 0.5° over 30 s and is unmeasured.
- The break model is a flat-plane estimate. Slope varies along a real putt.

## Multi-point slope (v14)

On the Align screen, "Calibration points" switches between 1 point (the default) and Multi point (advanced). The choice is saved.

Multi point reads the slope at the ball and at 2 m from the hole, with an optional third point near the middle or at the steepest spot. Positions can be edited, in m or ft. The screen suggests a third point when the two readings differ by more than the "Suggest a third point above" setting (0.7% by default). Any point can be measured again.

`puttPlan` takes a slope profile. Slope is interpolated linearly between points and held flat beyond the ends. The plan shows what one reading at the ball alone would have given, for comparison.

The start line, hole line and tap appear only after "I am back at the ball". In 1 point mode they appear straight after the reading, as before.

The point 2 position is the putt distance minus 2 m, never under 0.5 m. Short putts put the points close together, so the screen says multi point suits putts over about 3.5 m. Like the rest of the alignment feature, this has run on simulated sensors only.
