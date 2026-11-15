export interface SwarmPoint {
  id: string
  x: number
  y: number
}

/** Deterministic beeswarm: keep x, choose y near 0 so markers of the given diameter do not overlap. */
export function swarm(items: { id: string; x: number }[], diameter: number): SwarmPoint[] {
  const placed: SwarmPoint[] = []
  const order = [...items].sort((a, b) => a.x - b.x)
  for (const it of order) {
    const cands = [0]
    for (let k = 1; k < 40; k++) cands.push(k * diameter * 0.5, -k * diameter * 0.5)
    const y = cands.find((c) => placed.every((p) => Math.hypot(p.x - it.x, p.y - c) >= diameter)) ?? 0
    placed.push({ id: it.id, x: it.x, y })
  }
  return items.map((i) => placed.find((p) => p.id === i.id)!)
}
