import type { Pt } from '../draw/lines.ts'
import { PAPER, STEP } from '../draw/space.ts'
import type { Drawing } from '../drawing.ts'
import { freshId, freshName, tidyGroups } from '../groups.ts'
import { shifted } from '../moved.ts'
import { bareName, named } from '../names.ts'
import type { Block, Plan } from '../plan.ts'
import { spotAt } from '../plan.ts'
import { grown } from '../resized.ts'
import { across } from '../sizes.ts'
import { turned } from '../turn.ts'
import type { Seen } from './rest.ts'
import { seenOf, surfaceAt } from './rest.ts'

/** how big the things are next to the one on the shelf, how far the brush goes in both directions, and how close they are, from 1 to 5 */
export interface Brush { size: number; wide: number; many: number }
interface One { x: number; y: number; h: number; r: number }

const tidy = (v: number) => Math.round(v * 100) / 100 + 0
/** how far two of them are apart, next to how big they are */
const GAPS = [3.4, 2.2, 1.45, 0.95, 0.6]
/** an island with more than this on it gets slow in the game too */
export const FULL = 700
/** what grows or lies around is never twice the same. a lamp is */
const SAME = ['lamp', 'floodlight', 'flag', 'bench', 'chair', 'table', 'crate', 'barrel', 'house', 'tent', 'board', 'fire', 'fence']

const flat = ([x, y]: Pt, r: number, [u, v]: Pt) => Math.hypot(x - u, y - v) <= r
/** more than one of a thing */
export const many = (name: string) => (/(s|grass|snow|moss|ice|sand|coral)$/i.test(name) ? name : /(sh|ch|x)$/i.test(name) ? `${name}es` : `${name}s`)

/** a brush full of one thing. each one is a little different, and it lands on whatever somebody sees there: the ground, the top of something, or it sticks out of a cliff */
export class Stroke {
  /** where somebody stands, and the dock. nothing hard goes there */
  private kept: Pt[]
  /** everything of this kind that's there already, so they don't lie in each other */
  private lie: One[]
  private last: Pt | null = null
  private seen: Seen
  private mid: Pt
  private r: number
  private id: string
  private plan: Plan

  private d: Drawing
  private of: Block[]
  private name: string
  private look: Brush
  private dice: () => number

  constructor(d: Drawing, plan: Plan, of: Block[], name: string, look: Brush, dice: () => number = Math.random) {
    this.d = d
    this.of = of
    this.name = name
    this.look = look
    this.dice = dice
    const at = of.map((b): Pt => b.at ?? b.from ?? [0, 0]), out = (k: 0 | 1) => { const lo = Math.min(...of.map((b, i) => at[i][k] - across(b) / 2)), hi = Math.max(...of.map((b, i) => at[i][k] + across(b) / 2)); return [(lo + hi) / 2, (hi - lo) / 2] }
    const [[x, a], [y, b]] = [out(0), out(1)]
    this.mid = [x, y]
    this.r = Math.max(0.2, Math.max(a, b) * look.size)
    this.seen = seenOf(d, () => false, of[0])
    this.kept = of.some((b) => b.solid !== false && b.kind !== 'flowers') ? Object.values(plan.spots ?? {}).map(spotAt) : []
    this.lie = plan.blocks.flatMap((q) => (this.mine(q) && q.at ? [{ x: q.at[0], y: q.at[1], h: q.z ?? (d.floor(...q.at) ?? 0) + (q.on ?? 0), r: across(q) / 2 }] : []))
    // whoever goes on right where he stopped wants more of the same, and not another group
    this.id = ''
    this.plan = plan
  }

  private mine(q: Block) { return like(q, this.of) }

  /** the mouse went on to here. gives the island with the new ones on it, or nothing when none came */
  to(px: number, py: number): { plan: Plan; made: Block[] } | null {
    const { look, seen, last } = this, from = last ?? [px, py], step = Math.max(0.35, look.wide / 5) * STEP, n = Math.max(1, Math.ceil(Math.hypot(px - from[0], (py - from[1]) * 2) / step)), gap = GAPS[look.many - 1] ?? 1.45, near = this.r * 2 * gap, made: Block[][] = []
    this.last = [px, py]
    for (let i = last ? 1 : 0; i <= n && (i === 0 || last); i++) {
      const X = from[0] + ((px - from[0]) * i) / n, Y = from[1] + ((py - from[1]) * i) / n
      // the first one is always right under the mouse
      if (!last || look.wide <= 0) this.one(X, Y, gap, made)
      if (look.wide <= 0) continue
      const tries = Math.min(14, Math.ceil((look.wide * look.wide * 0.9) / (near * near)) + (this.dice() < 0.5 ? 1 : 0))
      for (let k = 0; k < tries; k++) {
        const r = (look.wide / 2) * Math.sqrt(this.dice()), a = this.dice() * Math.PI * 2, x = r * Math.cos(a), y = r * Math.sin(a)
        this.one(X + (x - y) * STEP, Y + ((x + y) * STEP) / 2, gap, made)
      }
    }
    if (!made.length || !seen) return null
    return this.add(made)
  }

  private one(X: number, Y: number, gap: number, made: Block[][]) {
    if (X < 0 || Y < 0 || X >= PAPER.w || Y >= PAPER.h || this.plan.blocks.length + made.length * this.of.length >= FULL) return
    const s = surfaceAt(this.seen, X, Y)
    if (s.what === 'water') return
    const { of, dice, look, mid, d } = this, same = of.some((b) => SAME.includes(b.kind)), k = look.size * (same ? 1 : 0.7 + 0.6 * dice()), r = (this.r / look.size) * k
    if (this.kept.some(([x, y]) => Math.hypot(x - s.x, y - s.y) < r + 1.4)) return
    if (this.lie.some((q) => Math.hypot(q.x - s.x, q.y - s.y, q.h - s.h) < (q.r + r) * gap)) return
    this.lie.push({ x: s.x, y: s.y, h: s.h, r })
    const low = d.floor(s.x, s.y) ?? 0, turns = same ? 0 : Math.floor(dice() * 4)
    made.push(of.map((b) => {
      let q: Block = grown(b, k, mid, 0)
      for (let t = 0; t < turns && b.kind === 'model'; t++) q = turned(q, mid)
      q = shifted(q, s.x - mid[0], s.y - mid[1])
      if (!q.at) return q
      const up = (b.on ?? 0) * k
      const { z: _z, on: _on, ...rest } = q, at: Pt = [tidy(q.at[0]), tidy(q.at[1])]
      // on a wall it sits in the wall, half of it looks out
      return s.wall ? { ...rest, at, z: tidy(s.h + up - r * 0.35) } : s.h - low + up > 0.12 ? { ...rest, at, on: tidy(s.h - low + up) } : { ...rest, at }
    }))
  }

  private add(made: Block[][]): { plan: Plan; made: Block[] } {
    let { plan } = this
    if (!this.id) {
      const [first] = made[0], close = plan.blocks.find((q) => q.group && plan.groups?.[q.group]?.brushed && this.mine(q) && q.at && first.at && flat(q.at, 5, first.at))
      this.id = close?.group ?? freshId(plan)
      if (!close) plan = { ...plan, groups: { ...plan.groups, [this.id]: { name: freshName(plan, many(this.name)), brushed: true } } }
    }
    const all = named(made.flat().map((b) => ({ ...b, name: b.name ?? (b.kind === 'model' ? this.name : undefined), group: this.id })).map((b) => { if (b.name === undefined) delete b.name; return b }), plan.blocks)
    this.plan = { ...plan, blocks: [...plan.blocks, ...all] }
    return { plan: this.plan, made: all }
  }
}

/** the same thing as one of these, no matter how big it is */
export function like(q: Block, of: Block[]): boolean {
  return of.some((b) => b.kind === q.kind && b.of === q.of && (b.kind !== 'model' || bareName(q.name ?? '') === bareName(b.name ?? '')))
}

/** takes away what a brush has put down and lies under it now. what somebody put there one by one only goes when it's the thing in the brush */
export function swept(d: Drawing, plan: Plan, of: Block[], px: number, py: number, wide: number): Plan | null {
  const s = surfaceAt(seenOf(d, () => false), px, py), hit = s.piece ? d.plan.blocks[d.blocks.findIndex((b) => b.who === s.piece!.who)] : null, r = Math.max(0.8, wide / 2), x = (px + 0.5 - PAPER.cx) / STEP, y = (py + 0.5 - PAPER.cy) / STEP
  const blocks = plan.blocks.filter((q) => {
    if (!q.at || q.locked || !((q.group && plan.groups?.[q.group]?.brushed) || like(q, of))) return true
    // the brush lies on the screen, so what's behind a hill and seen there goes too
    const h = q.z ?? (d.floor(...q.at) ?? 0) + (q.on ?? 0), dx = q.at[0] - q.at[1] - x, dy = q.at[0] + q.at[1] - 2 * h - 2 * y
    return q !== hit && Math.hypot(dx, dy) / Math.SQRT2 > r + Math.min(1, across(q) / 4)
  })
  return blocks.length === plan.blocks.length ? null : tidyGroups({ ...plan, blocks })
}
