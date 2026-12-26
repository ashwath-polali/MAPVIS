import type { Pt } from '../draw/lines.ts'
import { STEP, under } from '../draw/space.ts'
import type { Block } from '../plan.ts'

export type Outline = Pick<Block, 'box' | 'round' | 'shape'>

/** a circle with this radius is so many pixels wide and high on the screen */
const ROUND = STEP * Math.SQRT2
const to = (step: number) => (v: number) => Math.round(v / step) * step + 0

/** the oval that fills the box between two pixels, the way it lies on a floor. however somebody pulls it never gets thinner than half a circle */
export function oval(a: Pt, z: Pt, h: number, step = 0.5): Outline | null {
  const w = Math.abs(z[0] - a[0]) / 2, t = Math.abs(z[1] - a[1]) / 2, rx = Math.max(w, t), ry = Math.max(t, w / 4), at = to(step), [x, y] = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2]
  if (rx < STEP * 0.8) return null
  if (ry / rx > 0.42 && ry / rx < 0.6) {
    const [u, v] = under(x, y, h)
    return { round: [at(u), at(v), Math.max(0.5, at((rx / ROUND + (2 * ry) / ROUND) / 2))] }
  }
  return { shape: Array.from({ length: 12 }, (_, i) => under(x + rx * Math.cos((i * Math.PI) / 6), y + ry * Math.sin((i * Math.PI) / 6), h).map(to(step / 2)) as Pt) }
}

/** the box between two pixels. one that is pulled along its own side still gets a width */
export function boxed(a: Pt, z: Pt, h: number, step = 0.5): Outline | null {
  const p = under(...a, h), q = under(...z, h), long = Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])), at = to(step)
  const [[x0, x1], [y0, y1]] = [0, 1].map((k) => {
    const mid = (p[k] + q[k]) / 2, far = Math.max(Math.abs(q[k] - p[k]), long * 0.4) / 2
    return [at(mid - far), at(mid + far)]
  })
  return x1 - x0 < 1 || y1 - y0 < 1 ? null : { box: [x0, y0, x1, y1] }
}
