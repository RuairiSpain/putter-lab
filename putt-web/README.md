# Putt Lab Monitor (web MVP)

Analyses a top-down putting clip in the browser. Nothing is uploaded.

## Deploy
1. Merge to `main`.
2. Repo Settings > Pages > Source: **GitHub Actions**.
3. Run the workflow "Deploy putt-web to Pages" if it has not run.

The Pages site is public. A private repo needs a paid GitHub plan for Pages.

## Use
See the Setup tab. Film in Slo-mo, trim to one putt, then Load clips.

## Test
    node --test tests/*.test.mjs
    python tests/e2e.py    # needs Chrome, ffmpeg, playwright, opencv

## Not verified
- Never run on an iPhone or with a real clip. Tested in desktop Chrome with a synthetic H.264 clip.
- iPhone HEVC, rotation and Slo-mo export timing need checking. The status line shows frames and fps.
- Marker height is not corrected for. Phone tilt is not corrected for. Target line is the screen horizontal.
