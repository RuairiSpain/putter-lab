import type { Glyph, LabTile } from '../lib/lab'

const ANGLE_X = 4
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** The small picture on a tile. 80 by 44, drawn with the tile's colour. Angles are exaggerated so a degree or two can be seen. */
function Pic({ g }: { g: Glyph }) {
  switch (g.kind) {
    case 'angle': {
      const a = clamp(g.deg * ANGLE_X, -40, 40)
      return (
        <svg viewBox="0 0 80 44" aria-hidden="true">
          <line x1="6" x2="74" y1="22" y2="22" className="pl-g-ref" />
          <line x1="40" x2="40" y1="6" y2="38" className="pl-g-ref" />
          <g transform={`rotate(${-a} 40 22)`}><line x1="40" x2="40" y1="4" y2="40" className="pl-g-main" /><rect x="34" y="8" width="6" height="28" rx="1.5" className="pl-g-head" /></g>
        </svg>
      )
    }
    case 'slope': {
      const a = clamp(g.deg * ANGLE_X, -40, 40)
      return (
        <svg viewBox="0 0 80 44" aria-hidden="true">
          <line x1="6" x2="74" y1="22" y2="22" className="pl-g-ref" />
          <g transform={`rotate(${-a} 40 22)`}><line x1="8" x2="72" y1="22" y2="22" className="pl-g-main" /><polygon points="72,22 64,18 64,26" className="pl-g-fill" /></g>
        </svg>
      )
    }
    case 'arc': {
      const k = clamp(g.deg, 0, 30) * 0.7
      const ky = g.yours == null ? null : clamp(g.yours, 0, 30) * 0.7
      return (
        <svg viewBox="0 0 80 44" aria-hidden="true">
          <line x1="6" x2="74" y1="36" y2="36" className="pl-g-ref" />
          {ky != null && <path d={`M8 36 Q40 ${36 - ky * 2} 72 36`} className="pl-g-ref" fill="none" />}
          <path d={`M8 36 Q40 ${36 - k * 2} 72 36`} className="pl-g-main" fill="none" />
        </svg>
      )
    }
    case 'bars': {
      const m = Math.max(g.back, g.fwd, 0.01)
      return (
        <svg viewBox="0 0 80 44" aria-hidden="true">
          <rect x="6" y="9" width={clamp((g.back / m) * 68, 2, 68)} height="10" rx="3" className="pl-g-back" />
          <rect x="6" y="26" width={clamp((g.fwd / m) * 68, 2, 68)} height="10" rx="3" className="pl-g-main-fill" />
        </svg>
      )
    }
    case 'height': {
      const y = (cm: number) => clamp(30 - cm * 10, 6, 40)
      return (
        <svg viewBox="0 0 80 44" aria-hidden="true">
          <line x1="6" x2="74" y1="30" y2="30" className="pl-g-ref" />
          <line x1="26" x2="26" y1="30" y2={y(g.impactCm)} className="pl-g-main" />
          <circle cx="26" cy={y(g.impactCm)} r="3.5" className="pl-g-fill" />
          <line x1="54" x2="54" y1="30" y2={y(g.peakCm)} className="pl-g-main" strokeDasharray="3 3" />
          <circle cx="54" cy={y(g.peakCm)} r="3.5" className="pl-g-fill" />
        </svg>
      )
    }
    case 'rate': {
      const dir = g.dps >= 0 ? -1 : 1
      return (
        <svg viewBox="0 0 80 44" aria-hidden="true">
          <path d="M22 30 A18 18 0 0 1 58 30" className="pl-g-main" fill="none" />
          <polygon points={dir < 0 ? '16,30 28,32 20,22' : '64,30 52,32 60,22'} className="pl-g-fill" />
        </svg>
      )
    }
    case 'roll': {
      const w = clamp((g.rollM / Math.max(0.1, g.aimM)) * 40, 2, 68)
      return (
        <svg viewBox="0 0 80 44" aria-hidden="true">
          <line x1="6" x2="74" y1="22" y2="22" className="pl-g-ref" />
          <line x1="6" x2={6 + w} y1="22" y2="22" className="pl-g-main" strokeWidth="5" />
          <line x1="46" x2="46" y1="10" y2="34" className="pl-g-ref" strokeDasharray="0" />
          <circle cx={6 + w} cy="22" r="4" className="pl-g-ball" />
        </svg>
      )
    }
    case 'smooth':
      return (
        <svg viewBox="0 0 80 44" aria-hidden="true">
          {g.ok
            ? <path d="M6 30 C26 30 28 12 40 14 S60 30 74 12" className="pl-g-main" fill="none" />
            : <path d="M6 30 C20 28 24 14 32 14 L36 32 L42 10 L48 30 C60 28 66 14 74 12" className="pl-g-main" fill="none" />}
        </svg>
      )
  }
}

/** The scorecard: a grid of small tiles, each with a picture, one number and a light. */
export function LabGrid({ tiles }: { tiles: LabTile[] }) {
  return (
    <div className="pl-lab" role="list" aria-label="Scorecard">
      {tiles.map((t) => (
        <div key={t.id} className="pl-lab-tile" role="listitem" data-state={t.status} data-id={t.id}>
          <div className="pl-lab-head">
            <span className="pl-lab-title">{t.title}</span>
            <span className="pl-lab-dot" data-state={t.status} role="img" aria-label={t.status === 'ok' ? 'In range' : t.status === 'out' ? 'Out of range' : 'No target'} />
          </div>
          <div className="pl-lab-pic"><Pic g={t.glyph} /></div>
          <div className="pl-lab-value">{t.value}</div>
          {t.sub && <div className="pl-lab-sub">{t.sub}</div>}
        </div>
      ))}
    </div>
  )
}
