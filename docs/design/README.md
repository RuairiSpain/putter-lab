# Design

Live copies are on claude.ai. The folders here hold the generator source and the exported `canvas.json`.

| Item | Live link | Source |
|---|---|---|
| v1 canvas | https://claude.ai/artifact/412sZX9HuJ1L42xkiu183C | `v1-canvas/` |
| v2 canvas | https://claude.ai/artifact/QjQV7wsGip9NfFcKJnkX1m | `v2-canvas/` |
| Screen map whiteboard | https://claude.ai/artifact/HSPrMHPZEC7PA92ZrehZLY | none (claude.ai only) |

## v1 canvas

Three colour schemes: Fairway (dark, green), Studio (dark, violet and blue) and Daylight (light, pastel tiles).
Bento tile kits, iPhone layouts A, B and C, iPad layouts A, B and C, and a tile-edit screen.
Built by `v1-canvas/build_*.py` with shared helpers in `lib.py`, `tiles.py` and `ipad.py`.

## v2 canvas

A copy of v1 plus boards for the analytics language: Kit2, Phone2Practice, Phone2Report, Phone2Replay, Pad2Analysis and Pad2Picker.
Features taken from CAPTO, SAM PuttLab and Sportsbox-style screens: score and consistency bars, range strips with a target zone,
status dots and borders, a face rotation triptych, overlaid stroke curves, a total score table, analysis-then-recommendation
blocks, a replay scrubber and a tile picker.
Built by `v2-canvas/build_v2.py` with `v2lib.py`.

## Analytics notes

`analytics-notes.md` records which features were taken from the reference apps and why.

## Status in the iOS app

Built: the three schemes, the bento grid, and the new tiles (in range, last 12, tempo band, face triptych, face curve).
Not built: Replay, Report and the iPad Analysis screen.
