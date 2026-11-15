# Web prototype screenshots

Screenshots of the web prototype (`web/`). The iOS app was ported from the later version.

## `web-v26/`: the final web UI (phone, dark)

Four bottom tabs: Practice, Align, History, Settings. Numbered files follow the user flow.

| Files | Shows |
|---|---|
| `01_practice_home` | Practice start screen: free practice or ladder drill, ball in position or no ball, Start button. |
| `02_practice_ladder` | Ladder drill: "Roll 1.0 m" target and a list of rungs. |
| `03_practice_running` | Running with simulated swings: "Hold still" prompt, metronome and arc rows, Stop and Lock. |
| `04_result_scorecard`, `05_result_scorecard_full` | Result tiles after a swing: roll, tempo, face, path, attack, head height, follow-through, face rotation. The full file is the whole scrolling page. |
| `06_view_above` to `10_view_face_uneven` | Result views: Above (path), Impact (face to path), Side (attack and height), Face (angle ticks through the stroke, steady and uneven). |
| `11_align_setup`, `11b_align_aim`, `11c_align_position` | Align and record: set up, aim and position steps. Alignment only, video only or both. Distance, stimp, slope points. |
| `12_history` | Past sessions list with a clear button and a link to the log. |
| `13_settings` | Settings with a tab strip of groups. |
| `14_log` | Event log with filter, copy, download and clear. |
| `15_settings_0_putt` to `15_settings_10_fixed` | One screen per setting group: putt, putter, alignment, practice, targets, detection, scoring, hands, views, Bluetooth, fixed values. |
| `16_settings_hand` | Left-handed setting under Putter. |
| `17_left_*`, `17_right_*` | The Above, Impact and Side views for left-handed and right-handed players. |
| `sheet_1` to `sheet_5` | Contact sheets: all screens, result views, settings tabs, handedness, and open or closed face wording. |

## `web-early/`: earlier builds (v1 to v10), light and dark

| Files | Shows |
|---|---|
| `phone_live`, `phone_live_dark`, `local_live` | Live tab: cup view with putt dots, stroke chips, face-at-impact gauge, tempo and pace. |
| `phone_stroke`, `v7-stroke` | Stroke tab: set-up at impact sliders, face angle through the stroke, speed, acceleration and jerk, stroke path from address. |
| `phone_session`, `phone_session_dark`, `v7-session`, `v9-session` | Session tab: consistency radar, score table, face against path scatter. |
| `phone_trends` | Trends tab: score by session lines for face, path, tempo, pace, loft and smoothness. |
| `laptop_dashboard`, `laptop_fixture`, `v7-dash` | Laptop layout: all panels in one grid. |
| `instructor_laptop`, `instructor_phone` | Instructor view: player list with scores, two-session comparison, radar. |
| `gallery`, `v7-gallery` | Gallery of every panel in one long page. |
| `spike_clean`, `spike_stalls`, `v10-spike` | BLE timing check: pass, warning and fail runs with sample rate, gaps, jitter and lost samples. |
| `v10-vertical` | Stroke path from the side, showing head lift. |
| `v8-grip`, `v8-grip-gallery` | Hands and grip card: hands travel against head travel, wrist, shoulder rock or arms push. |
| `v9-replay` | Replay card with play, scrubber and speed. |

Screenshots were taken from simulated data.
