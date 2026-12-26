import type { Pt } from './draw/lines.ts'
import type { Room3 } from './exact.ts'
import { THOR, lean, roomOf, roomsOf, turnedBy } from './exact.ts'
import { copiedGroups } from './groups.ts'
import { round, shifted } from './moved.ts'
import { named } from './names.ts'
import { inserted } from './order.ts'
import type { Block, Plan } from './plan.ts'
import { isFloor, isThing } from './plan.ts'
import { grown } from './resized.ts'
import { tidied } from './tidied.ts'

/** more of the same. everything in here is in Thors, like the numbers somebody types */
export interface Repeating {
  /** how many there are in the end */
  many: number
  /** a row, a circle on the ground, or one that stands up like a wheel, along one side of the ground or the other */
  way: 'row' | 'flat' | 'x' | 'y'
  /** how far to the next one of a row */
  x: number; y: number
  /** each one so much higher than the one before */
  up: number
  /** and turned and bigger than that */
  turn: number; size: number
  /** the middle of the circle, and how high it is when it stands */
  cx: number; cy: number; cz: number
  /** they turn along with the circle, like spokes. without it every one stays the way it is, like the cabins of a wheel */
  turns: boolean
  /** all of them as high as the first one. without it each one stands on its own ground */
  level: boolean
}

/** where a circle around some things starts: round the middle of whatever they are part of or stand on, and next to them when there is nothing */
export function startOf(plan: Plan, which: number[], zs: number[], heightOf: (i: number) => number): Repeating {
  const r = roomsOf(which.map((i, k) => roomOf(plan.blocks[i], zs[k]))), m = [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, (r.z0 + r.z1) / 2], mine = new Set(which), groups = new Map<string, Room3[]>()
  plan.blocks.forEach((b, i) => {
    if (mine.has(i) || b.hidden || !b.at || !isThing(b)) return
    let g = b.group
    while (g && plan.groups?.[g]?.in) g = plan.groups[g].in
    const key = g ?? `one ${i}`
    groups.set(key, [...(groups.get(key) ?? []), roomOf(b, heightOf(i))])
  })
  // the closest thing that reaches this far, and isn't somewhere else completely
  let best: { c: number[]; far: number } | null = null
  for (const all of groups.values()) {
    const q = roomsOf(all), c = [(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, (q.z0 + q.z1) / 2], gap = Math.max(q.x0 - r.x1, r.x0 - q.x1, q.y0 - r.y1, r.y0 - q.y1, q.z0 - r.z1, r.z0 - q.z1), far = Math.hypot(c[0] - m[0], c[1] - m[1])
    if (gap > 1.2 || Math.max(q.x1 - q.x0, q.y1 - q.y0, q.z1 - q.z0) < Math.max(r.x1 - r.x0, r.y1 - r.y0) * 0.8) continue
    if (!best || far < best.far) best = { c, far }
  }
  // eight of them have to fit round the middle, or they'd all stand in each other
  const size = Math.max(r.x1 - r.x0, r.y1 - r.y0), room = (size * 8 * 1.1) / (2 * Math.PI), up = best ? Math.abs(best.c[2] - m[2]) : 0
  const [cx, cy, cz] = best && Math.hypot(best.c[0] - m[0], best.c[1] - m[1]) + up > Math.max(0.4, room * 0.7) ? best.c : [m[0] - Math.max(5, room), m[1], m[2]], t = (v: number) => Math.round((v / THOR) * 100) / 100
  return { many: 8, way: 'flat', x: Math.max(1, Math.ceil((r.x1 - r.x0) / THOR + 0.5)), y: 0, up: 0, turn: 0, size: 100, cx: t(cx), cy: t(cy), cz: t(cz), turns: true, level: which.every((i) => plan.blocks[i].on !== undefined || plan.blocks[i].z !== undefined) }
}

/** the plan with all of them, and which ones they are. the first ones are the ones that were there */
export function repeated(plan: Plan, which: number[], zs: number[], floor: (x: number, y: number) => number | null, o: Repeating): { plan: Plan; first: number[]; all: number[] } {
  const old = which.map((i) => plan.blocks[i]), n = Math.max(1, Math.min(60, Math.round(o.many))), r = roomsOf(old.map((b, k) => roomOf(b, zs[k]))), m = [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, (r.z0 + r.z1) / 2], c = [o.cx * THOR, o.cy * THOR, o.cz * THOR]
  let now = plan, made: number[] = []
  if (!old.length || old.length * n > 600) return { plan, first: which, all: which }
  for (let k = 1; k < n; k++) {
    const grow = Math.pow(Math.max(0.1, o.size / 100), k), a = o.way === 'row' ? o.turn * k : (360 / n) * k, t = (a * Math.PI) / 180, up = o.up * THOR * k
    // where the middle of this one is
    let to = [m[0] + o.x * THOR * k, m[1] + o.y * THOR * k, m[2]]
    if (o.way === 'flat') to = [c[0] + (m[0] - c[0]) * Math.cos(t) - (m[1] - c[1]) * Math.sin(t), c[1] + (m[0] - c[0]) * Math.sin(t) + (m[1] - c[1]) * Math.cos(t), m[2]]
    if (o.way === 'x') to = [c[0] + (m[0] - c[0]) * Math.cos(t) + (m[2] - c[2]) * Math.sin(t), m[1], c[2] - (m[0] - c[0]) * Math.sin(t) + (m[2] - c[2]) * Math.cos(t)]
    if (o.way === 'y') to = [m[0], c[1] + (m[1] - c[1]) * Math.cos(t) - (m[2] - c[2]) * Math.sin(t), c[2] + (m[1] - c[1]) * Math.sin(t) + (m[2] - c[2]) * Math.cos(t)]
    const by: Pt = [to[0] - m[0], to[1] - m[1]], high = to[2] - m[2] + up, stands = o.way === 'x' || o.way === 'y', about: Pt = [m[0], m[1]], hang = o.level || stands || up !== 0
    // round its own middle first, and then all of it goes there
    let own = old.map((b, q) => ({ b, z: zs[q] }))
    if (stands && o.turns) own = lean(old, zs, o.way === 'x' ? 'tilt' : 'roll', a)
    else if (a % 360 && (o.way === 'row' || o.turns)) own = own.map((q) => ({ ...q, b: turnedBy(q.b, a, about) }))
    const next = own.map(({ b, z }) => {
      const big = grow === 1 ? b : grown(b, grow, about, 0), went = shifted(big, ...by)
      if (isFloor(b)) return up ? { ...went, h: round((went.h ?? 0) + up) } : went
      if (!went.at || !isThing(b)) return went
      const low = r.z0 + (z - r.z0) * grow, f = floor(...went.at) ?? 0
      return hang ? tidied({ ...went, z: undefined, on: round(low + high - f) || undefined }) : tidied(z - r.z0 > 0.05 ? { ...went, z: undefined, on: round(low + (floor(...to.slice(0, 2) as Pt) ?? 0) - r.z0 - f) || undefined } : { ...went, z: undefined, on: undefined })
    })
    const got = copiedGroups(plan, which, named(next as Block[], now.blocks), now), blocks = inserted(now.blocks, got.now)
    made = [...made.map((i) => blocks.indexOf(now.blocks[i])), ...got.now.map((b) => blocks.indexOf(b))]
    now = { ...got.plan, blocks }
  }
  const first = old.map((b) => now.blocks.indexOf(b))
  return { plan: now, first, all: [...first, ...made].sort((p, q) => p - q) }
}
