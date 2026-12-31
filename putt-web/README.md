# Putt Lab Monitor (web MVP)

Analyses a top-down putting clip in the browser. Nothing is uploaded.

## Deploy
`.github/workflows/static.yml` publishes the repo on each push to `main`.
The app is at `/putter-lab/putt-web/`.

## Use
**Live** recognises the ball and face on the camera feed and measures each putt as you make it. No replay is saved.

Pick **Dots** or **Face (no dots)** before loading a clip.

See the Setup tab. Film in Slo-mo, then Load clips. A clip can hold several putts: same ball spot each time.

## Test
    node --test tests/*.test.mjs
    python tests/e2e.py    # needs Chrome, ffmpeg, playwright, opencv

## Not verified
- Never run on an iPhone or with a real clip. Tested in desktop Chrome with synthetic H.264 clips.
- Face mode needs a head that contrasts with the mat and a ball that is brighter than the head.
- iPhone HEVC, rotation and Slo-mo export timing need checking. The status line shows frames and fps.
- Marker height is not corrected for. Phone tilt is not corrected for. Target line is the screen horizontal.
