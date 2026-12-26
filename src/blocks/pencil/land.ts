import type { Line, Pt } from '../draw/lines.ts'
import { area, curve, middle } from '../draw/lines.ts'
import type { Plate } from '../draw/ground.ts'
import { onTop, outlineOf } from '../draw/ground.ts'
import { under } from '../draw/space.ts'
import type { Drawing } from '../drawing.ts'
import type { Block, Color } from '../plan.ts'
import { NATURAL } from '../plan.ts'
import type { Area } from './area.ts'
import { added, cutOff } from './area.ts'
import type { Outline } from './between.ts'
import { boxed, oval } from './between.ts'
import { calmed, fewer } from './line.ts'
import { groundAt } from './water.ts'

export type Pen = 'free' | 'square' | 'circle'
/** a line drawn with the mouse, in pixels of the paper */
export interface Stroke { line: Line; pen: Pen; cut?: boolean }
export interface LandLook { kind: 'land' | 'hill'; up: number; side?: Block['side'] | 'wall'; top?: Color }
/** a new list of blocks, and which of them were just made */
export interface Made { blocks: Block[]; made: Block[] }

const half = (v: number) => Math.round(v * 2) / 2 + 0

/** the box or the oval between two corners, or the line itself */
export function shapeOf(s: Stroke, h: number): Outline | null {
  const a = s.line[0], z = s.line[s.line.length - 1]
  if (s.pen !== 'free') return (s.pen === 'square' ? boxed : oval)(a, z, h)
  const shape = fewer(calmed(s.line.map(([x, y]) => under(x, y, h)), true, 2), true)
  return shape.length > 3 && Math.abs(area(shape)) > 1.5 ? { shape } : null
}

const areaOf = (b: Block): Area => ({ shape: outlineOf(b, NATURAL.includes(b.kind)), holes: (b.holes ?? []).map((o) => (b.soft === false ? o : curve(o))) })

/** the same block with another outline */
const reshaped = (b: Block, a: Area): Block => {
  const { box: _b, round: _r, along: _a, wide: _w, soft: _s, holes: _h, ...rest } = b
  return { ...rest, shape: a.shape, ...(NATURAL.includes(b.kind) ? {} : { soft: true }), ...(a.holes.length ? { holes: a.holes } : {}) }
}

/** the floor somebody means who draws this line: the one where most of it is, if it is the right kind */
function meant(d: Drawing, s: Stroke, fits: (q: Plate) => boolean): Plate | null {
  const many = new Map<Plate, number>()
  for (const q of d.plates) {
    if (q.b.kind === 'beach' || q.b.kind === 'dock' || q.b.kind === 'pier' || !fits(q)) continue
    const n = s.line.filter(([x, y]) => onTop({ ...q, p: q.foot ?? q.p }, ...under(x, y, q.h)) && d.plateAt(...under(x, y, q.h)) === q).length
    if (n) many.set(q, n)
  }
  return [...many].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

/** the height a hill stands on. a line on the soft side of a floor still means the top of it */
function ground(d: Drawing, s: Stroke): number {
  const first = s.line.map(([x, y]) => d.spotAt(x, y)).find((q) => q)?.h ?? 0, seen = s.line.map(([x, y]) => groundAt(d, x, y))
  const soft = d.plates.filter((q) => q.foot && q.h > first && seen.filter((o) => o.part && o.h <= q.h + 0.1 && onTop({ ...q, p: q.foot! }, o.x, o.y)).length > s.line.length / 2)
  return Math.max(first, ...soft.map((q) => q.h))
}

/** an open line is the ridge of a mountain. its foot gets wider the longer the ridge is */
function ridgeOf(s: Stroke, h: number): { line: Outline; up: number } | null {
  const p = s.line.map(([x, y]) => under(x, y, h)), long = p.reduce((n, q, i) => n + (i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0), a = p[0], z = p[p.length - 1]
  if (s.pen !== 'free' || long < 3) return null
  if (Math.hypot(a[0] - z[0], a[1] - z[1]) < long * 0.35) { const line = shapeOf(s, h); return line?.shape ? { line, up: Math.max(5, Math.min(18, half(Math.sqrt(Math.abs(area(line.shape))) * 0.62))) } : null }
  const wide = Math.max(2.6, Math.min(8, long * 0.32)), ridge = fewer(calmed(p, false, 3), false, 0.3, 1.5), n = ridge.length - 1, off = (i: number, way: number): Pt => {
    const u = ridge[Math.max(0, i - 1)], v = ridge[Math.min(n, i + 1)], dx = v[0] - u[0], dy = v[1] - u[1], k = Math.hypot(dx, dy) || 1, r = wide * (i === 0 || i === n ? 0.7 : 1 - 0.18 * ((i + (way > 0 ? 0 : 1)) % 2))
    return [ridge[i][0] - (dy / k) * r * way, ridge[i][1] + (dx / k) * r * way]
  }, beyond = (i: number, j: number): Pt => { const k = Math.hypot(ridge[i][0] - ridge[j][0], ridge[i][1] - ridge[j][1]) || 1; return [ridge[i][0] + ((ridge[i][0] - ridge[j][0]) / k) * wide, ridge[i][1] + ((ridge[i][1] - ridge[j][1]) / k) * wide] }
  if (n < 1) return null
  const shape = [...ridge.map((_, i) => off(i, 1)), beyond(n, n - 1), ...ridge.map((_, i) => off(n - i, -1)), beyond(0, 1)].map(([x, y]): Pt => [Math.round(x * 100) / 100, Math.round(y * 100) / 100])
  return { line: { shape }, up: Math.max(6, Math.min(18, half(4 + long * 0.42))) }
}

const HIGH = ['hill', 'ledge', 'plaza']
/** what the sides of a floor look like, with one word */
export const sideOf = (b: Block): LandLook['side'] => (NATURAL.includes(b.kind) ? b.side : 'wall')

/** what a closed line does: new land, more of it, or less */
export function drawLand(d: Drawing, s: Stroke, look: LandLook): Made | null {
  const { blocks } = d.plan, isHill = look.kind === 'hill', kind = look.side !== 'wall' ? look.kind : isHill ? 'plaza' : 'quay', raised = (q: Plate) => HIGH.includes(q.b.kind) === isHill && (s.cut || sideOf(q.b) === look.side)
  const first = s.line.map(([x, y]) => d.spotAt(x, y)).find((q) => q), here = first ? d.plateAt(first.x, first.y) : null
  let onto: Plate | null = null
  if (s.cut) onto = meant(d, s, raised) ?? meant(d, s, () => true)
  else if (!isHill) onto = meant(d, s, raised)
  else if (here && raised(here) && s.line.some(([x, y]) => !onTop({ ...here, p: here.foot ?? here.p }, ...under(x, y, here.h)))) onto = here
  if (onto) {
    const i = d.blocks.findIndex((b) => b.who === onto.b.who), old = blocks[i], line = shapeOf(s, onto.h)
    if (!old || !line) return null
    const p = outlineOf({ kind: 'land', ...line }, true), now = (s.cut ? cutOff : added)(areaOf(old), p).map((a, k) => ({ ...reshaped(old, a), ...(k ? { name: undefined } : {}) }))
    const made = now.map((b) => Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)) as unknown as Block)
    return { blocks: [...blocks.slice(0, i), ...made, ...blocks.slice(i + 1)], made: made.slice(0, 1) }
  }
  if (s.cut) return null
  const g = isHill ? ground(d, s) : look.up, ridge = isHill && look.side === 'peak' ? ridgeOf(s, Math.round(g * 2) / 2) : null, line = ridge?.line ?? shapeOf(s, isHill ? Math.round(g * 2) / 2 : g)
  if (!line) return null
  const built = look.side === 'wall', own: Partial<Block> = built ? { top: isHill ? 'cream' : 'stone', ...(line.shape ? { soft: true } : {}), ...(isHill ? {} : { rim: 0.3 }) } : look.side ? { side: look.side as Block['side'] } : {}
  // new land has the colors of the ground it is on
  const under_ = isHill && here ? blocks[d.blocks.indexOf(here.b)] : [...blocks].reverse().find((q) => q.kind === 'land'), like = !built && under_ && NATURAL.includes(under_.kind) ? { ...(under_.top ? { top: under_.top } : {}), ...(under_.rock ? { rock: under_.rock } : {}) } : {}
  const b: Block = { kind, ...line, h: isHill ? half(g + (ridge?.up ?? look.up)) : look.up, ...own, ...like, ...(look.top && !(look.top === 'grass' && !built) ? { top: look.top } : {}) }
  let at = 0
  blocks.forEach((q, i) => ['land', 'hill', 'ledge', 'plaza', 'quay'].includes(q.kind) && (at = i + 1))
  return { blocks: [...blocks.slice(0, at), b, ...blocks.slice(at)], made: [b] }
}

export const centerOf = (b: Block): Pt => middle(outlineOf(b, true))
