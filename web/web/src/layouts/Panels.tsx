import { useMemo, useState, type ReactNode } from 'react'
import { sessionConsistency } from '../lib/consistency'
import { median } from '../lib/series'
import { tv } from '../settings/tuning'
import { smoothLine } from '../lib/translate'
import { useSession } from '../state/sessionStore'
import { VerticalPath, GripCard, LengthSpeedPlot, RunChart, StrokeReplay, ConsistencyRadar, ConsistencyTable, CupView, FaceVsPathScatter, TrendSparklines, FaceCurve, FaceGauge, OverheadPath, PaceBar, ProfileStrips, SetupImpactCard, StrokeStrip, TempoBars } from '../visuals'
import { StrokeReadout } from './StrokeReadout'
import { paceBandSpeeds } from '../lib/drift'
import { hasGrip } from '../lib/grip'
import { RUN_METRICS, lengthSpeedPoints, runPoints, cupPoints, faceZoneDeg, radarAxes, scatterPoints, setupImpactRows, stripItems, trendRows } from './selectors'

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="pl-card">
      <h3>{title}</h3>
      {children}
    </section>
  )
}

/** Container components: read the store, pass plain props to the visuals. */
export function CupPanel() {
  const { strokes, setup, selectedId, select } = useSession((s) => s)
  if (!setup) return <Card title="Cup view"><div className="pl-empty">Waiting for data</div></Card>
  return (
    <Card title={`Cup view, ${setup.distance_m.toFixed(1)} m`}>
      <CupView points={cupPoints(strokes)} selectedId={selectedId} onSelect={select}
               cupDiameterMm={setup.cup_diameter_mm} ballDiameterMm={setup.ball_diameter_mm} />
    </Card>
  )
}

export function FacePanel() {
  const { strokes, setup, selectedId } = useSession((s) => s)
  if (!setup) return <Card title="Face at impact"><div className="pl-empty">Waiting for data</div></Card>
  const valid = strokes.filter((s) => s.valid)
  const sel = strokes.find((s) => s.id === selectedId)
  const yaws = valid.map((s) => s.metrics.face_yaw_impact_deg)
  const mean = yaws.length ? yaws.reduce((a, b) => a + b, 0) / yaws.length : undefined
  return (
    <Card title="Face at impact">
      <FaceGauge valueDeg={sel ? sel.metrics.face_yaw_impact_deg : null} meanDeg={mean} history={yaws}
                 zoneDeg={faceZoneDeg(setup)} />
    </Card>
  )
}

export function TempoPanel() {
  const { strokes, setup, selectedId } = useSession((s) => s)
  const sel = strokes.find((s) => s.id === selectedId)
  return (
    <Card title="Tempo">
      <TempoBars backMs={sel?.metrics.backswing_time_ms ?? null} forwardMs={sel?.metrics.forward_time_ms ?? null}
                 band={(setup?.tempo_band ?? [1.8, 2.2]) as [number, number]} />
    </Card>
  )
}

export function PacePanel() {
  const { strokes, selectedId } = useSession((s) => s)
  const sel = strokes.find((s) => s.id === selectedId)
  return (
    <Card title="Pace">
      <PaceBar errorM={sel ? sel.derived.pace_error_m : null} />
    </Card>
  )
}

export function StripPanel() {
  const { strokes, setup, selectedId, select } = useSession((s) => s)
  return (
    <Card title="Strokes">
      <StrokeStrip items={setup ? stripItems(strokes, setup) : []} selectedId={selectedId} onSelect={select} />
    </Card>
  )
}

export function ReadoutPanel() {
  const { strokes, setup, selectedId } = useSession((s) => s)
  const sel = strokes.find((s) => s.id === selectedId)
  return (
    <Card title="What happened">
      {sel && setup ? <StrokeReadout stroke={sel} setup={setup} /> : <div className="pl-empty">Take a stroke</div>}
    </Card>
  )
}


function useSelected() {
  const { strokes, setup, selectedId } = useSession((s) => s)
  const sel = strokes.find((s) => s.id === selectedId)
  const others = strokes.filter((s) => s.valid && s.id !== selectedId).slice(-Math.max(0, tv('maxGhosts')))
  return { strokes, setup, sel, others }
}

export function SetupImpactPanel() {
  const { setup, sel } = useSelected()
  return (
    <Card title="Set-up vs impact">
      {sel && setup ? <SetupImpactCard rows={setupImpactRows(sel, setup)} /> : <div className="pl-empty">Take a stroke</div>}
    </Card>
  )
}

export function ProfilePanel() {
  const { strokes, sel, others } = useSelected()
  if (!sel) return <Card title="Speed, acceleration, jerk"><div className="pl-empty">Take a stroke</div></Card>
  const med = median(strokes.filter((s) => s.valid).map((s) => s.metrics.jerk_norm_forward))
  return (
    <Card title="Speed, acceleration, jerk">
      <ProfileStrips series={sel.series} phases={sel.phases} others={others.map((o) => o.series)}
                     caption={smoothLine(sel.metrics.jerk_norm_forward, med, sel.metrics.speed_peaks_forward)} />
    </Card>
  )
}

export function PathPanel() {
  const { setup, sel, others } = useSelected()
  if (!sel || !setup) return <Card title="Stroke path"><div className="pl-empty">Take a stroke</div></Card>
  return (
    <Card title="Stroke path from above">
      <OverheadPath series={sel.series} phases={sel.phases} faceYawImpactDeg={sel.metrics.face_yaw_impact_deg}
                    others={others.map((o) => o.series)} ballDiameterMm={setup.ball_diameter_mm} />
    </Card>
  )
}

export function FaceCurvePanel() {
  const { sel, others } = useSelected()
  if (!sel) return <Card title="Face angle through the stroke"><div className="pl-empty">Take a stroke</div></Card>
  return (
    <Card title="Face angle through the stroke">
      <FaceCurve t_ms={sel.series.t_ms} yaw_deg={sel.series.face_yaw_deg} phases={sel.phases}
                 others={others.map((o) => ({ t_ms: o.series.t_ms, yaw_deg: o.series.face_yaw_deg }))} />
    </Card>
  )
}

function useConsistency() {
  const { strokes, setup, history } = useSession((s) => s)
  const now = useMemo(() => (setup ? sessionConsistency(strokes, setup) : null), [strokes, setup])
  const prev = useMemo(() => {
    const last = history.at(-1)
    return last ? sessionConsistency(last.strokes, last.setup) : null
  }, [history])
  return { now, prev, setup, strokes, history }
}

export function RadarPanel() {
  const { now, prev } = useConsistency()
  if (!now) return <Card title="Consistency"><div className="pl-empty">Waiting for data</div></Card>
  return (
    <Card title="Consistency by skill">
      <ConsistencyRadar axes={radarAxes(now)} previous={prev ? radarAxes(prev) : undefined} />
    </Card>
  )
}

export function ScorePanel() {
  const { now } = useConsistency()
  if (!now) return <Card title="Scores"><div className="pl-empty">Waiting for data</div></Card>
  return (
    <Card title="Scores">
      <ConsistencyTable axes={now.axes} overall={now.overall} n={now.n} />
    </Card>
  )
}

export function ScatterPanel() {
  const { strokes, setup } = useConsistency()
  const { selectedId, select } = useSession((s) => s)
  if (!setup) return <Card title="Face against path"><div className="pl-empty">Waiting for data</div></Card>
  return (
    <Card title="Face against path">
      <FaceVsPathScatter points={scatterPoints(strokes)} selectedId={selectedId} onSelect={select}
                         faceWeight={setup.face_weight} toleranceDeg={setup.make_tolerance_deg} />
    </Card>
  )
}

export function TrendsPanel() {
  const { history } = useConsistency()
  return (
    <Card title="Score by session">
      <TrendSparklines rows={trendRows(history)} labels={history.map((h) => h.label)} />
    </Card>
  )
}

export function RunChartPanel() {
  const { strokes, setup } = useSelected()
  const { selectedId, select } = useSession((s) => s)
  const [key, setKey] = useState(RUN_METRICS[0].key)
  const metrics = RUN_METRICS.filter((r) => strokes.some((s) => Number.isFinite(s.metrics[r.key])))
  const m = metrics.find((r) => r.key === key) ?? metrics[0] ?? RUN_METRICS[0]
  const reference = m.key === 'tempo_ratio' ? setup?.tempo_band : m.key === 'dynamic_loft_deg' ? setup?.dynamic_loft_band_deg : undefined
  return (
    <Card title="Stroke by stroke">
      <select className="pl-select" value={key} aria-label="Metric" onChange={(e) => setKey(e.target.value)}>
        {metrics.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
      </select>
      <RunChart points={runPoints(strokes, m.key)} label={m.label} unit={m.unit} digits={m.digits} side={m.side} reference={reference} selectedId={selectedId} onSelect={select} />
    </Card>
  )
}

export function LengthSpeedPanel() {
  const { strokes, setup, sel } = useSelected()
  const { selectedId, select } = useSession((s) => s)
  const needed = strokes.find((s) => Number.isFinite(s.derived.head_speed_needed_m_s))?.derived.head_speed_needed_m_s
  if (!setup || needed == null) return <Card title="Length against speed"><div className="pl-empty">Waiting for data</div></Card>
  return (
    <Card title="Length against speed">
      <LengthSpeedPlot points={lengthSpeedPoints(strokes)} neededMs={needed} band={paceBandSpeeds(needed, setup.distance_m, setup.pace_tolerance_m)}
                       distanceM={setup.distance_m} selectedId={sel?.id ?? selectedId} onSelect={select} />
    </Card>
  )
}

export function ReplayPanel() {
  const { sel, setup } = useSelected()
  return (
    <Card title="Replay">
      {sel && sel.series.t_ms.length > 1 ? <StrokeReplay series={sel.series} phases={sel.phases} ballDiameterMm={setup?.ball_diameter_mm}
          hands={sel.series.grip_x_mm && sel.series.grip_y_mm ? { x_mm: sel.series.grip_x_mm, y_mm: sel.series.grip_y_mm } : null} /> : <div className="pl-empty">Take a stroke</div>}
    </Card>
  )
}

export function GripPanel() {
  const { sel, others } = useSelected()
  if (!sel) return <Card title="Hands and grip"><div className="pl-empty">Take a stroke</div></Card>
  if (!hasGrip(sel)) return <Card title="Hands and grip"><div className="pl-empty">No grip sensor on this stroke. Fit one on the shaft to see how the hands move.</div></Card>
  const m = sel.metrics
  return (
    <Card title="Hands and grip">
      <GripCard ratio={m.handle_head_ratio} others={others.filter(hasGrip).map((o) => o.metrics.handle_head_ratio)}
                swingDeg={m.shaft_swing_deg} lossPct={m.handle_speed_loss_pct} gapDeg={m.grip_head_angle_gap_deg} />
    </Card>
  )
}

export function VerticalPathPanel() {
  const { sel, others, setup } = useSelected()
  const has = (x: typeof sel) => !!x?.series.z_mm && Number.isFinite(x.metrics.lift_top_mm)
  if (!sel || !has(sel)) return <Card title="Stroke path from the side"><div className="pl-empty">{sel ? 'No height data for this stroke' : 'Take a stroke'}</div></Card>
  const side = (x: NonNullable<typeof sel>) => ({ t_ms: x.series.t_ms, x_mm: x.series.x_mm, z_mm: x.series.z_mm! })
  return (
    <Card title="Stroke path from the side">
      <VerticalPath series={side(sel)} phases={sel.phases} liftTopMm={sel.metrics.lift_top_mm} others={others.filter(has).map(side)} ballDiameterMm={setup?.ball_diameter_mm} />
    </Card>
  )
}
