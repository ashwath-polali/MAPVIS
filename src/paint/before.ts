import { rich } from './rich.ts'
import { full } from './full.ts'
import { isHole } from '../blocks/holes.ts'
import { area, type Pt } from '../blocks/draw/lines.ts'
import { outlineOf, type Named } from '../blocks/draw/ground.ts'
import { color } from '../blocks/draw/colors.ts'
import { glowsOf } from '../blocks/draw/glow.ts'
import { under } from '../blocks/draw/space.ts'
import { Drawing } from '../blocks/drawing.ts'
import { freshName } from '../blocks/groups.ts'
import { shifted } from '../blocks/moved.ts'
import { BIG, GAP, inked, tooBig, picture } from '../blocks/picture.ts'
import { FLOORS, NATURAL, spotAt, type Block, type Plan } from '../blocks/plan.ts'
import { grown, resizedAll } from '../blocks/resized.ts'
import { tallOf } from '../blocks/sizes.ts'
import { middleOf } from '../blocks/turn.ts'
import { Walk } from '../blocks/walk/walk.ts'
import { around, bitsOf, groundAt, wholes } from '../blocks/whole.ts'
import type { Idea, Seen } from './first.ts'
import { bricks, onlyBox } from './lessons.ts'
import { looks, SHOWS } from './look.ts'
import type { Drawn } from './pics.ts'

// the look at an island before anybody pays for it. the limits come from the islands that came back well: Band, Spanish and Track.
// every spot has one button, and what the button does is on the drawing right away

export interface Spot {
  id: string
  /** two or three words for the row */
  say: string
  /** the button. without fix it leads to the Build page, where that thing is chosen */
  button: string
  /** the thing it's about, the way its name is in the words */
  name: string
  /** the middle of it on the picture for the painter */
  at: [number, number]
  /** which blocks of the plan they are */
  blocks: number[]
  /** somebody types what it is, and all of the same get that name */
  asks?: boolean
  /** n is 1 when the first try didn't work out, so this one asks for less */
  fix?: (plan: Plan, said?: string, n?: number) => Plan
}

/** at most so many hard jumps from pixel to pixel. Band has 19 percent of them and Culinary Arts 26 */
export const BUSY = 0.27
/** what the islands that came back well have, measured on their drawings: Band fills 60 percent of its paper, Spanish 68 and Track 60. anything under these comes back poor */
export const LIMITS = { ink: 0.55, edge: 50, lights: 5, black: 0.08, hidden: 0.4 }
/** a step up is so many pixels on the picture */
const STEP = 8
const MOST = 4
const NOBODY = /^(group|shape|box|can|cone|ball|half a ball|ramp|ring|rope|thing|drawing|your picture|x|a|test)$/i
const height = (b: Block) => b.h ?? tallOf(b) ?? (b.kind === 'hill' ? 4 : 2)
/** how much of the island jumps hard from one pixel to the next. calm drawings came back with the painter's own detail in them, and busy ones didn't */
export function jumps({ width: w, height: h, data: d }: { width: number; height: number; data: ArrayLike<number> }): number {
  const light = (i: number) => d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114
  let all = 0, hard = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4
    if (d[i + 3] < 128) continue
    all++
    const l = light(i)
    if ((x + 1 < w && d[i + 7] >= 128 && Math.abs(light(i + 4) - l) > 14) || (y + 1 < h && d[i + w * 4 + 3] >= 128 && Math.abs(light(i + w * 4) - l) > 14)) hard++
  }
  return all ? hard / all : 0
}

/** the middle of a thing on the picture */
export function middleOn(pic: Drawn, name: string): [number, number] | null {
  const k = pic.names.findIndex((n) => n.name === name) + 1, m = pic.whose, w = pic.pic.width
  let n = 0, x = 0, y = 0
  for (let i = 0; k && i < m.length; i++) if (m[i] === k) { n++; x += i % w; y += Math.floor(i / w) }
  return n ? [Math.round(x / n), Math.round(y / n)] : null
}

/** the blocks of one thing k times as big. it stays on its floor and where its middle is */
function bigger(plan: Plan, who: number[], k: number): Plan {
  const mids = who.map((i) => middleOf(plan.blocks[i])), about: Pt = [0, 1].map((a) => mids.reduce((s, m) => s + m[a], 0) / mids.length) as Pt
  return { ...plan, blocks: plan.blocks.map((b, i) => (who.includes(i) ? grown(b, k, about) : b)) }
}
/** a name for a thing without one. a group gets it as a group, and each copy gets a number */
function named(plan: Plan, who: number[], said: string): Plan {
  const name = said.trim().replace(/\s+/g, ' ').slice(0, 40)
  if (!name) return plan
  let next = plan
  const had = new Set<string>()
  for (const i of who) {
    let g = next.blocks[i].group
    while (g && next.groups?.[g]?.in) g = next.groups[g].in
    if (g && next.groups?.[g]) { if (had.has(g)) continue; had.add(g); next = { ...next, groups: { ...next.groups, [g]: { ...next.groups[g], name: freshName(next, name) } } } }
    else next = { ...next, blocks: next.blocks.map((b, j) => (j === i ? { ...b, name: freshName(next, name) } : b)) }
  }
  return next
}
/** all of it a little smaller, until one painting can hold it */
export function fits(plan: Plan): Plan {
  const d = new Drawing().draw(plan), r = inked(d), about = under((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0), floors = plan.blocks.map((b) => (b.at && d.floor(...b.at)) || 0)
  let k = 1, small = plan
  for (let i = 0, big = tooBig(d); i < 8 && big; i++, big = tooBig(new Drawing().draw(small))) small = resizedAll(plan, (k *= 0.995 / big.times), about, floors)
  // the painter also gets the plants and the rocks at the edges, and they need room too
  for (let i = 0; i < 12 && !paintable(small); i++) small = resizedAll(plan, (k *= 0.985), about, floors)
  return small
}
/** the picture the painter gets of it fits on one of his papers */
export function paintable(plan: Plan): boolean {
  try { picture(full(plan).d); return true } catch { return false }
}

/** how it measures next to Band, Spanish and Track */
export function measured(plan: Plan, pic: Drawn): { ink: number; black: number; edge: number; lights: number } {
  const { width: w, height: h, data: d } = pic.pic
  let ink = 0, black = 0
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 128) { ink++; if (Math.max(d[i], d[i + 1], d[i + 2]) < 71) black++ }
  // a mountain at the back makes a high edge too, the way it does on Band
  const main = ground(plan), size = (b: Block) => Math.abs(area(outlineOf(b, true))), high = plan.blocks.some((b) => b.kind === 'hill' && !b.hidden && height(b) * STEP >= 100 && main && size(b) > size(main) * 0.06)
  return { ink: ink / (w * h), black: ink ? black / ink : 0, edge: main ? Math.max(height(main) * STEP, high ? LIMITS.edge : 0) : Infinity, lights: lightsOn(rich(plan)) }
}
/** the floor most of it stands on */
const ground = (plan: Plan): Block | undefined => plan.blocks.filter((b) => ['land', 'plaza', 'ledge'].includes(b.kind) && !b.hidden).sort((a, b) => Math.abs(area(outlineOf(b, true))) - Math.abs(area(outlineOf(a, true))))[0]
/** lamps, windows, fires and everything else that shines. the lamps along the way come by themselves, so they're only in the full plan */
export const lightsOn = (plan: Plan): number => plan.blocks.reduce((n, b) => n + (b.hidden ? 0 : b.kind === 'house' || b.kind === 'tower' || b.kind === 'stall' ? 2 : b.kind === 'lights' ? 5 : b.kind === 'floodlight' || b.kind === 'screen' ? 1 : glowsOf(b as Named).length), 0)

/** at most four spots the painter won't get right, the ones that cost the most first. none means it's good to go */
export function before(plan: Plan, pic: Drawn, idea: Idea = {}): Spot[] {
  const out: Spot[] = [], high = pic.pic.height, w = pic.pic.width, all = looks(plan, pic, idea).filter((s) => !isHole(s.block)), spot = (s: Seen): [number, number] => middleOn(pic, s.name) ?? [w / 2, high / 2]
  if (pic.big) out.push({ id: 'big', say: 'Too big for one painting', button: 'Make it fit', name: '', at: [w / 2, high / 2], blocks: [], fix: fits })
  // the painter only knows what something is when somebody says it
  for (const s of all.filter((s) => s.kind === 'model' && (!s.own || NOBODY.test(s.name)) && s.px > SHOWS * 2)) out.push({ id: `name ${s.name}`, say: 'What is this?', button: 'That', name: s.name, at: spot(s), blocks: s.who, asks: true, fix: (p, said = '') => named(p, s.who, said) })
  const own = all.filter((s) => s.own && !NOBODY.test(s.name))
  for (const s of own.filter((s) => s.kind === 'model' && s.part > 0.03 && onlyBox(plan, s))) out.push({ id: `box ${s.name}`, say: `${s.name} is still a box`, button: 'Build it', name: s.name, at: spot(s), blocks: s.who })
  // the sea gets cut out by its color, and everything of the same blue goes with it
  for (const s of all.filter((s) => pic.share(s.name)[1] > 0.01)) out.push({ id: `blue ${s.name}`, say: `${s.name} is as blue as the sea`, button: 'Make it teal', name: s.name, at: spot(s), blocks: s.who, fix: (p) => ({ ...p, blocks: p.blocks.map((b, i) => (s.who.includes(i) ? recolored(b) : b)) }) })
  const m = measured(plan, pic), lands = plan.blocks.flatMap((b, i) => (b === ground(plan) ? [i] : [])), front: [number, number] = [w / 2, high * 0.8]
  if (!pic.big && m.ink < LIMITS.ink && spare(pic) > 1.05) out.push({ id: 'paper', say: 'Paper half empty', button: 'Fill it', name: '', at: [w / 2, 24], blocks: [], fix: (p, _, n = 0) => filled(p, Math.min(1.4, spare(pic) * (n ? 0.93 : 0.985))) })
  if (m.edge < LIMITS.edge) out.push({ id: 'edge', say: 'The edge is low', button: 'Raise it', name: '', at: front, blocks: lands, fix: (p, _, n = 0) => raised(p, Math.min((LIMITS.edge - m.edge) / STEP, above(pic)) * (n ? 0.5 : 1)) })
  // two things on top of each other are one thing for the painter, and what nobody sees he can't paint
  for (const s of own.filter((s) => s.many === 1 && s.kind === 'model')) {
    const { part, by } = pic.hides(s.name)
    const other = by ? all.find((o) => o.name === by && o.kind === 'model') : undefined
    // when there's no free ground for either of them there's nothing to press
    if (part > LIMITS.hidden && other && apart(plan, s.who, other.who) !== plan) out.push({ id: `apart ${s.name}`, say: `${by} hides ${s.name}`, button: 'Move apart', name: s.name, at: spot(s), blocks: s.who, fix: (p) => apart(p, s.who, other.who) })
  }
  for (const s of pic.names.filter((n) => n.own && n.many === 1 && n.bits.length > 0 && !NOBODY.test(n.name) && !isHole(n.block) && !all.some((l) => l.name === n.name || l.has.includes(n.name)) && pic.hides(n.name).all >= SHOWS && apart(plan, n.who, []) !== plan)) out.push({ id: `out ${s.name}`, say: `Nobody sees the ${s.name}`, button: 'Bring it out', name: s.name, at: spot(s), blocks: s.who, fix: (p) => apart(p, s.who, []) })
  if (m.lights < LIMITS.lights) out.push({ id: 'lights', say: m.lights ? 'Only a few lights' : 'No lights', button: 'Put lamps', name: '', at: front, blocks: lands, fix: (p) => lamps(p, 10 - m.lights) })
  if (m.black > LIMITS.black) out.push({ id: 'dark', say: 'Too dark', button: 'Lighten it', name: '', at: front, blocks: [], fix: lighter })
  for (const s of own.filter((s) => bricks(plan, s, s.part))) out.push({ id: `bricks ${s.name}`, say: `${s.name} turns into bricks`, button: 'Make it bigger', name: s.name, at: spot(s), blocks: s.who, fix: (p) => bigger(p, s.who, 1.6) })
  if (jumps(pic.pic) > BUSY && plan.edges !== 'bare') out.push({ id: 'busy', say: 'Too many small dots', button: 'Calm it down', name: '', at: front, blocks: [], fix: (p) => ({ ...p, edges: 'bare' }) })
  return out.slice(0, MOST)
}
/** what a button made of it, when it's really better: it still fits, and Thor still gets everywhere */
export function repairedBy(plan: Plan, s: Spot, said?: string): Plan | undefined {
  for (const n of [0, 1]) {
    const now = s.fix?.(plan, said, n)
    if (!now || now === plan) return undefined
    // these change nothing about where Thor walks or how much room it needs
    if (s.asks || ['big', 'busy', 'dark'].includes(s.id) || s.id.startsWith('blue')) return now
    if (paintable(now) && stuck(now) <= stuck(plan)) return now
  }
  return undefined
}
const lost = new WeakMap<Plan, number>()
/** how many places Thor doesn't get to */
function stuck(plan: Plan): number {
  let n = lost.get(plan)
  if (n === undefined) lost.set(plan, (n = new Walk(new Drawing().draw(plan)).goals.filter((g) => !g.ok).length))
  return n
}

// ---- the repairs. nothing somebody built gets lifted off its floor or pushed away from its neighbors ----

/** the box around all of it on the picture */
function inkOf(pic: Drawn): [number, number] {
  const { width: w, height: h, data: d } = pic.pic
  let x0 = w, x1 = 0, y0 = h, y1 = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] >= 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  return [x1 - x0 + 1, y1 - y0 + 1]
}
/** how many times as big it could be on the paper that suits it best */
const spare = (pic: Drawn): number => { const [w, h] = inkOf(pic); return Math.max(...BIG.map(([pw, ph]) => Math.min((pw - GAP * 2) / w, (ph - GAP * 2) / h))) }
/** how many steps higher it could be */
const above = (pic: Drawn): number => { const [w, h] = inkOf(pic); return Math.max(0, ...BIG.filter(([pw]) => pw - GAP * 2 >= w).map(([, ph]) => (ph - GAP * 2 - h) / STEP)) }
/** all of it as big as the paper lets it */
function filled(plan: Plan, k: number): Plan {
  const d = new Drawing().draw(plan), r = inked(d), about = under((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0), floors = plan.blocks.map((b) => (b.at && d.floor(...b.at)) || 0)
  return k > 1.03 ? resizedAll(plan, k, about, floors) : plan
}
/** the rock under the big floor gets higher, with everything on it. the landing and the dock stay at the water */
function raised(plan: Plan, up: number): Plan {
  const main = ground(plan), by = Math.floor(up * 4) / 4
  if (!main || by < 0.5) return plan
  const low = height(main) - 0.01
  return { ...plan, blocks: plan.blocks.map((b) => { const f = FLOORS.includes(b.kind) && height(b) >= Math.min(low, 2.5), z = b.z !== undefined && b.z >= 2.5; return !f && !z ? b : { ...b, ...(f && { h: height(b) + by }), ...(z && { z: b.z! + by }) } }) }
}
/** where a whole thing stands, from above */
function foot(plan: Plan, who: number[]): [number, number, number, number, number] {
  const bits = who.flatMap((i) => bitsOf(plan, i))
  if (bits.length) { const e = around(bits); return [e.low[0], e.low[1], e.high[0], e.high[1], e.tall] }
  const at = who.map((i) => middleOf(plan.blocks[i])), r = Math.max(0.6, ...who.map((i) => (plan.blocks[i].wide ?? 1.2) / 2))
  return [Math.min(...at.map((p) => p[0])) - r, Math.min(...at.map((p) => p[1])) - r, Math.max(...at.map((p) => p[0])) + r, Math.max(...at.map((p) => p[1])) + r, tallOf(plan.blocks[who[0]]) ?? 2]
}
const LIES = ['patch', 'path', 'plaza', 'pool', 'stream', 'line', 'beach']
/** everything that takes up ground, without the floors */
const taken = (plan: Plan, without: number[]) => wholes(plan).filter((o) => !o.who.some((i) => without.includes(i)) && !NATURAL.includes(o.block.kind) && !LIES.includes(o.block.kind)).map((o) => (o.block.from && Array.isArray(o.block.to) ? [Math.min(o.block.from[0], o.block.to[0]) - 2, Math.min(o.block.from[1], o.block.to[1]) - 2, Math.max(o.block.from[0], o.block.to[0]) + 2, Math.max(o.block.from[1], o.block.to[1]) + 2, 0] as [number, number, number, number, number] : foot(plan, o.who)))
const wet = (plan: Plan, x: number, y: number) => plan.blocks.some((b) => (b.kind === 'pool' && insideOf(outlineOf(b, true), x, y)) || (b.kind === 'stream' && (b.along ?? []).some(([a, c]) => Math.hypot(a - x, c - y) < 2)))
const insideOf = (line: Pt[], x: number, y: number) => { let odd = false; for (let i = 0, j = line.length - 1; i < line.length; j = i++) { const [ax, ay] = line[i], [bx, by] = line[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd } return odd }
/** the smaller of two things goes to the next free ground where somebody can see it */
function apart(plan: Plan, one: number[], other: number[]): Plan {
  const size = (who: number[]) => { const [a, b, c, d, t] = foot(plan, who); return (c - a) * (d - b) + (c - a + d - b) * t }, who = other.length && size(other) < size(one) ? other : one, [x0, y0, x1, y1, own] = foot(plan, who), rest = taken(plan, who), floor = groundAt(plan, [(x0 + x1) / 2, (y0 + y1) / 2]), spots = Object.values(plan.spots ?? {}).map(spotAt)
  const good = (dx: number, dy: number) => {
    const [a, b, c, d] = [x0 + dx, y0 + dy, x1 + dx, y1 + dy], mid: Pt = [(a + c) / 2, (b + d) / 2]
    return ([[a, b], [c, b], [c, d], [a, d], mid] as Pt[]).every((p) => Math.abs(groundAt(plan, p) - floor) < 0.1 && !wet(plan, ...p)) && !spots.some(([x, y]) => x > a - 1.5 && x < c + 1.5 && y > b - 1.5 && y < d + 1.5)
      && rest.every(([p, q, r, t, tall]) => { const free = p > c + 0.4 || r < a - 0.4 || q > d + 0.4 || t < b - 0.4, front = p + r + q + t > a + b + c + d, side = p - t < c - b && r - q > a - d
        // its middle on the picture has to be over the top of whatever stands in front of it
        return free && !(front && side && (a + b + c + d) / 4 - own / 2 > (p + q) / 2 - tall)
      })
  }
  for (let r = 1; r < 13; r += 0.5) for (let i = 0; i < 24; i++) { const t = (i / 24) * 2 * Math.PI + Math.PI / 4, dx = Math.round(Math.cos(t) * r * 2) / 2, dy = Math.round(Math.sin(t) * r * 2) / 2; if (good(dx, dy)) return { ...plan, blocks: plan.blocks.map((b, k) => (who.includes(k) ? shifted(b, dx, dy) : b)) } }
  return plan
}
/** lamps along the edge of the big floor, where nothing stands and nobody has to walk around them */
function lamps(plan: Plan, many: number): Plan {
  const main = ground(plan)
  if (!main) return plan
  const line = outlineOf(main, true) as Pt[], cx = line.reduce((n, p) => n + p[0], 0) / line.length, cy = line.reduce((n, p) => n + p[1], 0) / line.length, rest = taken(plan, []), spots = Object.values(plan.spots ?? {}).map(spotAt), old = plan.blocks.find((b) => b.kind === 'lamp' && !b.hidden), h = height(main)
  const all = line.flatMap((p, i): Pt[] => { const q = line[(i + 1) % line.length], far = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(far / 1.5)); return Array.from({ length: n }, (_, k): Pt => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]) }).map(([x, y]): Pt => { const far = Math.hypot(x - cx, y - cy) || 1, k = Math.max(0.3, 1 - 1.6 / far); return [Math.round((cx + (x - cx) * k) * 2) / 2, Math.round((cy + (y - cy) * k) * 2) / 2] })
  const free = all.filter(([x, y]) => Math.abs(groundAt(plan, [x, y]) - h) < 0.1 && !wet(plan, x, y) && rest.every(([a, b, c, d]) => x < a - 1 || x > c + 1 || y < b - 1 || y > d + 1) && spots.every(([a, b]) => Math.hypot(a - x, b - y) > 2)).sort((a, b) => b[0] + b[1] - a[0] - a[1]), put: Pt[] = []
  // as far from each other as so many of them can be
  for (let far = 9; far > 2.5 && put.length < many; far -= 1.5) for (const p of free) if (put.length < many && put.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= far)) put.push(p)
  if (!put.length) return plan
  const { at: _, name: _n, group: _g, z: _z, on: _o, ...same } = old ?? ({ kind: 'lamp', at: [0, 0] } as Block)
  return { ...plan, blocks: [...plan.blocks, ...put.map((at): Block => ({ ...same, at }))] }
}
/** what's nearly black gets a bit of light, so the painter still sees its edges */
function lighter(plan: Plan): Plan {
  const lift = (c: string) => { let rgb; try { rgb = color(c) } catch { return c } const top = Math.max(...rgb); if (top >= 96) return c; const k = 96 / Math.max(30, top), up = rgb.map((v, i) => Math.min(255, Math.round(Math.max(v, 18) * k + [4, 0, 10][i]))); return `#${up.map((v) => v.toString(16).padStart(2, '0')).join('')}` }
  const all = <T,>(v: T, key = ''): T => (typeof v === 'string' ? ((/^(color|color2|tiles|top|rock|wall|cap|colors)$/.test(key) ? lift(v) : v) as T) : Array.isArray(v) ? (v.map((x) => all(x, key)) as T) : v && typeof v === 'object' ? (Object.fromEntries(Object.entries(v).map(([k, x]) => [k, all(x, k)])) as T) : v)
  return { ...plan, blocks: plan.blocks.map((b) => all(b)) }
}

/** every blue of the sea in it is teal then */
function recolored<T>(v: T): T {
  if (typeof v === 'string') { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(v); if (!m) return v; const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16)); return (b > 150 && b > r + 60 && b > g + 40 ? '#2f918b' : v) as T }
  if (Array.isArray(v)) return v.map(recolored) as T
  return v && typeof v === 'object' ? (Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'art' ? x : recolored(x)])) as T) : v
}
