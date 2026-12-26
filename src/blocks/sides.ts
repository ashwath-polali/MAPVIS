import type { Plate } from './draw/ground.ts'
import type { Floor } from './draw/joins.ts'
import type { Line, Pt } from './draw/lines.ts'

/** the ground of a drawing, as far as stairs, bridges and docks care */
export interface Ground { plates: Plate[]; floor: Floor; /** is there no river and no pond at a spot */ dry?(x: number, y: number): boolean }

/** the closest spot on the side of a floor, and which way is off it */
export interface Edge { q: Pt; out: Pt; far: number; plate: Plate }

export const go = (p: Pt, d: Pt, k: number): Pt => [p[0] + d[0] * k, p[1] + d[1] * k]
export const isLand = (q: Plate) => q.b.kind !== 'dock'
/** can Thor walk on it */
export const walks = (b: { kind: string; walk?: boolean }) => b.walk ?? ['land', 'ledge', 'plaza', 'quay', 'beach'].includes(b.kind)
export const walked = (q: Plate) => walks(q.b)

/** the closest spot on the edge of every floor. with `front` only on the sides that somebody can see */
export function edges(near: Pt, plates: Plate[], front = false): Edge[] {
  return plates.filter(isLand).map((plate) => {
    const p = plate.p, n = p.length
    let best = { q: p[0], far: Infinity }
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.min(1, Math.max(0, ((near[0] - a[0]) * dx + (near[1] - a[1]) * dy) / Math.max(1e-9, dx * dx + dy * dy)))
      if (front && dy <= dx) continue
      const q: Pt = [a[0] + dx * t, a[1] + dy * t], far = Math.hypot(near[0] - q[0], near[1] - q[1])
      if (far < best.far) best = { q, far }
    }
    return { ...best, plate, out: outOf(p, best.q) }
  })
}

/** straight off an outline at a spot, as if it had no small bumps */
function outOf(p: Line, q: Pt): Pt {
  let x = 0, y = 0
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(long / 0.4))
    for (let k = 0; k < n; k++) {
      const m = go(a, [b[0] - a[0], b[1] - a[1]], (k + 0.5) / n)
      if (Math.hypot(m[0] - q[0], m[1] - q[1]) < 1.6) {
        x += (b[1] - a[1]) / n
        y -= (b[0] - a[0]) / n
      }
    }
  }
  const long = Math.hypot(x, y) || 1, out: Pt = [x / long, y / long], way = Math.round(Math.atan2(out[1], out[0]) / (Math.PI / 2)) * (Math.PI / 2)
  const straight: Pt = [Math.round(Math.cos(way)), Math.round(Math.sin(way))]
  return out[0] * straight[0] + out[1] * straight[1] > 0.94 ? straight : out
}
