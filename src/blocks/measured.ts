import type { Block } from './plan.ts'
import { sizeOf, tallOf, wideOf } from './sizes.ts'

const short = (v: number) => String(Math.round(v * 100) / 100), both = (a: number, b: number) => `${short(a)} by ${short(b)}`

/** how big a block is in the way one of its handles pulls it, so that two things can get the same size. `z` is how high it stands */
export function measured(b: Block, id: string, z: number): string {
  const [p] = b.parts ?? [], k = ['gx', 'gy', 'gz'].indexOf(id)
  if (k >= 0) return p?.size ? short(p.size[k]) : ''
  if (id === 'gturn') return short(p?.turn ?? 0)
  if (id === 'gtilt') return short(p?.tilt ?? 0)
  if (id === 'glift') return short(z)
  if (id === 'tall') return short(tallOf(b) ?? 0)
  if (id === 'wide') return short(wideOf(b) ?? 0)
  if (b.box && 'bc'.includes(id[0])) return both(b.box[2] - b.box[0], b.box[3] - b.box[1])
  if (Array.isArray(b.round) && id[0] === 'r') return both(2 * b.round[2], 2 * (b.round[3] ?? b.round[2]))
  if ((id === 'from' || id === 'to') && b.from && Array.isArray(b.to)) return short(Math.hypot(b.to[0] - b.from[0], b.to[1] - b.from[1]))
  const size = id[0] === 's' ? sizeOf(b) : undefined
  return size ? both(...size) : ''
}
