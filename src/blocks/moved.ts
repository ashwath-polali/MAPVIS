import type { Line, Pt } from './draw/lines.ts'
import type { Block } from './plan.ts'

type Spots = Pick<Block, 'at' | 'box' | 'round' | 'shape' | 'holes' | 'along' | 'from' | 'to'>

/** the same block, so many steps over */
export function shifted<T extends Block>(b: T, dx: number, dy: number): T {
  const go = (p: Pt): Pt => [round(p[0] + dx), round(p[1] + dy)], line = (p: Line) => p.map(go), out: Spots = {}
  if (b.at) out.at = go(b.at)
  if (b.box) out.box = [round(b.box[0] + dx), round(b.box[1] + dy), round(b.box[2] + dx), round(b.box[3] + dy)]
  if (Array.isArray(b.round)) out.round = [...go([b.round[0], b.round[1]]), ...b.round.slice(2)]
  if (b.shape) out.shape = line(b.shape)
  if (b.holes) out.holes = b.holes.map(line)
  if (b.along) out.along = line(b.along)
  if (b.from) out.from = go(b.from)
  if (Array.isArray(b.to)) out.to = go(b.to)
  return { ...b, ...out }
}

export const round = (v: number) => Math.round(v * 1000) / 1000 + 0

const first = (b: Block): Pt | undefined => b.at ?? b.from ?? b.shape?.[0] ?? b.along?.[0] ?? (b.box ? [b.box[0], b.box[1]] : Array.isArray(b.round) ? [b.round[0], b.round[1]] : undefined)

/** how far a block went, or nothing when something else about it changed too */
export function movedBy(a: Block, b: Block): Pt | null {
  const p = first(a), q = first(b)
  if (a.kind !== b.kind || !p || !q) return null
  const by: Pt = [q[0] - p[0], q[1] - p[1]], c = shifted(a, by[0], by[1]) as Block
  const keys = new Set([...Object.keys(b), ...Object.keys(c)]) as Set<keyof Block>
  for (const k of keys) if (c[k] !== b[k] && JSON.stringify(c[k]) !== JSON.stringify(b[k])) return null
  return by
}
