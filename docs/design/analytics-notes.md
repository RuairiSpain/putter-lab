# Putter analytics: metrics, visuals and dashboard design

Scope: what competing putting analysers show, what our head and grip IMUs can measure, and how to turn that into a dashboard that works on a putting green.

Status key: **Have** = already in `putterlab`. **Add** = derivable from current data with small code. **HW** = needs extra hardware (ball tracking, camera).

## 1. What competitors show

| Product | Sensing | Main metrics | UI patterns worth copying |
|---|---|---|---|
| SAM PuttLab | Ultrasound on the putter | 70+ parameters: aim, face angle, path, face rotation, impact conditions, tempo, launch, consistency | Every metric has a value, a score and a consistency %. Two metrics side by side. Face rotation curves. Speed and acceleration vs time curves. Tour reference data (99 players). Putter-fit report. |
| Blast Golf | Grip-end IMU, 8 g | Speed: backstroke time, forward time, total time, tempo, impact stroke speed, backstroke length, loft change. Direction: face angle at impact, backstroke rotation, forward rotation, lie change | Two home tiles (Speed, Direction). Dashboard layouts: circle, 4-up, 6-up. Swipe back through strokes. Audio feedback. Auto video with metric overlay. Goals. Coach mode. |
| Trackman | Radar | Club: speed, backswing time, stroke length, forward time, tempo, dynamic lie, attack angle, path, face angle, face to path. Ball: launch direction, speed, skid, roll speed, speed drop, roll %, break, effective Stimp | Mean and spread over up to 200 putts. Drill-based evaluations (direction, speed, whole putt). |
| Foresight GCQuad | Cameras | Club speed, efficiency, angle of attack, path, delivery loft and lie, face angle, impact location, closure rate. Ball speed, launch, skid, time to roll, roll spin | Impact location drawn on the face. Skid then roll split. |
| Quintic Ball Roll | High-speed camera | Ball launch and roll for the first 16 inches. Variability over repeated trials | Colour bands: blue best, green very good, amber average, red poor. |
| Zepp, iPING, Spider Interactive | Wearable or grip sensors | Tempo, speed, rotation, simple scores | Colour-coded scores, targets, progress graphs, 3D replay. |

Key lessons from the competitors:

1. **Consistency beats shape.** SAM scores every metric twice: accuracy and consistency. iPING makes the same point.
2. **Face dominates direction.** SAM reports about 83% face, 17% path. Trackman reports 87% and 13%. Use a configurable weight.
3. **Blast is simple on purpose.** Two groups (speed, direction) and a handful of numbers. That is the standard for on-green use.
4. **SAM is deep on purpose.** Curves, rotation relative to path and Tour comparison. That is the standard for an instructor.
5. **Nobody shows smoothness clearly.** SAM shows acceleration curves. Research uses jerk. This is a gap we can fill.

## 2. Our metric catalogue

### 2.1 Setup and address

| Metric | Meaning | Status |
|---|---|---|
| Address stillness (gyro RMS, deg/s) | How steady the player is before the stroke | Add |
| Address duration (s) | Time still before takeaway | Have |
| Face aim vs reference line (deg) | How square the putter is set to the target | Add (needs reference pose) |
| Face loft at address (deg) | Static loft plus hand position | Add (flat-sole calibration) |
| Lie at address (deg) | Toe up or down | Add |
| Shaft lean at address (deg) | Grip sensor pitch vs head pitch | Add (two sensors) |

### 2.2 Face orientation change (setup vs backswing vs impact vs finish)

Three rotations, each reported at address, top of backswing, impact and finish:

| Axis | Plain-English name | Why it matters |
|---|---|---|
| Rotation about vertical | Open / closed (face yaw) | Sets about 83% of start direction |
| Rotation about toe-heel line | Loft / tilt (face pitch) | Skid and roll quality |
| Rotation about face normal | Twist / lie (toe up or down) | Changes where the ball is struck and the effective aim |

| Metric | Status |
|---|---|
| Face yaw at top and at impact | Have |
| Total face rotation (top to impact) | Have |
| Loft change setup to impact, dynamic loft | Have |
| Lie change setup to impact | Add |
| Setup vs impact difference, all three axes | Add |
| Backswing rotation and forward rotation, separately | Add |
| Rotation rate at impact (deg/s, closure rate) | Add |
| Relative rotation (face rotation minus path rotation) | Add |
| Face angles at finish | Add (indicative) |

### 2.3 Path and position

| Metric | Status |
|---|---|
| Path angle at impact | Have |
| Face to path | Have |
| Path lateral range | Have |
| Head position at impact vs address (x, y) | Have (this is not the contact point on the face) |
| Path arc radius or curvature | Add |
| Rise angle (vertical path direction at impact) | Add |
| Shaft lean at impact | Add (two sensors) |

### 2.4 Timing and speed

| Metric | Status |
|---|---|
| Backswing time, forward time, tempo ratio | Have |
| Backswing and forward length | Have |
| Impact speed, peak speed, impact-to-peak ratio | Have |
| Transition time (pause at top) | Add |
| Time from peak speed to impact | Add |
| Backswing-to-forward length ratio | Add |

### 2.5 Smoothness (velocity and acceleration)

| Metric | Meaning | Status |
|---|---|---|
| Acceleration at impact | Accelerating or decelerating through the ball | Have |
| Peak acceleration and its timing | Where the push happens | Add |
| Normalised jerk cost, forward stroke | Research standard: skilled players have lower jerk | Add |
| Velocity peak count, forward stroke | More than one peak means a stutter | Add |
| Acceleration sign changes | Hesitation or a late hit | Add |
| Rotational acceleration range, impact ±100 ms | SAM uses this as a yips-style marker | Add |
| Profile deviation from player mean (RMS) | Research separates pros by this | Add |
| Smoothness score, 0 to 100 | One number for the UI | Add |

Caution: differentiating 200 Hz data twice amplifies noise. Filter first, report jerk relative to the player's own baseline and do not compare absolute values with lab papers.

### 2.6 Variability

| Metric | Status |
|---|---|
| Mean and SD of every metric per session | Add |
| Consistency score per metric (0 to 100, SAM style) | Add |
| 95% ellipse of face vs path pairs | Add |
| Impact speed coefficient of variation | Add |
| Stroke-to-stroke overlay with mean ± SD band | Add |
| Within-session drift (first 5 vs last 5 strokes) | Add |
| Cross-session trend | Add |

### 2.7 Derived outcome estimates

| Metric | Status |
|---|---|
| Start line, miss at hole (mm), make window | Have |
| Ball speed, roll distance, pace error | Have |
| Head speed needed for the target distance | Have |
| Would-it-drop flag (miss inside cup radius, 32.6 mm) | Add |
| Predicted short or long (cm) | Add |

### 2.8 Needs more hardware

| Metric | Needs |
|---|---|
| Launch direction, ball speed, skid, roll quality, effective Stimp | Ball tracking (camera or radar) |
| Contact point on the face | Camera or impact tape |
| Real make or miss | Manual tap, or camera |

### 2.9 Data quality

Stroke valid flag, gap count, timebase confidence, sync correlation. Show a small badge. Never show a metric from a rejected stroke.

## 3. Competitor metric parity

| Metric | SAM | Blast | Trackman | Foresight | Ours |
|---|---|---|---|---|---|
| Face angle at impact | Yes | Yes | Yes | Yes | Have |
| Path at impact | Yes | No | Yes | Yes | Have |
| Face to path | Yes | No | Yes | No | Have |
| Backswing and forward time, tempo | Yes | Yes | Yes | No | Have |
| Impact speed | Yes | Yes | Yes | Yes | Have |
| Stroke length | Yes | Yes | Yes | No | Have |
| Face rotation through stroke | Yes | Yes | No | No | Have |
| Loft change or dynamic loft | Yes | Yes | No | Yes | Have |
| Lie change or dynamic lie | Yes | Yes | Yes | Yes | Add |
| Closure rate | No | No | No | Yes | Add |
| Acceleration and speed curves | Yes | No | No | No | Add |
| Consistency score | Yes | Partial | Mean and SD | No | Add |
| Jerk smoothness | No | No | No | No | Add (our edge) |
| Impact location | Yes | No | Yes | Yes | HW |
| Ball launch, skid, roll | Yes | No | Yes | Yes | HW |

## 4. Translation layer: abstract number to physical meaning

On a green, raw degrees mean little. Every headline metric gets a plain-English line.

| Raw | Translation shown |
|---|---|
| Face 0.4° open | "Ball starts about 17 mm right at 3 m" |
| Face 0.6° closed at 3 m | "Right on the edge of the cup" (make window ±32.6 mm, about 0.62° at 3 m) |
| Tempo 2.4 | "Backswing 2.4 times longer than forward. Target 2.0." Shown as beats with a metronome pulse |
| Impact speed 1.4 m/s | "Rolls about 4.6 m on a 10 Stimp" (use the real model value) |
| Pace error +0.6 m | "Would finish 60 cm long" |
| Jerk score 62 | "Smooth, one small stutter at the top" |
| Setup-to-impact twist 1.8° toe up | "Toe lifts before impact" |

## 5. Visual components

Each component names the data it needs and what it makes obvious.

| # | Visual | Data | What it makes obvious |
|---|---|---|---|
| 1 | **Cup view.** Top-down cup at true scale. Start-line dots for the last 10 putts at the chosen distance | start line, miss mm, distance | Which putts would drop. The most intuitive screen |
| 2 | **Face gauge.** Half-dial with a needle for face angle at impact, green zone = make window, tick for session mean | face yaw | Open or closed, in one glance |
| 3 | **Setup vs impact card.** Three paired gauges (open/closed, loft, lie). Setup ghost, impact needle, delta number | 3-axis orientation at address and impact | The difference the golfer asks about |
| 4 | **Overhead stroke path.** Putter head icon drawn along the arc, target line, ball position. Path coloured by speed. Face direction ticks along the path | path, face yaw, speed | Arc, face-vs-path and where the stroke accelerates |
| 5 | **Face rotation ribbon.** Row of head icons at address, top, impact, finish, rotated to true angles. Under it a yaw vs time curve | yaw time series | When the face opens and closes |
| 6 | **3D replay.** Rotatable putter with scrub bar. Ghost of best stroke or coach template | full orientation and position | Instructor demonstration |
| 7 | **Tempo bars.** Two bars (back, forward) with 2:1 marker. Optional metronome beats | times, ratio | Whether rhythm is repeatable |
| 8 | **Velocity profile overlay.** All strokes aligned at impact, mean ± SD band, current stroke bold | speed vs time | Smooth bell shape vs stutter |
| 9 | **Acceleration and jerk strips.** Stacked plots with phase bands (backswing, transition, forward, impact) | accel, jerk vs time | Where the hit is pushed, braked or jerked |
| 10 | **Face-vs-path scatter.** Dots with 95% ellipse. Diagonal lines show start line (83/17 weights). Target = cup window | face, path per stroke | Whether misses come from face or path |
| 11 | **Consistency radar.** Axes: face, path, tempo, speed, smoothness, setup stillness. Current vs last session | consistency scores | Overall profile for beginners |
| 12 | **Score and consistency bars.** Per metric: value, score and consistency, SAM style | per-metric stats | Compact table for coaches |
| 13 | **Distance ladder.** Targets 2, 4, 6, 8 m. Bars for predicted roll vs target, coloured short or long | impact speed, Stimp | Speed control by distance |
| 14 | **Stroke strip.** One tile per stroke, traffic-light coloured, tap to open | validity, flags | Session at a glance and outlier selection |
| 15 | **Trend lines.** Metric means and SD bands over sessions. Goal line | cross-session stats | Whether practice is working |
| 16 | **Compare view.** Two strokes, two sessions, two putters, or player vs coach template, overlaid | any series | Before and after a change |
| 17 | **Drift chart.** First 5 vs last 5 strokes of a session | session stats | Fatigue or loss of focus |
| 18 | **Setup stillness trace.** Gyro noise before takeaway | address gyro | Calm vs fidgety set-up |
| 19 | **Smoothness trace.** Jerk over time as a heart-monitor line with a score | jerk | The new, memorable metric |
| 20 | **Rate-of-rotation ring.** Closure rate at impact | gyro yaw rate | Whether the face is still turning at impact |

### Entertainment and motivation

| Idea | Mechanic |
|---|---|
| Ten-ball challenge | Ten strokes. Score = strokes inside the make window |
| Streaks and badges | Consecutive strokes within ±0.5°, tempo within 0.1 of target |
| Tour template match | Percentage match of velocity profile to a template |
| Sounds | Chime for in-window face, low tone for outside. Optional beep for tempo |
| Personal bests | Best session per metric with date |
| Head-to-head | Two players, same drill, shared leaderboard |
| Daily drill | One drill, three numbers, five minutes |

## 6. Dashboard layouts

### 6.1 Principles for the green

1. Outdoor glare: high contrast, large type, dark-on-light and light-on-dark modes.
2. One hero visual and at most three numbers per screen.
3. Colour is relative to the make window and the player's own baseline, never an absolute judgement.
4. Colour is never the only signal. Add icon and sign (left, right, long, short).
5. One-handed use. Big tap targets. Swipe for previous stroke.
6. Audio first. The player is looking at the ball, not the phone.
7. Progressive disclosure: hero, then detail, then raw curves.
8. Always mirror for left-handed players.
9. Show a small uncertainty badge on face and path values. Simulated error is about 0.1° on face and 0.4° on path. Real error will be higher.

### 6.2 Golfer view (phone)

Four tabs: **Live**, **Stroke**, **Session**, **Trends**.

```
LIVE (on the green)
+----------------------------------+
| 3.0 m   Stimp 10        stroke 7 |
|                                  |
|        [ CUP VIEW ]              |
|     last 10 dots, latest big     |
|                                  |
|  FACE 0.3° open   TEMPO 2.1      |
|  "starts 13 mm right"  [beat]    |
|  SPEED 1.5 m/s  "0.1 m long"     |
+----------------------------------+
| Live | Stroke | Session | Trends |
+----------------------------------+

STROKE (after each putt, swipe for previous)
 - Overhead path + face ticks      (visual 4)
 - Setup vs impact card            (visual 3)
 - Velocity and acceleration strip (visuals 8, 9)
 - Translation lines (section 4)

SESSION
 - Stroke strip                    (14)
 - Face-vs-path scatter            (10)
 - Consistency radar               (11)
 - Distance ladder                 (13)

TRENDS
 - Trend lines, personal bests, streaks (15)
```

### 6.3 Instructor view (tablet or laptop)

```
+-----------------------------------------------------------+
| Player roster | Session picker | Compare toggle | Export  |
+------------------+------------------+---------------------+
| Overhead path    | Face rotation    | Face-vs-path        |
| (visual 4)       | ribbon (5)       | scatter (10)        |
+------------------+------------------+---------------------+
| Velocity overlay (8)  | Acceleration + jerk (9)           |
+-----------------------+-----------------------------------+
| Score and consistency table (12) | 3D replay (6)          |
+-----------------------------------------------------------+
| Notes, drill assigned, video sync, tour template picker   |
+-----------------------------------------------------------+
```

Instructor extras: player roster, assign drills, annotate strokes, side-by-side compare, putter A vs B, PDF report, video sync by impact time, coach template library.

### 6.4 Golfer vs instructor

| Need | Golfer | Instructor |
|---|---|---|
| Screen | Phone, glare, one hand | Tablet or laptop |
| Depth | 3 numbers | Full curves and tables |
| Colour logic | Make window, own baseline | Tour reference, spread |
| Output | Sound, badge, streak | Report, drill plan |

## 7. Suggested build order

1. Cup view, face gauge, tempo bars, stroke strip (all data exists).
2. Setup vs impact card, lie and closure rate (small code addition).
3. Velocity, acceleration and jerk strips with smoothness score.
4. Consistency scoring, scatter and radar.
5. Distance ladder and trends.
6. Instructor compare view, 3D replay, report export.
7. Ball tracking (hardware) for launch, skid and roll.

## 8. Limits

- Smoothness values depend on filtering. Compare strokes of the same player only.
- Face and path accuracy are simulator figures. Validate on hardware first.
- Post-impact data is indicative only.
- Impact point on the face is not measurable with IMUs.
- The 83/17 and 87/13 splits come from different data sets. Keep the weight configurable.

## Sources

- SAM PuttLab: https://www.scienceandmotion.com/download/docs/reports/MulticompetenceProfile.pdf , https://thegolfwire.com/science-and-motion-putter-fitting/ , https://golf.com/instruction/putting/tiger-woods-putting-stroke-sam-puttlab-data/ , https://www.scienceandmotion.com/?p=84031
- Blast Golf: https://blastmotion.com/support/golf/metric-definitions-2/ , https://blastmotion.com/support/golf/dashboard-setup/ , https://www.manula.com/manuals/blast-motion/blast-golf-4-10/4.10/en/topic/putting
- Trackman: https://www.golflink.com/equipment/how-trackman-golf-systems-are-changing-game , https://www.trackman.com/blog/golf/performance-putting-the-evaluator
- Foresight: https://golfbusinessnews.com/?p=103651 , https://www.foresightsports.com/blogs/golf-tips/the-art-of-precision-how-data-shapes-putting-performance
- Quintic: https://www.quintic.com/downloads/Quintic%20Ball%20Roll%20-%20Numbers%20Explained.pdf
- Smoothness research: https://link.springer.com/doi/10.1186/1475-925X-13-20 , https://koreascience.kr/article/JAKO200634939595362.page?lang=en , https://nagoya.repo.nii.ac.jp/record/24562/files/JSS16HasegawaLast.pdf
- iPING consistency: https://golfwrx.com/277759/how-does-the-iping-putter-app-work/
