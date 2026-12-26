import type { Drawing } from '../drawing.ts'
import type { Pt } from '../draw/lines.ts'
import { PAPER, STEP, atX, atY } from '../draw/space.ts'
import { spotAt } from '../plan.ts'
import { sizeOf } from '../sizes.ts'
import { dents } from './dents.ts'
import { Floors } from './floors.ts'
import { wayTo } from './game/path.ts'
import { Stride } from './game/stride.ts'
import type { MaskDoc, WalkCfg } from './game/walk.ts'
import { defaultCfg, near } from './game/walk.ts'
import { enoughLevels, piecesOf } from './levels.ts'
import { obstacle } from './obstacle.ts'

/** something that is wrong with the way, and the pixel of the paper it is about */
export interface Trouble { text: string; x?: number; y?: number; /** only a part of the floor that nobody can reach */ apart?: true }

/** a place he has to get to. `who` is the block that is in the way */
export interface Goal { name: string; x: number; y: number; ok: boolean; why?: string; who?: number }

const ROOM = 3, WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
/** the game counts his height without his ears and his hair */
const CFG: WalkCfg = { ...defaultCfg(), charH: 24 * 0.6 }, HIP = CFG.hip
export const SPEED = 66

/** where he can walk on a drawing, and if he gets everywhere he has to */
export class Walk {
  d: Drawing
  floors: Floors
  goals: Goal[] = []
  /** what else is wrong with the way */
  problems: Trouble[] = []
  start: Pt | null = null
  private can: Uint8Array
  private seen: Uint8Array
  private doc: MaskDoc
  /** the way he walks in the game, along walls and round a post */
  private stride: Stride

  constructor(d: Drawing) {
    this.d = d
    const f = (this.floors = new Floors(d)), { w, h, high } = f, lvlAt = (x: number, y: number) => this.high(x, y)
    this.can = new Uint8Array(w * h)
    for (let y = 1; y < h; y++)
      for (let x = HIP; x < w - HIP; x++) {
        const i = y * w + x, a = high[i - w - HIP], b = high[i - w + HIP]
        if (high[i] && a && b && near(CFG, high[i], a) && near(CFG, high[i], b)) this.can[i] = 1
      }
    const dent = dents(this.can, w, (i, k) => near(CFG, high[i], high[k]))
    dent.forEach((v, i) => { if (v) this.can[i] = 0 })
    this.doc = { lvlAt, bareAt: lvlAt, tight: (x, y) => dent[f.at(x, y)] > 0 } as MaskDoc
    this.stride = new Stride(this.doc, CFG)
    this.seen = new Uint8Array(w * h)
    this.look()
  }

  private look() {
    const { d, floors: f } = this, { w } = f, dock = d.docks[0]
    if (!dock) return void this.problems.push({ text: 'No dock yet.' })
    const a = dock.from!, z = dock.to as Pt, high = d.plates.find((q) => q.b.who === dock.who)?.h ?? 1, go = this.near(atX(a[0] + (z[0] - a[0]) * 0.3, a[1] + (z[1] - a[1]) * 0.3), atY(a[0] + (z[0] - a[0]) * 0.3, a[1] + (z[1] - a[1]) * 0.3, high), this.can)
    if (go < 0) return void this.problems.push({ text: "Thor can't stand on the dock.", x: atX(...a), y: atY(...a, high) })
    this.start = [(go % w) + f.r.x0, Math.floor(go / w) + f.r.y0]
    this.flood(go)
    const room = this.roomy()
    for (const { why, ...g } of this.wanted()) {
      const i = this.near(g.x, g.y, room, 12)
      if (i >= 0) this.goals.push({ ...g, x: (i % w) + f.r.x0, y: Math.floor(i / w) + f.r.y0, ok: true })
      else this.goals.push({ ...g, ok: false, ...(why ? { why } : obstacle(f, go, f.at(g.x, g.y), this.seen)) })
    }
    this.pockets()
    if (!enoughLevels(f)) this.problems.push({ text: 'There are too many heights. The game knows four, so give two floors the same one.' })
  }

  /** floor that looks open but that he never gets to */
  private pockets() {
    const { w, h, on, bare, close, r } = this.floors, near = this.seen.slice(), line = [...near.keys()].filter((i) => near[i]), open = (i: number) => (on[i] ? on[i] : close[i] ? bare[i] : 0)
    for (let i; (i = line.pop()) !== undefined; )
      for (const [dx, dy] of WAYS) {
        const k = i + dy * w + dx, a = open(k)
        if (near[k] || !a || !this.floors.tied(open(i) || a, a)) continue
        near[k] = 1
        line.push(k)
      }
    const sand = new Set(this.d.plates.filter((q) => q.b.kind === 'beach' || q.b.side === 'round').map((q) => q.b.who)), left = on.map((v, i) => (v && !near[i] && !sand.has(this.floors.levels[v].who) ? 1 : 0))
    const { id, size } = piecesOf(left, w, h, 1600)
    for (let k = 1; k < size.length; k++) {
      const at = [...id.keys()].filter((i) => id[i] === k), i = at[at.length >> 1]
      this.problems.push({ apart: true, text: "Thor can't get here. A path brings him.", x: (i % w) + r.x0, y: Math.floor(i / w) + r.y0 })
    }
  }

  /** every place he has to get to, as pixels of the paper */
  private wanted(): Omit<Goal, 'ok'>[] {
    const { d } = this, out: Omit<Goal, 'ok'>[] = [], add = (name: string, [x, y]: Pt, h: number) => out.push({ name, x: atX(x, y), y: atY(x, y, h) })
    // a board and a door need some floor in front of them
    const { bare } = this.floors, none = ([x, y]: Pt, h: number) => Math.abs((d.floor(x, y) ?? -9) - h) > 0.6 || !bare[this.floors.at(atX(x, y), atY(x, y, h))]
    const front = (name: string, p: Pt, h: number) => add(name, p, h) && none(p, h) && (out[out.length - 1].why = 'There is no floor in front of it, so move it further in.')
    for (const [name, s] of Object.entries(d.plan.spots ?? {})) add(name, spotAt(s), d.over(...spotAt(s)) ?? 0)
    for (const { b, z } of d.pieces) {
      if (!b.at) continue
      const [x, y] = b.at
      if (b.kind === 'board' && !out.some((q) => q.name === 'board')) front('board', b.faces === 'y' ? [x, y + 1.9] : [x + 1.9, y], z)
      if (typeof b.to === 'string' && (b.kind === 'house' || b.kind === 'tower')) {
        const [a, e] = sizeOf(b)!
        front(`the door of ${b.name}`, (b.door ?? 'x') === 'x' ? [x + a / 2 + 1, y] : [x, y + e / 2 + 1], z)
      }
    }
    return out
  }

  private near(px: number, py: number, m: Uint8Array, far = 40) {
    const { r, w, h } = this.floors, x = px - r.x0, y = py - r.y0
    let best = -1, least = far
    for (let v = Math.max(0, Math.floor(y - far)); v <= Math.min(h - 1, y + far); v++)
      for (let u = Math.max(0, Math.floor(x - far)); u <= Math.min(w - 1, x + far); u++) {
        const k = Math.hypot(u - x, v - y)
        if (m[v * w + u] && k <= least) {
          least = k
          best = v * w + u
        }
      }
    return best
  }

  private flood(from: number) {
    const { w, high } = this.floors, line = [from]
    this.seen[from] = 1
    for (let i; (i = line.pop()) !== undefined; )
      for (const [dx, dy] of WAYS) {
        const k = i + dy * w + dx
        if (this.can[k] && !this.seen[k] && near(CFG, high[i], high[k])) {
          this.seen[k] = 1
          line.push(k)
        }
      }
  }

  /** the places he gets to that have some room around them */
  private roomy() {
    const { w, h } = this.floors, out = new Uint8Array(w * h)
    for (let y = ROOM; y < h - ROOM; y++)
      for (let x = ROOM; x < w - ROOM; x++) {
        let ok = this.seen[y * w + x]
        for (let v = -ROOM; ok && v <= ROOM; v++) for (let u = -ROOM; ok && u <= ROOM; u++) if (u * u + v * v <= ROOM * ROOM && !this.seen[(y + v) * w + x + u]) ok = 0
        out[y * w + x] = ok
      }
    return out
  }

  /** can he stand at a pixel of the paper and get there */
  reaches(px: number, py: number) {
    const i = this.floors.at(px, py)
    return i >= 0 && this.seen[i] === 1
  }

  /** floor that he can stand on but never gets to, and the floor he gets to: 1 and 2, for every pixel in here */
  get lit(): Uint8Array {
    const { on, w, h } = this.floors, out = new Uint8Array(w * h), left = (i: number) => on[i] > 0 && !this.seen[i]
    // the thin edge of a floor isn't somewhere he can't get to
    for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) {
      const i = y * w + x
      if (this.seen[i]) out[i] = 2
      else if (left(i) && left(i - 3) && left(i + 3) && left(i - 2 * w) && left(i + 2 * w)) for (let v = -2; v < 3; v++) for (let u = -3; u < 4; u++) if (left(i + v * w + u)) out[i + v * w + u] = 1
    }
    return out
  }

  /** how many pixels of floor he gets to */
  get size() { return this.seen.reduce((s, v) => s + v, 0) }

  /** where he is after walking a way for some time. dx and dy are -1, 0 or 1 */
  step([x, y]: Pt, dx: number, dy: number, seconds: number): Pt {
    const p = this.stride.step({ x, y }, dx, dy, SPEED * seconds)
    return [p.x, p.y]
  }

  /** the way to a spot, or to the closest one he gets to */
  way([x, y]: Pt, to: Pt): Pt[] {
    return wayTo(this.doc, CFG, { x, y }, { x: to[0], y: to[1] }, { step: 3, reach: 5 }).pts.slice(1).map((p) => [p.x, p.y])
  }

  private high(px: number, py: number) {
    const i = this.floors.at(px, py)
    return i < 0 ? 0 : this.floors.high[i]
  }

  /** how close he is at a spot. whatever is closer than this is in front of him */
  close(px: number, py: number) {
    const x = Math.round(px), y = Math.round(py), { floors: f } = this, i = f.at(px, py)
    // on top of a thing he's as close as that top is
    if (i >= 0 && f.on[i] && f.high[i]) return 3 * ((f.high[i] - 100) / 25) + (2 * (y + 0.5 - PAPER.cy)) / STEP
    return this.d.ground.near[y * PAPER.w + x]
  }
}
