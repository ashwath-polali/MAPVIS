import { inNature, natureOf } from '../blocks/nature.ts'
import { colorsIn } from '../blocks/boards.ts'
import { type Plate, highAt, onTop, outlineOf } from '../blocks/draw/ground.ts'
import { along, inside } from '../blocks/draw/lines.ts'
import { PAPER, STEP, atX, atY } from '../blocks/draw/space.ts'
import { Drawing } from '../blocks/drawing.ts'
import type { Block, Color, Plan, Spot } from '../blocks/plan.ts'
import { FLOORS, LAID, NATURAL } from '../blocks/plan.ts'
import { extent } from './first.ts'

// a plain drawing comes back as a plain painting. so before the painter sees an island, its edges and empty corners fill up with
// plants, stones and ledges in its own colors. what somebody built stays as it is, and nothing stands where people walk

type Pt = [number, number]
type Put = Omit<Block, 'name' | 'at' | 'z'>
const sized = (b: Block) => b as unknown as { w?: number; d?: number }
/** always the same number for the same spot, so nothing jumps around when something else on the island changes */
const roll = (x: number, y: number, k = 0) => { let h = Math.imul(Math.round(x * 8) + 7919 * k, 374761393) ^ Math.imul(Math.round(y * 8) - 104729 * k, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
/** the same but soft, so things stand in bunches with gaps between them */
const cloud = (x: number, y: number, k: number, wide = 3.4) => {
  const u = x / wide, v = y / wide, i = Math.floor(u), j = Math.floor(v), s = (t: number) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j), n = (p: number, q: number) => roll(p, q, k)
  return (n(i, j) * (1 - a) + n(i + 1, j) * a) * (1 - b) + (n(i, j + 1) * (1 - a) + n(i + 1, j + 1) * a) * b
}
const off = ([x, y]: Pt, [ax, ay]: Pt, [bx, by]: Pt) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - t * dx, y - ay - t * dy) }
const away = (p: Pt, line: Pt[], closed = false) => { let n = Infinity; for (let i = closed ? 0 : 1; i < line.length; i++) n = Math.min(n, off(p, line[(i + line.length - 1) % line.length], line[i])); return line.length === 1 ? Math.hypot(p[0] - line[0][0], p[1] - line[0][1]) : n }
const spotAt = (s: Spot | undefined): Pt | null => (s ? (Array.isArray(s) ? s : s.at) : null)

/** what grows on a floor of this color */
function groundIs([r, g, b]: number[]): 'green' | 'sand' | 'snow' | 'rock' {
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 510, s = hi === lo ? 0 : (hi - lo) / hi, hue = hi === lo ? 0 : (hi === r ? ((g - b) / (hi - lo)) * 60 + 360 : hi === g ? ((b - r) / (hi - lo)) * 60 + 120 : ((r - g) / (hi - lo)) * 60 + 240) % 360
  if (hue > 47 && hue < 175 && s > 0.14) return 'green'
  if (l > 0.8 && s < 0.18) return 'snow'
  return hue >= 18 && hue <= 47 && l > 0.5 ? 'sand' : 'rock'
}

/** the way somebody walks from the dock to everybody, so it stays free. a small bridge of land lies between the big steps, so it looks again with small ones */
function* route(plan: Plan, high: (p: Pt) => number, shut: (p: Pt) => boolean, step = 1): Generator<void, Pt[][]> {
  const docks = plan.blocks.filter((b) => b.kind === 'dock' && b.from), links = plan.blocks.filter((b) => ['stairs', 'bridge', 'dock'].includes(b.kind) && b.from && b.to)
  const goals = Object.values(plan.spots ?? {}).map((s) => spotAt(s)).filter((p): p is Pt => !!p), from = docks[0]?.from ?? goals[0]
  if (!from) return []
  const R = 60 / step, W = 2 * R + 1, at = (p: Pt) => (Math.round(p[1] / step) + R) * W + Math.round(p[0] / step) + R, pt = (i: number): Pt => [((i % W) - R) * step, (Math.floor(i / W) - R) * step], tall = new Float32Array(W * W).fill(NaN), free = (p: Pt) => links.some((b) => away(p, [b.from as Pt, b.to as Pt]) < (b.wide ?? 2) / 2 + 0.6)
  const h = (i: number) => (Number.isNaN(tall[i]) ? (tall[i] = free(pt(i)) ? 1000 : shut(pt(i)) ? -1 : high(pt(i))) : tall[i])
  const back = new Int32Array(W * W).fill(-1), line = [at(from)]
  back[line[0]] = line[0]
  for (let k = 0; k < line.length; k++) { if (k % 300 === 299) yield; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const [x, y] = pt(line[k]), i = at([x + dx * step, y + dy * step])
    if (Math.abs(x + dx) >= 60 || Math.abs(y + dy) >= 60 || back[i] >= 0) continue
    const a = h(line[k]), b = h(i)
    if (b <= 0 || (a < 1000 && b < 1000 && Math.abs(a - b) > 0.4)) continue
    back[i] = line[k]
    line.push(i)
  } }
  if (step === 1 && goals.some((g) => back[at(g)] < 0)) return yield* route(plan, high, shut, 0.5)
  return goals.map((g) => { let i = at(g); if (back[i] < 0) return [from, g]; const out: Pt[] = [g]; for (let n = 0; n < 400 / step && back[i] !== i; n++) out.push(pt((i = back[i]))); return out })
}

/** what grows on an island: trees along the back, what hangs over an edge, what lies at the foot of a cliff, and what stands in the corners */
interface Grows { trees: { b: Put; w: number; h: number; often: number }[]; low: Put[]; stone: Put; hangs: Put[]; crags: number }
function growsOf(plan: Plan, is: ReturnType<typeof groundIs>, own: string[], leaf: (k: number) => Color, rock: Color): Grows {
  const n = natureOf(plan), { nature } = plan, tree = (of: string, color?: string): Put => ({ kind: 'tree', of, ...(color ? { color } : {}) }), stone: Put = { kind: 'rock', of: 'crag', color: rock }, bush = (k: number): Put => ({ kind: 'bush', color: leaf(k) })
  if (own.length) return { trees: own.map((of) => ({ b: tree(of, nature && nature !== 'lawn' ? n.leaves : undefined), w: 1.6, h: 1, often: 1 })), low: [bush(0), bush(1), bush(2)], stone, hangs: is === 'green' ? [bush(0), bush(3)] : [], crags: is === 'green' ? 0.25 : 0.5 }
  if (nature === 'snow' || (!nature && is === 'snow')) return { trees: [{ b: tree('fir', 'white'), w: 1.6, h: 1.1, often: 3 }, { b: tree('fir', 'teal'), w: 1.5, h: 1, often: 1 }], low: [{ kind: 'bush', color: 'white' }], stone, hangs: [], crags: 0.3 }
  if (nature === 'lava' || (!nature && is === 'rock')) return { trees: [{ b: tree('bare', 'ash'), w: 1.4, h: 1, often: 1 }], low: [bush(1)], stone, hangs: [], crags: 0.7 }
  if (nature === 'sand' || (!nature && is === 'sand')) return { trees: [{ b: tree('palm'), w: 1.8, h: 1.15, often: 1 }], low: [bush(1), bush(2)], stone, hangs: [], crags: 0.45 }
  if (nature === 'stone') return { trees: [{ b: tree('cypress'), w: 1, h: 1.2, often: 2 }, { b: tree('round'), w: 1.6, h: 0.95, often: 1 }], low: [bush(0), bush(1)], stone, hangs: [bush(0)], crags: 0.15 }
  if (nature === 'jungle') return { trees: [{ b: tree('palm', 'teal'), w: 1.8, h: 1.3, often: 2 }, { b: tree('round', 'teal'), w: 2, h: 1.35, often: 2 }], low: [{ kind: 'bush', color: 'teal' }, bush(0)], stone, hangs: [{ kind: 'bush', color: 'teal' }, bush(0)], crags: 0.2 }
  return { trees: [{ b: tree('round'), w: 1.7, h: 1, often: 2 }, { b: tree('fir'), w: 1.4, h: 1.15, often: 1 }], low: [bush(0), bush(1), bush(2)], stone, hangs: [bush(0), bush(3)], crags: 0.18 }
}

/** the spots somebody keeps free, so nothing comes back there by itself */
export type Free = [number, number, number]

const same = new Map<string, Block>()
/** everything that grows by itself on this island. the same island always gets the same, and `d` is its drawing when there is one already */
export function grownOn(plan: Plan, much = 1, d = new Drawing().draw(plan)): Block[] {
  const all = growing(plan, much, d)
  for (;;) { const now = all.next(); if (now.done) return now.value }
}

/** the same in small steps, so a page can do something else in between */
export function* growing(plan: Plan, much: number, d: Drawing): Generator<void, Block[]> {
  const all = plan.blocks.map((b) => inNature(b, plan)).filter((b) => !b.hidden), floors = d.plates.filter((q) => FLOORS.includes(q.b.kind)), out: Block[] = [], kept = (plan.free as Free[] | undefined) ?? []
  const high = ([x, y]: Pt) => { let h = 0; for (const q of floors) h = Math.max(h, highAt(q, x, y) ?? 0); return h }
  // where nothing may stand: things and what lies on the ground with a little room, stairs, the dock, everybody's spot, and the way between them
  const things = all.filter((b) => b.at && !FLOORS.includes(b.kind) && !LAID.includes(b.kind)).map((b) => { const e = extent(b), r = (b.wide ?? (Number(sized(b).w) || 1.6)) / 2, deep = (Number(sized(b).d) || 2 * r) / 2; return e ?? [b.at![0] - r, b.at![1] - deep, b.at![0] + r, b.at![1] + deep] })
  const laid = all.filter((b) => LAID.includes(b.kind) && (b.box || b.round || b.shape || b.along)).map((b) => ({ b, p: outlineOf(b, true) })), water = laid.filter(({ b }) => b.kind === 'stream' || b.kind === 'pool'), flat = laid.filter(({ b }) => b.kind !== 'stream' && b.kind !== 'pool')
  const links = all.filter((b) => b.from && Array.isArray(b.to)), spots = Object.values(plan.spots ?? {}).map((s) => spotAt(s)).filter((p): p is Pt => !!p)
  const inThing = ([x, y]: Pt, r: number) => things.some(([x0, y0, x1, y1]) => x > x0 - r && x < x1 + r && y > y0 - r && y < y1 + r)
  yield
  const ways = yield* route(plan, high, (p) => inThing(p, 0))
  yield
  const walked = (p: Pt) => (kept.some(([x, y, r]) => Math.hypot(p[0] - x, p[1] - y) < r) ? -1 : Math.min(...ways.map((w) => away(p, w) - 0.7), ...spots.map((s) => Math.hypot(p[0] - s[0], p[1] - s[1]) - 2), ...links.map((b) => away(p, [b.from as Pt, b.to as Pt]) - (b.wide ?? 2) / 2), ...flat.map((q) => (inside(q.p, p[0], p[1]) ? -1 : away(p, q.p, true))), 99))
  const wet = (p: Pt) => water.some((q) => inside(q.p, p[0], p[1]))
  /** a plant isn't in anybody's way here. on a small bridge of land or between a wall and the edge there's only room for people */
  const roomy = (q: Plate, [x, y]: Pt) => {
    const free = (u: number, v: number) => { const p: Pt = [x + u, y + v]; return onTop(q, p[0], p[1]) && Math.abs(high(p) - q.h) < 0.1 && !inThing(p, 0) && !wet(p) }
    for (let k = 0; k < 6; k++) { const u = 2.2 * Math.cos((k * Math.PI) / 6), v = 2.2 * Math.sin((k * Math.PI) / 6); if (!free(u, v) && !free(-u, -v)) return false }
    return true
  }
  // where the way is as narrow as that, nothing may stand in front of it either
  const tight: Pt[] = [], been = new Set<string>()
  for (const p of ways.flat()) {
    const key = p.join()
    if (been.has(key)) continue
    been.add(key)
    const h = high(p), far = (u: number, v: number) => { let n = 0; while (n < 3.6) { const o: Pt = [p[0] + u * (n + 0.4), p[1] + v * (n + 0.4)]; if (Math.abs(high(o) - h) > 0.5 || inThing(o, 0) || wet(o)) break; n += 0.4 } return n }
    let least = 3.6
    for (let k = 0, n = tight.length; k < 6; k++) { const u = Math.cos((k * Math.PI) / 6), v = Math.sin((k * Math.PI) / 6), a = far(u, v), b = a < least ? far(-u, -v) : 9; if (a + b < least) least = a + b, tight[n] = [atX(p[0] + (u * (a - b)) / 2, p[1] + (v * (a - b)) / 2), atY(p[0] + (u * (a - b)) / 2, p[1] + (v * (a - b)) / 2, h)] }
    if (been.size % 6 === 5) yield
  }
  yield
  // everything that's his keeps its pixels. only what stands closer to us than a new thing may lie over it
  const nears = new Map<number, number>(), mine = d.pieces.filter((q) => !d.wild(q.who))
  d.blocks.forEach((b, i) => { if (i >= plan.blocks.length || FLOORS.includes(b.kind) || b.kind === 'beach') return; const e = plan.blocks[i] && b.at ? extent(plan.blocks[i]) : null; nears.set(b.who, LAID.includes(b.kind) || b.from ? -999 : e ? (e[0] + e[1] + e[2] + e[3]) / 2 : (b.at?.[0] ?? 0) + (b.at?.[1] ?? 0)) })
  const seen = ([x, y]: Pt, z: number, w: number, h: number) => {
    const px = atX(x, y), py = atY(x, y, z)
    for (const i of [-0.5, 0, 0.5]) for (const j of [0, 0.5, 1]) {
      const qx = Math.round(px + i * w * STEP), qy = Math.round(py - j * h * STEP), at = qy * PAPER.w + qx
      if (qx < 0 || qy < 0 || qx >= PAPER.w || qy >= PAPER.h) return false
      // what grew here before doesn't count, or it would grow differently every time
      let near = d.ground.part[at] ? nears.get(d.ground.who[at]) : undefined
      for (const { s, who } of mine) if (qx >= s.x0 && qx < s.x1 && qy >= s.y0 && qy < s.y1 && nears.has(who) && s.part[(qy - s.y0) * (s.x1 - s.x0) + qx - s.x0]) near = Math.max(near ?? -999, nears.get(who) ?? -999)
      if (near !== undefined && x + y > near - 0.4) return false
    }
    // people are 24 pixels high, and nobody stands in front of them
    return !spots.some((s) => { const sx = atX(s[0], s[1]), sy = atY(s[0], s[1], high(s)); return x + y > s[0] + s[1] && Math.abs(px - sx) < w * 4 + 10 && py - h * STEP < sy + 4 && py > sy - 28 })
  }
  const taken: [number, number, number][] = []
  const put = (b: Put, p: Pt, z: number, w: number, h: number, close = 0.5) => {
    if (plan.grows?.[b.kind === 'tree' ? 'trees' : b.kind === 'rock' ? 'stones' : b.kind === 'lamp' ? 'lamps' : 'plants'] === false) return false
    if (out.length > 420 || taken.some(([x, y, r]) => Math.hypot(p[0] - x, p[1] - y) < (r + w / 2) * close) || !seen(p, z, w, h)) return false
    const px = atX(...p), py = atY(...p, z)
    if (tight.some(([x, y]) => Math.abs(x - px) < w * STEP / 2 + 8 && y > py - h * STEP - 6 && y < py + 8)) return false
    taken.push([p[0], p[1], w / 2])
    const at: Pt = [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10], b2 = { ...b, name: '', at, z: Math.round(z * 10) / 10, ...(b.h ? { h: Math.round(b.h * 5) / 5 } : {}), ...(b.wide ? { wide: Math.round(b.wide * 5) / 5 } : {}) } as Block, key = JSON.stringify(b2)
    // the same plant is the same block, so it isn't drawn again when something else changes
    if (!same.has(key)) { if (same.size > 6000) same.clear(); same.set(key, b2) }
    out.push(same.get(key)!)
    return true
  }
  // light where people walk: next to the dock, at every stairs, and every six steps on the way
  if (plan.since && plan.blocks.filter((b) => b.kind === 'lamp').length < 6) {
    let many = 0
    const lamp = (p: Pt, h: number) => { if (many < 16 && Math.abs(high(p) - h) < 0.1 && !inThing(p, 0.5) && !wet(p) && floors.some((q) => onTop(q, p[0], p[1]) && away(p, q.p, true) > 0.35) && put({ kind: 'lamp', h: 2.8 }, p, h, 0.8, 3.2, 1.4)) many++ }
    for (const b of links) {
      const [a, z] = [b.from as Pt, b.to as Pt], long = Math.max(1e-6, Math.hypot(z[0] - a[0], z[1] - a[1])), u: Pt = [(z[0] - a[0]) / long, (z[1] - a[1]) / long], r = (b.wide ?? 2.4) / 2 + 0.7
      for (const [e, k] of [[a, -1], [z, 1]] as [Pt, number][]) for (const s of [1, -1]) {
        const p: Pt = [e[0] + u[0] * k * 0.6 - u[1] * r * s, e[1] + u[1] * k * 0.6 + u[0] * r * s], h = high(p)
        if (h > 0.2) lamp(p, h)
      }
    }
    for (const w of ways) for (let i = 5, last = 0; i < w.length - 3; i++) {
      if (i - last < 6 / Math.max(0.5, Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1]))) continue
      const [ax, ay] = w[i - 3], [bx, by] = w[i + 3], long = Math.max(1e-6, Math.hypot(bx - ax, by - ay)), s = roll(...w[i], 71) < 0.5 ? 1.6 : -1.6, was = many, p: Pt = [w[i][0] - ((by - ay) / long) * s, w[i][1] + ((bx - ax) / long) * s]
      if (high(p) > 0.2) lamp(p, high(p))
      if (many > was) last = i
    }
    yield
  }
  const pixel = (q: Plate) => { const n = new Map<string, number>(); for (const p of along(q.p, 2)) for (const k of [0.3, 0.6, 0.85]) { const c = q.p.reduce((s, r) => [s[0] + r[0] / q.p.length, s[1] + r[1] / q.p.length], [0, 0]), x = c[0] + (p[0] - c[0]) * k, y = c[1] + (p[1] - c[1]) * k, at = Math.round(atY(x, y, q.h)) * PAPER.w + Math.round(atX(x, y)); if (d.ground.part[at] && d.ground.who[at] === q.b.who) { const key = [0, 1, 2].map((v) => Math.round(d.ground.rgb[3 * at + v] / 16) * 16).join(); n.set(key, (n.get(key) ?? 0) + 1) } } return ([...n].sort((a, z) => z[1] - a[1])[0]?.[0] ?? '136,144,64').split(',').map(Number) }
  const trees = [...new Set(plan.blocks.filter((b) => b.kind === 'tree' && !b.hidden).map((b) => String(b.of ?? 'round')))].filter((k) => k !== 'potted'), petals = [...new Set([...colorsIn(all).slice(2, 5), '#ec6890', '#ffce6c', '#fff3e0'])]
  for (const q of floors) {
    if (q.b.side === 'peak' || q.b.side === 'round') continue
    const natural = NATURAL.includes(q.b.kind), tone = pixel(q), is = natural ? groundIs(tone) : 'rock', hex = (k: number) => `#${tone.map((v) => Math.round(Math.min(255, v * k)).toString(16).padStart(2, '0')).join('')}`
    const bushes: Color[] = is === 'green' ? ['leaf', 'leaf', 'teal', 'teal'] : [hex(0.72), hex(0.88), hex(0.8), hex(0.66)], rock = (q.b.rock ?? natureOf(plan).rock ?? (is === 'green' ? '#9a8f97' : hex(0.86))) as Color
    const g = growsOf(plan, is, trees, (k) => bushes[k], rock), pick = <T,>(list: T[], r: number) => list[Math.min(list.length - 1, Math.floor(r * list.length))], line = along(q.p, 0.8), n = line.length, tall = g.trees.flatMap((t) => Array.from({ length: t.often }, () => t))
    const crag = (p: Pt, z: number, wide: number, h: number, close = 0.5) => put({ ...g.stone, wide, h, seed: Math.floor(roll(p[0], p[1], 40) * 900) }, p, z, wide, h, close)
    const sprout = (p: Pt, z: number, r: number, close = 0.5) => (g.low.length ? put({ ...pick(g.low, roll(p[0], p[1], 3)), wide: 0.7 + 1.1 * r }, p, z, 1 + r, 0.7, close) : false)
    /** something high with a few smaller things round it */
    const clump = (f: Pt, o: Pt, r: number, big: number) => {
      const spot = (u: number, v: number): Pt => [f[0] - o[1] * u - o[0] * v, f[1] + o[0] * u - o[1] * v], ok = (p: Pt) => onTop(q, p[0], p[1]) && !inThing(p, 0.35) && !wet(p) && walked(p) > 0.5 && high(p) - q.h < 0.1
      const t = pick(tall, roll(f[0], f[1], 23)), stony = roll(f[0], f[1], 24) < g.crags
      if (stony) crag(f, q.h, big * (1.5 + r), big * (1.9 + 2.6 * r), 0.62)
      else if (t) { const h = big * t.h * (3.6 + 2 * r); put({ ...t.b, h }, f, q.h, t.w, h * 0.8, 0.62) }
      for (const [u, v, k] of [[1.3, 0.5, 26], [-1.3, 0.6, 27], [0.5, 1.2, 28], [-2.3, 0.3, 29]]) { const p = spot(u, v), w = roll(f[0], f[1], k); if (ok(p) && w < 0.72) { if (w < g.crags * 0.4) crag(p, q.h, 0.8 + w, 0.7 + 0.8 * r, 0.4); else sprout(p, q.h, w, 0.4) } }
    }
    // the back of the island closes with things of three sizes and a gap here and there
    let next = 0
    const each = (p: Pt, i: number) => {
      const a = line[(i + n - 1) % n], b = line[(i + 1) % n], nx = b[1] - a[1], ny = a[0] - b[0], long = Math.max(Math.hypot(nx, ny), 1e-6), o: Pt = [nx / long, ny / long], front = o[0] + o[1], by = (r: number): Pt => [p[0] + o[0] * r, p[1] + o[1] * r], low = high(by(1.1)), drop = q.h - low, c = cloud(p[0], p[1], 1), r = roll(p[0], p[1], 2)
      if (front < -0.15 && i >= next && drop > -0.5) {
        const f = by(-1.1 - 0.5 * r)
        if (cloud(p[0], p[1], 21, 5) > 0.3 / much && walked(p) > 1.1 && !inThing(f, 0.8) && !wet(f) && onTop(q, f[0], f[1]) && high(f) - q.h < 0.1 && roomy(q, f)) {
          clump(f, o, r, q.h > 8 ? 0.72 : 1)
          next = i + 2 + Math.floor(3 * roll(p[0], p[1], 31))
        } else if (drop > 0.6 && walked(p) > 0.6 && r < 0.5) sprout(by(-0.4), q.h, r, 0.5)
      }
      if (drop < 0.7) return
      const open = walked(p)
      if (natural && front > 0.2 && g.hangs.length && c > 0.44 / much && open > 0.6) {
        // the edge of a cliff: plants hang over it in bunches
        put({ ...g.hangs[0], wide: 0.8 + 0.9 * r }, by(0.05), q.h - 0.12, 1 + r, 0.5, 0.42)
        if (g.hangs[1] && roll(p[0], p[1], 4) < 0.6) put({ ...g.hangs[1], wide: 0.6 + 0.5 * r }, by(0.3), q.h - 0.6 - Math.min(1.8, drop * 0.3) * roll(p[0], p[1], 5), 0.7, 0.3, 0.3)
      }
      if (front > 0.05 && low > 0.2) {
        // the foot of a cliff or a wall
        const f = by(0.9 + 0.6 * r)
        if (cloud(p[0], p[1], 11) > 0.46 / much && walked(f) > 0.7 && !wet(f)) {
          const what = roll(p[0], p[1], 12)
          if (what < 0.3 + g.crags * 0.4) crag(f, low, 0.9 + 1.3 * r, 0.7 + 1.4 * r)
          else if (what < 0.78 || is !== 'green') sprout(f, low, r)
          else put({ kind: 'flowers', wide: 1 + r, color: pick(petals, roll(p[0], p[1], 13)) }, f, low, 1.2, 0.5)
        }
      }
    }
    for (let i = 0; i < line.length; i++) { each(line[i], i); if (i % 6 === 5) yield }
    if (!natural) continue
    // empty corners and the edges of things and water. the middle of the floor stays free
    const xs = q.p.map((p) => p[0]), ys = q.p.map((p) => p[1]), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
    let many = 0
    for (let x = Math.min(...xs); x < x1; x += 0.9) for (let y = y0; y < y1; y += 0.9) {
      if (++many % 80 === 0) yield
      const p: Pt = [x + 0.7 * roll(x, y, 31), y + 0.7 * roll(x, y, 32)]
      if (!onTop(q, p[0], p[1]) || Math.abs(high(p) - q.h) > 0.05 || wet(p) || inThing(p, 0.25)) continue
      const open = walked(p), rim = away(p, q.p, true), bank = water.length ? Math.min(...water.map((w) => away(p, w.p, true))) : 99, r = roll(p[0], p[1], 33), what = roll(p[0], p[1], 34), near = inThing(p, 1.1)
      if (rim < 0.5 || open < 1.3 || !roomy(q, p)) continue
      const corner = open > 3 && rim < 2.6 && cloud(p[0], p[1], 35) > 0.55 / much, edge = (near || bank < 1.1) && r < 0.36 * much
      if (!corner && !edge) { if (open > 1.6 && r < (is === 'green' ? 0.05 : 0.015) * much) sprout(p, q.h, 0); continue }
      if (corner && open > 4.6 && !near && r < 0.12) clump(p, [-0.7, -0.7], what, 0.85)
      else if (what < 0.16 + g.crags * 0.3) crag(p, q.h, 0.7 + 0.9 * r, 0.6 + 0.9 * r)
      else if (what < 0.66 || is !== 'green') sprout(p, q.h, r)
      else put({ kind: 'flowers', wide: 0.9 + 1.1 * r, color: pick(petals, roll(p[0], p[1], 37)) }, p, q.h, 1.2, 0.5)
    }
  }
  return out
}

/** the plan for the painter, with everything that grows by itself. the new things stand behind all the others in the list, so every number stays what it was */
export function rich(plan: Plan, much = 1): Plan {
  if (plan.edges === 'bare' || !plan.blocks.some((b) => FLOORS.includes(b.kind) && !b.hidden)) return plan
  return { ...plan, blocks: [...plan.blocks, ...grownOn(plan, much)] }
}
