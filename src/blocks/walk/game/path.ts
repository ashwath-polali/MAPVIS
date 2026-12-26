// this is src/game/pmap/path.ts of the game, taken over by scripts/steps.ts
// finding the way over the floor, by the same rule a body walks by
import { canStand, canStandFrom, near, type MaskDoc, type WalkCfg } from './walk.ts'

export type Pt = { x: number; y: number }

export type PathOpts = {
  /** how far apart the spots it tries are */
  step?: number
  /** how near the goal counts as there */
  reach?: number
  /** how many spots it may look at before giving up */
  maxNodes?: number
  /** what a step costs at a spot, on top of how long it is */
  toll?: (x: number, y: number) => number
}

/** how many times a corner is softened, and what a step may cost there before it counts as close to an edge */
const PASSES = 24
const NEAR = 3

const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
const DIAGONAL = Math.SQRT2 - 1

/** every spot a search has come to, by number. somebody is always looking for a way, so the same lists are used again */
class Spots {
  size = 0
  x!: Int32Array
  y!: Int32Array
  /** how high the floor is there, or 0 where nobody can stand */
  level!: Float64Array
  toll!: Float64Array
  /** what it takes to get there, and the spot before it */
  gone!: Float64Array
  from!: Int32Array
  done!: Uint8Array
  private slots!: Int32Array

  constructor() { this.make(8192) }

  private make(n: number) {
    this.x = new Int32Array(n); this.y = new Int32Array(n); this.from = new Int32Array(n)
    this.level = new Float64Array(n); this.toll = new Float64Array(n); this.gone = new Float64Array(n)
    this.done = new Uint8Array(n)
    this.slots = new Int32Array(n * 4)
  }

  clear() { this.size = 0; this.slots.fill(0) }

  /** where a spot is kept, or where it would go */
  private slot(x: number, y: number): number {
    const { slots } = this, last = slots.length - 1
    let k = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) & last
    for (let n = slots[k]; n && (this.x[n - 1] !== x || this.y[n - 1] !== y); n = slots[k]) k = (k + 1) & last
    return k
  }

  /** its number, or -1 for one it hasn't come to before */
  find(x: number, y: number): number { return this.slots[this.slot(x, y)] - 1 }

  add(x: number, y: number, level: number, toll: number): number {
    if (this.size === this.x.length) this.grow()
    const n = this.size++
    this.slots[this.slot(x, y)] = n + 1
    this.x[n] = x; this.y[n] = y; this.level[n] = level; this.toll[n] = toll
    this.gone[n] = Infinity; this.from[n] = -1; this.done[n] = 0
    return n
  }

  private grow() {
    const { x, y, level, toll, gone, from, done, size } = this
    this.make(size * 2)
    this.x.set(x); this.y.set(y); this.level.set(level); this.toll.set(toll); this.gone.set(gone); this.from.set(from); this.done.set(done)
    for (let n = 0; n < size; n++) this.slots[this.slot(x[n], y[n])] = n + 1
  }
}

/** the ones still to look at, nearest guess first */
class Queue {
  size = 0
  private of = new Int32Array(16384)
  private by = new Float64Array(16384)

  push(n: number, guess: number) {
    if (this.size === this.of.length) {
      const { of, by } = this
      this.of = new Int32Array(of.length * 2); this.of.set(of)
      this.by = new Float64Array(by.length * 2); this.by.set(by)
    }
    const { of, by } = this
    let i = this.size++
    while (i) {
      const up = (i - 1) >> 1
      if (by[up] <= guess) break
      of[i] = of[up]; by[i] = by[up]
      i = up
    }
    of[i] = n; by[i] = guess
  }

  pop(): number {
    const { of, by } = this, top = of[0], size = --this.size, n = of[size], guess = by[size]
    let i = 0
    for (;;) {
      let k = 2 * i + 1
      if (k >= size) break
      if (k + 1 < size && by[k + 1] < by[k]) k++
      if (by[k] >= guess) break
      of[i] = of[k]; by[i] = by[k]
      i = k
    }
    of[i] = n; by[i] = guess
    return top
  }
}

const lists = { spots: new Spots(), queue: new Queue() }

type Found = { points: Pt[]; reached: boolean; nodes: number }

/** the shortest way there, ending on the floor beside a spot he can't stand on. when there isn't one, the way to the nearest spot it found, with reached false */
export function findPath(doc: MaskDoc, cfg: WalkCfg, from: Pt, to: Pt, opts: PathOpts = {}): Found {
  return search(lists, doc, cfg, from, to, opts)(Infinity)!
}

/** the same a bit at a time, so nothing has to stand still for it. what it gives back looks at that many more spots, and has nothing to say until it's there. it has lists of its own, and only the last way that was asked for has them */
export function slowFinder() {
  const own = { spots: new Spots(), queue: new Queue(), no: 0 }
  return (doc: MaskDoc, cfg: WalkCfg, from: Pt, to: Pt, opts: PathOpts = {}): ((most: number) => Found | null) => {
    const no = ++own.no, more = search(own, doc, cfg, from, to, opts)
    return (most) => (no === own.no ? more(most) : findPath(doc, cfg, from, to, opts))
  }
}
export const findSlowly = slowFinder()

function search({ spots, queue }: { spots: Spots; queue: Queue }, doc: MaskDoc, cfg: WalkCfg, from: Pt, to: Pt, opts: PathOpts): (most: number) => Found | null {
  const step = Math.max(1, Math.round(opts.step ?? 4))
  const reach = opts.reach ?? Math.max(step * 2, 10)
  const maxNodes = opts.maxNodes ?? 40_000
  const { toll } = opts
  const flat = cfg.yScale || 1
  const away = (x: number, y: number) => Math.hypot(x - to.x, (y - to.y) / flat)
  const stands = (x: number, y: number) => canStand(doc, cfg, x, y), last = stands(to.x, to.y) ? [{ x: to.x, y: to.y }] : []
  if (away(from.x, from.y) <= reach) return () => ({ points: last, reached: true, nodes: 0 })
  // somebody who isn't on the floor sets off from the floor nearest them
  if (!doc.lvlAt(from.x, from.y)) from = floorNear(from, stands, flat) ?? from

  const goal = { x: to.x / step, y: to.y / (step * flat) }
  const guess = (x: number, y: number) => {
    const dx = Math.abs(x - goal.x), dy = Math.abs(y - goal.y)
    return Math.max(dx, dy) + DIAGONAL * Math.min(dx, dy)
  }

  let start = { x: Math.round(from.x / step), y: Math.round(from.y / (step * flat)) }
  // right against a wall he is on the floor while the spot nearest him isn't, so the search starts beside it
  const lvl = doc.lvlAt(from.x, from.y)
  const open = (c: Pt) => canStandFrom(doc, cfg, c.x * step, c.y * step * flat, lvl)
  if (!open(start)) {
    const off = (c: Pt) => Math.hypot(c.x * step - from.x, (c.y * step * flat - from.y) / flat)
    start = DIRS.map(([dx, dy]) => ({ x: start.x + dx, y: start.y + dy })).filter(open).sort((a, b) => off(a) - off(b))[0] ?? start
  }

  spots.clear()
  queue.size = 0
  const first = spots.add(start.x, start.y, doc.lvlAt(start.x * step, start.y * step * flat), 0)
  spots.gone[first] = 0
  queue.push(first, guess(start.x, start.y))
  const now = { best: first, bestAway: away(start.x * step, start.y * step * flat), nodes: 0 }

  return (most) => {
    let { best, bestAway, nodes } = now, reached = false
    const till = Math.min(maxNodes, nodes + most)
    while (queue.size && nodes < till) {
      const c = queue.pop()
      if (spots.done[c]) continue
      spots.done[c] = 1
      nodes++
      const cx = spots.x[c], cy = spots.y[c], far = away(cx * step, cy * step * flat)
      if (far < bestAway) { bestAway = far; best = c }
      if (far <= reach) { reached = true; best = c; break }
      const on = spots.level[c], had = spots.gone[c]
      for (let d = 0; d < 8; d++) {
        const [dx, dy] = DIRS[d], nx = cx + dx, ny = cy + dy
        let n = spots.find(nx, ny)
        if (n < 0) {
          const x = nx * step, y = ny * step * flat, level = doc.lvlAt(x, y), stands = level > 0 && canStandFrom(doc, cfg, x, y, level)
          n = spots.add(nx, ny, stands ? level : 0, stands && toll ? 1 + toll(x, y) : 1)
        }
        if (spots.done[n] || !spots.level[n] || !near(cfg, spots.level[n], on)) continue
        const gone = had + (d > 3 ? Math.SQRT2 : 1) * spots.toll[n]
        if (spots.gone[n] <= gone) continue
        spots.gone[n] = gone
        spots.from[n] = c
        queue.push(n, gone + guess(nx, ny))
      }
    }

    if (!reached && queue.size && nodes < maxNodes) {
      now.best = best; now.bestAway = bestAway; now.nodes = nodes
      return null
    }

    const points: Pt[] = []
    for (let c = best; spots.from[c] >= 0; c = spots.from[c]) points.push({ x: spots.x[c] * step, y: spots.y[c] * step * flat })
    points.reverse()
    if (reached) points.push(...last)
    return { points, reached, nodes }
  }
}

/** what it costs to walk straight from one spot to the other, and more than anything when he can't */
function costOf(doc: MaskDoc, cfg: WalkCfg, a: Pt, b: Pt, toll?: PathOpts['toll']): number {
  const long = Math.hypot(b.x - a.x, (b.y - a.y) / (cfg.yScale || 1)), n = Math.ceil(long / cfg.hip)
  let lvl = doc.lvlAt(a.x, a.y), cost = long
  for (let i = 1; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n, y = a.y + ((b.y - a.y) * i) / n
    if (!canStandFrom(doc, cfg, x, y, lvl)) return Infinity
    lvl = doc.lvlAt(x, y)
    if (toll) cost += (toll(x, y) * long) / n
  }
  return cost
}

/** whether a body can walk straight from one spot to the other */
export const straight = (doc: MaskDoc, cfg: WalkCfg, a: Pt, b: Pt) => costOf(doc, cfg, a, b) < Infinity

/** the way there with its needless corners taken out, starting from where he is. with a toll it bends gently at the ones that are left */
export function wayTo(doc: MaskDoc, cfg: WalkCfg, from: Pt, to: Pt, opts?: PathOpts): { pts: Pt[]; reached: boolean } {
  const { points, reached } = findPath(doc, cfg, from, to, opts)
  return { pts: smooth(doc, cfg, from, points, opts?.toll), reached }
}

/** the second half of that, for a way that was found already */
export function smooth(doc: MaskDoc, cfg: WalkCfg, from: Pt, points: Pt[], toll?: PathOpts['toll']): Pt[] {
  const all = [{ x: from.x, y: from.y }, ...points]
  const paid = [0]
  for (let i = 1; i < all.length; i++) paid.push(paid[i - 1] + Math.min(1e6, costOf(doc, cfg, all[i - 1], all[i], toll)))
  const pts = [all[0]]
  for (let i = 0; i < all.length - 1;) {
    const good = (j: number) => costOf(doc, cfg, all[i], all[j], toll) <= paid[j] - paid[i] + 1e-6
    let j = i + 1, by = 1
    while (j + by < all.length && good(j + by)) { j += by; by *= 2 }
    for (; by >= 1; by >>= 1) if (j + by < all.length && good(j + by)) j += by
    pts.push(all[j])
    i = j
  }
  return toll ? bent(doc, cfg, pts, toll) : pts
}

/** a line of spots this far apart along the way */
export function dotted(pts: Pt[], every: number, flat: number): Pt[] {
  const out = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.ceil(Math.hypot(b.x - a.x, (b.y - a.y) / flat) / every)
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })
  }
  return out
}

/** rounds the corners off, by letting every spot settle between the two beside it. none of them gets close to an edge it wasn't close to before */
function bent(doc: MaskDoc, cfg: WalkCfg, pts: Pt[], toll: (x: number, y: number) => number): Pt[] {
  const line = dotted(pts, cfg.charH / 4, cfg.yScale || 1), most = line.map((p) => Math.max(NEAR, toll(p.x, p.y)))
  for (let pass = 0; pass < PASSES; pass++) {
    for (let i = 1; i < line.length - 1; i++) {
      const a = line[i - 1], b = line[i], c = line[i + 1]
      const p = { x: (a.x + b.x * 2 + c.x) / 4, y: (a.y + b.y * 2 + c.y) / 4 }
      // most of the way is straight already
      if (Math.abs(p.x - b.x) + Math.abs(p.y - b.y) < 0.02) continue
      if (toll(p.x, p.y) <= most[i] && straight(doc, cfg, a, p) && straight(doc, cfg, p, c)) line[i] = p
    }
  }
  return line
}

/** the nearest spot a body can stand on, or null with none in reach */
export function floorNear(at: Pt, stands: (x: number, y: number) => boolean, flat = 1, within = 24): Pt | null {
  if (stands(at.x, at.y)) return { x: at.x, y: at.y }
  let best: Pt | null = null, bestAway = within
  for (let y = Math.ceil(at.y - within * flat); y <= at.y + within * flat; y++) {
    for (let x = Math.ceil(at.x - within); x <= at.x + within; x++) {
      const d = Math.hypot(x - at.x, (y - at.y) / flat)
      if (d < bestAway && stands(x, y)) { best = { x, y }; bestAway = d }
    }
  }
  return best
}
