# putterlab

Capture and analysis of putting strokes from one or two WitMotion BLE IMUs. See REVIEW.md for the physics, practice mapping and Bluetooth design.

## Setup
    pip install bleak numpy scipy matplotlib plotly

## Mounting
Sensor X axis = putter face normal. Measure the sensor-to-face distance (metres) and pass it as `--lever`.
Square the face to your reference line at address. That pose defines the target line.

## Use
    python -m putterlab scan
    python -m putterlab capture --head ADDR [--grip ADDR] --until-still --out stroke01.csv
    python -m putterlab capture --head ADDR --configure --bandwidth 98 --seconds 2   # one-off, unverified commands
    python -m putterlab view stroke01.csv --distance 3 --stimp 10 --lever 0.08 --loft 3.5

Hold still at address for at least 1 s. Finish still for at least 0.3 s.

## Without hardware
    python -m putterlab demo --seed 3
    python -m putterlab eval --n 40
    python tests/test_all.py

## Unverified until you test on hardware
- Packet layout, GATT UUIDs and configuration commands in `protocol.py`.
- Impact detection on a real putter.
- Single lost samples cannot be detected from timestamps.

## Web UI (v0.3)
`web/` holds the React app and `putterlab/serve/` the FastAPI service. See `web/README.md`.
    python -m putterlab.serve
    cd web && npm install && npm run dev

## Head sensor yaw (v15)

The Align screen can now use the head sensor for the tap reference and the in-position flash.

- `lib/headYaw.ts` integrates the gyro into a face angle. The bias is learned while the putter is still. Tilt is pulled to gravity while still. Yaw has no absolute reference, so only the difference from the tap angle is used.
- The sensor X axis is taken as the face normal. Check this against how the sensor is mounted.
- `state/headStore.ts` holds the live angle. "Connect head sensor" uses Capacitor or Web Bluetooth. "Use a simulated head stream" drives the same code without hardware.
- Rest the putter still for about 0.3 s after connecting so the sensor can settle.
- Not tested on a real sensor. Packet timing is assumed to be 200 Hz, so dropped packets will under-count turn.

## Practice swings (v16)

Route `#/practice`. Press Start once. The putter is found at rest, the swing is found and scored, and the next address is found, with no further taps.

- **Ball in position:** the swing goes beside the ball. Only speed at impact, tempo (back time to forward time) and face twist are judged. Height and path are ignored. Each out-of-range one plays its own sound at the moment of impact: speed is two low buzzes, tempo three quick beeps, face a rising sweep.
- **No ball:** everything is judged after the follow-through: those three plus backswing length and speed, follow-through length and head height. A falling sweep covers length, follow-through and height. A red box names each metric, the value and the range.
- **Metronome:** wood block, click or soft tone, 300 to 2000 ms, set by slider, steps or "Use my last backswing time". The interval is the backswing time. Ticks are scheduled on the audio clock.
- **Targets:** face limit comes from the start-line window (3.3 cm by default) divided by the putt distance, 0.94° at 2 m. Speed and length targets are the median of your recent good swings, set from the first three swings of a session. Tempo target is a ratio (default 2 to 1) and the backswing time is checked against the metronome. All are on the Settings Practice tab and are design choices, not standards.
- **How it measures:** `lib/swing.ts` takes the face normal at address as the line, then integrates acceleration along it with speed reset at every address. Tilt correction is frozen during a swing.
- **Fixed in this version:** the tilt correction in `lib/headYaw.ts` had the wrong sign and would have drifted over a long still period. It is corrected and tested.
- **Limits:** only simulated data so far. On a real putter, speed and length are good to a centimetre or two at best and head height is rougher. The start of a swing is taken when acceleration passes 0.3 m/s², so the backswing time reads slightly short on a slow start. The metronome sets durations, not phase: it does not check that the top of the backswing lands on a tick.

## Practice history (v17)

Each practice session is saved after every swing in `putterlab.practice.sessions.v1`, so closing the screen loses nothing. A session is one run until "Clear session". The Practice screen lists the last eight with swing count, share in range, mode, distance, mean speed, tempo and face twist, and the metric that went out most often. A line shows the in-range share across up to 20 sessions. The newest 60 are kept. Storage is per browser. Nothing is sent anywhere.

## Roll distance (v18)

Practice swings now estimate how far a ball would roll on a flat green. Ball speed is the head speed at impact times the ball-to-head ratio (1.65). The green slows it by the Stimp deceleration, so distance is v² divided by twice that deceleration. At 10 Stimp, 0.96 m/s of head speed rolls about 2 m.

- The estimate is compared with the putt distance. A miss of 0.5 m or more plays a dull low thud for long or a thin high ping for short. Both are distinct from the other alerts. The tolerance is a setting.
- It replaces the speed-against-your-own-swings check by default, so a swing gets one pace sound, not two. Turn "Judge speed by roll distance" off in Settings, Practice, to go back.
- It works with and without a ball. The result shows as a Roll on flat tile with the putt distance.
- Limits: flat green only, so slope is not included. The ball-to-head ratio is a typical value, not measured for your putter and strike. Skid before true roll is ignored, so slow rolls read slightly long. Head speed comes from integrated acceleration, so the roll figure inherits that error. A 5% speed error is about a 10% distance error. Not checked against real putts.

## Ladder drill and roll calibration (v19)

**Ladder drill.** On the Practice screen choose Ladder drill. The target is a rung distance (default 1 m, then 2, 3 and so on up to 6 rungs). Each swing is judged on estimated roll only. Within 15% of the rung (never under 0.25 m) clears it, with two rising notes, and the app says the next target aloud. A miss plays the long thud or the short ping and repeats the rung. Three misses in a row drop one rung. Clearing the top rung finishes the ladder with three notes and a swing count. Start, step, rungs, tolerance and drop rule are on the Settings Practice tab.

**Roll calibration.** Open "Calibrate roll distance" after pressing Start. Hit at least three real putts of different lengths on a flat green at the Stimp in Settings, five is better. Each swing is recorded with its head speed. Enter how far each ball rolled. The fit solves the ball-to-head ratio by least squares on the square of the ratio, shows the typical and worst error, and Apply saves it to the Ball speed to head speed setting. Alerts and scoring are paused while calibrating.

Limits: the fit has one free number, so it corrects the average, not a speed-dependent error. Distances measured by eye or tape have their own error, and the fitted figure will carry it. Slope in the putts you hit would be absorbed into the ratio, so use a flat spot. Sim only so far.

## Mobile redesign, hardening and logs (v20)

- **Practice screen**: one large status area, one Start button, a lock overlay (hold 1 s to unlock) for use on a green.
- **Log**: `lib/log.ts` keeps 600 entries, counts repeats, saves the warnings and errors to `putterlab.log.v1`, and exports as text. Open it at `#/log`. Raw sensor samples are never logged. Global error handlers and an `ErrorBoundary` write to it.
- **Sensor**: `headStore` measures the real packet rate and uses it as dt. Below 150 Hz it sets `lowRate`. A lost Bluetooth link resets the tracker and the tap reference, and stops practice. A failed start releases the connection. A failing listener cannot stop the others.
- **Practice store**: Start and Stop use a token, so Stop wins while the picker is open. The mode (ball, ladder, calibrate) is fixed when a swing starts, so a switch mid-swing cannot count it twice. Sound failures are logged and never lose the swing. The wake lock is released if Stop comes first. Leaving the screen stops the session.
- **Tracker**: tilt correction is held while waiting for a swing, and the drift follow only runs when truly quiet. This fixed under-reading on slow strokes (8 cm in 1.0 s read 40% low on speed, now +1%). One NaN sample is dropped, not absorbed.
- **Known limits from the physics review**: tempo reads low (1.5 to 1.7) on smooth, non-sinusoidal strokes; packet loss above 2% still biases speed; a tilted mount adds direction error; the lever arm is ignored; the release speed default (1.95) is above the Stimpmeter figure (1.83), which calibration absorbs. Review tests are in `src/review/`.

## Putting arc (v24)

- **Definition**: the arc angle is the face turn between address and the top of the backswing, in degrees. 0° is straight back and straight through. Templates run 12° to 24° in 3° steps, so the picker offers 0° to 24° in 3° steps. The template maker does not publish how its angle is defined, so check a template stroke reads close to its number. If it does not, a scale factor is the next step.
- **Measuring**: `SwingTracker` records `topTwistDeg` at the top of the backswing. `lib/arc.ts` has `fitArc` (median and robust spread of at least 5 swings), `judgeArc`, `nearestTemplate` and storage checks.
- **My arc** (Practice screen): pick a template or press Measure my arc, take 5 no-ball swings, then Save. Alerts are off while measuring. The shape is kept in `putterlab.practice.v1`.
- **Each swing**: the Arc tile shows the swing's arc against yours. A swing off by more than `arcTolDeg` (default 3°) plays the path sound and shows "Arc flatter than yours" or "Arc rounder than yours". With no arc saved there is no arc alert. History keeps the session's mean arc.
- **Path-following**: the stroke is integrated along the direction the face points, which follows the arc. On a 24° arc, back length and speed stay within 3% of the straight-stroke values in simulation. The simulator now moves the head on a real arc with the face square to the path.
- **Limits**: only the face turn is measured. Sideways distance is not, because it depends on double integration and drifts. Face turn assumes the face stays square to the path through the arc. A golfer who twists the face without arcing would be read as having an arc. Tested on simulated strokes only.

## Stroke from above (v25)

- **View**: `layouts/StrokeView.tsx`, shown under the last swing on the Practice screen once the swing has ended. It draws the head path seen from above, the back swing in blue and the forward swing in green, with a face line every 0.1 s, time labels, and the target line. A second plot shows the face angle against time.
- **Data**: `SwingTracker` keeps a 50 Hz trace (`TracePoint`: time, distance along the path, face angle, phase). `lib/strokePath.ts` rebuilds the path by placing each step along the face direction (`buildPath`).
- **Uneven face turn**: `analyseFace` fits a smooth cubic to the face angle in each of the back and forward swings. Points further than `faceWobbleDeg` (default 1°) from it are flagged in red. With no ball this also raises a face-sound fault "Face turned unevenly in the backswing / forward swing".
- **Limits**: the sideways distance comes from the face direction, so it is exact only if the face stays square to the path. Sideways is stretched ×2.5 on screen, and the face lines keep true angles. A real stroke may differ from a cubic more than the simulator does, so the 1° limit needs checking on real swings. Simulated data only.

## v26 Scorecard and swing views

- The result is now a grid of tiles (`web/src/lib/lab.ts` is the data, `LabGrid.tsx` draws it). Each tile has a small picture, one value and a light.
- Tiles: roll, tempo, face to target, path, face to path, arc, attack angle, head height, follow-through height, face rotation rate, total rotation, face turn (smooth or uneven).
- Four views of a finished swing (`StrokeTabs.tsx`): Above, Impact, Side, Face.
  - Impact: path, face and ball from above, angles drawn x4.
  - Side: head height along the stroke, impact height, follow-through peak, attack arrow.
  - Face: one tick per sample, green, amber or red by the gap from a smooth turn, with the face at start, impact and end.
- Not measurable with one head sensor: impact spot, energy loss, ball launch and spin, handling, trembling, body motion.
- Not built yet: loft and lie, per-metric consistency percentages across a session, live face ruler.
- Limits: path and attack are estimates. Height is good to about 1 cm. All checks use simulated swings only.

## v26 Handedness

- Settings, Putter tab, first row: "Left-handed". Off by default, so the default is right-handed.
- The target and hole are on the left in the views from above for both hands. The backswing moves right and the forward swing and follow-through move left for everyone.
- Hand changes only which side of the target line the arc bows to. Right-handed: below the line. Left-handed: above it (the same picture flipped vertically).
- Applies to the Above and Impact views. The Side view always has the back swing on the right.
- Face lines keep their true angle in both layouts.
- The pure rule is `web/src/lib/handedness.ts` (`topLayout`). A SwiftUI version needs only that function.

## v26 Review fixes

- Summary rows and the "Open the log" link are now at least 44 px tall.
- The Impact view clamps drawn angles to 25° so a wild reading stays inside the picture.
- The Impact caption says "on line" when the face is square, not "0.0 cm left".
- The Side view puts its numbers in one line under the picture, and the attack arrow is amber with an arrowhead.
- The Above, Impact, Side and Face tabs work with the arrow keys, Home and End.
- Amber is darker in the light theme.
- New `src/review/fuzz.test.tsx` runs 120 random simulated swings through the tracker, the scorecard and all four views in both hands. It checks for exceptions and NaN.
- Known and open: all checks use simulated swings. Tempo reads low on very smooth strokes. 14 oxlint hints remain in older files (React compiler advice, not defects). The preview logs one 502 for `/api/health` because the optional Python service is not running.

## v26 Open and closed

- Face angles are worded open and closed in the scorecard and the four views. Path stays left and right of the target.
- A face turned left of the target (or of the path) is closed for a right-hander and open for a left-hander. The Left-handed setting decides.
- Face rotation reads "closing" or "opening". The Face view's up direction and the graph on the Above view follow the same rule.
- The words are pure functions in `web/src/lib/impactStats.ts` (`faceWords`, `rotationWords`).
- Align and the older Gallery cards still say left and right, because they describe aim, not the face.
