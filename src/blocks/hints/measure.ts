import { wholes } from '../whole.ts'
import type { Pt } from '../draw/lines.ts'
import { outlineOf } from '../draw/ground.ts'
import { along, area, inside, middle, offLine } from '../draw/lines.ts'
import { WALK } from '../draw/sheet.ts'
import { PAPER, STEP, THING, atX, atY } from '../draw/space.ts'
import type { Drawing } from '../drawing.ts'
import type { Piece } from '../pieces.ts'
import { isFloor, isThing } from '../plan.ts'
import type { Walk } from '../walk/walk.ts'

export interface Place { x: number; y: number }

/** an island in numbers */
export interface Look {
  /** how far the highest thing is over the water, and how far over everything that isn't close to it, in steps */
  high: number
  over: number
  highest: number
  /** how wide the island is, in steps */
  wide: number
  /** the heights of its floors that you can see, hills too */
  heights: number[]
  /** how much of the ground close to the host and the game is free, 0 to 1 */
  room: { name: string; free: number; who: number; at: Place }[]
  /** how much of the edge has something on it, and the middle of the longest part that has nothing */
  edge: number
  bareEdge: number
  bareEdgeAt: Place
  /** how much of the way is behind something, and what hides the most */
  hidden: number
  hider: number
  /** the widest round of floor with nothing on it, in steps, and where it is */
  empty: number
  emptyAt: Place
  /** the biggest thing somebody built, and how much of the picture of the island it or a field takes, 0 to 1 */
  biggest: number
  share: number
  /** houses that look the same and stand in a row */
  same: number[]
  things: number
}

const GREEN = ['tree', 'bush', 'flowers', 'hedge', 'rock', 'fence']

/** the biggest thing somebody built and how many pixels of it anybody sees. a hoop out of four shapes is one thing */
function biggest(d: Drawing, seen: Map<number, number>): [who: number, pixels: number] {
  let best: [number, number] = [0, 0]
  for (const w of wholes(d.plan)) {
    const all = w.who.map((i) => d.blocks[i]).filter((b) => b && isThing(b) && !GREEN.includes(b.kind)).map((b) => b.who).sort((a, b) => (seen.get(b) ?? 0) - (seen.get(a) ?? 0)), sum = all.reduce((n, who) => n + (seen.get(who) ?? 0), 0)
    if (all.length && sum > best[1]) best = [all[0], sum]
  }
  return best
}

export function measure(d: Drawing, walk: Walk): Look {
  const { sheet, ground } = d, W = PAPER.w, { r } = walk.floors
  const tops = new Map<number, number>(), seen = new Map<number, number>(), covers = new Map<number, number>()
  let floor = 0, behind = 0, x0 = W, x1 = 0
  const high = (near: Float32Array, p: number, y: number) => near[p] - ((near[p] + (y + 0.5 - PAPER.cy) / STEP) * 2) / 3
  const visible = new Map<number, number>(), floors = new Set(d.blocks.filter(isFloor).map((b) => b.who))
  for (let y = r.y0; y < r.y1; y++)
    for (let x = r.x0, p = y * W + r.x0; x < r.x1; x++, p++) {
      if (!sheet.part[p]) continue
      const who = sheet.who[p], h = high(sheet.near, p, y)
      if (who > 0) {
        if (h > (tops.get(who) ?? -9)) tops.set(who, h)
        seen.set(who, (seen.get(who) ?? 0) + 1)
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
      }
      if (ground.part[p] === 1) {
        if (sheet.part[p] === 1 && floors.has(ground.who[p])) {
          const k = Math.round(high(ground.near, p, y) * 2) / 2
          visible.set(k, (visible.get(k) ?? 0) + 1)
        }
        if (ground.flag[p] & WALK) {
          floor++
          if (sheet.part[p] === THING) {
            behind++
            covers.set(who, (covers.get(who) ?? 0) + 1)
          }
        }
      }
    }
  const places = d.blocks.map((b) => {
    const at = b.at ?? b.from ?? middle(b.shape ?? b.along ?? (b.box ? [[b.box[0], b.box[1]], [b.box[2], b.box[3]]] : Array.isArray(b.round) ? [[b.round[0], b.round[1]]] : [[0, 0]]))
    return { who: b.who, kind: b.kind, at, top: tops.get(b.who) ?? 0 }
  }).filter((q) => (isFloor({ kind: q.kind }) || isThing({ kind: q.kind })) && !['lamp', 'flag', 'floodlight', 'lights', 'bunting'].includes(q.kind))
  const best = places.reduce((a, b) => (b.top > a.top ? b : a), { who: 0, kind: '', at: [0, 0] as Pt, top: 0 })
  const others = places.filter((q) => Math.hypot(q.at[0] - best.at[0], q.at[1] - best.at[1]) > 7).reduce((m, q) => Math.max(m, q.top), 0)
  const heights = [...visible].filter(([, n]) => n > 150).map(([h]) => h).sort((a, b) => a - b).filter((h, i, all) => !i || h - all[i - 1] > 0.6)
  const { empty, emptyAt } = emptiest(d), all = [...seen.values()].reduce((a, b) => a + b, 0), [built, most] = biggest(d, seen), field = Math.max(0, ...d.blocks.filter((b) => b.kind === 'patch').map((b) => Math.abs(area(outlineOf(b))) * STEP * STEP))
  return {
    high: best.top, over: best.top - others, highest: best.who, wide: (x1 - x0) / STEP, heights,
    room: walk.goals.filter((g) => ['host', 'game'].includes(g.name)).map((g) => ({ name: g.name, at: g, ...roomAt(walk, g) })),
    ...edges(d), hidden: floor ? behind / floor : 0, hider: [...covers].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0, empty, emptyAt, biggest: built, share: Math.max(most, field / 2) / (all || 1), same: rows(d), things: d.pieces.filter((p) => p.who > 0).length,
  }
}

/** how much of the ground around a spot he can stand on */
function roomAt(walk: Walk, g: Place) {
  const f = walk.floors, many = new Map<number, number>()
  let all = 0, free = 0
  for (let y = -16; y <= 16; y++)
    for (let x = -32; x <= 32; x++) {
      if (x * x + y * y * 4 > 1024) continue
      all++
      if (walk.reaches(g.x + x, g.y + y)) free++
      else {
        const i = f.at(g.x + x, g.y + y), who = i < 0 ? 0 : f.solid[i]
        if (who) many.set(who, (many.get(who) ?? 0) + 1)
      }
    }
  return { free: free / all, who: [...many].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0 }
}

/** the outline of all the land, step by step, and what stands on it */
function edges(d: Drawing) {
  const floors = d.plates.filter((q) => q.b.kind !== 'beach' && q.b.kind !== 'dock' && q.b.kind !== 'pier' && q.b.side !== 'round'), low = Math.min(...floors.map((q) => q.h), 9)
  const spots = floors.filter((q) => q.h < low + 5 || !floors.length).flatMap((q) => along(q.p, 1).map((p) => ({ p, h: q.h }))).filter(({ p }) => !floors.some((q) => inside(q.p, ...p) && offLine(q.p, p[0], p[1], true) > 0.4))
  if (!spots.length) return { edge: 1, bareEdge: 0, bareEdgeAt: { x: 0, y: 0 } }
  const full = (p: Pt, h: number) => floors.some((q) => q.h > h + 2.5 && (inside(q.p, ...p) || offLine(q.p, p[0], p[1], true) < 2.5)) || d.docks.some((b) => Math.hypot(b.from![0] - p[0], b.from![1] - p[1]) < 5) || d.pieces.some((q) => q.who > 0 && onIt(q, p, GREEN.includes(q.b.kind) ? 3 : 2.5))
  let bare = 0, run = 0, longest = 0, at = spots[0]
  const ok = spots.map(({ p, h }) => full(p, h))
  for (let i = 0; i < spots.length * 2; i++) {
    const k = i % spots.length, next = i > 0 && Math.hypot(spots[k].p[0] - spots[(k + spots.length - 1) % spots.length].p[0], spots[k].p[1] - spots[(k + spots.length - 1) % spots.length].p[1]) < 3
    run = ok[k] ? 0 : next ? run + 1 : 1
    if (run > longest && run <= spots.length) {
      longest = run
      at = spots[(k - (run >> 1) + spots.length) % spots.length]
    }
    if (i < spots.length && !ok[k]) bare++
  }
  return { edge: 1 - bare / spots.length, bareEdge: longest, bareEdgeAt: { x: atX(...at.p), y: atY(...at.p, at.h) } }
}

const onIt = (q: Piece, p: Pt, far: number) => (q.solid.length ? q.solid : q.over).some((s) => inside(s, ...p) || offLine(s, p[0], p[1], true) < far) || (q.b.at !== undefined && Math.hypot(q.b.at[0] - p[0], q.b.at[1] - p[1]) < far) || (q.b.along !== undefined && offLine(q.b.along, p[0], p[1]) < far)

/** the spot on a floor that is furthest from everything */
function emptiest(d: Drawing) {
  let empty = 0, emptyAt = { x: PAPER.cx, y: PAPER.cy }
  const spots = Object.values(d.plan.spots ?? {}).map((s) => (Array.isArray(s) ? s : s.at)), laid = d.blocks.filter((b) => ['stream', 'pool', 'patch', 'line'].includes(b.kind)), within = (b: (typeof laid)[0], x: number, y: number) => Array.isArray(b.round) ? Math.max(0, Math.hypot(b.round[0] - x, b.round[1] - y) - b.round[2]) : 0
  for (let x = -34; x < 34; x += 1)
    for (let y = -34; y < 34; y += 1) {
      const top = d.plateAt(x, y)
      if (!top || top.b.kind === 'beach' || top.b.kind === 'dock' || top.b.kind === 'pier') continue
      let far = offLine(top.p, x, y, true)
      if (far <= empty) continue
      for (const q of d.plates) if (q !== top && q.h > top.h) far = Math.min(far, offLine(q.p, x, y, true))
      for (const q of d.pieces) for (const s of q.who > 0 ? (q.solid.length ? q.solid : q.over) : []) far = Math.min(far, offLine(s, x, y, true))
      for (const b of laid) far = Math.min(far, b.along ? offLine(b.along, x, y) : Array.isArray(b.round) ? within(b, x, y) : b.shape ? offLine(b.shape, x, y, true) : b.box ? offLine([[b.box[0], b.box[1]], [b.box[2], b.box[1]], [b.box[2], b.box[3]], [b.box[0], b.box[3]]], x, y, true) : 99)
      for (const s of spots) far = Math.min(far, Math.hypot(s[0] - x, s[1] - y) + 1.5)
      if (far > empty) {
        empty = far
        emptyAt = { x: atX(x, y), y: atY(x, y, top.h) }
      }
    }
  return { empty, emptyAt }
}

/** three or more houses with the same looks on one line */
function rows(d: Drawing): number[] {
  const houses = d.blocks.filter((b) => b.kind === 'house' && b.at), alike = (b: (typeof houses)[0]) => JSON.stringify([b.size ?? 0, b.h ?? 0, b.color ?? 0, b.tiles ?? 0, b.ridge ?? 'y', b.roof ?? 0])
  let best: number[] = []
  for (const a of houses)
    for (const b of houses) {
      if (a === b || alike(a) !== alike(b)) continue
      const on = houses.filter((c) => alike(c) === alike(a) && offLine([[a.at![0] * 9 - b.at![0] * 8, a.at![1] * 9 - b.at![1] * 8], [b.at![0] * 9 - a.at![0] * 8, b.at![1] * 9 - a.at![1] * 8]], c.at![0], c.at![1]) < 1.2)
      if (on.length > best.length) best = on.map((c) => c.who)
    }
  return best.length > 2 ? best : []
}
