import type { Line, Pt } from './draw/lines.ts'
import { round } from './moved.ts'
import type { Block, Part, Spot3 } from './plan.ts'

const half = (v: number) => Math.round(v * 2) / 2
const FACES: Record<string, string[]> = { chair: ['x', 'y', 'left', 'back'], flag: ['right', 'left'] }

/** every spot a block has. none for a beach, which lies wherever the land ends */
export function cornersOf(b: Block): Line {
  if (b.at) return [b.at]
  if (b.box) return [[b.box[0], b.box[1]], [b.box[2], b.box[1]], [b.box[2], b.box[3]], [b.box[0], b.box[3]]]
  if (Array.isArray(b.round)) {
    const [x, y, r, r2 = r] = b.round
    return [[x - r, y], [x, y - r2], [x + r, y], [x, y + r2]]
  }
  return b.shape ?? b.along ?? (b.from && Array.isArray(b.to) ? [b.from, b.to] : [])
}

/** the middle of everything a block has a spot for */
export function middleOf(b: Block): Pt {
  const p = cornersOf(b), all = p.length ? p : [[0, 0]], xs = all.map((q) => q[0]), ys = all.map((q) => q[1])
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
}

/** a part of a thing after a quarter turn round the middle of it */
function quarter(p: Part): Part {
  const go = ([x, y, ...more]: number[]) => [round(-y), round(x), ...more], out: Part = { ...p }
  for (const k of ['cylinder', 'cone', 'dome', 'ball', 'ring'] as const) if (p[k]) out[k] = go(p[k]!)
  for (const k of ['at', 'bulb', 'smoke'] as const) if (p[k]) out[k] = go(p[k]!) as Spot3
  for (const k of ['beam', 'panel'] as const) if (p[k]) out[k] = p[k]!.map((q) => go(q) as Spot3)
  if (p.box) {
    const [x0, y0, z0, x1, y1, z1] = p.box
    out.box = [round(-y1), round(x0), z0, round(-y0), round(x1), z1]
  }
  // a painted picture always looks at us
  if (p.shape && !p.painted) out.turn = ((p.turn ?? 0) + 90) % 360 || undefined
  return out
}

/** a quarter turn to the right, seen from above. `about` is the spot everything turns around */
export function turned(b: Block, about?: Pt): Block {
  const [cx, cy] = about ?? middleOf(b).map(half) as Pt, go = (p: Pt): Pt => [round(cx - (p[1] - cy)), round(cy + (p[0] - cx))]
  const out: Block = { ...b, ...(b.pattern?.startsWith('stripes') ? { pattern: b.pattern === 'stripes' ? 'stripes y' : 'stripes' } : {}) }
  if (b.at) {
    if (about) out.at = go(b.at)
    if (b.parts) out.parts = b.parts.map(quarter)
    if (b.kind === 'flag') out.to = b.to === 'left' ? 'right' : 'left'
    else if (['house', 'tower', 'roof', 'table', 'stall'].includes(b.kind) && b.size) out.size = [b.size[1], b.size[0]]
    if (b.kind === 'house' || b.kind === 'tower' || (b.kind === 'roof' && b.roof === 'gable')) {
      out.ridge = (b.ridge ?? 'y') === 'y' ? 'x' : 'y'
      if (b.door !== null && b.kind !== 'roof') out.door = (b.door ?? 'x') === 'x' ? 'y' : 'x'
    }
    if (['board', 'banner', 'screen', 'bench', 'stall', 'chair'].includes(b.kind)) {
      const ways = FACES[b.kind] ?? ['x', 'y'], now = Math.max(0, ways.indexOf(b.faces ?? 'x'))
      out.faces = ways[(now + 1) % ways.length]
    }
    return out
  }
  if (b.box) {
    const [p, q] = [go([b.box[0], b.box[1]]), go([b.box[2], b.box[3]])]
    out.box = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]
  }
  if (Array.isArray(b.round)) out.round = [...go([b.round[0], b.round[1]]), ...(b.round.length > 3 ? [b.round[3], b.round[2]] : b.round.slice(2))]
  if (b.shape) out.shape = b.shape.map(go)
  if (b.holes) out.holes = b.holes.map((o) => o.map(go))
  if (b.along) out.along = b.along.map(go)
  if (b.from) out.from = go(b.from)
  if (Array.isArray(b.to)) out.to = go(b.to)
  return out
}
