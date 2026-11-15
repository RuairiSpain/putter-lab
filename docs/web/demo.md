# Putter Lab web app: dark mode tour

Screenshots of the web prototype, taken from the running app in dark mode on a 390 x 844 phone screen at 2x, using simulated swings. Click any image to open it full size.

**Try it as if you were using the app**

- [Click-through demo](demo/index.html) (HTML, uses image hotspots and JavaScript). GitHub does not run it in the repo view. Open it from GitHub Pages (serve `docs/` from `main`), or download the repo and open `docs/web/demo/index.html` in a browser.
- [Markdown click-through](sim/01_practice_home.md). Works inside GitHub. The tab bar under each screen is clickable and each page lists the buttons that lead on.

## Contents

- Practice: [01](#01-practice-home), [02](#02-practice-ladder), [03](#03-practice-running), [04](#04-swing-result-top), [05](#05-swing-result-tiles), [06](#06-view-above), [07](#07-view-impact), [08](#08-view-side), [09](#09-view-face), [10](#10-swing-out-of-range), [11](#11-swing-out-of-range-tiles), [12](#12-practice-session-panel)
- Align: [13](#13-align-setup), [14](#14-align-slope-measured), [15](#15-align-tap-done)
- History and Log: [16](#16-history), [17](#17-log)
- Settings: [18](#18-settings), [19](#19-settings-putter), [20](#20-settings-alignment), [21](#21-settings-practice), [22](#22-settings-targets), [23](#23-settings-detection), [24](#24-settings-scoring), [25](#25-settings-hands), [26](#26-settings-views), [27](#27-settings-bluetooth), [28](#28-settings-fixed)

## Practice

<a id="01-practice-home"></a>
### 01. Practice: start

<table><tr><td width="280" valign="top">
<a href="01_practice_home.png"><img src="01_practice_home.png" width="260" alt="Practice: start"></a>
</td><td valign="top">

The Practice tab before a session. The pill at the top reads "Sensor not connected". Three lines say what to do: put the phone down where you can hear it, press Start and rest the putter still, then swing. Two toggles pick the drill (Free practice or Ladder drill) and whether a ball is in position. The card says "Ready to start". Metronome sits below, with the green Start button.

**Leads to:** [Practice: ladder drill](sim/02_practice_ladder.md), [Practice: running](sim/03_practice_running.md)

</td></tr></table>

<a id="02-practice-ladder"></a>
### 02. Practice: ladder drill

<table><tr><td width="280" valign="top">
<a href="02_practice_ladder.png"><img src="02_practice_ladder.png" width="260" alt="Practice: ladder drill"></a>
</td><td valign="top">

Ladder drill selected. The card shows the target for the first rung, "Roll 1.0 m", with "Rung 1 of 6, within 0.25 m" and the list of rung distances below it.

**Leads to:** [Practice: running](sim/03_practice_running.md), [Practice: start](sim/01_practice_home.md)

</td></tr></table>

<a id="03-practice-running"></a>
### 03. Practice: running

<table><tr><td width="280" valign="top">
<a href="03_practice_running.png"><img src="03_practice_running.png" width="260" alt="Practice: running"></a>
</td><td valign="top">

After Start. The pill changes to "Simulated swings" because the browser has no Bluetooth. The card says "Hold still" while the app finds the putter at rest. Stop and Lock buttons replace Start.

**Leads to:** [Practice: start](sim/01_practice_home.md), [Result: in range](sim/04_swing_result_top.md)

</td></tr></table>

<a id="04-swing-result-top"></a>
### 04. Result: in range

<table><tr><td width="280" valign="top">
<a href="04_swing_result_top.png"><img src="04_swing_result_top.png" width="260" alt="Result: in range"></a>
</td><td valign="top">

A good simulated swing. The card shows a tick and "In range", with "Swing 1, ready for the next". The first row of Swing 1 tiles starts below it.

**Leads to:** [Practice: start](sim/01_practice_home.md), [Result: swing tiles](sim/05_swing_result_tiles.md)

</td></tr></table>

<a id="05-swing-result-tiles"></a>
### 05. Result: swing tiles

<table><tr><td width="280" valign="top">
<a href="05_swing_result_tiles.png"><img src="05_swing_result_tiles.png" width="260" alt="Result: swing tiles"></a>
</td><td valign="top">

The tile grid for Swing 1: roll on flat 1.9 m, tempo 2.0 : 1 with 0.71 s back, face to target square, path square, face to path square, arc 0.0 degrees, attack angle 0.7 degrees down, head height 0.2 cm up. Green dots mean in range.

**Leads to:** [Practice: start](sim/01_practice_home.md), [View: Above](sim/06_view_above.md)

</td></tr></table>

<a id="06-view-above"></a>
### 06. View: Above

<table><tr><td width="280" valign="top">
<a href="06_view_above.png"><img src="06_view_above.png" width="260" alt="View: Above"></a>
</td><td valign="top">

The stroke seen from above. Back 0.71 s and Forward 0.35 s are marked. The curve is the head path with face ticks along it. The caption says the face was square at impact and turned smoothly. Sideways distance is stretched 2.5 times.

**Leads to:** [Practice: start](sim/01_practice_home.md), [View: Above](sim/06_view_above.md), [View: Face](sim/09_view_face.md), [View: Impact](sim/07_view_impact.md), [View: Side](sim/08_view_side.md)

</td></tr></table>

<a id="07-view-impact"></a>
### 07. View: Impact

<table><tr><td width="280" valign="top">
<a href="07_view_impact.png"><img src="07_view_impact.png" width="260" alt="View: Impact"></a>
</td><td valign="top">

Face and path at the moment of impact. The ball is the white dot and the putter face is the vertical bar. The caption says the face is square and sends the ball on line from 2.0 m. Angles are drawn 4 times larger.

**Leads to:** [Practice: start](sim/01_practice_home.md), [View: Above](sim/06_view_above.md), [View: Face](sim/09_view_face.md), [View: Impact](sim/07_view_impact.md), [View: Side](sim/08_view_side.md)

</td></tr></table>

<a id="08-view-side"></a>
### 08. View: Side

<table><tr><td width="280" valign="top">
<a href="08_view_side.png"><img src="08_view_side.png" width="260" alt="View: Side"></a>
</td><td valign="top">

The stroke from the side. Attack angle is 0.7 degrees down at impact. Head height is 0.2 cm up at impact and at the follow-through peak. Height is stretched 17 times.

**Leads to:** [Practice: start](sim/01_practice_home.md), [View: Above](sim/06_view_above.md), [View: Face](sim/09_view_face.md), [View: Impact](sim/07_view_impact.md), [View: Side](sim/08_view_side.md)

</td></tr></table>

<a id="09-view-face"></a>
### 09. View: Face

<table><tr><td width="280" valign="top">
<a href="09_view_face.png"><img src="09_view_face.png" width="260" alt="View: Face"></a>
</td><td valign="top">

Face angle as a row of ticks through the backswing and the forward swing. The caption reads start square, impact square, end square. Up is closed. Green is a smooth turn, amber is half the limit off and red is past it.

**Leads to:** [Practice: start](sim/01_practice_home.md), [Result: out of range](sim/10_swing_out_of_range.md), [View: Above](sim/06_view_above.md), [View: Face](sim/09_view_face.md), [View: Impact](sim/07_view_impact.md), [View: Side](sim/08_view_side.md)

</td></tr></table>

<a id="10-swing-out-of-range"></a>
### 10. Result: out of range

<table><tr><td width="280" valign="top">
<a href="10_swing_out_of_range.png"><img src="10_swing_out_of_range.png" width="260" alt="Result: out of range"></a>
</td><td valign="top">

A simulated "Stroke too big" swing. The card turns red with a warning triangle and "Ball would finish long". Swing 2 starts below.

**Leads to:** [Practice: start](sim/01_practice_home.md), [Result: tiles with a fault](sim/11_swing_out_of_range_tiles.md)

</td></tr></table>

<a id="11-swing-out-of-range-tiles"></a>
### 11. Result: tiles with a fault

<table><tr><td width="280" valign="top">
<a href="11_swing_out_of_range_tiles.png"><img src="11_swing_out_of_range_tiles.png" width="260" alt="Result: tiles with a fault"></a>
</td><td valign="top">

Swing 2 tiles. Roll on flat is 4.0 m against a 2.0 m aim and its dot is red. Tempo and the other tiles stay green.

**Leads to:** [Practice: session and simulator](sim/12_practice_session_panel.md), [Practice: start](sim/01_practice_home.md)

</td></tr></table>

<a id="12-practice-session-panel"></a>
### 12. Practice: session and simulator

<table><tr><td width="280" valign="top">
<a href="12_practice_session_panel.png"><img src="12_practice_session_panel.png" width="260" alt="Practice: session and simulator"></a>
</td><td valign="top">

The session panel reads "2 swings, 1 in range". It says the app is still learning your backswing length (2 of 3 swings) and lists "Out of range: long 1". Reset target and Clear session buttons follow. The Simulated swings panel has a roll input and buttons for Good swing, Arc 12, Arc 21, Face flick, Face turned left and right, and more.

**Leads to:** [Practice: start](sim/01_practice_home.md), [Result: in range](sim/04_swing_result_top.md)

</td></tr></table>

## Align

<a id="13-align-setup"></a>
### 13. Align: set up

<table><tr><td width="280" valign="top">
<a href="13_align_setup.png"><img src="13_align_setup.png" width="260" alt="Align: set up"></a>
</td><td valign="top">

Align and record, step 1 of 3 (Set up, Aim, Position). Three mode cards: Alignment only (selected), Video only and Both. Putt distance and Stimp inputs with m and ft. Then "1. Read the slope" with 1 point or Multi point.

**Leads to:** [Align: slope and start line](sim/14_align_slope_measured.md)

</td></tr></table>

<a id="14-align-slope-measured"></a>
### 14. Align: slope and start line

<table><tr><td width="280" valign="top">
<a href="14_align_slope_measured.png"><img src="14_align_slope_measured.png" width="260" alt="Align: slope and start line"></a>
</td><td valign="top">

After a simulated phone reading. A phone diagram shows the hole line (dashed) and the start line (solid arrow). The text explains how to flip the phone until the hole line points at the hole. Step 3 asks you to tap the putter face against the phone's bottom edge.

**Leads to:** [Align: tap and position](sim/15_align_tap_done.md)

</td></tr></table>

<a id="15-align-tap-done"></a>
### 15. Align: tap and position

<table><tr><td width="280" valign="top">
<a href="15_align_tap_done.png"><img src="15_align_tap_done.png" width="260" alt="Align: tap and position"></a>
</td><td valign="top">

Step 3 done: "Tap recorded. The putter face is now the square reference." Put away or Record. The "Back in position" card shows the putter face angle against the tap (0.0 degrees) and offers Connect head sensor or a simulated head stream.

**Leads to:** [Align: set up](sim/13_align_setup.md), [Practice: start](sim/01_practice_home.md)

</td></tr></table>

## History and Log

<a id="16-history"></a>
### 16. History

<table><tr><td width="280" valign="top">
<a href="16_history.png"><img src="16_history.png" width="260" alt="History"></a>
</td><td valign="top">

Past sessions, newest first. Each row gives the date, swings, share in range, mode, distance, mean speed, tempo and face twist. Clear history and an "Open the log" link.

**Leads to:** [Log](sim/17_log.md)

</td></tr></table>

<a id="17-log"></a>
### 17. Log

<table><tr><td width="280" valign="top">
<a href="17_log.png"><img src="17_log.png" width="260" alt="Log"></a>
</td><td valign="top">

The event log, newest first. It holds no sensor data or personal data. Copy, Download and Clear buttons, a filter set to Everything, and the entries.

**Leads to:** [History](sim/16_history.md)

</td></tr></table>

## Settings

<a id="18-settings"></a>
### 18. Settings: Putt

<table><tr><td width="280" valign="top">
<a href="18_settings.png"><img src="18_settings.png" width="260" alt="Settings: Putt"></a>
</td><td valign="top">

Settings with a banner saying the demo uses bundled data, so putt, putter, detection and target settings do not change its analysis. Eleven group tabs sit below. The Putt tab shows Putt distance.

**Leads to:** [Settings: Alignment](sim/20_settings_alignment.md), [Settings: Bluetooth](sim/27_settings_bluetooth.md), [Settings: Detection](sim/23_settings_detection.md), [Settings: Fixed values](sim/28_settings_fixed.md), [Settings: Hands](sim/25_settings_hands.md), [Settings: Practice](sim/21_settings_practice.md), [Settings: Putt](sim/18_settings.md), [Settings: Putter](sim/19_settings_putter.md), [Settings: Scoring](sim/24_settings_scoring.md), [Settings: Targets](sim/22_settings_targets.md), [Settings: Views](sim/26_settings_views.md)

</td></tr></table>

<a id="19-settings-putter"></a>
### 19. Settings: Putter

<table><tr><td width="280" valign="top">
<a href="19_settings_putter.png"><img src="19_settings_putter.png" width="260" alt="Settings: Putter"></a>
</td><td valign="top">

The Putter tab. The Left-handed switch is off for a right-handed player. Turning it on draws the views as you see them.

**Leads to:** [Settings: Alignment](sim/20_settings_alignment.md), [Settings: Bluetooth](sim/27_settings_bluetooth.md), [Settings: Detection](sim/23_settings_detection.md), [Settings: Fixed values](sim/28_settings_fixed.md), [Settings: Hands](sim/25_settings_hands.md), [Settings: Practice](sim/21_settings_practice.md), [Settings: Putt](sim/18_settings.md), [Settings: Putter](sim/19_settings_putter.md), [Settings: Scoring](sim/24_settings_scoring.md), [Settings: Targets](sim/22_settings_targets.md), [Settings: Views](sim/26_settings_views.md)

</td></tr></table>

<a id="20-settings-alignment"></a>
### 20. Settings: Alignment

<table><tr><td width="280" valign="top">
<a href="20_settings_alignment.png"><img src="20_settings_alignment.png" width="260" alt="Settings: Alignment"></a>
</td><td valign="top">

The Alignment tab. Phone still, rotation rate is 1.5 degrees per second. It sets when the phone counts as still while reading the slope.

**Leads to:** [Settings: Alignment](sim/20_settings_alignment.md), [Settings: Bluetooth](sim/27_settings_bluetooth.md), [Settings: Detection](sim/23_settings_detection.md), [Settings: Fixed values](sim/28_settings_fixed.md), [Settings: Hands](sim/25_settings_hands.md), [Settings: Practice](sim/21_settings_practice.md), [Settings: Putt](sim/18_settings.md), [Settings: Putter](sim/19_settings_putter.md), [Settings: Scoring](sim/24_settings_scoring.md), [Settings: Targets](sim/22_settings_targets.md), [Settings: Views](sim/26_settings_views.md)

</td></tr></table>

<a id="21-settings-practice"></a>
### 21. Settings: Practice

<table><tr><td width="280" valign="top">
<a href="21_settings_practice.png"><img src="21_settings_practice.png" width="260" alt="Settings: Practice"></a>
</td><td valign="top">

The Practice tab. Tempo, back to forward is 2 to 1, marked as a design choice.

**Leads to:** [Settings: Alignment](sim/20_settings_alignment.md), [Settings: Bluetooth](sim/27_settings_bluetooth.md), [Settings: Detection](sim/23_settings_detection.md), [Settings: Fixed values](sim/28_settings_fixed.md), [Settings: Hands](sim/25_settings_hands.md), [Settings: Practice](sim/21_settings_practice.md), [Settings: Putt](sim/18_settings.md), [Settings: Putter](sim/19_settings_putter.md), [Settings: Scoring](sim/24_settings_scoring.md), [Settings: Targets](sim/22_settings_targets.md), [Settings: Views](sim/26_settings_views.md)

</td></tr></table>

<a id="22-settings-targets"></a>
### 22. Settings: Targets

<table><tr><td width="280" valign="top">
<a href="22_settings_targets.png"><img src="22_settings_targets.png" width="260" alt="Settings: Targets"></a>
</td><td valign="top">

The Targets tab. Tempo band, low is 1.8, marked as published.

**Leads to:** [Settings: Alignment](sim/20_settings_alignment.md), [Settings: Bluetooth](sim/27_settings_bluetooth.md), [Settings: Detection](sim/23_settings_detection.md), [Settings: Fixed values](sim/28_settings_fixed.md), [Settings: Hands](sim/25_settings_hands.md), [Settings: Practice](sim/21_settings_practice.md), [Settings: Putt](sim/18_settings.md), [Settings: Putter](sim/19_settings_putter.md), [Settings: Scoring](sim/24_settings_scoring.md), [Settings: Targets](sim/22_settings_targets.md), [Settings: Views](sim/26_settings_views.md)

</td></tr></table>

<a id="23-settings-detection"></a>
### 23. Settings: Detection

<table><tr><td width="280" valign="top">
<a href="23_settings_detection.png"><img src="23_settings_detection.png" width="260" alt="Settings: Detection"></a>
</td><td valign="top">

The Detection tab. Stillness, rotation rate is 4 degrees per second, marked as hardware.

**Leads to:** [Settings: Alignment](sim/20_settings_alignment.md), [Settings: Bluetooth](sim/27_settings_bluetooth.md), [Settings: Detection](sim/23_settings_detection.md), [Settings: Fixed values](sim/28_settings_fixed.md), [Settings: Hands](sim/25_settings_hands.md), [Settings: Practice](sim/21_settings_practice.md), [Settings: Putt](sim/18_settings.md), [Settings: Putter](sim/19_settings_putter.md), [Settings: Scoring](sim/24_settings_scoring.md), [Settings: Targets](sim/22_settings_targets.md), [Settings: Views](sim/26_settings_views.md)

</td></tr></table>

<a id="24-settings-scoring"></a>
### 24. Settings: Scoring

<table><tr><td width="280" valign="top">
<a href="24_settings_scoring.png"><img src="24_settings_scoring.png" width="260" alt="Settings: Scoring"></a>
</td><td valign="top">

The Scoring tab. On-target score is 80 points, with a slider and its typical range.

**Leads to:** [Settings: Alignment](sim/20_settings_alignment.md), [Settings: Bluetooth](sim/27_settings_bluetooth.md), [Settings: Detection](sim/23_settings_detection.md), [Settings: Fixed values](sim/28_settings_fixed.md), [Settings: Hands](sim/25_settings_hands.md), [Settings: Practice](sim/21_settings_practice.md), [Settings: Putt](sim/18_settings.md), [Settings: Putter](sim/19_settings_putter.md), [Settings: Scoring](sim/24_settings_scoring.md), [Settings: Targets](sim/22_settings_targets.md), [Settings: Views](sim/26_settings_views.md)

</td></tr></table>

<a id="25-settings-hands"></a>
### 25. Settings: Hands

<table><tr><td width="280" valign="top">
<a href="25_settings_hands.png"><img src="25_settings_hands.png" width="260" alt="Settings: Hands"></a>
</td><td valign="top">

The Hands tab, for the grip sensor. Wrist hinge below is 0.2 as a ratio.

**Leads to:** [Settings: Alignment](sim/20_settings_alignment.md), [Settings: Bluetooth](sim/27_settings_bluetooth.md), [Settings: Detection](sim/23_settings_detection.md), [Settings: Fixed values](sim/28_settings_fixed.md), [Settings: Hands](sim/25_settings_hands.md), [Settings: Practice](sim/21_settings_practice.md), [Settings: Putt](sim/18_settings.md), [Settings: Putter](sim/19_settings_putter.md), [Settings: Scoring](sim/24_settings_scoring.md), [Settings: Targets](sim/22_settings_targets.md), [Settings: Views](sim/26_settings_views.md)

</td></tr></table>

<a id="26-settings-views"></a>
### 26. Settings: Views

<table><tr><td width="280" valign="top">
<a href="26_settings_views.png"><img src="26_settings_views.png" width="260" alt="Settings: Views"></a>
</td><td valign="top">

The Views tab. Strokes to check drift is 8, used for trends and the instructor list.

**Leads to:** [Settings: Alignment](sim/20_settings_alignment.md), [Settings: Bluetooth](sim/27_settings_bluetooth.md), [Settings: Detection](sim/23_settings_detection.md), [Settings: Fixed values](sim/28_settings_fixed.md), [Settings: Hands](sim/25_settings_hands.md), [Settings: Practice](sim/21_settings_practice.md), [Settings: Putt](sim/18_settings.md), [Settings: Putter](sim/19_settings_putter.md), [Settings: Scoring](sim/24_settings_scoring.md), [Settings: Targets](sim/22_settings_targets.md), [Settings: Views](sim/26_settings_views.md)

</td></tr></table>

<a id="27-settings-bluetooth"></a>
### 27. Settings: Bluetooth

<table><tr><td width="280" valign="top">
<a href="27_settings_bluetooth.png"><img src="27_settings_bluetooth.png" width="260" alt="Settings: Bluetooth"></a>
</td><td valign="top">

The Bluetooth tab. Sample rate error, warn is 1 percent. These are the pass and fail limits for the Bluetooth timing test.

**Leads to:** [Settings: Alignment](sim/20_settings_alignment.md), [Settings: Bluetooth](sim/27_settings_bluetooth.md), [Settings: Detection](sim/23_settings_detection.md), [Settings: Fixed values](sim/28_settings_fixed.md), [Settings: Hands](sim/25_settings_hands.md), [Settings: Practice](sim/21_settings_practice.md), [Settings: Putt](sim/18_settings.md), [Settings: Putter](sim/19_settings_putter.md), [Settings: Scoring](sim/24_settings_scoring.md), [Settings: Targets](sim/22_settings_targets.md), [Settings: Views](sim/26_settings_views.md)

</td></tr></table>

<a id="28-settings-fixed"></a>
### 28. Settings: Fixed values

<table><tr><td width="280" valign="top">
<a href="28_settings_fixed.png"><img src="28_settings_fixed.png" width="260" alt="Settings: Fixed values"></a>
</td><td valign="top">

Fixed values the code treats as constants, with the source. Ball diameter 42.67 mm and hole diameter 108 mm, both from the Rules of Golf. They are listed so nothing is hidden.

**Leads to:** [Settings: Alignment](sim/20_settings_alignment.md), [Settings: Bluetooth](sim/27_settings_bluetooth.md), [Settings: Detection](sim/23_settings_detection.md), [Settings: Fixed values](sim/28_settings_fixed.md), [Settings: Hands](sim/25_settings_hands.md), [Settings: Practice](sim/21_settings_practice.md), [Settings: Putt](sim/18_settings.md), [Settings: Putter](sim/19_settings_putter.md), [Settings: Scoring](sim/24_settings_scoring.md), [Settings: Targets](sim/22_settings_targets.md), [Settings: Views](sim/26_settings_views.md)

</td></tr></table>

## How these were made

The screenshots come from `web/web` running under Vite, driven by a headless browser with `prefers-color-scheme: dark`. The swings are simulated, so numbers are demo values. The app has no light or dark switch of its own. It follows the system.
