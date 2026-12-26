import { seenOf, surfaceAt } from './rest.ts'
import type { Plate } from '../draw/ground.ts'
import type { Line, Pt } from '../draw/lines.ts'
import { along, inside } from '../draw/lines.ts'
import { WET } from '../draw/sheet.ts'
import { TOP, under } from '../draw/space.ts'
import type { Drawing } from '../drawing.ts'
import { inserted } from '../order.ts'
import { named } from '../names.ts'
import { connect, docked } from '../links.ts'
import type { Block, Color } from '../plan.ts'
import { isLink } from '../plan.ts'
import type { Ground } from '../sides.ts'
import { edges, go, isLand, walks } from '../sides.ts'
import { flight } from '../stairs.ts'
import { BEHIND } from '../things/behind.ts'
import { watersOf } from '../wet.ts'
import type { Made, Stroke } from './land.ts'
import { shapeOf } from './land.ts'
import { calmed, fewer, longOf } from './line.ts'
import { bridgeOf, bridgesOver } from './over.ts'
import { groundAt } from './water.ts'

/** a part of the line that stays on one floor */
interface Run { q: Plate; p: Line; from: number; to: number }

const tidy = (p: Pt): Pt => [Math.round(p[0] * 4) / 4 + 0, Math.round(p[1] * 4) / 4 + 0]

/** the spot some steps before the end of a line, or after its start */
function inward(p: Line, end: boolean, far: number): Pt {
  const q = end ? [...p].reverse() : p
  let long = 0
  for (let i = 1; i < q.length; i++) if ((long += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])) >= far) return q[i]
  return q[q.length - 1]
}

/** what is left of a line between stairs or bridges that are close to its ends */
function between(p: Line, first?: Pt, last?: Pt): Line {
  const far = (q: Pt, at: Pt) => Math.hypot(q[0] - at[0], q[1] - at[1]), closest = (at: Pt, from: number, to: number) => p.reduce((best, q, i) => (i >= from && i < to && far(q, at) < far(p[best], at) ? i : best), from)
  const a = first ? closest(first, 0, Math.min(p.length, 24)) + 1 : 0, z = last ? closest(last, Math.max(0, p.length - 24), p.length) : p.length
  return p.slice(a, Math.max(a, z)).filter((q) => (!first || far(q, first) > 1.6) && (!last || far(q, last) > 1.6))
}

function runsOf(d: Drawing, s: Stroke) {
  const spots = along(s.line, 3, false).map(([x, y]) => groundAt(d, x, y)), links = new Set(d.blocks.filter(isLink).map((b) => b.who)), runs: Run[] = []
  spots.forEach((o, i) => {
    if (o.part !== TOP || links.has(o.who) || o.flag & WET) return
    const q = d.plateAt(o.x, o.y), last = runs[runs.length - 1]
    if (!q || q.b.kind === 'dock' || q.b.kind === 'pier' || Math.abs(q.h - o.h) > 0.4) return
    if (last && last.q.h === q.h && last.to === i - 1) {
      last.p.push([o.x, o.y])
      last.to = i
    } else runs.push({ q, p: [[o.x, o.y]], from: i, to: i })
  })
  return { spots, runs: runs.filter((r) => r.p.length > (r.q.b.kind === 'beach' ? 0 : 3)) }
}

/** how a way looks. fill paints everything inside the line, and below one step it's only a painted line */
export interface WayLook { wide: number; color?: Color; fill?: boolean; pattern?: string; /** planks on posts, along the line */ pier?: boolean }

/** paint on the ground: a filled shape, a ring or a thin line */
function painted(d: Drawing, s: Stroke, look: WayLook): Made | null {
  const { plan } = d, g = groundAt(d, ...s.line[0])
  let b: Block | null = null
  if (look.fill || s.pen !== 'free') {
    const line = shapeOf(s, g.h), soft = line?.shape ? { soft: true } : {}
    b = line && (look.fill ? { kind: 'patch', ...line, ...soft, color: look.color ?? 'sand', ...(look.pattern ? { pattern: look.pattern } : {}) } : { kind: 'line', ...line, ...soft, color: look.color ?? 'sand', wide: look.wide })
  } else {
    const p = fewer(calmed(s.line.map(([x, y]): Pt => under(x, y, g.h)), false, 3), false, 0.2, 1)
    if (p.length > 1 && longOf(p) > 0.8) b = { kind: 'line', along: p, soft: true, color: look.color ?? 'white', wide: look.wide }
  }
  return b && { blocks: inserted(plan.blocks, [b]), made: [b] }
}

/** a wooden pier along a line, as crooked as the line is. it starts and ends on the shore when the line gets that far, and where the shore is higher there are stairs up to it */
export function drawPier(d: Drawing, s: Stroke, look: WayLook): Made | null {
  const { plan } = d, land = (x: number, y: number) => { const h = d.over(x, y); return h !== null && h > 0.5 && d.dry(x, y) ? h : null }, first = groundAt(d, ...s.line[0]), last = groundAt(d, ...s.line[s.line.length - 1])
  const shores = [first, last].map((q) => land(q.x, q.y)), high = shores.filter((h) => h !== null), h = high.length ? Math.min(...high) + 0.35 : first.part ? first.h + 0.35 : last.part ? last.h + 0.35 : 1.4
  let p = fewer(calmed(s.line.map(([x, y]): Pt => under(x, y, h)), false, 2), false, 0.3, 2.2)
  if (p.length < 2 || longOf(p) < 1.5) return null
  // on land it only needs to reach a little, so he gets off it
  const ashore = (all: Line): Line => { let k = 0; while (k + 1 < all.length && land(...all[k + 1]) !== null) k++; const a = all[k], z = all[k + 1]; if (!z || land(...a) === null) return all; let t = 0; while (t < 1 && land(a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t) !== null) t += 0.05; const long = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, back = Math.max(0, t - 1.4 / long); return [[a[0] + (z[0] - a[0]) * back, a[1] + (z[1] - a[1]) * back], ...all.slice(k + 1)] }
  p = ashore([...ashore(p)].reverse()).reverse().map(tidy)
  if (p.length < 2 || longOf(p) < 1.5) return null
  const b: Block = { kind: 'pier', along: p, wide: Math.max(2, look.wide) }, blocks = inserted(plan.blocks, [b])
  return { blocks, made: [b] }
}

/** a line somebody walks on: a path on the ground, stairs where it gets higher, a bridge over water, and a dock where it ends on the ocean */
export function drawWay(d: Drawing, s: Stroke, look: WayLook): Made | null {
  const { plan } = d
  if (look.pier) return drawPier(d, s, look)
  if (look.fill || look.wide < 1 || s.pen !== 'free') return painted(d, s, look)
  const { spots, runs } = runsOf(d, s)
  if (!runs.length) return null
  // a dock goes over the sand right to low land
  if (runs.length > 1 && runs[0].q.b.kind === 'beach' && runs[1].q.h <= 2.6) runs.shift()
  if (runs.length > 1 && runs[runs.length - 1].q.b.kind === 'beach' && runs[runs.length - 2].q.h <= 2.6) runs.pop()
  const used = new Set(runs.map((r) => r.q.b.who)), open = (q: Plate): Plate => (used.has(q.b.who) ? { ...q, b: { ...q.b, walk: true } } : q)
  const g: Ground = { plates: d.plates.map(open), floor: d.floor }, links: Block[] = [], wide = Math.max(4, Math.min(6, look.wide + 2)), waters = watersOf(plan.blocks)
  const wet = (a: number, z: number) => spots.slice(a, z).filter((o) => !o.part || o.flag & WET).length
  const joinedUp = (a: Pt, z: Pt) => plan.blocks.concat(links).some((b) => isLink(b) && b.from && Array.isArray(b.to) && Math.min(Math.hypot(b.from[0] - a[0], b.from[1] - a[1]) + Math.hypot(b.to[0] - z[0], b.to[1] - z[1]), Math.hypot(b.from[0] - z[0], b.from[1] - z[1]) + Math.hypot(b.to[0] - a[0], b.to[1] - a[1])) < 5)
  const ends = new Map<Run, { first?: Pt; last?: Pt }>(runs.map((r) => [r, {}]))
  for (let i = 0; i + 1 < runs.length; i++) {
    const a = runs[i], z = runs[i + 1], p = a.p[a.p.length - 1], q = z.p[0]
    if (joinedUp(p, q)) continue
    let b: Block | null = null, down = true
    const [over] = bridgesOver({ kind: 'path', along: [...a.p, ...z.p], wide: look.wide }, waters, d.floor)
    if (over) b = over
    else if (wet(a.to + 1, z.from) > 3) b = connect(bridgeOf(look.wide, p, q), p, g, 6, true)
    else if (Math.abs(a.q.h - z.q.h) > 0.4) {
      down = a.q.h > z.q.h
      const [up, low] = down ? [a, z] : [z, a]
      const e = edges(up === a ? p : q, [open(up.q)])[0], tall = up.q.h - low.q.h, one = inward(up.p, up === a, 1), two = inward(low.p, low === a, Math.min(4, tall / 2))
      b = e && flight(e, low.q.h, g, wide, [two[0] - one[0], two[1] - one[1]])
    }
    if (!b) continue
    links.push(b)
    ends.get(a)!.last = down ? b.from! : (b.to as Pt)
    ends.get(z)!.first = down ? (b.to as Pt) : b.from!
  }
  const dockAt = (near: Pt, water: number) => {
    const all = water > 5 ? docked({ kind: 'dock', from: [0, 0], to: [6, 0] }, near, g) : null
    if (all && !plan.blocks.some((o) => o.kind === 'dock')) links.push(...all)
    return (all?.find((b) => b.kind === 'stairs') ?? all?.[0])?.from
  }
  const first = runs[0], last = runs[runs.length - 1]
  ends.get(last)!.last ??= dockAt(last.p[last.p.length - 1], wet(last.to + 1, spots.length))
  if (!links.some((b) => b.kind === 'dock')) ends.get(first)!.first ??= dockAt(first.p[0], wet(0, first.from))
  const paths = runs.flatMap((r): Block[] => {
    if (r.q.b.kind === 'plaza' || r.q.b.kind === 'quay' || r.q.b.kind === 'beach') return []
    const { first, last } = ends.get(r)!, p = fewer(calmed([...(first ? [first] : []), ...between(r.p, first, last), ...(last ? [last] : [])], false, 4), false, 0.25, 1.4)
    return p.length > 1 && longOf(p) > 1.5 ? [{ kind: 'path', along: p, wide: look.wide, ...(look.color ? { color: look.color } : {}) }] : []
  })
  if (!paths.length && !links.length) return null
  // whatever the way goes over can be walked on from now on
  const up = plan.blocks.map((b, i) => (used.has(d.blocks[i].who) && !walks(b) ? { ...b, walk: true } : b))
  if (runs.some((r) => r.q.b.kind === 'beach') && !up.some((b) => b.kind === 'beach')) up.push({ kind: 'beach', walk: true })
  return { blocks: inserted(up, [...paths, ...links]), made: [...links, ...paths].slice(0, 1) }
}

/** stairs, a bridge or a dock from the spot where somebody starts to pull to the one where he lets go. it doesn't matter which end is the high one */
export function drawLink(d: Drawing, s: Stroke, one: Block): Made {
  const [p, q] = [s.line[0], s.line[s.line.length - 1]].map(([x, y]) => groundAt(d, x, y)), [a, z] = p.h >= q.h - 0.4 ? [p, q] : [q, p], from: Pt = [a.x, a.y], to: Pt = [z.x, z.y], m: Pt = [(a.x + z.x) / 2, (a.y + z.y) / 2]
  const pulled: Block = { ...one, from: tidy(from), to: tidy(to) }, high = d.overAt(...from), low = d.overAt(...to)
  let b: Block | null = null
  if (one.kind === 'dock') {
    const all = docked(one, high ? from : to, d.ways)
    if (all) return { blocks: inserted(d.plan.blocks, all), made: all.slice(-1) }
  }
  if (one.kind === 'stairs' && high && low && high.h > low.h + 0.4) {
    const got = flight(edges(to, [high])[0], low.h, d.ways, one.wide ?? 3, [z.x - a.x, z.y - a.y])
    b = got && { ...one, from: got.from, to: got.to }
  }
  b ??= one.kind === 'bridge' ? connect(pulled, m, d.ways, 6, true) : connect(one, one.kind === 'dock' && !high ? to : from, d.ways, 9) ?? connect(one, m, d.ways, 9)
  b ??= pulled
  return { blocks: inserted(d.plan.blocks, [b]), made: [b] }
}

/** a line that stays on the floor where it starts. close to an edge it runs right along it, because nobody fits behind it there */
function onFloor(p: Line, d: Drawing): Line {
  const plate = p.map((q) => d.plateAt(...q)).find((q) => q && isLand(q))
  if (!plate) return p
  return p.map((q) => {
    const [e] = edges(q, [plate])
    return inside(plate.p, ...q) && e.far >= BEHIND ? q : go(e.q, e.out, -0.5)
  })
}

/** things in a row along a line, so far from each other. things that are lines themselves just follow it */
export function drawRow(d: Drawing, s: Stroke, one: Block[], gap: number): Made | null {
  const lineUp = one.length === 1 && one[0].along && !['path', 'line', 'stream'].includes(one[0].kind)
  const p: Line = s.line.map(([x, y]) => {
    const q = groundAt(d, x, y)
    return [q.x, q.y]
  })
  if (one.length === 1 && one[0].from && Array.isArray(one[0].to)) {
    // a string of lamps hangs from where he starts to where he lets go
    const seen = seenOf(d), held = [s.line[0], s.line[s.line.length - 1]].map((q) => { const t = surfaceAt(seen, ...q); return t.what === 'thing' ? t : null }), low = (q: Pt) => d.floor(...q) ?? 0, usual = one[0].h ?? 6.5, [q, r] = [held[0] ? tidy([held[0].x, held[0].y]) : tidy(p[0]), held[1] ? tidy([held[1].x, held[1].y]) : tidy(p[p.length - 1])]
    const b: Block = { ...one[0], from: q, to: r, ...(held[0] || held[1] ? { h: held[0] ? Math.max(0.3, Math.round((held[0].h - low(q)) * 10) / 10) : usual, h2: held[1] ? Math.max(0.3, Math.round((held[1].h - low(r)) * 10) / 10) : usual, ends: [!held[0], !held[1]] } : {}) } as Block
    return { blocks: inserted(d.plan.blocks, [b]), made: [b] }
  }
  if (lineUp) {
    const line = fewer(calmed(onFloor(p, d), false, 2), false, 0.3, 1.5)
    if (line.length < 2) return null
    const b: Block = { ...one[0], along: line }
    return { blocks: inserted(d.plan.blocks, [b]), made: [b] }
  }
  const spots = along(s.line, 2, false).map(([x, y]) => groundAt(d, x, y)), made: Block[] = []
  let last: Pt | null = null
  for (const o of spots) {
    if (o.part !== TOP || (last && Math.hypot(o.x - last[0], o.y - last[1]) < gap)) continue
    last = [o.x, o.y]
    made.push(...one.map((b) => ({ ...b, at: tidy([(b.at?.[0] ?? 0) + o.x, (b.at?.[1] ?? 0) + o.y]) })))
  }
  const all = named(made, d.plan.blocks)
  return all.length ? { blocks: inserted(d.plan.blocks, all), made: all } : null
}

