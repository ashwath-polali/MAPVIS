import { inGate } from '../blocks/painted.ts'
import { PAPER, STEP, THING, TOP } from '../blocks/draw/space.ts'
import { BIG } from '../blocks/picture.ts'
import { inNature, LIQUIDS } from '../blocks/nature.ts'
import type { Block, Plan } from '../blocks/plan.ts'
import { around, bitsOf } from '../blocks/whole.ts'
import { seen } from '../paint/first.ts'
import { lightOf } from '../blocks/draw/evening.ts'
import { leans, placeAt } from '../blocks/walk/lean.ts'
import { full } from '../paint/full.ts'
import { GROUNDS } from './brush.ts'
import type { Side } from './movers.ts'

// the drawing knows a lot long before python has looked at the picture: where Thor can walk, what shines, and which thing a pixel belongs to.
// so nobody has to wait with a tool in his hand. python's own floor takes the place of this one as soon as it's there

export interface Early {
  /** the floor in the numbers of the game: one number for every height, and stairs go from one to the next */
  levels: Uint8Array
  /** lava, and every shape that shines */
  shines: Uint8Array
  /** how much warm light a pixel gets from the lamps, on an island that's played in the evening or at night */
  light?: Uint8Array
  /** where a shape stands on the ground. nobody walks into it */
  feet: Uint8Array
  /** which name a pixel belongs to, 0 is none */
  whose: Uint16Array
  /** and where on the picture each thing with that name stands */
  names: { name: string; kind: string; /** ice, and nothing on it ever moves */ still?: true; at: [number, number][]; /** the side it's on, for whatever turns */ side?: Side }[]
  /** what every floor is made of on Build, as the number of its ground */
  grounds: Uint8Array
  /** where Thor gets on land */
  start: [number, number] | null
  /** the outer end of the dock, where the ship lies */
  ship: [number, number] | null
  /** the host and the game stand in the drawing already */
  spots: { name: string; label: string; x: number; y: number }[]
}
/** the plan, how big its picture is, and where the middle of the drawing lies on it */
export interface Asked { plan: Plan; w: number; h: number; origin: [number, number] }

const GROUND = ['land', 'hill', 'ledge', 'plaza', 'quay', 'beach', 'path', 'patch', 'line', 'stairs', 'bridge', 'dock', 'pier'], ROUND = ['hill', 'ledge', 'beach', 'land']
/** what a floor is when nobody gave it a top */
const PLAIN: Record<string, string> = { land: 'grass', hill: 'grass', ledge: 'grass', patch: 'grass', beach: 'sand', path: 'dirt', plaza: 'stone', quay: 'stone', line: 'stone', stairs: 'stone', dock: 'wood', pier: 'wood', bridge: 'wood' }
const MADE: [RegExp, string][] = [[/wood|plank|deck|log/, 'wood'], [/sand|beach/, 'sand'], [/grass|moss|lawn|leaves/, 'grass'], [/dirt|earth|mud|soil/, 'dirt'], [/snow|ice/, 'snow'], [/stone|rock|brick|tile|lava|marble|pav|slab|concrete/, 'stone']]
function groundOf(b: Block, plan: Plan): number {
  const top = String(inNature(b, plan).top ?? ''), of = MADE.find(([r]) => r.test(top))?.[1] ?? PLAIN[b.kind] ?? 'stone'
  return GROUNDS.indexOf(of as (typeof GROUNDS)[number]) + 1
}
/** which way it looks: a wheel is thin along its axle */
function sideOf(plan: Plan, who: number[]): Side | undefined {
  const bits = who.flatMap((i) => bitsOf(plan, i))
  if (!bits.length) return undefined
  const { low, high } = around(bits), x = high[0] - low[0], y = high[1] - low[1], z = high[2] - low[2]
  return z < Math.min(x, y) * 0.5 ? 'flat' : x < y ? 'right' : 'left'
}
/** he just steps up so high, in Build as well */
const LOW = 0.85
type Lit = { lit?: unknown; of?: string; flows?: string; walk?: boolean; parts?: { lit?: unknown }[] }

export function early({ plan, w, h, origin }: Asked): Early {
  const { d } = full(plan), levels = new Uint8Array(w * h), shines = new Uint8Array(w * h), whose = new Uint16Array(w * h), grounds = new Uint8Array(w * h), made = new Map<Block, number>(), names = seen(plan, true), number = new Map<number, number>(), high = new Float32Array(w * h).fill(NaN), kinds = new Uint8Array(w * h)
  const [dx, dy] = [PAPER.cx - origin[0], PAPER.cy - origin[1]], lit = new Set<number>(), on: [number, number][] = []
  for (const [i, b] of d.blocks.entries()) {
    const k = names.findIndex((s) => s.who.includes(i)), l = b as unknown as Lit
    if (k >= 0) number.set(i, k + 1)
    if (l.lit || LIQUIDS[l.flows ?? l.of ?? '']?.shines || (l.parts?.length && l.parts.every((p) => p.lit))) lit.add(i)
  }
  const { who, part } = d.sheet, at = (p: number) => placeAt(d.sheet, p)
  const soft = new Uint8Array(w * h), feet = new Uint8Array(w * h), lamps = plan.time && lightOf(d.blocks, d.floor), light = lamps ? new Uint8Array(w * h) : undefined
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const px = x + dx, py = y + dy, p = py * PAPER.w + px
    if (px < 0 || py < 0 || px >= PAPER.w || py >= PAPER.h || !d.sheet.part[p]) continue
    const n = d.blockAt(px, py), b = d.blocks[n]
    whose[i] = number.get(n) ?? 0
    if (lit.has(n)) shines[i] = 1
    if (light) light[i] = lamps![p] * 255
    if (b?.kind === 'dock') on.push([x, y])
    // what he walks on in Build is floor, also a pier over the water or the top of a big thing
    const over = !!b && (b.kind === 'pier' || (b as unknown as Lit).walk === true)
    if (over || (b && GROUND.includes(b.kind))) soft[i] = 1
    // a shape stands where its lowest part is. what hangs higher than he is tall has no foot there
    else if (b?.kind === 'model' && part[p] === THING && (b as unknown as { solid?: boolean }).solid !== false && (b as unknown as Lit).walk === undefined) {
      const q = at(p), z = d.over(q.x, q.y) ?? d.floor(q.x, q.y), up = z === null || z === undefined ? 0 : q.h - z
      if (up > 0.15 && up < 2.5 && !inGate(b as unknown as Block, q.x, q.y)) { const j = i + Math.round(up * STEP) * w; if (j < feet.length) feet[j] = 1 }
    }
    if (!b || (b as unknown as Lit).walk === false || (!over && (!GROUND.includes(b.kind) || d.ground.who[p] !== d.sheet.who[p]))) continue
    let s = over || d.ground.part[p] === TOP ? d.spotAt(px, py) : null
    if (over && d.ground.who[p] !== who[p]) {
      const o = part[p] === THING ? at(p) : null
      // the ground under it isn't what he stands on
      if (o ? !s || Math.abs(s.h - o.h) > 0.3 : !s || Math.abs((d.over(s.x, s.y) || -9) - s.h) > 0.05) s = o && leans(d.sheet, p) ? o : null
    }
    if (!s) continue
    // the low walls along both sides of the stairs are no steps
    if (b.kind === 'stairs' && b.from && Array.isArray(b.to)) {
      const [ax, ay] = b.from as [number, number], [bx, by] = b.to as [number, number]
      if (Math.abs((s.x - ax) * (by - ay) - (s.y - ay) * (bx - ax)) / (Math.hypot(bx - ax, by - ay) || 1) > ((b.wide as number | undefined) ?? 3) / 2 - 0.25) continue
    }
    high[i] = s.h
    kinds[i] = b.kind === 'stairs' ? 2 : ROUND.includes(b.kind) ? 3 : 1
    let g = made.get(b as Block)
    if (g === undefined) made.set(b as Block, (g = over ? 1 : groundOf(b as Block, plan)))
    grounds[i] = g
  }
  // every height that is really a floor and not only a slope gets its own number
  const much = new Map<number, number>(), of = (v: number) => Math.round(v * 2) / 2
  for (let i = 0; i < high.length; i++) if (kinds[i] && kinds[i] !== 2 && high[i] === high[i + 1]) much.set(of(high[i]), (much.get(of(high[i])) ?? 0) + 1)
  const steps = [...much].filter(([, n]) => n > 60).map(([v]) => v).sort((a, b) => a - b).reduce((all: number[], v) => (all.length && v - all[all.length - 1] <= LOW ? all : [...all, v]), []).slice(0, 10)
  const level = (v: number) => {
    if (!steps.length) return 40
    const k = steps.findIndex((s) => s >= v - 0.05)
    if (k === 0) return 40
    if (k < 0) return 40 + 20 * (steps.length - 1)
    return Math.round(40 + 20 * (k - 1 + (v - steps[k - 1]) / (steps[k] - steps[k - 1])))
  }
  for (let i = 0; i < high.length; i++) if (kinds[i] && (kinds[i] !== 3 || Math.abs(high[i] - high[i + 1]) < 0.03 || Math.abs(high[i] - high[i - 1]) < 0.03)) levels[i] = level(high[i])
  // the line where a ramp meets a floor is no gap
  for (let i = 1; i < levels.length - 2; i++) if (!levels[i] && soft[i] && levels[i - 1]) { const r = levels[i + 1] || (soft[i + 1] ? levels[i + 2] : 0); if (r && Math.abs(r - levels[i - 1]) <= 10) levels[i] = r }
  const onPic = (x: number, y: number, z = 0): [number, number] => [Math.round(origin[0] + STEP * (x - y)), Math.round(origin[1] + STEP * ((x + y) / 2 - z))]
  const spots = Object.entries(plan.spots ?? {}).map(([name, q]) => { const [at, label] = Array.isArray(q) ? [q] : [q.at, q.label], [x, y] = onPic(at[0], at[1], d.floor(at[0], at[1]) || 0); return { name, label: label ?? name.replace(/_/g, ' '), x, y } })
  // he gets off the ship at the inner end of the dock
  const mid = on.length ? on.reduce((a, p) => (Math.hypot(p[0] - w / 2, p[1] - h / 2) < Math.hypot(a[0] - w / 2, a[1] - h / 2) ? p : a)) : null
  const far = on.length ? on.reduce((a, p) => (Math.hypot(p[0] - w / 2, p[1] - h / 2) > Math.hypot(a[0] - w / 2, a[1] - h / 2) ? p : a)) : null
  return { levels, shines, ...(light && { light }), feet, whose, grounds, names: names.map((s) => ({ name: s.name, kind: s.kind, ...(s.all.length === 1 && { side: sideOf(plan, s.who) }), ...(LIQUIDS[(s.block as unknown as Lit).flows ?? '']?.still && { still: true as const }), at: s.all.map((q) => { const a = q as unknown as { x?: number; y?: number } & number[], [x, y] = [a.x ?? a[0], a.y ?? a[1]]; return onPic(x, y, d.floor(x, y) || 0) }) })), start: mid, ship: far, spots }
}

/** what sticks out of the paper on every side, on a picture that's too big for the painter */
export function sticksOut(w: number, h: number): (p: number) => boolean {
  // the paper that takes the most of it
  const [a, b] = BIG.reduce((p, q) => (Math.min(w, q[0]) * Math.min(h, q[1]) > Math.min(w, p[0]) * Math.min(h, p[1]) ? q : p)), x0 = Math.floor((w - a) / 2), y0 = Math.floor((h - b) / 2)
  return (p) => { const x = p % w, y = (p - x) / w; return x < x0 || x >= x0 + a || y < y0 || y >= y0 + b }
}

/** the same, but the page goes on meanwhile. null when the drawing is broken, then there's just nothing early */
export function askEarly(a: Asked): Promise<Early | null> {
  const w = new Worker(new URL('./early.worker.ts', import.meta.url), { type: 'module' })
  return new Promise((ok) => {
    const done = (e: Early | null) => { w.terminate(); ok(e) }
    w.onmessage = ({ data }: MessageEvent<Early | null>) => done(data)
    w.onerror = () => done(null)
    w.postMessage(a)
  })
}
