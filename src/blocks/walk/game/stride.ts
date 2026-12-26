// this is src/game/pmap/stride.ts of the game, taken over by scripts/steps.ts
// walking by the keys: along walls, and round a post or a trunk that is dead ahead
import { floorNear, type Pt } from './path.ts'
import { canStand, canStandFrom, near, type MaskDoc, type WalkCfg } from './walk.ts'

const rad = (d: number) => (d * Math.PI) / 180

/** the grid he looks for a way past a thing on, in pixels, and how far it goes ahead, back and to each side, in body heights */
const GRID = 1.5
const AHEAD = 2.9
const BACK = 0.4
const BESIDE = 2.4
/** a way past has to bring him this much further. he goes at most this much to the side for it before it leads him on, as much as along a wall, or comes back to where he was heading */
const FURTHER = 0.85
const OFF = 0.5
const STEEP = Math.tan(rad(70))
/** the eight ways over that grid, and what they cost: a straight one 5 and a slanted one 7 */
const OVER = [[1, 0, 5], [0, 1, 5], [0, -1, 5], [-1, 0, 5], [1, 1, 7], [1, -1, 7], [-1, 1, 7], [-1, -1, 7]]
/** the most ground he covers before he looks at the floor again, so he can't run over a thin wall */
const LOOK = 1.5
/** how he may turn at a wall, the least first. what he runs into more head-on than that stops him */
const TURNS = Array.from({ length: 28 }, (_, i) => rad((i + 1) * 2.5)).flatMap((a) => [a, -a])
/** how long a way along a wall has to be free, and the most he turns for it */
const RUNS = [[10, rad(70)], [6, rad(70)], [3, rad(60)]]
/** how much of that he goes before he looks for a better one */
const STRETCH = 3
/** the edge of a slanted wall is a staircase of pixels. when there's no way on from right where he is, he steps this much away from it */
const ASIDE = [0.5, 1].flatMap((d) => Array.from({ length: 8 }, (_, i) => ({ x: Math.cos(rad(i * 45)) * d, y: Math.sin(rad(i * 45)) * d })))
/** how long he stands at a wall before he looks again whether somebody made room, in steps */
const AGAIN = 12

export class Stride {
  private way: Pt[] = []
  private push = ''
  private shut: { at: Pt; wait: number } | null = null
  /** the way along the wall he's at, and how far he goes before he looks again */
  private along: { angle: number; left: number } | null = null

  private doc: MaskDoc
  private cfg: WalkCfg

  constructor(doc: MaskDoc, cfg: WalkCfg) {
    this.doc = doc
    this.cfg = cfg
  }

  private far(a: Pt, b: Pt) { return Math.hypot(a.x - b.x, (a.y - b.y) / this.cfg.yScale) }

  private from(at: Pt, angle: number, dist: number): Pt {
    return { x: at.x + Math.cos(angle) * dist, y: at.y + Math.sin(angle) * dist * this.cfg.yScale }
  }

  /** whether there is floor under him and under both of his feet, whoever is standing on it */
  private bare({ x, y }: Pt) {
    const { doc, cfg } = this, on = doc.bareAt ?? (() => 1)
    return on(x, y) > 0 && on(x - cfg.hip, y - cfg.hipDY) > 0 && on(x + cfg.hip, y - cfg.hipDY) > 0 && !doc.tight?.(x, y)
  }

  /** how high he is. it's below 0 when somebody has come so close that his feet don't fit there anymore, and 0 when he's right on their spot */
  private level(at: Pt) { return this.doc.lvlAt(at.x, at.y) * (canStand(this.doc, this.cfg, at.x, at.y) || !this.bare(at) ? 1 : -1) }

  /** whether he can go there from that high. off the spot of somebody he may walk any way there is floor, and next to them his feet may still be where they stand */
  private stands(p: Pt, lvl: number) {
    if (lvl > 0) return canStandFrom(this.doc, this.cfg, p.x, p.y, lvl)
    return this.bare(p) && (!lvl || near(this.cfg, this.doc.lvlAt(p.x, p.y), -lvl))
  }

  /** p, or the floor right next to it, as long as that's further on. put back onto the spot he's on he'd never get away from it */
  private onFloor(p: Pt, lvl: number, on: (p: Pt) => boolean) { return floorNear(p, (x, y) => on({ x, y }) && this.stands({ x, y }, lvl), this.cfg.yScale, 1.5) }

  /** where he is after pushing dx, dy for this much ground */
  step(at: Pt, dx: number, dy: number, dist: number): Pt {
    const many = Math.max(1, Math.ceil(dist / LOOK))
    for (let i = 0; i < many; i++) at = this.hop(at, dx, dy, dist / many)
    return at
  }

  private hop(at: Pt, dx: number, dy: number, dist: number): Pt {
    const push = `${dx},${dy}`, want = Math.atan2(dy, dx)
    if (push !== this.push) { this.push = push; this.way = []; this.shut = null; this.along = null }
    // the edge of the floor is rough, and somebody who was sent along it can stop half a pixel off it
    if (!this.bare(at)) at = floorNear(at, (x, y) => canStand(this.doc, this.cfg, x, y), this.cfg.yScale) ?? at
    if (this.shut) {
      const { at: was, wait } = this.shut, p = this.from(at, want, dist)
      if (this.far(at, was) < 0.01 && !this.stands(p, this.level(at)) && wait) { this.shut.wait--; return at }
      this.shut = null
    }
    if (!this.way.length) {
      const p = this.slide(at, want, dist)
      if (p) return p
      this.way = this.past(at, want, true) ?? this.past(at, want, false) ?? []
      if (!this.way.length) this.shut = { at, wait: AGAIN }
    }
    while (this.way.length && dist > 0) {
      const to = this.way[0], d = this.far(at, to), lvl = this.level(at)
      if (d > dist) {
        const p = { x: at.x + ((to.x - at.x) * dist) / d, y: at.y + ((to.y - at.y) * dist) / d }
        if (this.stands(p, lvl)) return p
      }
      // somebody walked into it
      if (!this.stands(to, lvl)) this.way = []
      else at = this.way.shift()!
      dist -= d
    }
    return at
  }

  private slide(at: Pt, want: number, dist: number): Pt | null {
    const lvl = this.level(at), ahead = this.from(at, want, dist)
    // he leaves the wall when there's as much room in front of him as he looks ahead
    if (this.along && this.free(at, want, RUNS[0][0], lvl)) this.along = null
    if (this.along) {
      const { angle } = this.along, p = this.from(at, angle, dist * Math.cos(angle - want))
      if (this.along.left > 0 && this.stands(p, lvl)) { this.along.left -= dist; return p }
    } else if (this.stands(ahead, lvl)) return ahead
    for (const [long, most] of RUNS) {
      const p = this.follow(at, want, this.turn(at, want, long, most, lvl), dist, lvl)
      if (p) return p
    }
    this.along = null
    if (this.stands(ahead, lvl)) return ahead
    for (const { x, y } of ASIDE) {
      const a = { x: at.x + x, y: at.y + y * this.cfg.yScale }
      const p = this.stands(a, lvl) && this.follow(a, want, this.turn(a, want, 6, rad(70), lvl), dist, lvl)
      if (p) return p
    }
    return null
  }

  private follow(at: Pt, want: number, turn: number | null, dist: number, lvl: number): Pt | null {
    if (turn === null) return null
    const angle = want + turn, cos = Math.cos(angle), sin = Math.sin(angle) / this.cfg.yScale
    const p = this.onFloor(this.from(at, angle, dist * Math.cos(turn)), lvl, (q) => (q.x - at.x) * cos + (q.y - at.y) * sin > dist * 0.1)
    if (p) this.along = { angle, left: STRETCH }
    return p
  }

  /** how much he has to turn so that the way is free for this far, or null when even the most isn't enough */
  private turn(at: Pt, want: number, long: number, most: number, lvl: number): number | null {
    return TURNS.find((t) => Math.abs(t) <= most + 0.001 && this.free(at, want + t, long, lvl)) ?? null
  }

  /** whether he can go straight on that way for this far */
  private free(at: Pt, angle: number, long: number, lvl: number): boolean {
    for (let d = 0.5; d < long + 0.5; d += 0.5) {
      const p = this.from(at, angle, Math.min(d, long))
      if (!this.stands(p, lvl)) return false
      lvl = this.doc.lvlAt(p.x, p.y)
    }
    return true
  }

  /** the shortest way past whatever is right in front of him, a corner he only hits with a shoulder, a post, the end of a railing. a short one leads him on at once, the way a wall does. any other has to come back to where he was heading.
   *  the grid starts where he is and lies the way he's heading */
  private past(at: Pt, want: number, short: boolean): Pt[] | null {
    const { doc, cfg } = this, tall = cfg.charH / GRID
    const back = Math.ceil(tall * BACK), wide = Math.ceil(tall * BESIDE), cols = wide * 2 + 1, all = (back + Math.ceil(tall * AHEAD) + 1) * cols
    const spot = (n: number) => this.from(this.from(at, want, (Math.floor(n / cols) - back) * GRID), want + rad(90), ((n % cols) - wide) * GRID)
    const gone = new Int32Array(all).fill(1e9), before = new Int32Array(all), level = new Int16Array(all), first = back * cols + wide, turns: number[][] = [[first]]
    gone[first] = 0
    level[first] = doc.lvlAt(at.x, at.y)
    for (let cost = 0; cost < turns.length; cost++) for (const n of turns[cost] ?? []) {
      if (gone[n] !== cost) continue
      const on = Math.floor(n / cols) - back, off = (n % cols) - wide
      if (on >= tall * FURTHER && (short || (Math.abs(off) <= tall * OFF && cost / 5 < on * 2 + tall * 0.4))) {
        const spots: Pt[] = []
        for (let k = n; k !== first; k = before[k]) spots.unshift(spot(k))
        return this.straighten(at, spots)
      }
      for (const [r, c, more] of OVER) {
        const k = n + r * cols + c, aside = Math.abs(off + c)
        if (k < 0 || k >= all || aside > wide || gone[k] <= cost + more || (short && aside > tall * OFF + STEEP * Math.max(0, on + r))) continue
        const p = spot(k)
        level[k] ||= canStand(doc, cfg, p.x, p.y) ? doc.lvlAt(p.x, p.y) : -1
        if (level[k] < 0 || !near(cfg, level[k], level[n]) || (more > 5 && !this.line(spot(n), p))) continue
        gone[k] = cost + more
        before[k] = n;
        (turns[cost + more] ??= []).push(k)
      }
    }
    return null
  }

  /** the same way in as few straight pieces as it takes */
  private straighten(at: Pt, spots: Pt[]): Pt[] {
    const way: Pt[] = []
    for (let i = 0; i < spots.length;) {
      let j = spots.length - 1, line = this.line(at, spots[j])
      while (!line && --j > i) line = this.line(at, spots[j])
      j = Math.max(i, j)
      way.push(...(line ?? this.line(at, spots[i]) ?? [spots[i]]))
      at = spots[j]
      i = j + 1
    }
    return way
  }

  /** every half pixel straight from one spot to the other, or null when he can't stand on one of them */
  private line(a: Pt, b: Pt): Pt[] | null {
    const n = Math.ceil(this.far(a, b) * 2), out: Pt[] = []
    for (let i = 1, lvl = this.doc.lvlAt(a.x, a.y); i <= n; i++) {
      const p = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }
      if (!this.stands(p, lvl)) return null
      lvl = this.doc.lvlAt(p.x, p.y)
      out.push(p)
    }
    return out
  }
}
