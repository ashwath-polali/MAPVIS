import { isHole, EDGE, bored, own, overlaid, through, DIM } from './holes.ts'
import { inNature, natureOf } from './nature.ts'
import { Afloat } from './afloat.ts'
import { calm } from './draw/blur.ts'
import { Wrong, shades, color, mix } from './draw/colors.ts'
import { Dice } from './draw/dice.ts'
import { cell } from './draw/flat.ts'
import type { Named, Noise, Plate } from './draw/ground.ts'
import type { Lay } from './draw/laid.ts'
import { layAll, waterline } from './draw/laid.ts'
import { Light, MAP, castOf, reachOf } from './draw/light.ts'
import type { Line, Pt } from './draw/lines.ts'
import { along } from './draw/lines.ts'
import type { Color } from './plan.ts'
import type { Sprite, Traced } from './draw/pen.ts'
import { Sheet } from './draw/sheet.ts'
import type { Rect } from './draw/space.ts'
import { PAPER, STEP, THING, TOP, around, both, isEmpty, nothing, under, wider } from './draw/space.ts'
import { onTop } from './draw/ground.ts'
import { Grounds, floorIn, pen } from './grounds.ts'
import { isDry } from './wet.ts'
import { Memory } from './memory.ts'
import { doing } from './names.ts'
import { numbered } from './numbered.ts'
import type { Piece } from './pieces.ts'
import { add, changes, newIn, pushed } from './pieces.ts'
import type { Block, Plan } from './plan.ts'
import { FLOORS, LAID, LINKS, isThing } from './plan.ts'
import { behindFence } from './things/behind.ts'
import { DRAW, ROLLS } from './things/index.ts'
import { onPlanes, planesOf } from './things/looks.ts'
import { stone } from './things/plants.ts'
import { HEAD } from './things/stand.ts'

/** what somebody hid keeps its place in the list, and nothing of it gets drawn */
const hidden = new WeakMap<Block, Block>()
function shown(b: Block): Block {
  if (!b.hidden) return b
  let empty = hidden.get(b)
  if (!empty) hidden.set(b, (empty = { kind: 'hidden' }))
  return empty
}

/** the number of the rocks in the water */
export const ROCKS = -1

const EVERYTHING: Rect = { x0: 0, y0: 0, x1: PAPER.w, y1: PAPER.h }
const WHOLE_MAP: Rect = { x0: 0, y0: 0, x1: MAP, y1: MAP }
const dark = shades([150, 108, 96])

/** a plan, drawn. it remembers every piece, so a change only draws what changed */
/** what grows by itself, without the spots somebody keeps free */
export const stillThere = (plan: Plan, extra: Block[]) => {
  const free = plan.free as [number, number, number][] | undefined
  return free?.length ? extra.filter((b) => !free.some(([x, y, r]) => Math.hypot(b.at![0] - x, b.at![1] - y) < r)) : extra
}

/** what belongs in the water, so nobody says it stands wrong there */
const SWIMS = /reed|cattail|\blil(y|ies)|seaweed|kelp|boat|canoe|kayak|\braft|\bship|buoy|float|\bfish|duck|swan|\bnet|\bpost|pier|wreck|anchor|wave|splash|shark|whale|octopus|turtle|trout|salmon|water ?wheel|bridge|stilt|rock|iceberg|\bfloe/i

export class Drawing extends Grounds {
  /** the page draws the same island again and again. `calm` keeps every tuft where it is, and a drawing from the start is the exact one */
  constructor(calm = false) {
    super()
    this.memory.calm = calm
  }
  pieces: Piece[] = []
  /** what grows by itself. it stands behind all blocks of the plan, so every number stays what it is */
  extra: Block[] = []
  /** is this one of them */
  wild(who: number) { return this.extra.length > 0 && this.blocks.findIndex((b) => b.who === who) >= this.plan.blocks.length }
  ground = new Sheet()
  sheet = new Sheet()
  light = new Light()
  pixels = new Uint8ClampedArray(PAPER.w * PAPER.h * 4)
  bounds: Rect = nothing()
  /** how many pictures there were so far */
  many = 0
  /** what changed in the last draw */
  dirty: Rect = nothing()
  private untaken: Rect = nothing()
  /** nothing from before counts for the next picture */
  private anew = false
  forget() {
    const { calm } = this.memory
    this.memory = Object.assign(new Memory(), { calm })
    this.anew = true
  }
  /** pieces that hang on the mouse. they aren't on the paper until the next picture */
  private held: Piece[] = []
  private under: unknown[] = []
  private noise: Noise | null = null

  /** give it a plan that shares every block that didn't change. `hold` is for while something is being dragged, and `waits` leaves the sand for later */
  draw(plan: Plan, hold = false, waits = false) {
    const steps = this.steps(plan, hold, waits)
    while (!steps.next().done);
    return this
  }

  /** the same in small steps, so the page can do something else in between. nobody may ask this drawing anything before the last one, that's what still() is for */
  *steps(plan: Plan, hold = false, waits = false): Generator<void, void> {
    this.many++
    this.plan = plan
    this.memory.hold = hold
    this.waits = waits
    this.problems = []
    this.failed = 0
    this.known = numbered([...plan.blocks.map((b) => inNature(shown(b), plan)), ...stillThere(plan, this.extra)], this.known)
    this.blocks = this.known.map((q) => q.b)
    const dice = new Dice([...plan.id].reduce((s, c, i) => s + c.codePointAt(0)! * (i + 3), 0) % 9973)
    const noise = this.memory.keep(['noise', plan.id], () => {
      const wide = calm(dice.floats(512 * 512), 512, 512, 9), fine = calm(dice.floats(512 * 512), 512, 512, 3)
      return { wide, fine, state: dice.state }
    })
    dice.state = noise.state
    this.noise = noise
    const before = this.pieces, grounds = this.grounds, was = this.under
    this.last = new Map(this.anew ? [] : [...before, ...grounds, ...this.held].map((p) => [p.who, p.whole ?? p]))
    this.anew = false
    this.held = []
    yield* this.makeGround(dice, noise)
    const changed = yield* this.repaint(grounds, was, noise)
    yield* this.makeThings(dice)
    yield* this.finish(before, grounds, changed)
    this.memory.turn()
  }

  /** the drawing the way it is now, for whoever asks while the next one is on its way */
  still(): Drawing {
    const { plates, plan, decks } = this, all = decks.length ? [...plates, ...decks] : plates
    return Object.assign(Object.create(Drawing.prototype) as Drawing, this, { floor: (x: number, y: number) => floorIn(plates, x, y), over: (x: number, y: number) => floorIn(all, x, y), dry: (x: number, y: number) => isDry(plan.blocks, x, y) || all.some((q) => (q.b.kind === 'pier' || decks.includes(q)) && onTop(q, x, y)) })
  }

  /** takes some things off the paper, so they can be laid on it again somewhere else in every frame */
  *lift(who: Set<number>): Generator<void, Afloat> {
    const all = [...this.grounds, ...this.pieces].filter((p) => who.has(p.who)), before = this.pieces, grounds = this.grounds
    // a path that lies on a hill goes with it, so the hill comes with the colors it has on the paper
    const up = all.map((p) => (p.flags ? { p, ...this.painted(p) } : { p }))
    this.held = all
    this.pieces = before.filter((p) => !who.has(p.who))
    this.grounds = grounds.filter((p) => !who.has(p.who))
    this.holed()
    let changed = nothing()
    // its light goes along with it
    const dark = this.lays.filter((q) => !(q.glow && who.has(q.b.who))), dimmed = dark.length < this.lays.length
    if (dimmed) this.lays = dark
    if (dimmed || this.grounds.length < grounds.length) changed = yield* this.repaint(grounds, this.under, this.noise!)
    yield* this.finish(before, grounds, changed, false)
    const it = this.float()
    yield* it.takes(up)
    this.touch(this.dirty)
    return it
  }

  /** the ground of a floor with everything that is painted on it */
  private painted({ s, who, flags }: Piece): { rgb: Float32Array; flag: Uint8Array } {
    const rgb = s.rgb.slice(), flag = flags!.slice(), { ground } = this, r = both(s, EVERYTHING), w = s.x1 - s.x0
    for (let y = r.y0; y < r.y1; y++) for (let x = r.x0, i = (y - s.y0) * w + r.x0 - s.x0, p = y * PAPER.w + x; x < r.x1; x++, i++, p++) {
      if (!s.part[i] || ground.who[p] !== who) continue
      rgb[3 * i] = ground.rgb[3 * p]
      rgb[3 * i + 1] = ground.rgb[3 * p + 1]
      rgb[3 * i + 2] = ground.rgb[3 * p + 2]
      flag[i] = ground.flag[p]
    }
    return { rgb, flag }
  }

  /** nothing hangs on the mouse yet, but something new is about to */
  float(): Afloat { return (this.afloat = new Afloat(this)) }
  private afloat: Afloat | null = null

  /** some things the way they are in another plan, drawn on their own. nothing on the paper changes */
  apart(blocks: { b: Block; who: number }[]): Piece[] {
    const { hold } = this.memory, dice = new Dice(7), problems = this.problems, own = this.pieces
    this.memory.hold = true
    try {
      return blocks.map(({ b, who }) => this.thing({ ...b, who, name: b.name ?? b.kind }, dice))
    } finally {
      this.memory.hold = hold
      this.problems = problems
      this.pieces = own
    }
  }

  /** something painted on the ground lies on one of these floors */
  liesOn(b: Named, on: Plate[]): boolean {
    const lay = this.lays.find((q) => q.b === b)
    return !!lay && on.some((q) => Math.abs(q.h - lay.h) < 0.3)
  }

  /** a part of the paper has other pixels now */
  touch(r: Rect) { if (!isEmpty(r)) this.untaken = around(this.untaken, r) }

  /** which block of the plan a pixel of the paper belongs to, or -1 */
  blockAt(px: number, py: number) {
    const p = Math.floor(py) * PAPER.w + Math.floor(px)
    if (px < 0 || py < 0 || px >= PAPER.w || py >= PAPER.h || !this.sheet.part[p]) return -1
    const who = this.sheet.who[p], s = this.spotAt(px, py), lay = this.ground.who[p] === who && s ? this.lays.findLast((q) => !q.glow && q.on.has(cell(s.x), cell(s.y)) && (Number.isNaN(q.h) || Math.abs(q.h - s.h) < 0.3)) : undefined
    return this.blocks.findIndex((b) => b.who === (lay?.b.who ?? who))
  }

  /** the spot on the ground that is painted at a pixel. nothing on a wall or on the water */
  spotAt(px: number, py: number) {
    const p = Math.floor(py) * PAPER.w + Math.floor(px), { near, part } = this.ground
    if (px < 0 || py < 0 || px >= PAPER.w || py >= PAPER.h) return null
    // the top of something he can walk on is ground too
    if (this.decks.length && this.sheet.part[p] === THING) for (const q of this.decks) {
      if (q.b.who !== this.sheet.who[p]) continue
      const [x, y] = under(px, py, q.h)
      if (onTop(q, x, y)) return { x, y, h: q.h }
    }
    if (part[p] !== TOP) return null
    const a = (px - PAPER.cx) / STEP, b = (py - PAPER.cy) / STEP, k = ((near[p] + b) * 2) / 3
    return { x: (k + a) / 2, y: (k - a) / 2, h: near[p] - k }
  }

  /** paints the ground again where one of its pieces changed. gives where that was */
  private *repaint(before: Piece[], was: unknown[], noise: Noise): Generator<void, Rect> {
    this.under = [this.plan.id, ...this.lays]
    let r = newIn(before, this.grounds)
    if (was[0] !== this.under[0]) r = EVERYTHING
    const old = was.slice(1) as Lay[]
    for (const q of others(old, this.lays)) r = around(r, q.where)
    if (isEmpty(r)) return r
    r = wider(r, 6)
    const links = new Set([...this.joins, ...[...this.docks, ...this.piers].map((b) => ({ b }))].map((q) => q.b.who))
    for (const q of strips(r)) {
      yield
      this.ground.clear(q)
      for (const p of this.grounds) this.ground.stamp(p.s, p.who, q, p.flags)
    }
    // water that falls has to know where the cliff under it ends
    const sand = this.plates.find((q) => q.b.kind === 'beach')?.b.who
    for (const q of strips(r)) {
      yield
      layAll(this.ground, q, this.lays, links, noise.fine, sand)
    }
    yield
    waterline(this.ground, r)
    return r
  }

  private *makeThings(dice: Dice): Generator<void, void> {
    this.pieces = []
    const own = this.plan.blocks.length
    for (let i = 0; i <= this.blocks.length; i++) {
      // the small stones in the water come between his own things and what grows, so nothing moves when something grows
      if (i === own && this.plan.rocks !== false && !this.bare) this.pieces.push(this.rocks(dice))
      const b = this.blocks[i]
      if (!b) break
      // a plant that has lost its ground while somebody pulls on it waits until he's done
      if (i >= own && this.memory.hold && Math.abs((this.floor(...b.at!) ?? 99) - (b.z ?? 0)) > 0.7) continue
      if (!isThing(b)) {
        if (!FLOORS.includes(b.kind) && !LAID.includes(b.kind) && !LINKS.includes(b.kind) && b.kind !== 'beach' && b.kind !== 'hidden') this.problems.push({ who: b.who, text: `There is no block called "${b.kind}".` })
        continue
      }
      const from = performance.now()
      try {
        this.pieces.push(this.fenced(this.thing(b, dice)))
      } catch (e) {
        this.wrong(b, e)
      }
      if (performance.now() - from > 0.3) yield
    }
    this.holed()
  }

  /** what goes through what. every thing keeps the way it is without holes */
  private holed() {
    const holes = this.pieces.filter((p) => p.front)
    if (!holes.length && !this.pieces.some((p) => p.whole)) return
    this.pieces = this.pieces.map((q) => {
      const p = q.whole ?? q, by = p.front ? [] : holes.filter((h) => through(h, p))
      return by.length ? this.memory.keep([p, 'cut', ...by], () => this.cut(p, by)) : p
    })
  }

  /** a hole from the inside, in the color of what it goes through */
  private inner(h: Piece, c: Color): Sprite {
    return this.memory.keep([h, 'inner', JSON.stringify(c)], () => this.shapes(h, { ...h.b, color: c, parts: h.b.parts!.map((q) => ({ ...q, color: c, cap: undefined, ribs: undefined, lit: false })) }, true))
  }

  private shapes(p: Piece, b: Named, inside: boolean): Sprite {
    const [x, y] = b.at!
    pen.inside = inside
    try { DRAW[b.kind]({ pen, dice: new Dice(7), floor: this.floor, b, x, y, z: p.z, up: true, solid: [], over: [] }) } finally { pen.inside = false }
    return pen.take()
  }

  private cut(p: Piece, by: Piece[]): Piece {
    const { b } = p, parts = b.kind === 'model' && b.parts!.length > 1 && !b.art ? b.parts! : null, c: Color = b.color ?? 'stone', all = by.length > 1 ? [...by, ...by] : by
    const s = own(p.s)
    let gone = 0, whole = 0
    for (const v of p.s.part) if (v) whole++
    if (!parts) for (const h of all) gone += bored(s, b.kind === 'model' ? this.shapes(p, { ...b, art: undefined }, true) : null, h, this.inner(h, b.parts?.[0]?.color ?? c))
    else {
      s.part.fill(0)
      for (const q of parts) {
        const one = { ...b, parts: [q] }, front = this.shapes(p, one, false), back = this.shapes(p, one, true)
        for (const h of all) gone += bored(front, back, h, this.inner(h, q.color ?? c))
        overlaid(s, front)
      }
    }
    // what lies in a hole as a whole is put in there, like a lamp in a window
    return !gone || !s.part.some((v) => v > 0) ? p : { ...p, s, whole: p }
  }

  /** the same for the land. it goes down forever, so there's always a wall at the end */
  private dig(r: Rect) {
    const { sheet } = this
    for (const h of this.pieces) {
      if (!h.front) continue
      const q = both(h.s, r), f = h.front, inner = this.inner(h, natureOf(this.plan).rock ?? 'stone'), w = h.s.x1 - h.s.x0, wf = f.x1 - f.x0
      for (let y = q.y0; y < q.y1; y++) for (let x = q.x0; x < q.x1; x++) {
        const p = y * PAPER.w + x, j = (y - h.s.y0) * w + x - h.s.x0
        if (!sheet.part[p] || !h.s.part[j] || x < f.x0 || x >= f.x1 || y < f.y0 || y >= f.y1) continue
        const k = (y - f.y0) * wf + x - f.x0, ends = h.s.near[j]
        if (!f.part[k] || sheet.near[p] > f.near[k] + EDGE || sheet.near[p] <= ends + EDGE) continue
        sheet.near[p] = ends
        sheet.part[p] = h.s.part[j]
        sheet.sunny[p] = 0
        sheet.how[p] = 0
        sheet.flag[p] = 0
        sheet.who[p] = h.who
        for (let c = 0; c < 3; c++) sheet.rgb[3 * p + c] = inner.rgb[3 * j + c] * DIM
      }
    }
  }

  /** the wall of a hole belongs to the hole, so a click finds it */
  private walls(r: Rect) {
    const { sheet } = this
    for (const h of this.pieces) {
      if (!h.front) continue
      const q = both(h.s, r), w = h.s.x1 - h.s.x0
      for (let y = q.y0; y < q.y1; y++) for (let x = q.x0; x < q.x1; x++) { const p = y * PAPER.w + x, j = (y - h.s.y0) * w + x - h.s.x0; if (h.s.part[j] && Math.abs(sheet.near[p] - h.s.near[j]) < 0.01) sheet.who[p] = h.who }
    }
  }

  private thing(b: Named, dice: Dice): Piece {
    const at = b.at ?? b.from ?? b.along?.[0]
    if (!at) throw new Wrong(`${b.name} needs an at, the spot it stands on`)
    const { floor, far, up } = this.memory.keep([b, 'floors', ...this.plates], () => {
      const low = this.floor(...at)
      return { floor: b.z ?? low, far: Array.isArray(b.to) ? this.floor(...(b.to as Pt)) : 0, up: (b.on ?? 0) > 0 || (b.z ?? 0) - (low ?? 0) >= HEAD }
    })
    if (floor === null && b.on === undefined && !SWIMS.test(b.name ?? '')) this.problems.push({ who: b.who, text: `${doing(b.name, 'stands', 'stand')} in the water.` })
    const z = (floor ?? 0) + (b.on ?? 0)
    const on = [b, 'thing', z, far, up], how = `${far} ${up}`, last = this.last.get(b.who)
    // where somebody put it down it looks like it did on the mouse
    if (last?.pushed && last.b === b && last.z === z && last.how === how && (this.memory.hold || this.memory.calm || (last.pushed === 'whole' && !ROLLS(b)))) return last
    const make = (): Piece => {
      const t = { pen, dice, floor: this.floor, b, x: at[0], y: at[1], z, up, solid: [] as Line[], over: [] as Line[] }, from = performance.now()
      try {
        if (b.art) pen.looks = onPlanes(b.art, planesOf(this.traced(b, at, z, up, dice).faces))
        DRAW[b.kind](t)
      } catch (e) {
        pen.take()
        throw e
      } finally {
        pen.looks = []
      }
      if (isHole(b)) {
        const front = pen.take()
        const p: Piece = { who: b.who, b, s: front, front, open: t.solid, cast: castOf([]), solid: [], over: [], z, how }
        return { ...p, s: { ...this.shapes(p, { ...b, art: undefined }, true), casts: [] } }
      }
      const s = pen.take()
      return { who: b.who, b, s, cast: castOf(s.casts), solid: t.solid, over: t.over, z, took: performance.now() - from, how }
    }
    return (!isHole(b) && (this.memory.hold || last?.how === how) ? this.moved(b, z) : null) ?? (ROLLS(b) ? this.memory.rolled(on, dice, make) : this.memory.keep(on, make))
  }

  /** the same thing once more, but every pixel has the number of the face it belongs to and not a color */
  private traced(b: Named, at: Pt, z: number, up: boolean, dice: Dice): { s: Sprite; faces: Traced[] } {
    const { state } = dice, faces: Traced[] = []
    pen.trace = faces
    try {
      DRAW[b.kind]({ pen, dice, floor: this.floor, b: { ...b, art: undefined }, x: at[0], y: at[1], z, up, solid: [], over: [] })
      return { s: pen.take(), faces }
    } finally {
      pen.trace = null
      pen.counts(null)
      pen.piece = -1
      pen.take()
      dice.state = state
    }
  }

  /** where a thing stands, and what every pixel of it belongs to. it's for somebody who wants to draw on it */
  sidesAt(i: number): { b: Named; at: Pt; z: number; s: Sprite; faces: Traced[] } | null {
    const b = this.blocks[i], at = b?.at
    if (!b || !at || !DRAW[b.kind]) return null
    const z = this.last.get(b.who)?.z ?? this.pieces.find((p) => p.who === b.who)?.z ?? 0
    return { b, at, z, ...this.traced(b, at, z, false, new Dice(1)) }
  }

  /** a thing the way it is without the drawings on it and without any light. it lies in the same box as in sidesAt */
  plainOf(i: number): Sprite {
    const b = this.blocks[i], q = this.sidesAt(i)!
    pen.flat = true
    try {
      DRAW[b.kind]({ pen, dice: new Dice(1), floor: this.floor, b: { ...b, art: undefined, parts: b.parts?.map((p) => (p.art ? { ...p, art: undefined } : p)) }, x: q.at[0], y: q.at[1], z: q.z, up: false, solid: [], over: [] })
    } finally {
      pen.flat = false
    }
    return pen.take()
  }

  /** the floor between a fence and an edge right behind it belongs to the fence */
  private fenced(p: Piece): Piece {
    if (p.b.kind !== 'fence' || !p.solid.length) return p
    return this.memory.keep([p, 'behind', ...this.plates], () => {
      const more = behindFence(p.b.along!, p.z, this.floor)
      return more.length || p.solid.length > 1 ? { ...p, solid: [p.solid[0], ...more] } : p
    })
  }

  /** wet rocks at the water, but not where the ship comes in */
  private rocks(dice: Dice): Piece {
    const base = this.shore.length ? this.shore : (this.plates.filter((q) => q.h < 3).flatMap((q) => q.p) as Line)
    const line = base.length ? base : this.plates[0]?.p ?? [], lines = this.shores.length > 1 ? this.shores : [line], ice = this.coast.of === 'ice', many = this.coast.of === 'rocks' ? 0.12 : 0.5, stones = ice || !natureOf(this.plan).rock ? dark : shades(mix(color(natureOf(this.plan).rock!), [58, 46, 66], 0.5))
    const on = ['rocks', this.coast.of, natureOf(this.plan), this.shore.length ? line : line.length, ...(this.shore.length ? [] : this.plates), ...this.docks], as = (s: Sprite): Piece => ({ who: ROCKS, b: { kind: 'rocks', name: 'rocks', who: ROCKS }, s, cast: castOf(s.casts), solid: [], over: [], z: 0 })
    const { sand } = this, by = this.plates.find((q) => q.by)?.by
    if (by && sand?.rocks) return this.memory.keep(['rocks', 'pushed', sand.rocks, ...by], () => pushed(sand.rocks!, sand.rocks!.b, by, 0))
    // while the edge of the land moves there are none, because every new line rolls new ones
    if (this.memory.hold && !this.memory.has(on)) return this.memory.keep(['rocks', 'none'], () => as(pen.take()))
    const rocks = this.memory.rolled(on, dice, () => {
      for (const [x, y] of lines.flatMap((q) => (q.length ? along(q, 1.5) : []))) {
        if (ice) {
          if (dice.random() < 0.55 || this.docks.some((b) => offDock(x, y, b) < 3.4)) continue
          // a floe that swims in front of the shore
          const long = Math.max(1e-6, Math.hypot(x, y)), k = dice.uniform(0.5, 1.7), r = dice.uniform(0.45, 1.25), turn = dice.uniform(0, 6), mx = x + (x / long) * k, my = y + (y / long) * k
          pen.prism(Array.from({ length: 6 }, (_, i): Pt => { const a = turn + (i * Math.PI) / 3, q = r * dice.uniform(0.72, 1.1); return [mx + q * Math.cos(a), my + q * Math.sin(a)] }), -0.3, 0.1, [[246, 251, 250], [214, 232, 240], [136, 176, 202]])
          continue
        }
        if (dice.random() < many || this.docks.some((b) => offDock(x, y, b) < 3.2)) continue
        // in three sizes, and the big ones stand out in the water
        const long = Math.max(1e-6, Math.hypot(x, y)), old = !this.plan.since, size = old ? 0 : dice.random(), r = old ? dice.uniform(3, 8) : size < 0.56 ? dice.uniform(3, 5) : size < 0.88 ? dice.uniform(6, 9) : dice.uniform(10, 14), k = dice.uniform(-0.5, old ? 0.5 : r > 9 ? 1.6 : 0.8)
        stone(pen, x + (x / long) * k, y + (y / long) * k, 0, r, r * 0.85, stones)
      }
      return as(pen.take())
    })
    if (sand) sand.rocks = rocks
    return rocks
  }

  /** the part of the picture that changed since the last time somebody asked */
  take(): Rect {
    const r = this.untaken
    this.untaken = nothing()
    return r
  }

  /** `show` is false when something still has to go on top before anybody may see it */
  private *finish(before: Piece[], groundsBefore: Piece[], ground: Rect, show = true): Generator<void, void> {
    yield
    // what hung on the mouse is on the paper from now on, and nobody sees it until all of the picture is there
    const sunk = this.afloat?.off() ?? nothing()
    this.afloat = null
    const now = [...this.grounds, ...this.pieces], old = [...groundsBefore, ...before]
    const r = both(around(newIn(before, this.pieces), ground), EVERYTHING), sun = both(newIn(old, now, true), WHOLE_MAP)
    this.bounds = now.reduce((q, p) => (p.front ? q : add(q, p.s)), nothing())
    for (const q of strips(r)) {
      yield
      this.sheet.copy(this.ground, q)
      this.dig(q)
      for (const p of this.pieces) if (!p.front) this.sheet.stamp(p.s, p.who, q)
      this.walls(q)
      this.light.find(this.sheet, q)
    }
    if (!isEmpty(sun)) {
      yield
      this.light.clear(sun)
      for (const p of now) this.light.add(p.cast, sun)
    }
    this.dirty = both(around(r, changes(old, now, (p) => reachOf(p.cast.sweep))), EVERYTHING)
    const sweeps = [...old.filter((p) => !now.includes(p)), ...now.filter((p) => !old.includes(p))].map((p) => p.cast.sweep)
    for (const q of strips(this.dirty)) {
      yield
      this.light.shine(this.sheet, this.ground, q, r, sun, sweeps, this.pixels)
    }
    if (show) this.touch(around(this.dirty, sunk))
  }
}

/** a part of the paper in pieces that take about a thousandth of a second each */
function* strips(r: Rect): Generator<Rect> {
  if (isEmpty(r)) return
  const rows = Math.max(8, Math.ceil(24000 / (r.x1 - r.x0)))
  for (let y = r.y0; y < r.y1; y += rows) yield { ...r, y0: y, y1: Math.min(r.y1, y + rows) }
}

/** what's only in one of two lists. when the ones in both lie in another order, it's all of them */
function others<T>(a: T[], b: T[]): T[] {
  const old = new Set(a), now = new Set(b), both = b.filter((q) => old.has(q))
  return a.filter((q) => now.has(q)).every((q, i) => q === both[i]) ? [...a.filter((q) => !now.has(q)), ...b.filter((q) => !old.has(q))] : [...a, ...b]
}

function offDock(x: number, y: number, b: Named) {
  const [ax, ay] = b.from!, [zx, zy] = b.to as Pt, dx = zx - ax, dy = zy - ay
  const t = Math.min(1.4, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / Math.max(1e-6, dx * dx + dy * dy)))
  return Math.hypot(x - ax - dx * t, y - ay - dy * t)
}
