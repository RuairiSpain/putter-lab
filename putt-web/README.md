# Putt Lab Monitor (web MVP)

Analyses a top-down putting clip in the browser. Nothing is uploaded.

## Deploy
`.github/workflows/static.yml` publishes the repo on each push to `main`.
The app is at `/putter-lab/putt-web/`.

## Use
**Live**: tap the ball once, bring the putter face up behind it, and stroke when the circle turns green. No replay is saved. Phone must stay still.

Pick **Dots** or **Face (no dots)** before loading a clip.

See the Setup tab. Film in Slo-mo, then Load clips. A clip can hold several putts: same ball spot each time.

## Test
    node --test tests/*.test.mjs
    node tests/compare.mjs               # same simulated putts through the Current and OpenCV engines
    python tests/live.py [opencv] [portrait] [cross] [left]   # fake camera in Chrome
    python tests/e2e.py    # needs Chrome, ffmpeg, playwright, opencv

## Not verified
- Never run on an iPhone or with a real clip. Tested in desktop Chrome with synthetic H.264 clips.
- Face mode needs a head that contrasts with the mat and a ball that is brighter than the head.
- iPhone HEVC, rotation and Slo-mo export timing need checking. The status line shows frames and fps.
- Marker height is not corrected for. Phone tilt is not corrected for. Target line is the screen horizontal.

## Live engines

The Practice tab has a Live engine switch, Current or OpenCV, for A/B testing. `engine.js` defines the shared functions; `cvengine.js` is the OpenCV.js version. `vendor/opencv.js` is @opencvjs/web 4.13.0-release.1 (Apache-2.0) and is only downloaded when OpenCV is chosen.
