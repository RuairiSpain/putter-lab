/**
 * Every setting the person can change. One row per value, with its default, limits, normal range and a plain explanation.
 *
 * `normal` is the range a sensible value falls in. Where the source is 'published' the range comes from a standard or a
 * published study. Otherwise it is my estimate and the screen says so.
 */
export type SourceKind = 'published' | 'rules' | 'design' | 'hardware' | 'measure'
export type Applies = 'session' | 'now' | 'both' | 'report'

export const SOURCE_LABEL: Record<SourceKind, string> = {
  published: 'Published',
  rules: 'Rules of Golf',
  design: 'Design choice',
  hardware: 'Hardware',
  measure: 'Measure it',
}

export const SOURCE_NOTE: Record<SourceKind, string> = {
  published: 'The default and range come from a published source.',
  rules: 'Set by the Rules of Golf.',
  design: 'My choice. No published standard exists, so the range is my estimate.',
  hardware: 'Depends on your sensors. The range is my estimate.',
  measure: 'Depends on you or your putter. Measure it rather than trusting the default.',
}

export const APPLIES_NOTE: Record<Applies, string> = {
  session: 'Applies when the session is next loaded or recorded.',
  now: 'Applies straight away.',
  both: 'Scores and wording change straight away. Flags change when the session is next loaded.',
  report: 'Applies to the next Bluetooth timing report.',
}

export type GroupId = 'putt' | 'gear' | 'align' | 'targets' | 'detect' | 'scoring' | 'grip' | 'views' | 'ble' | 'practice'

export const GROUPS: { id: GroupId; label: string; blurb: string }[] = [
  { id: 'putt', label: 'Putt', blurb: 'The putt and the green. These set the speed needed and the size of the target.' },
  { id: 'gear', label: 'Putter', blurb: 'Your hand, your putter and where the sensor sits on it.' },
  { id: 'align', label: 'Alignment', blurb: 'The phone slope reading, the putt plan, the putter tap and the video camera.' },
  { id: 'practice', label: 'Practice', blurb: 'Practice swings beside the ball. What counts as out of range, and how a swing is found.' },
  { id: 'targets', label: 'Targets', blurb: 'The bands that stroke metrics are judged against.' },
  { id: 'detect', label: 'Detection', blurb: 'How the analysis finds a stroke and removes sensor error. Change these only if strokes are missed or split.' },
  { id: 'scoring', label: 'Scoring', blurb: 'How consistency is scored and labelled.' },
  { id: 'grip', label: 'Hands', blurb: 'Grip sensor judgements. They need two sensors.' },
  { id: 'views', label: 'Views', blurb: 'Limits for trends, plots and the instructor list.' },
  { id: 'ble', label: 'Bluetooth', blurb: 'Pass and fail limits in the Bluetooth timing test.' },
]

export interface SettingDef {
  key: string
  group: GroupId
  label: string
  unit: string
  kind: 'number' | 'bool'
  default: number
  min: number
  max: number
  step: number
  /** Typical values. */
  normal: readonly [number, number]
  explain: string
  source: SourceKind
  applies: Applies
  /** Where the value goes in the analysis Config. Absent for values the UI and scoring read directly. */
  path?: string
  /** This setting must stay below the named one. */
  below?: string
  /** True for a count. Values are rounded. */
  integer?: boolean
  /** A parameter that already travels as its own option, so it is left out of the config overrides. */
  param?: boolean
}

const S = (d: SettingDef): SettingDef => d

export const SETTINGS: readonly SettingDef[] = [
  // Putt
  S({ key: 'distanceM', group: 'putt', label: 'Putt distance', unit: 'm', kind: 'number', default: 2, min: 0.5, max: 20, step: 0.1, normal: [1, 6], source: 'measure', applies: 'session', param: true,
    explain: 'How far you are putting. It sets the speed needed and the size of the start-line window. A longer putt allows a smaller start-line error.' }),
  S({ key: 'stimpFt', group: 'putt', label: 'Green speed (Stimp)', unit: 'ft', kind: 'number', default: 10, min: 5, max: 15, step: 0.5, normal: [8, 12], source: 'published', applies: 'session', param: true,
    explain: 'How fast the green rolls. A higher number means a faster green, so less head speed is needed for the same distance. Typical greens read 8 to 12.' }),
  S({ key: 'releaseSpeedMs', group: 'putt', label: 'Stimpmeter release speed', unit: 'm/s', kind: 'number', default: 1.95, min: 1.7, max: 2.1, step: 0.01, normal: [1.83, 1.95], source: 'published', applies: 'session', path: 'green.releaseSpeedMs',
    explain: 'Ball speed leaving a Stimpmeter. The USGA quotes 6.4 ft/s (1.95 m/s). Some sources use 6.0 ft/s (1.83 m/s). It turns Stimp into a roll distance.' }),
  S({ key: 'impactRatio', group: 'putt', label: 'Ball speed to head speed', unit: '×', kind: 'number', default: 1.65, min: 1.3, max: 2, step: 0.01, normal: [1.6, 1.7], source: 'published', applies: 'session', path: 'shot.impactRatio',
    explain: 'How much faster the ball leaves than the head arrives, on a centre strike. It sets the head speed needed. Calibrate it for your putter with video ball speed if you can.' }),
  S({ key: 'faceWeight', group: 'putt', label: 'Face share of start line', unit: 'fraction', kind: 'number', default: 0.83, min: 0.5, max: 1, step: 0.01, normal: [0.8, 0.92], source: 'published', applies: 'session', path: 'shot.faceWeight',
    explain: 'How much of the ball’s start direction comes from the face angle. The rest comes from the path. Published values run from 0.80 to 0.92.' }),

  // Putter and sensors
  S({ key: 'leftHanded', group: 'gear', label: 'Left-handed', unit: '', kind: 'bool', default: 0, min: 0, max: 1, step: 1, normal: [0, 0], source: 'design', applies: 'now',
    explain: 'Off for a right-handed player. The views from above are drawn as you see them: a right-handed player has the target on the left, so the backswing moves right and the forward swing moves left. Switch on for a left-handed player to turn the views round.' }),
  S({ key: 'staticLoftDeg', group: 'gear', label: 'Putter loft', unit: '°', kind: 'number', default: 3.5, min: 0, max: 8, step: 0.5, normal: [2, 4], source: 'measure', applies: 'session', path: 'putter.staticLoftDeg',
    explain: 'The loft stamped or measured on your putter. Dynamic loft at impact is this plus the change in head tilt from address.' }),
  S({ key: 'sensorX', group: 'gear', label: 'Sensor to face, along the face normal', unit: 'm', kind: 'number', default: 0.08, min: -0.3, max: 0.3, step: 0.005, normal: [0.03, 0.15], source: 'measure', applies: 'session', path: 'putter.sensorToFaceM[0]',
    explain: 'Distance from the sensor to the middle of the face, along the direction the face points. Measure it. A wrong value biases path angle.' }),
  S({ key: 'sensorY', group: 'gear', label: 'Sensor to face, along the face', unit: 'm', kind: 'number', default: 0, min: -0.3, max: 0.3, step: 0.005, normal: [-0.02, 0.02], source: 'measure', applies: 'session', path: 'putter.sensorToFaceM[1]',
    explain: 'Sideways offset between the sensor and the middle of the face. It is near zero when the sensor sits centred on the head.' }),
  S({ key: 'sensorZ', group: 'gear', label: 'Sensor to face, up', unit: 'm', kind: 'number', default: 0, min: -0.3, max: 0.3, step: 0.005, normal: [-0.02, 0.02], source: 'measure', applies: 'session', path: 'putter.sensorToFaceM[2]',
    explain: 'Height offset between the sensor and the middle of the face. It is near zero when the sensor is level with the face centre.' }),
  S({ key: 'rateHz', group: 'gear', label: 'Sensor sample rate', unit: 'Hz', kind: 'number', default: 200, min: 50, max: 1000, step: 10, normal: [100, 200], source: 'hardware', applies: 'session', path: 'rateHz',
    explain: 'The rate the sensors are set to. The analysis assumes this if a recording has no usable timestamps. Match it to the sensor setting.' }),

  // Alignment
  S({ key: 'phoneStillDps', group: 'align', label: 'Phone still, rotation rate', unit: '°/s', kind: 'number', default: 1.5, min: 0.2, max: 10, step: 0.1, normal: [0.5, 3], source: 'hardware', applies: 'now',
    explain: 'The phone counts as still when its rotation rate stays below this. Raise it if the reading never starts. Lower it if readings start while the phone is still settling.' }),
  S({ key: 'phoneStableS', group: 'align', label: 'Hold still for', unit: 's', kind: 'number', default: 1.5, min: 0.5, max: 5, step: 0.1, normal: [1, 2], source: 'design', applies: 'now',
    explain: 'How long the phone must stay still before it beeps. Longer averages out more noise.' }),
  S({ key: 'phoneSteadyDeg', group: 'align', label: 'Reading steadiness limit', unit: '°', kind: 'number', default: 0.05, min: 0.005, max: 0.5, step: 0.005, normal: [0.03, 0.1], source: 'hardware', applies: 'now',
    explain: 'A reading is rejected if its tilt varies by more than this while held. Wind, a passing foot or a rocking phone all show up here.' }),
  S({ key: 'phoneFlatMaxDeg', group: 'align', label: 'Flat ground limit', unit: '°', kind: 'number', default: 6, min: 2, max: 15, step: 0.5, normal: [4, 8], source: 'design', applies: 'now',
    explain: 'A tilt above this means the phone is not lying flat on the green. 6° is about 10% slope, far steeper than any putting green.' }),
  S({ key: 'phoneMinTurnDeg', group: 'align', label: 'Minimum turn between readings', unit: '°', kind: 'number', default: 120, min: 90, max: 180, step: 5, normal: [120, 180], source: 'design', applies: 'now',
    explain: 'The second reading needs the phone turned at least this far from the first. The phone measures the turn itself, so it need not be exactly 180°.' }),
  S({ key: 'phoneOffsetMaxDeg', group: 'align', label: 'Offset check limit', unit: '°', kind: 'number', default: 0.6, min: 0.1, max: 3, step: 0.1, normal: [0.3, 1], source: 'hardware', applies: 'now',
    explain: 'Face down, the offset between the two readings is only the sensor’s own bias. A larger value means the phone rocked or has debris under the screen. The reading is rejected.' }),
  S({ key: 'rollFactor', group: 'align', label: 'Rolling ball slope factor', unit: 'fraction', kind: 'number', default: 0.714, min: 0.5, max: 1, step: 0.001, normal: [0.7, 0.72], source: 'published', applies: 'now',
    explain: 'A rolling solid ball feels 5/7 of the gravity pull along a slope, because part of the energy goes into spin. Used for the break and pace estimate.' }),
  S({ key: 'finishPastM', group: 'align', label: 'Finish past the hole', unit: 'm', kind: 'number', default: 0.4, min: 0, max: 1, step: 0.05, normal: [0.3, 0.5], source: 'design', applies: 'now',
    explain: 'Where a missed putt should stop. The plan sets the pace so the ball finishes this far beyond the hole. A commonly quoted figure is 17 in (0.43 m).' }),
  S({ key: 'multiSuggestPct', group: 'align', label: 'Suggest a third point above', unit: '%', kind: 'number', default: 0.7, min: 0.2, max: 3, step: 0.1, normal: [0.5, 1], source: 'design', applies: 'now',
    explain: 'In multi-point mode, if the slope at two points differs by more than this, the screen suggests a third reading near the middle or at the steepest spot.' }),
  S({ key: 'tapSpikeMs2', group: 'align', label: 'Tap strength', unit: 'm/s²', kind: 'number', default: 0.8, min: 0.1, max: 5, step: 0.1, normal: [0.4, 1.5], source: 'hardware', applies: 'now',
    explain: 'A jolt on the phone above this counts as the putter tap. Lower it if gentle taps are missed.' }),
  S({ key: 'tapMoveDeg', group: 'align', label: 'Phone turn allowed in the tap', unit: '°', kind: 'number', default: 0.3, min: 0.05, max: 2, step: 0.05, normal: [0.2, 0.6], source: 'design', applies: 'now',
    explain: 'If the tap turns the phone by more than this, the reference is rejected, because the line has moved.' }),
  S({ key: 'alignGoodDeg', group: 'align', label: 'Back in position, green', unit: '°', kind: 'number', default: 0.5, min: 0.1, max: 2, step: 0.1, normal: [0.3, 0.7], source: 'design', applies: 'now', below: 'alignTolDeg',
    explain: 'The phone flashes green when the putter face is within this angle of the tap reference.' }),
  S({ key: 'alignTolDeg', group: 'align', label: 'Back in position, amber', unit: '°', kind: 'number', default: 1, min: 0.2, max: 3, step: 0.1, normal: [0.5, 1.5], source: 'design', applies: 'now',
    explain: 'The phone flashes amber within this angle. Yaw drifts, so values under about 0.5° may not be reachable after carrying the putter around.' }),
  S({ key: 'alignStillS', group: 'align', label: 'Putter still before flash', unit: 's', kind: 'number', default: 0.5, min: 0.1, max: 2, step: 0.1, normal: [0.3, 1], source: 'design', applies: 'now',
    explain: 'The putter must stay still this long inside the angle before the phone flashes.' }),
  S({ key: 'videoMinFps', group: 'align', label: 'Camera rate for ball speed', unit: 'fps', kind: 'number', default: 120, min: 30, max: 240, step: 10, normal: [120, 240], source: 'design', applies: 'now',
    explain: 'At 2 m/s the ball moves 17 mm per frame at 120 fps and 67 mm at 30 fps. Below this rate the recorder warns that ball speed will be coarse.' }),

  // Practice
  S({ key: 'tempoRatio', group: 'practice', label: 'Tempo, back to forward', unit: ': 1', kind: 'number', default: 2, min: 1, max: 4, step: 0.1, normal: [1.8, 2.5], source: 'design', applies: 'now',
    explain: 'Backswing time divided by forward swing time. 2 means the back swing takes twice as long. A commonly taught figure, not a standard. Use the one that suits you.' }),
  S({ key: 'tempoRatioTol', group: 'practice', label: 'Tempo tolerance', unit: ': 1', kind: 'number', default: 0.3, min: 0.1, max: 1, step: 0.05, normal: [0.2, 0.5], source: 'design', applies: 'now',
    explain: 'How far the ratio can differ from the target before the tempo sound plays.' }),
  S({ key: 'tempoTimeTolPct', group: 'practice', label: 'Backswing time tolerance', unit: '%', kind: 'number', default: 15, min: 5, max: 40, step: 1, normal: [10, 20], source: 'design', applies: 'now',
    explain: 'The metronome interval is the backswing time. The backswing can differ from it by this much. Checked only when the metronome is on.' }),
  S({ key: 'speedTolPct', group: 'practice', label: 'Speed tolerance', unit: '%', kind: 'number', default: 10, min: 3, max: 30, step: 1, normal: [6, 12], source: 'design', applies: 'now',
    explain: 'Speed at impact can differ from your own target by this much. The target is the median of your recent good swings. A 10% speed error is roughly a 10% distance error.' }),
  S({ key: 'backLenTolPct', group: 'practice', label: 'Backswing length tolerance', unit: '%', kind: 'number', default: 10, min: 3, max: 30, step: 1, normal: [6, 12], source: 'design', applies: 'now',
    explain: 'Used with no ball. The backswing length can differ from your own target by this much.' }),
  S({ key: 'followRatioMin', group: 'practice', label: 'Follow-through, shortest', unit: '× back', kind: 'number', default: 0.8, min: 0.3, max: 1, step: 0.05, normal: [0.7, 0.9], source: 'design', applies: 'now', below: 'followRatioMax',
    explain: 'Used with no ball. Follow-through length as a fraction of the backswing. Shorter than this means the stroke stopped early.' }),
  S({ key: 'followRatioMax', group: 'practice', label: 'Follow-through, longest', unit: '× back', kind: 'number', default: 1.3, min: 1, max: 2.5, step: 0.05, normal: [1.1, 1.5], source: 'design', applies: 'now',
    explain: 'Used with no ball. Longer than this means the stroke was hit through with extra force.' }),
  S({ key: 'vertMaxCm', group: 'practice', label: 'Height change allowed', unit: 'cm', kind: 'number', default: 2, min: 0.5, max: 8, step: 0.5, normal: [1, 3], source: 'measure', applies: 'now',
    explain: 'Used with no ball. How far the head may rise and fall during the stroke. Integrated height from a sensor is rough, so the default is generous.' }),
  S({ key: 'faceWindowCm', group: 'practice', label: 'Start-line window', unit: 'cm', kind: 'number', default: 3.3, min: 1, max: 6, step: 0.1, normal: [3, 3.5], source: 'rules', applies: 'now',
    explain: 'Half the hole width less the ball radius. A face twist that sends the ball further than this off line at the hole will miss. The limit angle is this window divided by the putt distance.' }),
  S({ key: 'arcTolDeg', group: 'practice', label: 'Arc tolerance', unit: '°', kind: 'number', default: 3, min: 1, max: 10, step: 0.5, normal: [2, 4], source: 'design', applies: 'now',
    explain: 'How far a swing\'s arc may differ from your saved arc before the path sound plays. Arc templates step by 3°, so about 3° keeps you on your own template.' }),
  S({ key: 'faceWobbleDeg', group: 'practice', label: 'Uneven face turn limit', unit: '°', kind: 'number', default: 1, min: 0.3, max: 3, step: 0.1, normal: [0.7, 1.5], source: 'design', applies: 'now',
    explain: 'How far the face angle may stray from a smooth turn during the back or the forward swing before it is called uneven. A flick or a stall shows up as a gap from the smooth curve.' }),
  S({ key: 'distanceCheck', group: 'practice', label: 'Judge speed by roll distance', unit: '', kind: 'bool', default: 1, min: 0, max: 1, step: 1, normal: [1, 1], source: 'design', applies: 'now',
    explain: 'On: the head speed is turned into the distance a ball would roll on a flat green at your Stimp, and compared with the putt distance. A long and a short sound replace the speed sound. Off: speed is compared with your own recent swings.' }),
  S({ key: 'distanceTolM', group: 'practice', label: 'Roll distance tolerance', unit: 'm', kind: 'number', default: 0.5, min: 0.1, max: 2, step: 0.1, normal: [0.3, 0.8], source: 'design', applies: 'now',
    explain: 'The estimated roll can differ from the putt distance by up to this much. At this error or more, the long or short sound plays. A rough guide to whether the putt would be missed by pace.' }),
  S({ key: 'ladderStartM', group: 'practice', label: 'Ladder, first distance', unit: 'm', kind: 'number', default: 1, min: 0.5, max: 5, step: 0.5, normal: [1, 2], source: 'design', applies: 'now',
    explain: 'The ladder drill starts here. Each rung is one step further.' }),
  S({ key: 'ladderStepM', group: 'practice', label: 'Ladder, step', unit: 'm', kind: 'number', default: 1, min: 0.5, max: 3, step: 0.5, normal: [0.5, 1.5], source: 'design', applies: 'now',
    explain: 'The distance added at each rung.' }),
  S({ key: 'ladderRungs', group: 'practice', label: 'Ladder, rungs', unit: 'rungs', kind: 'number', default: 6, min: 2, max: 12, step: 1, integer: true, normal: [4, 8], source: 'design', applies: 'now',
    explain: 'How many distances are on the ladder. Clear the last one to finish.' }),
  S({ key: 'ladderTolPct', group: 'practice', label: 'Ladder, tolerance', unit: '%', kind: 'number', default: 15, min: 5, max: 40, step: 1, normal: [10, 20], source: 'design', applies: 'now',
    explain: 'A swing clears a rung if the estimated roll is within this share of the rung distance.' }),
  S({ key: 'ladderTolMinM', group: 'practice', label: 'Ladder, smallest tolerance', unit: 'm', kind: 'number', default: 0.25, min: 0.1, max: 1, step: 0.05, normal: [0.2, 0.4], source: 'design', applies: 'now',
    explain: 'Short rungs would otherwise allow only a few centimetres, which is finer than the sensor can judge. The tolerance is never smaller than this.' }),
  S({ key: 'ladderDropAfter', group: 'practice', label: 'Ladder, misses before dropping a rung', unit: 'misses', kind: 'number', default: 3, min: 1, max: 6, step: 1, integer: true, normal: [2, 4], source: 'design', applies: 'now',
    explain: 'A miss repeats the rung. This many misses in a row drops you back one rung.' }),
  S({ key: 'baselineSwings', group: 'practice', label: 'Swings to learn your target', unit: 'swings', kind: 'number', default: 3, min: 2, max: 10, step: 1, integer: true, normal: [3, 5], source: 'design', applies: 'now',
    explain: 'The first swings of a session set your speed and length targets. No speed or length alert sounds until then.' }),
  S({ key: 'swingStartMs2', group: 'practice', label: 'Swing start threshold', unit: 'm/s²', kind: 'number', default: 0.3, min: 0.1, max: 2, step: 0.05, normal: [0.2, 0.6], source: 'hardware', applies: 'now',
    explain: 'The putter accelerating along the line by more than this starts a swing. Lower it if slow swings are missed.' }),
  S({ key: 'swingEndStillS', group: 'practice', label: 'Still time to end a swing', unit: 's', kind: 'number', default: 0.25, min: 0.1, max: 1, step: 0.05, normal: [0.2, 0.5], source: 'design', applies: 'now',
    explain: 'The putter must be still this long after the follow-through for the swing to be scored.' }),
  S({ key: 'swingMinBackCm', group: 'practice', label: 'Smallest swing counted', unit: 'cm', kind: 'number', default: 3, min: 1, max: 10, step: 0.5, normal: [2, 5], source: 'design', applies: 'now',
    explain: 'A backswing shorter than this is ignored. It is a nudge or a grip change, not a practice swing.' }),

  // Targets
  S({ key: 'tempoLo', group: 'targets', label: 'Tempo band, low', unit: ': 1', kind: 'number', default: 1.8, min: 1, max: 4, step: 0.05, normal: [1.6, 2], source: 'published', applies: 'both', path: 'bands.tempo[0]', below: 'tempoHi',
    explain: 'Backswing time divided by forward time. Tour putters sit near 2 to 1. The band sets what counts as normal tempo and the tempo consistency target.' }),
  S({ key: 'tempoHi', group: 'targets', label: 'Tempo band, high', unit: ': 1', kind: 'number', default: 2.2, min: 1, max: 4, step: 0.05, normal: [2, 2.4], source: 'published', applies: 'both', path: 'bands.tempo[1]',
    explain: 'Top of the tempo band. See the low value.' }),
  S({ key: 'loftLo', group: 'targets', label: 'Dynamic loft band, low', unit: '°', kind: 'number', default: 3, min: 0, max: 8, step: 0.5, normal: [2, 3.5], source: 'design', applies: 'both', path: 'bands.dynamicLoftDeg[0]', below: 'loftHi',
    explain: 'Lowest impact loft that counts as good. Commonly quoted windows run from about 2° to 4°.' }),
  S({ key: 'loftHi', group: 'targets', label: 'Dynamic loft band, high', unit: '°', kind: 'number', default: 4, min: 0, max: 8, step: 0.5, normal: [3.5, 5], source: 'design', applies: 'both', path: 'bands.dynamicLoftDeg[1]',
    explain: 'Highest impact loft that counts as good. See the low value.' }),
  S({ key: 'paceToleranceM', group: 'targets', label: 'Pace tolerance', unit: 'm', kind: 'number', default: 0.5, min: 0.1, max: 2, step: 0.05, normal: [0.3, 0.9], source: 'design', applies: 'both', path: 'bands.paceToleranceM',
    explain: 'How far the ball may finish from the target distance and still count as good pace. It sets the pace consistency target.' }),
  S({ key: 'decelMs2', group: 'targets', label: 'Deceleration limit at impact', unit: 'm/s²', kind: 'number', default: -0.5, min: -5, max: 0, step: 0.1, normal: [-1, -0.2], source: 'design', applies: 'session', path: 'bands.decelAtImpactMs2',
    explain: 'The head is flagged as decelerating if its acceleration at impact is more negative than this. Closer to zero flags more strokes.' }),
  S({ key: 'paceOkM', group: 'targets', label: 'Pace bar green zone', unit: 'm', kind: 'number', default: 0.3, min: 0.05, max: 1, step: 0.05, normal: [0.2, 0.5], source: 'design', applies: 'now',
    explain: 'The pace bar turns green when the predicted roll is within this distance of the target.' }),

  // Detection
  S({ key: 'stillGyroDps', group: 'detect', label: 'Stillness, rotation rate', unit: '°/s', kind: 'number', default: 4, min: 0.5, max: 20, step: 0.5, normal: [2, 6], source: 'hardware', applies: 'session', path: 'detect.stillGyroDps',
    explain: 'Below this rotation rate the putter counts as still at address. Raise it if address is not found. Lower it if address is found too early.' }),
  S({ key: 'stillAccG', group: 'detect', label: 'Stillness, acceleration change', unit: 'g', kind: 'number', default: 0.04, min: 0.005, max: 0.2, step: 0.005, normal: [0.02, 0.08], source: 'hardware', applies: 'session', path: 'detect.stillAccG',
    explain: 'Largest acceleration variation allowed while still. It depends on sensor noise.' }),
  S({ key: 'minStillS', group: 'detect', label: 'Address length', unit: 's', kind: 'number', default: 0.5, min: 0.1, max: 3, step: 0.1, normal: [0.3, 1], source: 'design', applies: 'session', path: 'detect.minStillS',
    explain: 'How long the putter must be still before the stroke. The analysis uses this window to find gravity and the gyro offset.' }),
  S({ key: 'onsetPadS', group: 'detect', label: 'Stroke start padding', unit: 's', kind: 'number', default: 0.05, min: 0, max: 0.3, step: 0.01, normal: [0.03, 0.1], source: 'design', applies: 'session', path: 'detect.onsetPadS',
    explain: 'Time added before the first movement so the start of the backswing is not clipped.' }),
  S({ key: 'endStillS', group: 'detect', label: 'End of stroke, still time', unit: 's', kind: 'number', default: 0.2, min: 0.05, max: 1, step: 0.05, normal: [0.1, 0.4], source: 'design', applies: 'session', path: 'detect.endStillS',
    explain: 'How long the putter must be still for the stroke to count as finished.' }),
  S({ key: 'endGyroDps', group: 'detect', label: 'End of stroke, rotation rate', unit: '°/s', kind: 'number', default: 4, min: 0.5, max: 20, step: 0.5, normal: [2, 6], source: 'hardware', applies: 'session', path: 'detect.endGyroDps',
    explain: 'Rotation rate below which the stroke is over.' }),
  S({ key: 'endAccMs2', group: 'detect', label: 'End of stroke, acceleration', unit: 'm/s²', kind: 'number', default: 0.35, min: 0.05, max: 2, step: 0.05, normal: [0.2, 0.6], source: 'hardware', applies: 'session', path: 'detect.endAccMs2',
    explain: 'Acceleration below which the stroke is over.' }),
  S({ key: 'kp', group: 'detect', label: 'Gravity correction gain', unit: '', kind: 'number', default: 0, min: 0, max: 5, step: 0.1, normal: [0, 0.5], source: 'design', applies: 'session', path: 'kp',
    explain: 'Zero uses the gyro alone. A small value pulls the tilt towards gravity, which cancels slow drift but adds noise during the stroke. Leave it at zero unless drift shows.' }),
  S({ key: 'useLeverArm', group: 'detect', label: 'Move track to the face', unit: '', kind: 'bool', default: 1, min: 0, max: 1, step: 1, normal: [1, 1], source: 'design', applies: 'session', path: 'useLeverArm',
    explain: 'Corrects the path from the sensor position to the face centre, using the sensor-to-face distances. Turn it off to see the raw sensor path.' }),
  S({ key: 'robustTime', group: 'detect', label: 'Repair sample times', unit: '', kind: 'bool', default: 1, min: 0, max: 1, step: 1, normal: [1, 1], source: 'design', applies: 'session', path: 'robustTime',
    explain: 'Rebuilds even sample times from Bluetooth arrival times. Turn it off only to compare against the raw timestamps.' }),

  // Scoring
  S({ key: 'onTarget', group: 'scoring', label: 'On-target score', unit: 'points', kind: 'number', default: 80, min: 50, max: 95, step: 1, normal: [75, 85], source: 'design', applies: 'now',
    explain: 'A spread exactly on its target scores this. It also sets the green label. Zero spread scores 100.' }),
  S({ key: 'closeBelow', group: 'scoring', label: 'Close score', unit: 'points', kind: 'number', default: 60, min: 20, max: 79, step: 1, normal: [50, 70], source: 'design', applies: 'now', below: 'onTarget',
    explain: 'Scores from here up to the on-target score read as Close. Below it reads as Loose.' }),
  S({ key: 'minStrokes', group: 'scoring', label: 'Strokes needed to score', unit: 'strokes', kind: 'number', default: 5, min: 3, max: 20, step: 1, normal: [5, 8], integer: true, source: 'design', applies: 'now',
    explain: 'A spread from fewer strokes than this is too noisy to score. Lower values score sooner but swing more.' }),
  S({ key: 'smoothCv', group: 'scoring', label: 'Smoothness target', unit: 'fraction', kind: 'number', default: 0.15, min: 0.05, max: 0.5, step: 0.01, normal: [0.1, 0.25], source: 'design', applies: 'now',
    explain: 'Spread in stroke smoothness (normalised jerk) that scores on target. It has no published basis.' }),
  S({ key: 'handsSd', group: 'scoring', label: 'Hands target', unit: 'ratio', kind: 'number', default: 0.05, min: 0.01, max: 0.3, step: 0.01, normal: [0.03, 0.1], source: 'design', applies: 'now',
    explain: 'Spread in the hands-to-head travel ratio that scores on target.' }),
  S({ key: 'loftSdShare', group: 'scoring', label: 'Loft target share of band', unit: 'fraction', kind: 'number', default: 0.5, min: 0.2, max: 1, step: 0.05, normal: [0.4, 0.6], source: 'design', applies: 'now',
    explain: 'The loft spread target is this share of the loft band width. At 0.5, one spread equals half the band.' }),
  S({ key: 'tempoSdDivisor', group: 'scoring', label: 'Tempo target divisor', unit: '', kind: 'number', default: 4, min: 2, max: 8, step: 0.5, normal: [3, 5], source: 'design', applies: 'now',
    explain: 'The tempo spread target is the band width divided by this. At 4, the band half-width equals two spreads.' }),

  // Hands and grip
  S({ key: 'wristBelow', group: 'grip', label: 'Wrist hinge below', unit: 'ratio', kind: 'number', default: 0.2, min: 0.05, max: 0.5, step: 0.05, normal: [0.1, 0.3], source: 'design', applies: 'now', below: 'pushAbove',
    explain: 'Hands travelling less than this share of the head distance read as a wrist hinge.' }),
  S({ key: 'pushAbove', group: 'grip', label: 'Arms push above', unit: 'ratio', kind: 'number', default: 0.7, min: 0.4, max: 1.2, step: 0.05, normal: [0.6, 0.8], source: 'design', applies: 'now',
    explain: 'Hands travelling more than this share read as the arms pushing. Between the two values reads as a shoulder rock.' }),
  S({ key: 'gripGapWarnDeg', group: 'grip', label: 'Sensor angle gap warning', unit: '°', kind: 'number', default: 1.5, min: 0.3, max: 10, step: 0.1, normal: [1, 3], source: 'design', applies: 'both', path: 'bands.gripGapWarnDeg',
    explain: 'The putter is rigid, so both sensors turn together. A larger gap means a loose sensor or a flexing shaft.' }),
  S({ key: 'handleLossWarnPct', group: 'grip', label: 'Hands slowing warning', unit: '%', kind: 'number', default: 15, min: 5, max: 50, step: 1, normal: [10, 20], source: 'design', applies: 'both', path: 'bands.handleLossWarnPct',
    explain: 'Hands that slow by more than this share before impact are flagged.' }),
  S({ key: 'handleEasePct', group: 'grip', label: 'Hands easing note', unit: '%', kind: 'number', default: 5, min: 1, max: 20, step: 1, normal: [3, 8], source: 'design', applies: 'now', below: 'handleLossWarnPct',
    explain: 'Slowing above this but below the warning reads as easing off.' }),
  S({ key: 'steadySdGood', group: 'grip', label: 'Steady stroke style, spread', unit: 'ratio', kind: 'number', default: 0.05, min: 0.01, max: 0.3, step: 0.01, normal: [0.03, 0.08], source: 'design', applies: 'now', below: 'steadySdOk',
    explain: 'Ratio spread under this reads as a steady stroke style.' }),
  S({ key: 'steadySdOk', group: 'grip', label: 'Mostly steady, spread', unit: 'ratio', kind: 'number', default: 0.1, min: 0.02, max: 0.5, step: 0.01, normal: [0.07, 0.15], source: 'design', applies: 'now',
    explain: 'Ratio spread under this reads as mostly steady. Above it reads as varying a lot.' }),
  S({ key: 'gripMinStrokes', group: 'grip', label: 'Strokes to judge style', unit: 'strokes', kind: 'number', default: 5, min: 3, max: 20, step: 1, normal: [5, 8], integer: true, source: 'design', applies: 'now',
    explain: 'Strokes needed before the stroke style is called steady or not.' }),

  // Views
  S({ key: 'minForDrift', group: 'views', label: 'Strokes to check drift', unit: 'strokes', kind: 'number', default: 8, min: 4, max: 30, step: 1, normal: [6, 12], integer: true, source: 'design', applies: 'now',
    explain: 'Drift compares the first and second half of the session. Each half needs a few strokes to give a stable average.' }),
  S({ key: 'driftSdMultiple', group: 'views', label: 'Drift limit', unit: '× spread', kind: 'number', default: 1, min: 0.5, max: 3, step: 0.25, normal: [0.75, 1.5], source: 'design', applies: 'now',
    explain: 'A shift between halves larger than this many spreads counts as drift.' }),
  S({ key: 'lengthFitR2', group: 'views', label: 'Length to speed fit, minimum r²', unit: 'r²', kind: 'number', default: 0.3, min: 0.05, max: 0.9, step: 0.05, normal: [0.2, 0.5], source: 'design', applies: 'now',
    explain: 'The stroke length recommendation appears only if length explains at least this share of speed variation.' }),
  S({ key: 'lengthFitMin', group: 'views', label: 'Length to speed fit, minimum strokes', unit: 'strokes', kind: 'number', default: 5, min: 3, max: 20, step: 1, normal: [5, 8], integer: true, source: 'design', applies: 'now',
    explain: 'Strokes needed before the length and speed line is drawn.' }),
  S({ key: 'maxGhosts', group: 'views', label: 'Earlier strokes drawn', unit: 'strokes', kind: 'number', default: 11, min: 0, max: 30, step: 1, normal: [5, 15], integer: true, source: 'design', applies: 'now',
    explain: 'How many earlier strokes appear faintly behind the selected one in the path view.' }),
  S({ key: 'faceMagnify', group: 'views', label: 'Replay face angle magnification', unit: '×', kind: 'number', default: 8, min: 1, max: 30, step: 1, normal: [4, 12], source: 'design', applies: 'now',
    explain: 'The replay draws the face angle larger so a fraction of a degree is visible. This is a display factor only.' }),
  S({ key: 'heightErrorMm', group: 'views', label: 'Side view height error', unit: 'mm', kind: 'number', default: 3, min: 1, max: 10, step: 0.5, normal: [2, 5], source: 'measure', applies: 'now',
    explain: 'The error quoted under the side view. It was measured on simulated strokes only. Replace it with a value from real data.' }),
  S({ key: 'rosterDrop', group: 'views', label: 'Instructor: drop to flag', unit: 'points', kind: 'number', default: 10, min: 3, max: 30, step: 1, normal: [5, 15], source: 'design', applies: 'now',
    explain: 'A fall in overall score between sessions of at least this many points flags a player. Smaller values flag chance changes.' }),
  S({ key: 'compareDelta', group: 'views', label: 'Instructor: notable difference', unit: 'points', kind: 'number', default: 5, min: 1, max: 30, step: 1, normal: [3, 10], source: 'design', applies: 'now',
    explain: 'When two sessions are compared, a skill that differs by at least this many points is called out.' }),
  S({ key: 'rosterWeak', group: 'views', label: 'Instructor: weak skill below', unit: 'points', kind: 'number', default: 60, min: 30, max: 80, step: 1, normal: [50, 70], source: 'design', applies: 'now',
    explain: 'A skill scoring under this flags the player.' }),

  // Bluetooth
  S({ key: 'bleRateWarn', group: 'ble', label: 'Sample rate error, warn', unit: '%', kind: 'number', default: 1, min: 0.1, max: 10, step: 0.1, normal: [0.5, 2], source: 'design', applies: 'report', below: 'bleRateFail',
    explain: 'Difference between the measured and the set sample rate that earns a warning.' }),
  S({ key: 'bleRateFail', group: 'ble', label: 'Sample rate error, fail', unit: '%', kind: 'number', default: 3, min: 0.2, max: 20, step: 0.1, normal: [2, 5], source: 'design', applies: 'report',
    explain: 'Rate difference that fails the check.' }),
  S({ key: 'bleGapWarn', group: 'ble', label: 'Longest gap, warn', unit: 'ms', kind: 'number', default: 60, min: 10, max: 500, step: 5, normal: [40, 100], source: 'design', applies: 'report', below: 'bleGapFail',
    explain: 'Longest silence between notifications. A stroke lasts about a second, so a gap of 60 ms loses part of a phase.' }),
  S({ key: 'bleGapFail', group: 'ble', label: 'Longest gap, fail', unit: 'ms', kind: 'number', default: 150, min: 20, max: 1000, step: 5, normal: [100, 250], source: 'design', applies: 'report',
    explain: 'Gap that fails the check.' }),
  S({ key: 'bleJitterWarn', group: 'ble', label: 'Arrival jitter p95, warn', unit: 'ms', kind: 'number', default: 30, min: 5, max: 200, step: 1, normal: [20, 50], source: 'design', applies: 'report', below: 'bleJitterFail',
    explain: 'Delay up to one connection interval (7.5 to 30 ms) is normal. The time fit removes it. More means stalls.' }),
  S({ key: 'bleJitterFail', group: 'ble', label: 'Arrival jitter p95, fail', unit: 'ms', kind: 'number', default: 80, min: 10, max: 400, step: 1, normal: [60, 120], source: 'design', applies: 'report',
    explain: 'Jitter that fails the check.' }),
  S({ key: 'bleLostWarn', group: 'ble', label: 'Lost samples, warn', unit: 'samples', kind: 'number', default: 1, min: 0, max: 50, step: 1, normal: [0, 2], integer: true, source: 'design', applies: 'report', below: 'bleLostFail',
    explain: 'Samples missing from the stream. Any loss makes a gap in the stroke.' }),
  S({ key: 'bleLostFail', group: 'ble', label: 'Lost samples, fail', unit: 'samples', kind: 'number', default: 3, min: 1, max: 100, step: 1, normal: [2, 6], integer: true, source: 'design', applies: 'report',
    explain: 'Lost samples that fail the check.' }),
  S({ key: 'bleLagWarn', group: 'ble', label: 'UI lag p99, warn', unit: 'ms', kind: 'number', default: 30, min: 5, max: 200, step: 1, normal: [20, 50], source: 'design', applies: 'report', below: 'bleLagFail',
    explain: 'Delay in the app’s own screen thread. High values delay notification handling and add timing error.' }),
  S({ key: 'bleLagFail', group: 'ble', label: 'UI lag p99, fail', unit: 'ms', kind: 'number', default: 80, min: 10, max: 400, step: 1, normal: [60, 120], source: 'design', applies: 'report',
    explain: 'Lag that fails the check.' }),
  S({ key: 'bleSkipWarn', group: 'ble', label: 'Bytes skipped, warn', unit: 'bytes', kind: 'number', default: 1, min: 0, max: 100, step: 1, normal: [0, 2], integer: true, source: 'design', applies: 'report', below: 'bleSkipFail',
    explain: 'Bytes the packet parser had to discard to find a frame.' }),
  S({ key: 'bleSkipFail', group: 'ble', label: 'Bytes skipped, fail', unit: 'bytes', kind: 'number', default: 40, min: 2, max: 1000, step: 1, normal: [20, 80], integer: true, source: 'design', applies: 'report',
    explain: 'Skipped bytes that fail the check.' }),
  S({ key: 'pairRateWarn', group: 'ble', label: 'Two sensors, rate difference warn', unit: '%', kind: 'number', default: 0.3, min: 0.05, max: 5, step: 0.05, normal: [0.2, 0.5], source: 'design', applies: 'report', below: 'pairRateFail',
    explain: 'Difference between the two sensors’ sample rates. Each has its own clock, so the gap grows during a record.' }),
  S({ key: 'pairRateFail', group: 'ble', label: 'Two sensors, rate difference fail', unit: '%', kind: 'number', default: 1, min: 0.1, max: 10, step: 0.1, normal: [0.7, 2], source: 'design', applies: 'report',
    explain: 'Rate difference that fails the check.' }),
  S({ key: 'pairLagWarn', group: 'ble', label: 'Two sensors, time offset warn', unit: 'ms', kind: 'number', default: 5, min: 1, max: 50, step: 1, normal: [3, 8], source: 'design', applies: 'report', below: 'pairLagFail',
    explain: 'Offset between the two sensors’ time bases. At 2 m/s the head moves 2 mm per millisecond, so 5 ms is about 1 cm of grip position error.' }),
  S({ key: 'pairLagFail', group: 'ble', label: 'Two sensors, time offset fail', unit: 'ms', kind: 'number', default: 15, min: 2, max: 100, step: 1, normal: [10, 25], source: 'design', applies: 'report',
    explain: 'Offset that fails the check.' }),
  S({ key: 'pairMinCorr', group: 'ble', label: 'Minimum alignment correlation', unit: 'r', kind: 'number', default: 0.6, min: 0.2, max: 0.95, step: 0.05, normal: [0.5, 0.8], source: 'design', applies: 'report',
    explain: 'The two rotation curves must match at least this well for the offset to be trusted. Below it, the stroke has too little rotation to align on.' }),
]

export type SettingKey = string

export const BY_KEY: Record<string, SettingDef> = Object.fromEntries(SETTINGS.map((s) => [s.key, s]))

/** Values the code treats as fixed. Shown read-only so nothing is hidden. */
export interface FixedRow { label: string; value: string; explain: string; source: SourceKind }
export const FIXED: FixedRow[] = [
  { label: 'Ball diameter', value: '42.67 mm', explain: 'The smallest legal ball (1.680 in). Used for the start-line window.', source: 'rules' },
  { label: 'Hole diameter', value: '108 mm', explain: 'The cup is 4.25 in. Used for the start-line window.', source: 'rules' },
  { label: 'Gravity', value: '9.80665 m/s²', explain: 'Standard gravity. Converts sensor readings in g to m/s².', source: 'rules' },
  { label: 'Start-line window', value: 'atan((hole − ball) / 2 / distance)', explain: 'Half the gap between ball and hole at your putt distance. It follows from the putt distance, so it has no setting of its own.', source: 'rules' },
  { label: 'Demo shoulder pivot', value: '1.3 m', explain: 'Used only by the simulated demo to give the hands a realistic path. It does not affect real recordings.', source: 'design' },
]
