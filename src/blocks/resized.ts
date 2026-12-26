import type { Line, Pt } from './draw/lines.ts'
import { scaled } from './pencil/shapes.ts'
import type { Block, Plan, Spot } from './plan.ts'
import { isLaid, isLink, spotAt } from './plan.ts'
import { sizeOf, tallOf, wideOf } from './sizes.ts'

export const fine = (v: number) => Math.round(v * 100) / 100 + 0, half = (v: number) => Math.round(v * 2) / 2
/** nothing on an island with doors gets smaller than this */
const LEAST = 2.5

/** a block at its place on an island that is k times as big. Thor stays as tall as he is, so floors stay as high, paths as wide and stairs as long. `floor` is how high the ground under it was. what isn't `whole` only goes along */
export function resized(b: Block, k: number, [cx, cy]: Pt, floor = 0, whole = true): Block {
  const go = (p: Pt): Pt => [fine(cx + (p[0] - cx) * k), fine(cy + (p[1] - cy) * k)], line = (p: Line) => p.map(go), out: Block = { ...b }
  if (b.box) out.box = [...go([b.box[0], b.box[1]]), ...go([b.box[2], b.box[3]])]
  if (Array.isArray(b.round)) out.round = [...go([b.round[0], b.round[1]]), ...b.round.slice(2).map((r) => fine(r * k))]
  if (b.shape) out.shape = line(b.shape)
  if (b.holes) out.holes = b.holes.map(line)
  if (b.along) out.along = line(b.along)
  if (b.from && Array.isArray(b.to)) {
    const { from, to } = b, hold: Pt = b.kind === 'bridge' ? [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] : from, [x, y] = go(hold), long = b.kind === 'bridge' ? Math.max(1, k) : 1, end = (p: Pt): Pt => [fine(x + (p[0] - hold[0]) * long), fine(y + (p[1] - hold[1]) * long)]
    Object.assign(out, isLink(b) ? { from: end(from), to: end(to) } : { from: go(from), to: go(to) })
  }
  if (!b.at) return out
  if (!whole) return { ...out, at: go(b.at) }
  const size = sizeOf(b)
  return {
    ...out, at: go(b.at), ...(b.z === undefined ? {} : { z: fine(floor + (b.z - floor) * k) }), ...(b.on ? { on: fine(b.on * k) } : {}), ...(b.parts ? { parts: scaled(b.parts, k) } : {}),
    ...(size && !b.parts ? { size: size.map((v) => Math.max(Math.min(v, LEAST), half(v * k))) as Pt } : {}), ...(typeof b.round === 'number' ? { round: fine(b.round * k) } : {}),
  }
}

/** a thing by itself k times as big, also as high and as wide */
export function grown(b: Block, k: number, about: Pt, floor = 0): Block {
  const out = resized(b, k, about, floor), tall = tallOf(b), wide = wideOf(b), size = sizeOf(b), by = (v: number, least: number) => Math.max(least, Math.round(v * k * 10) / 10)
  if (b.parts || isLink(b) || isLaid(b)) return out
  return { ...out, ...(tall === undefined ? {} : { h: by(tall, 0.5) }), ...(wide === undefined ? {} : { wide: by(wide, 0.5) }), ...(size ? { size: size.map((v) => by(v, 1)) as Pt } : {}) }
}

/** the whole island k times as big round a spot, and where the people stand goes along */
export function resizedAll({ origin: _o, paper: _p, ...plan }: Plan, k: number, about: Pt, floors: number[]): Plan {
  const spot = (s: Spot): Spot => {
    const [x, y] = spotAt(s), at: Pt = [fine(about[0] + (x - about[0]) * k), fine(about[1] + (y - about[1]) * k)]
    return Array.isArray(s) ? at : { ...s, at }
  }
  return { ...plan, blocks: plan.blocks.map((b, i) => resized(b, k, about, floors[i])), ...(plan.spots ? { spots: Object.fromEntries(Object.entries(plan.spots).map(([name, s]) => [name, spot(s)])) } : {}) }
}
