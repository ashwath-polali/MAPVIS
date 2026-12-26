import { Mask, fillPoly } from '../draw/fill.ts'
import type { Line } from '../draw/lines.ts'
import { area, roundTheSameWay } from '../draw/lines.ts'
import { biggestOutline } from '../draw/outline.ts'
import { calmed, fewer } from './line.ts'

/** a piece of land from above */
export interface Area { shape: Line; holes: Line[] }

const G = 8, SPAN = 44, N = SPAN * 2 * G, LEAST = 2.5 * G * G

const filled = (p: Line) => {
  const m = new Mask(N, N)
  fillPoly(m, p.flatMap((a) => [Math.round((a[0] + SPAN) * G), Math.round((a[1] + SPAN) * G)]))
  return m.data
}

export function maskOf(a: Area): Uint8Array {
  const m = filled(a.shape)
  for (const o of a.holes) {
    const h = filled(o)
    for (let i = 0; i < m.length; i++) if (h[i]) m[i] = 0
  }
  return m
}

/** every part of a mask that hangs together */
function pieces(m: Uint8Array, on: number): Uint8Array[] {
  const seen = new Uint8Array(m.length), out: Uint8Array[] = []
  for (let s = 0; s < m.length; s++) {
    if (seen[s] || (m[s] ? 1 : 0) !== on) continue
    const one = new Uint8Array(m.length), line = [s]
    let many = 0
    seen[s] = 1
    for (let i; (i = line.pop()) !== undefined; ) {
      one[i] = 1
      many++
      const x = i % N
      for (const k of [x ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) if (k >= 0 && k < m.length && !seen[k] && (m[k] ? 1 : 0) === on) (seen[k] = 1), line.push(k)
    }
    if (many > LEAST) out.push(one)
  }
  return out
}

const outline = (m: Uint8Array): Line => roundTheSameWay(fewer(calmed(biggestOutline(m, N, N).map(([x, y]) => [x / G - SPAN, y / G - SPAN]), true, 4), true))

/** the areas in a mask, the biggest first */
export function areasOf(m: Uint8Array): Area[] {
  return pieces(m, 1).map((one) => ({ shape: outline(one), holes: pieces(one, 0).filter((h) => !h[0]).map(outline) })).filter((a) => a.shape.length > 3).sort((a, b) => Math.abs(area(b.shape)) - Math.abs(area(a.shape)))
}

export const added = (a: Area, more: Line) => areasOf(both(maskOf(a), filled(more), (p, q) => p || q))
export const cutOff = (a: Area, less: Line) => areasOf(both(maskOf(a), filled(less), (p, q) => (q ? 0 : p)))

const both = (a: Uint8Array, b: Uint8Array, f: (p: number, q: number) => number) => a.map((v, i) => f(v, b[i]))
