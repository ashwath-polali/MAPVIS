import type { Line, Pt } from './draw/lines.ts'
import { STEP, atX, atY, under } from './draw/space.ts'
import { round } from './moved.ts'
import type { Block } from './plan.ts'
import { isFloor } from './plan.ts'
import { sizeOf, tallOf, wideOf } from './sizes.ts'
import { middleOf } from './turn.ts'

/** a spot on a chosen block that can be pulled. `look` says what it does: a corner, a new corner, a side, its height, how wide it is, or one end */
export interface Handle { id: string; look: 'corner' | 'add' | 'side' | 'tall' | 'wide' | 'end' | 'turn' | 'tilt' | 'lift' | 'foot' | 'join' | 'mid' | 'size'; x: number; y: number }

const SIDES: [string, number, number][] = [['x1', 1, 0], ['y1', 0, 1], ['x0', -1, 0], ['y0', 0, -1]]
const on = (p: Pt, h: number) => ({ x: atX(p[0], p[1]), y: atY(p[0], p[1], h) })
const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

function across(p: Line): { m: Pt; side: Pt } {
  const i = Math.max(0, Math.floor((p.length - 1) / 2)), a = p[i], b = p[i + 1] ?? [a[0] + 1, a[1]], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return { m: mid(a, b), side: [-(b[1] - a[1]) / long, (b[0] - a[0]) / long] }
}

/** the line a wide thing runs along */
const lineOf = (b: Block): Line | undefined => b.along ?? (b.from && Array.isArray(b.to) && ['stairs', 'bridge', 'dock'].includes(b.kind) ? [b.from, b.to] : undefined)

/** every handle of a block that stands or lies at height z. the other end of stairs lies at `low` */
export function handlesOf(b: Block, z: number, low = z): Handle[] {
  const out: Handle[] = [], add = (id: string, look: Handle['look'], p: Pt, h = z) => out.push({ id, look, ...on(p, h) })
  const pts = b.shape ?? b.along
  if (pts)
    pts.forEach((p, i) => {
      add(`p${i}`, 'corner', p)
      const q = pts[i + 1] ?? (b.shape ? pts[0] : undefined)
      if (q) add(`m${i}`, 'add', mid(p, q))
    })
  if (b.box) {
    const [x0, y0, x1, y1] = b.box, m = middleOf(b)
    for (const [i, p] of ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Line).entries()) add(`c${i}`, 'corner', p)
    for (const [id, x, y] of SIDES) add(`b${id}`, 'side', [x ? (x > 0 ? x1 : x0) : m[0], y ? (y > 0 ? y1 : y0) : m[1]])
  }
  if (Array.isArray(b.round)) {
    const [x, y, r, r2 = r] = b.round
    add('rx', 'side', [x + r, y])
    add('ry', 'side', [x, y + r2])
  }
  if (b.from && Array.isArray(b.to)) {
    add('from', 'end', b.from)
    add('to', 'end', b.to, low)
  }
  const size = sizeOf(b), wide = wideOf(b), tall = tallOf(b), line = lineOf(b), m = middleOf(b)
  if (b.at && size) for (const [id, x, y] of SIDES) add(`s${id}`, 'side', [b.at[0] + (x * size[0]) / 2, b.at[1] + (y * size[1]) / 2])
  if (b.at && b.kind === 'roof' && typeof b.round === 'number') add('ring', 'side', [b.at[0] + b.round * 0.71, b.at[1] + b.round * 0.71])
  if (line && wide) {
    const { m: q, side } = across(line)
    add('wide', 'wide', [q[0] + (side[0] * wide) / 2, q[1] + (side[1] * wide) / 2], (z + low) / 2)
  } else if (b.at && wide && !size) out.push({ id: 'wide', look: 'wide', x: atX(...b.at) + (wide * STEP) / 2, y: atY(...b.at, z) })
  if (isFloor(b)) add('tall', 'tall', m, b.h ?? 0)
  else if (tall !== undefined && b.kind !== 'line') out.push({ id: 'tall', look: 'tall', x: atX(...m), y: atY(...m, z + tall) - 4 })
  return out
}

/** the block after one of its handles was pulled to a pixel of the paper */
export function pulled(b: Block, id: string, px: number, py: number, z: number, free = false): Block {
  const step = (v: number, least = -Infinity) => Math.max(least, free ? round(v) : Math.round(v * 2) / 2)
  const s = under(px, py, z), p: Pt = [step(s[0]), step(s[1])], m = middleOf(b)
  if (id === 'tall') {
    const up = (atY(...m) - py - (isFloor(b) ? 0 : 4)) / STEP
    return { ...b, h: step(up - (isFloor(b) ? 0 : z), isFloor(b) ? 0.5 : 1) }
  }
  if (id === 'from' || id === 'to') return { ...b, [id]: p }
  if (id === 'ring') return { ...b, round: step(Math.hypot(s[0] - b.at![0], s[1] - b.at![1]), 1.5) }
  if (id === 'wide') {
    const line = lineOf(b)
    if (!line) return { ...b, wide: step((2 * Math.abs(px - atX(...b.at!))) / STEP, 0.5) }
    const { m: q, side } = across(line)
    return { ...b, wide: step(2 * Math.abs((s[0] - q[0]) * side[0] + (s[1] - q[1]) * side[1]), 0.5) }
  }
  if (id === 'rx' || id === 'ry') {
    const [x, y, r, r2] = b.round as number[], long = step(id === 'rx' ? Math.abs(s[0] - x) : Math.abs(s[1] - y), 1)
    return { ...b, round: r2 === undefined || r2 === r ? [x, y, long] : id === 'rx' ? [x, y, long, r2] : [x, y, r, long] }
  }
  const i = Number(id.slice(1)), key = b.shape ? 'shape' : 'along'
  if (id[0] === 'p') return { ...b, [key]: b[key]!.map((q, k) => (k === i ? p : q)) }
  if (id[0] === 'm') return { ...b, [key]: [...b[key]!.slice(0, i + 1), p, ...b[key]!.slice(i + 1)] }
  if (id[0] === 'c') {
    const [x0, y0, x1, y1] = b.box!, left = i === 0 || i === 3, back = i < 2
    return { ...b, box: [left ? Math.min(p[0], x1 - 1) : x0, back ? Math.min(p[1], y1 - 1) : y0, left ? x1 : Math.max(p[0], x0 + 1), back ? y1 : Math.max(p[1], y0 + 1)] }
  }
  const side = id.slice(1), k = side[0] === 'x' ? 0 : 1, far = side[1] === '1'
  if (id[0] === 'b') {
    const box = [...b.box!] as NonNullable<Block['box']>
    box[k + (far ? 2 : 0)] = far ? Math.max(p[k], box[k] + 1) : Math.min(p[k], box[k + 2] - 1)
    return { ...b, box }
  }
  const size = [...sizeOf(b)!] as Pt, at = [...b.at!] as Pt, still = at[k] + (far ? -1 : 1) * (size[k] / 2), long = Math.max(1, far ? p[k] - still : still - p[k])
  size[k] = round(long)
  at[k] = round(still + ((far ? 1 : -1) * long) / 2)
  return { ...b, at, size }
}

/** the block without one of its corners. nothing when it needs them all */
export function without(b: Block, id: string): Block | null {
  const key = b.shape ? 'shape' : 'along', p = b[key]
  if (id[0] !== 'p' || !p || p.length <= (b.shape ? 3 : 2)) return null
  return { ...b, [key]: p.filter((_, i) => i !== Number(id.slice(1))) }
}
