import type { SessionOut } from '../contract/types'
import fixture from '../fixtures/demo-session.json'
import { sessionConsistency } from '../lib/consistency'
import { compareSessions } from '../lib/roster'
import { VerticalPath, GripCard, LengthSpeedPlot, RunChart, StrokeReplay, CompareTable, RosterList, ConsistencyRadar, ConsistencyTable, FaceVsPathScatter, TrendSparklines, CupView, FaceCurve, FaceGauge, OverheadPath, PaceBar, ProfileStrips, SetupImpactCard, StrokeStrip, TempoBars, type CupPoint, type DeltaRowData, type StripItem } from '../visuals'
import { paceBandSpeeds } from '../lib/drift'
import { lengthSpeedPoints, runPoints, radarAxes, scatterPoints, setupImpactRows } from './selectors'
import './layouts.css'

const data = fixture as unknown as SessionOut
const one = data.strokes[11]
const rest = data.strokes.slice(0, 11)
const rowsFor = (over: Partial<DeltaRowData>[]): DeltaRowData[] => setupImpactRows(one, data.setup).map((r, i) => ({ ...r, ...over[i] }))

const full = sessionConsistency(data.strokes, data.setup)
const few = sessionConsistency(data.strokes.slice(0, 3), data.setup)
const sp = scatterPoints(data.strokes)
const sc = { faceWeight: data.setup.face_weight, toleranceDeg: data.setup.make_tolerance_deg }
const good = full.axes.map((a) => ({ key: a.key, label: a.label, score: 90 }))
const bad = full.axes.map((a, i) => ({ key: a.key, label: a.label, score: 35 + i * 4 }))

const rowsR = compareSessions(full, few)
const rowsSame = compareSessions(full, full)

const needed = data.strokes[0].derived.head_speed_needed_m_s
const lsp = lengthSpeedPoints(data.strokes)
const lsBand = paceBandSpeeds(needed, data.setup.distance_m, data.setup.pace_tolerance_m)
const faceRun = runPoints(data.strokes, 'face_yaw_impact_deg')
const drifting = faceRun.map((p, i) => ({ ...p, value: p.value + i * 0.15 }))
const flatLen = lsp.map((p) => ({ ...p, lengthMm: 100 }))

const cup = { cupDiameterMm: 108, ballDiameterMm: 42.67 }
const pts = (v: number[]): CupPoint[] => v.map((m, i) => ({ id: `g${i}`, missMm: m, valid: true }))
const strip = (v: [number, 'good' | 'near' | 'miss' | 'invalid'][]): StripItem[] =>
  v.map(([m, s], i) => ({ id: `t${i}`, label: String(i + 1), status: s, missMm: m }))

function Variant({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="pl-card pl-variant">
      <small>{name}</small>
      {children}
    </div>
  )
}

/** Component gallery. Every visual in its edge cases, with no engine or store involved. */
export function Gallery() {
  return (
    <main className="pl-gallery">
      <section>
        <h2>CupView</h2>
        <div className="pl-variants">
          <Variant name="Empty"><CupView points={[]} {...cup} /></Variant>
          <Variant name="Tight group, centred"><CupView points={pts([-8, -3, 2, 5, 9, 12, -12])} {...cup} /></Variant>
          <Variant name="Wide spread"><CupView points={pts([-90, -55, -30, -8, 20, 48, 75, 110])} selectedId="g3" {...cup} /></Variant>
          <Variant name="Off the edge of the view"><CupView points={pts([-400, 400, 0])} {...cup} /></Variant>
          <Variant name="Invalid stroke">
            <CupView points={[...pts([10, -20]), { id: 'bad', missMm: 5, valid: false }]} {...cup} />
          </Variant>
        </div>
      </section>
      <section>
        <h2>FaceGauge</h2>
        <div className="pl-variants">
          <Variant name="Waiting"><FaceGauge valueDeg={null} zoneDeg={0.75} /></Variant>
          <Variant name="Square"><FaceGauge valueDeg={0.02} zoneDeg={0.75} meanDeg={0.1} history={[0.2, -0.3, 0.1]} /></Variant>
          <Variant name="0.9° right"><FaceGauge valueDeg={-0.9} zoneDeg={0.75} meanDeg={-0.2} history={[-0.5, 0.3, -0.9, 0.4]} /></Variant>
          <Variant name="Beyond the dial"><FaceGauge valueDeg={5} zoneDeg={0.75} /></Variant>
        </div>
      </section>
      <section>
        <h2>TempoBars</h2>
        <div className="pl-variants">
          <Variant name="Empty"><TempoBars backMs={null} forwardMs={null} band={[1.8, 2.2]} /></Variant>
          <Variant name="In range"><TempoBars backMs={640} forwardMs={320} band={[1.8, 2.2]} /></Variant>
          <Variant name="Backswing long"><TempoBars backMs={900} forwardMs={300} band={[1.8, 2.2]} /></Variant>
          <Variant name="Backswing short"><TempoBars backMs={380} forwardMs={310} band={[1.8, 2.2]} /></Variant>
        </div>
      </section>
      <section>
        <h2>PaceBar</h2>
        <div className="pl-variants">
          <Variant name="Empty"><PaceBar errorM={null} /></Variant>
          <Variant name="On target"><PaceBar errorM={0.02} /></Variant>
          <Variant name="60 cm long"><PaceBar errorM={0.6} /></Variant>
          <Variant name="2.3 m short"><PaceBar errorM={-2.3} /></Variant>
        </div>
      </section>
      <section>
        <h2>StrokeStrip</h2>
        <div className="pl-variants">
          <Variant name="Empty"><StrokeStrip items={[]} /></Variant>
          <Variant name="Mixed"><StrokeStrip items={strip([[5, 'good'], [-40, 'near'], [70, 'miss'], [0, 'invalid'], [-10, 'good']])} selectedId="t2" /></Variant>
          <Variant name="Forty strokes"><StrokeStrip items={strip(Array.from({ length: 40 }, (_, i) => [((i * 37) % 90) - 45, i % 7 === 0 ? 'invalid' : 'good'] as [number, 'good' | 'invalid']))} /></Variant>
        </div>
      </section>
      <section>
        <h2>SetupImpactCard</h2>
        <div className="pl-variants">
          <Variant name="Real stroke"><SetupImpactCard rows={setupImpactRows(one, data.setup)} /></Variant>
          <Variant name="Inside the zone"><SetupImpactCard rows={rowsFor([{ impact: 0.2, top: 0.8, tone: 'good', line: 'Turned 0.2° left since set-up' }])} /></Variant>
          <Variant name="Far outside, off the scale"><SetupImpactCard rows={rowsFor([{ impact: -5, top: 2, tone: 'miss', line: 'Turned 5.0° right since set-up' }, { impact: 4, tone: 'near' }])} /></Variant>
          <Variant name="Invalid stroke"><SetupImpactCard rows={rowsFor([{ tone: 'invalid' }, { tone: 'invalid' }, { tone: 'invalid' }])} /></Variant>
          <Variant name="Empty"><SetupImpactCard rows={[]} /></Variant>
        </div>
      </section>
      <section>
        <h2>ProfileStrips</h2>
        <div className="pl-variants">
          <Variant name="One stroke"><ProfileStrips series={one.series} phases={one.phases} caption="Smooth. About your usual" /></Variant>
          <Variant name="Against 11 other strokes"><ProfileStrips series={one.series} phases={one.phases} others={rest.map((r) => r.series)} caption="Smoother than usual (18% less jerk)" /></Variant>
          <Variant name="Stutter caption"><ProfileStrips series={data.strokes[1].series} phases={data.strokes[1].phases} caption="Stutter: 2 speed peaks in the forward stroke" /></Variant>
        </div>
      </section>
      <section>
        <h2>FaceCurve</h2>
        <div className="pl-variants">
          <Variant name="One stroke"><FaceCurve t_ms={one.series.t_ms} yaw_deg={one.series.face_yaw_deg} phases={one.phases} /></Variant>
          <Variant name="Against other strokes"><FaceCurve t_ms={one.series.t_ms} yaw_deg={one.series.face_yaw_deg} phases={one.phases} others={rest.map((r) => ({ t_ms: r.series.t_ms, yaw_deg: r.series.face_yaw_deg }))} /></Variant>
        </div>
      </section>
      <section>
        <h2>OverheadPath</h2>
        <div className="pl-variants">
          <Variant name="One stroke, automatic scale"><OverheadPath series={one.series} phases={one.phases} faceYawImpactDeg={one.metrics.face_yaw_impact_deg} /></Variant>
          <Variant name="Against other strokes, automatic scale"><OverheadPath series={one.series} phases={one.phases} faceYawImpactDeg={one.metrics.face_yaw_impact_deg} others={rest.map((r) => r.series)} /></Variant>
          <Variant name="True scale, ×1"><OverheadPath series={one.series} phases={one.phases} faceYawImpactDeg={one.metrics.face_yaw_impact_deg} exaggeration={1} /></Variant>
        </div>
      </section>
      <section>
        <h2>VerticalPath</h2>
        <div className="pl-variants">
          <Variant name="Session stroke, others behind"><VerticalPath series={{ t_ms: one.series.t_ms, x_mm: one.series.x_mm, z_mm: one.series.z_mm! }} phases={one.phases} liftTopMm={one.metrics.lift_top_mm} others={data.strokes.slice(0, 6).filter((s) => s.id !== one.id).map((s) => ({ t_ms: s.series.t_ms, x_mm: s.series.x_mm, z_mm: s.series.z_mm! }))} /></Variant>
          <Variant name="Flat stroke"><VerticalPath series={{ t_ms: one.series.t_ms, x_mm: one.series.x_mm, z_mm: one.series.z_mm!.map(() => 0) }} phases={one.phases} liftTopMm={0.2} /></Variant>
          <Variant name="Estimate below set-up"><VerticalPath series={{ t_ms: one.series.t_ms, x_mm: one.series.x_mm, z_mm: one.series.z_mm!.map((z) => -Math.abs(z) / 3) }} phases={one.phases} liftTopMm={-4} /></Variant>
        </div>
      </section>
      <section>
        <h2>GripCard</h2>
        <div className="pl-variants">
          <Variant name="Shoulder rock, session"><GripCard ratio={one.metrics.handle_head_ratio} others={data.strokes.slice(0, 11).map((s) => s.metrics.handle_head_ratio)} swingDeg={one.metrics.shaft_swing_deg} lossPct={one.metrics.handle_speed_loss_pct} gapDeg={one.metrics.grip_head_angle_gap_deg} /></Variant>
          <Variant name="Arms push, hands slow, sensors disagree"><GripCard ratio={0.95} others={[0.9, 0.97, 1, 0.92, 0.94]} swingDeg={0.4} lossPct={22} gapDeg={2.6} /></Variant>
          <Variant name="Wrist hinge, too few strokes"><GripCard ratio={0.08} others={[0.1]} swingDeg={12} lossPct={8} gapDeg={0.3} /></Variant>
          <Variant name="Off scale (negative and above 1)"><GripCard ratio={-0.4} others={[1.5, 0.3]} swingDeg={20} lossPct={0} gapDeg={0} /></Variant>
        </div>
      </section>
      <section>
        <h2>RunChart</h2>
        <div className="pl-variants">
          <Variant name="Face, session"><RunChart points={faceRun} label="Face at impact" unit="°" side selectedId={faceRun[11]?.id} /></Variant>
          <Variant name="Drifting"><RunChart points={drifting} label="Face at impact" unit="°" side /></Variant>
          <Variant name="Tempo with reference band"><RunChart points={runPoints(data.strokes, 'tempo_ratio')} label="Tempo ratio" unit="" digits={2} reference={data.setup.tempo_band} /></Variant>
          <Variant name="Too few for drift"><RunChart points={faceRun.slice(0, 4)} label="Face at impact" unit="°" side /></Variant>
          <Variant name="One stroke"><RunChart points={faceRun.slice(0, 1)} label="Face at impact" unit="°" side /></Variant>
          <Variant name="Empty"><RunChart points={[]} label="Face at impact" unit="°" /></Variant>
        </div>
      </section>
      <section>
        <h2>LengthSpeedPlot</h2>
        <div className="pl-variants">
          <Variant name="Session"><LengthSpeedPlot points={lsp} neededMs={needed} band={lsBand} distanceM={data.setup.distance_m} selectedId={lsp[11]?.id} /></Variant>
          <Variant name="Length does not change speed"><LengthSpeedPlot points={flatLen} neededMs={needed} band={lsBand} distanceM={data.setup.distance_m} /></Variant>
          <Variant name="Too few strokes"><LengthSpeedPlot points={lsp.slice(0, 3)} neededMs={needed} band={lsBand} distanceM={data.setup.distance_m} /></Variant>
        </div>
      </section>
      <section>
        <h2>StrokeReplay</h2>
        <div className="pl-variants">
          <Variant name="Session stroke, hands shown"><StrokeReplay series={one.series} phases={one.phases} hands={one.series.grip_x_mm && one.series.grip_y_mm ? { x_mm: one.series.grip_x_mm, y_mm: one.series.grip_y_mm } : null} /></Variant>
          <Variant name="Head sensor only"><StrokeReplay series={one.series} phases={one.phases} /></Variant>
        </div>
      </section>
      <section>
        <h2>FaceVsPathScatter</h2>
        <div className="pl-variants">
          <Variant name="Session"><FaceVsPathScatter points={sp} selectedId={sp[11]?.id} {...sc} /></Variant>
          <Variant name="Too few strokes"><FaceVsPathScatter points={sp.slice(0, 2)} {...sc} /></Variant>
          <Variant name="Off scale and empty band">
            <FaceVsPathScatter points={[...sp.slice(0, 6), { id: 'far', pathDeg: 40, faceDeg: -35 }]} {...sc} />
          </Variant>
        </div>
      </section>
      <section>
        <h2>ConsistencyRadar</h2>
        <div className="pl-variants">
          <Variant name="Session against a worse last session"><ConsistencyRadar axes={radarAxes(full)} previous={bad} /></Variant>
          <Variant name="All on target"><ConsistencyRadar axes={good} /></Variant>
          <Variant name="Too few strokes (null scores)"><ConsistencyRadar axes={radarAxes(few)} /></Variant>
        </div>
      </section>
      <section>
        <h2>ConsistencyTable</h2>
        <div className="pl-variants">
          <Variant name="Session"><ConsistencyTable axes={full.axes} overall={full.overall} n={full.n} /></Variant>
          <Variant name="Too few strokes"><ConsistencyTable axes={few.axes} overall={few.overall} n={few.n} /></Variant>
        </div>
      </section>
      <section>
        <h2>TrendSparklines</h2>
        <div className="pl-variants">
          <Variant name="Improving, with a gap">
            <TrendSparklines labels={['S1', 'S2', 'S3', 'S4', 'S5', 'S6']} rows={[
              { key: 'o', label: 'Overall', values: [38, 49, 55, 68, 74, 83] },
              { key: 'f', label: 'Face', values: [30, 45, null, 66, 80, 85] },
              { key: 'p', label: 'Pace', values: [70, 66, 72, 69, 71, 70] },
            ]} />
          </Variant>
          <Variant name="One session"><TrendSparklines labels={['S1']} rows={[{ key: 'o', label: 'Overall', values: [62] }]} /></Variant>
          <Variant name="No history"><TrendSparklines labels={[]} rows={[]} /></Variant>
        </div>
      </section>
      <section>
        <h2>RosterList</h2>
        <div className="pl-variants">
          <Variant name="Mixed group">
            <RosterList selectedId="b" rows={[
              { id: 'a', name: 'Player A', latestLabel: 'S4', overall: 38, change: -12, weakestLabel: 'Face', weakestScore: 21, attention: 'drop' },
              { id: 'b', name: 'Player B', latestLabel: 'S4', overall: 55, change: 2, weakestLabel: 'Pace', weakestScore: 40, attention: 'weak' },
              { id: 'c', name: 'Player C', latestLabel: 'S4', overall: 86, change: 6, weakestLabel: 'Loft', weakestScore: 72, attention: 'none' },
              { id: 'd', name: 'Player D', latestLabel: 'S1', overall: null, change: null, attention: 'none' },
            ]} />
          </Variant>
          <Variant name="Empty"><RosterList rows={[]} /></Variant>
        </div>
      </section>
      <section>
        <h2>CompareTable</h2>
        <div className="pl-variants">
          <Variant name="Session against one with too few strokes"><CompareTable rows={rowsR} nameA="Player A, S4" nameB="Player B, S1" /></Variant>
          <Variant name="Same session twice"><CompareTable rows={rowsSame} nameA="Player A, S4" nameB="Player A, S4" /></Variant>
        </div>
      </section>
    </main>
  )
}
