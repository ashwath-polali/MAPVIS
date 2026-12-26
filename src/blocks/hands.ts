import { slid } from './pencil/holes.ts'
import { isHole } from './holes.ts'
import { hung, tiedTo } from './strung.ts'
import { freshId, freshName, pathOf } from './groups.ts'
import type { Keys } from './changes.ts'
import { Changes, half } from './changes.ts'
import type { Sizing } from './corners.ts'
import { boxOf, cornerKnobs, sized, timesAt } from './corners.ts'
import { onTop } from './draw/ground.ts'
import type { Pt } from './draw/lines.ts'
import { PAPER, STEP, atX, atY, under } from './draw/space.ts'
import { BEACH } from './grounds.ts'
import { gripped, gripsOf } from './grips.ts'
import type { Handle } from './handles.ts'
import { handlesOf, pulled } from './handles.ts'
import type { Pull, Was } from './island.ts'
import { connect, docked, groundWithout } from './links.ts'
import { round, shifted } from './moved.ts'
import { inserted } from './order.ts'
import type { Brush } from './pencil/brush.ts'
import { Stroke, swept } from './pencil/brush.ts'
import type { Seen } from './pencil/rest.ts'
import { below, hides, restAt, seenOf, surfaceAt } from './pencil/rest.ts'
import { touches } from './pencil/touch.ts'
import type { Block, Plan } from './plan.ts'
import { isFloor, isLaid, isLink, isThing, spotAt } from './plan.ts'
import { roomOf, roomsOf, type Room3, strung, THOR } from './exact.ts'
import { moveSpot, spotsOn, withSpots } from './spots.ts'
import { placed } from './start/place.ts'
import { tidied } from './tidied.ts'
import { cornersOf } from './turn.ts'

export type { Keys } from './changes.ts'

type Drag = Pull & (
  | { way: 'move'; x: number; y: number; grabbed: number; moving: Set<number>; spots: Set<string>; z: number; click?: boolean; seen?: Seen; hid?: boolean; /** the plan with a second one of it, while somebody pulls that away */ base?: Plan; old?: number[]; whole?: { mid: Pt; low: number; zs: Map<number, number> } | null; ties?: ReturnType<typeof tiedTo>; around?: { i: number; r: Room3 }[] }
  | { way: 'size'; dx: number; dy: number; of: Sizing; times: number }
  | { way: 'pull'; block: number; id: string; dx: number; dy: number; y: number; z: number }
  | { way: 'spot'; name: string }
  | { way: 'tweak' }
  | { way: 'carry'; blocks: Block[]; groups?: Plan['groups'] }
  | { way: 'grow'; shape: (px: number, py: number, fine: boolean) => Block }
  | { way: 'brush'; go: (px: number, py: number) => Plan | null }
)

/** the mouse on an island. it knows nothing about the page: every spot is a pixel of the paper the island is drawn on */
export class Hands extends Changes {
  protected declare drag: Drag | null
  /** the pixel somebody clicked on last, because drawing on something starts on the side that was clicked */
  touched: Pt | null = null
  /** what was there before the thing that hangs on the mouse */
  private lying: Seen | null = null

  /** a new shape is being pulled bigger */
  get growing() { return this.drag?.way === 'grow' }
  /** something hangs on the mouse and is somewhere else already */
  get moving() { return this.drag?.way === 'move' && this.plan !== this.drag.was.plan }

  // what is where

  handles(): Handle[] {
    const { circle } = this, [i] = this.chosen, b = this.plan.blocks[i], corners = () => cornerKnobs(this.box())
    if (circle) { const [x, y] = [circle.cx * THOR, circle.cy * THOR]; return [{ id: 'gmid', look: 'mid', x: atX(x, y), y: atY(x, y, circle.way === 'flat' ? this.drawing.floor(x, y) ?? 0 : circle.cz * THOR) }] }
    if (this.chosen.some((k) => this.plan.blocks[k]?.locked)) return []
    if (this.chosen.length > 1) return corners()
    // a painted picture only gets bigger as a whole, or somebody would squeeze it
    if (b?.parts?.length === 1 && b.parts[0].painted) return [...corners(), ...gripsOf(b, this.heightOf(i)), ...this.more()]
    return !b ? [] : b.kind === 'model' ? [...gripsOf(b, this.heightOf(i)), ...this.more()] : this.pencil && isFloor(b) && b.shape ? [...gripsOf(b, this.heightOf(i)), ...corners()] : handlesOf(b, this.heightOf(i), this.lowOf(i))
  }

  /** the box round everything that's chosen, in pixels of the paper */
  box() { return this.floats?.box ?? this.known('box', () => boxOf(this.drawing, this.chosen)) }

  /** how many times as big the chosen things are while somebody pulls on a corner of them */
  get sizing() { return this.drag?.way === 'size' ? this.drag.times : 0 }

  /** how high the other end of stairs or of a bridge lies */
  private lowOf(i: number) { return this.drawing.joins.find((q) => q.b === this.drawing.blocks[i])?.to ?? this.heightOf(i) }

  /** the ring under a shape in the air */
  private more(): Handle[] {
    const low = this.landing(), out: Handle[] = []
    if (low) out.push({ id: 'gfoot', look: 'foot', x: atX(low.x, low.y), y: atY(low.x, low.y, low.h) })
    return out
  }

  /** where the chosen shape comes down when somebody lets go of it in the air. nothing when it stands on something */
  landing(): { x: number; y: number; h: number; wide: number } | null {
    const [i] = this.chosen, b = this.plan.blocks[i]
    if (this.chosen.length !== 1 || b?.kind !== 'model' || !b.at) return null
    return this.known('landing', () => {
      const z = this.heightOf(i), who = this.drawing.blocks[i]?.who, h = below(seenOf(this.drawing, (w) => w === who), ...b.at!, z)
      return z - h < 0.35 ? null : { x: b.at![0], y: b.at![1], h, wide: Math.max(1, ...(b.parts ?? []).map((p) => Math.max(...(p.size ?? [1, 1]).slice(0, 2)))) }
    })
  }

  /** the chosen shape and every shape that touches it, or touches one that does */
  touching(): number[] {
    const [i] = this.chosen
    if (this.chosen.length !== 1 || this.plan.blocks[i]?.kind !== 'model' || this.plan.blocks[i].group || this.busy) return []
    return this.known('touching', () => {
      const all = this.plan.blocks.flatMap((b, k) => (b.kind === 'model' && b.at && b.parts?.some((p) => p.shape) ? [{ b, k, z: this.heightOf(k) }] : [])), mine = new Set(all.filter((q) => q.k === i)), line = [...mine]
      for (let q; (q = line.pop()); ) for (const o of all) if (!mine.has(o) && touches(q.b, q.z, o.b, o.z)) mine.add(o), line.push(o)
      return [...mine].map((q) => q.k).sort((a, z) => a - z)
    })
  }

  /** things that take a while are only worked out once for each picture */
  private once = new Map<string, { of: unknown; seen: unknown; i: string; v: unknown }>()
  private known<T>(what: string, f: () => T): T {
    const old = this.once.get(what), i = this.chosen.join(), seen = this.drawing.plan
    if (old && old.of === this.plan && old.seen === seen && old.i === i) return old.v as T
    const v = f()
    this.once.set(what, { of: this.plan, seen, i, v })
    return v
  }

  /** all shapes that touch the chosen one become a group. it keeps the names they had */
  groupTouching() {
    const all = this.units(this.touching())
    if (all.length < 2) return
    this.chosen = all
    this.toGroup([...new Set(all.map((i) => this.plan.blocks[i].name).filter((n) => n))].join(' with ') || 'Thing')
  }

  /** the places of the game, as pixels of the paper */
  spots() {
    return Object.entries(this.plan.spots ?? {}).map(([name, s]) => {
      const [x, y] = spotAt(s)
      return { name, x: atX(x, y), y: atY(x, y, this.drawing.over(x, y) ?? 0) }
    })
  }

  /** every block at a pixel, the closest one first */
  at(px: number, py: number): number[] {
    const top = this.drawing.blockAt(px, py), x = Math.floor(px), y = Math.floor(py), many = this.plan.blocks.length
    const rest = this.drawing.pieces.concat(this.drawing.floors.filter((p) => isLink(p.b))).filter(({ s }) => x >= s.x0 && x < s.x1 && y >= s.y0 && y < s.y1 && s.part[(y - s.y0) * (s.x1 - s.x0) + x - s.x0])
    return [...new Set([top, ...rest.reverse().map((p) => this.drawing.blocks.findIndex((b) => b.who === p.who))])].filter((i) => i >= 0 && i < many && !this.plan.blocks[i].locked)
  }

  /** how far next to something thin a click still takes it, in pixels of the paper */
  reach = 0
  /** the same, but something thin wins over the ground right next to it */
  near(px: number, py: number): number[] {
    const all = this.at(px, py), { blocks } = this.plan, ground = (i?: number) => i === undefined || i < 0 || i >= blocks.length || isFloor(blocks[i]) || isLaid(blocks[i])
    const open = ground(all[0]) ? all.find((i) => isHole(blocks[i])) : undefined
    if (open !== undefined) return [open, ...all.filter((i) => i !== open)]
    if (!ground(all[0]) || this.wildAt(px, py)) return all
    for (let far = 1; far <= this.reach; far++) for (let k = 0; k < 8; k++) {
      const i = this.drawing.blockAt(px + far * Math.cos(k * 0.785), py + far * Math.sin(k * 0.785))
      if (!ground(i) && !blocks[i].locked) return [i, ...all.filter((q) => q !== i)]
    }
    return all
  }

  /** what grows by itself at a pixel: where it is in the drawing. -1 when nothing does or something of his own is in front */
  wild(px: number, py: number) { const i = this.drawing.blockAt(px, py); return i >= this.plan.blocks.length ? i : -1 }
  wildAt(px: number, py: number): Block | null { const i = this.wild(px, py); return i < 0 ? null : (this.drawing.blocks[i] ?? null) }
  /** something that grew by itself is his own from now on, and nothing comes back on that spot */
  private adopt(b: Block) {
    const was = this.was(), { who: _w, name: _n, ...rest } = b as Block & { who?: number }, low = this.drawing.floor(...b.at!), flat = low !== null && Math.abs((b.z ?? low) - low) < 0.3, one = tidied({ ...rest, ...(flat ? { z: undefined } : {}) } as Block), all = inserted(this.plan.blocks, [one])
    this.chosen = [all.indexOf(one)]
    this.show({ ...this.plan, blocks: all, free: [...((this.plan.free as unknown[] | undefined) ?? []), [...b.at!, 0.9]] }, undefined, this.pencil)
    this.keep(was)
  }

  /** everything that lies in a box with all of its corners */
  inBox(a: Pt, z: Pt): number[] {
    const [x0, x1] = [Math.min(a[0], z[0]), Math.max(a[0], z[0])], [y0, y1] = [Math.min(a[1], z[1]), Math.max(a[1], z[1])]
    return this.plan.blocks.flatMap((b, i) => {
      if (b.locked || b.hidden) return []
      const all = cornersOf(b), h = all.length ? this.heightOf(i) : 0
      return all.length && all.every((p) => atX(...p) > x0 && atX(...p) < x1 && atY(...p, h) > y0 && atY(...p, h) < y1) ? [i] : []
    })
  }

  /** the spot on the ground at a pixel, not counting floors that hang on the mouse. on the water it is 0 high */
  private under(px: number, py: number): { x: number; y: number; h: number } {
    const mine = new Set(this.chosen.map((i) => this.drawing.blocks[i]?.who)), floors = this.drawing.plates.filter((q) => !mine.has(q.b.who)).sort((a, b) => b.h - a.h)
    for (const q of floors) {
      const [x, y] = under(px, py, q.h)
      if (onTop(q, x, y)) return { x, y, h: q.b.kind === 'beach' ? 0 : q.h }
    }
    const [x, y] = under(px, py, 0)
    return { x, y, h: 0 }
  }

  // the mouse

  /** the mouse takes one of the handles, also when the page shows it a bit further out */
  grab(handle: Handle, px: number, py: number) {
    if (handle.look === 'size') return this.grabCorner(handle, px, py)
    const [block] = this.chosen, up = this.heightOf(block), low = this.lowOf(block)
    this.corner = handle.look === 'corner' ? handle.id : null
    this.drag = { way: 'pull', was: this.was(), block, id: handle.id, dx: px - handle.x, dy: py - handle.y, y: handle.y, z: handle.id === 'to' ? low : handle.id === 'wide' ? (up + low) / 2 : up }
  }

  private grabCorner(h: Handle, px: number, py: number) {
    const { plan, drawing } = this, far = this.handles().find((q) => q.id === `k${(Number(h.id[1]) + 2) % 4}`)!, all = new Set(this.chosen), along = new Set(this.chosen.flatMap((i) => this.standingOn(i)).filter((i) => !all.has(i)))
    const of: Sizing = { from: [h.x, h.y], across: [far.x, far.y], low: Math.min(...this.chosen.map((i) => this.heightOf(i))), all, along, spots: spotsOn(drawing, new Set([...all, ...along])), floors: plan.blocks.map((b) => (b.at && drawing.floor(...b.at)) || 0) }
    this.corner = null
    this.drag = { way: 'size', was: { ...this.was(), floors: new Map() }, dx: px - h.x, dy: py - h.y, of, times: 1 }
  }

  down(px: number, py: number, keys: Keys = {}) {
    const handle = this.pencil || keys.ctrl ? undefined : this.handles().map((h) => ({ h, far: Math.hypot(h.x - px, h.y - py) })).filter((q) => q.far < 5).sort((a, b) => a.far - b.far)[0]?.h
    if (handle) return this.grab(handle, px, py)
    this.corner = null
    this.touched = [px, py]
    const spot = this.spots().find((q) => Math.hypot(q.x - px, q.y - py) < 5)
    if (spot && !keys.ctrl) return this.grabSpot(spot.name)
    const all = this.near(px, py), again = all.find((i) => this.chosen.includes(i)), i = again ?? all[0]
    if (i === undefined) {
      if (!keys.ctrl) this.chosen = []
      return this.changed()
    }
    if (this.inside && !pathOf(this.plan, i).includes(this.inside)) this.inside = null
    const unit = this.unit(i)
    if (keys.ctrl) this.chosen = this.chosen.includes(i) ? this.chosen.filter((k) => !unit.includes(k)) : [...this.chosen, ...unit]
    else if (!this.chosen.includes(i)) this.chosen = unit
    const was = this.was(), old = this.chosen, k = old.indexOf(i)
    // with alt a second one comes along, and the first stays where it is
    if (keys.alt && !keys.ctrl) this.double()
    const twice = this.chosen !== old, grabbed = twice ? this.chosen[k] : i, moving = new Set(this.chosen)
    if (!twice) for (const k of this.chosen) for (const q of this.standingOn(k)) moving.add(q)
    this.drag = { way: 'move', was, x: px, y: py, grabbed, moving, spots: twice ? new Set() : spotsOn(this.drawing, moving), z: this.heightOf(grabbed), click: again !== undefined && !twice, ...(twice ? { base: this.plan, old } : {}) }
    this.changed()
  }

  move(px: number, py: number, keys: Keys = {}) {
    const d = this.drag
    if (!d || d.way === 'tweak') return
    const plan = (d.way === 'move' && d.base) || d.was.plan
    this.guides = []
    if (d.way === 'size') {
      d.times = timesAt(d.of, px - d.dx, py - d.dy, keys.shift)
      return this.show(sized(plan, d.of, d.times), d.was, true)
    }
    if (d.way === 'pull' && d.id === 'gfoot') {
      const b = plan.blocks[d.block], s = this.under(px - d.dx, py - d.dy), step = keys.shift ? round : half
      d.was.floors.delete(b)
      return this.show({ ...plan, blocks: plan.blocks.map((q, k) => (k === d.block ? tidied({ ...b, at: [step(s.x), step(s.y)], z: d.z, on: undefined }) : q)) }, undefined, true)
    }
    if (d.way === 'pull') {
      const b = plan.blocks[d.block], now = d.id[0] === 'g' ? tidied(gripped(b, d.id, px - d.dx, py - d.dy, d.z, keys.shift)) : d.id === 'tall' && this.pencil && isFloor(b) && b.shape ? { ...b, h: Math.max(0.5, half((b.h ?? 0) - (py - d.dy - d.y) / STEP)) } : pulled(b, d.id, px - d.dx, py - d.dy, d.z, keys.shift)
      if (d.id[0] === 'm') this.corner = `p${Number(d.id.slice(1)) + 1}`
      return this.show({ ...plan, blocks: plan.blocks.map((q, k) => (k === d.block ? now : q)) }, d.was, true)
    }
    if (d.way === 'carry') return this.lay(d.blocks, px, py, d.groups ? { ...d.was, plan: { ...d.was.plan, groups: d.groups } } : d.was)
    if (d.way === 'grow') {
      const b = d.shape(px, py, !!keys.shift), all = inserted(plan.blocks, [b])
      this.chosen = [all.indexOf(b)]
      return this.show({ ...plan, blocks: all }, undefined, true)
    }
    if (d.way === 'brush') {
      const now = d.go(px, py)
      return now ? this.show(now, undefined, true) : undefined
    }
    if (d.way === 'spot') {
      const s = this.drawing.spotAt(px, py)
      if (s) this.show({ ...plan, spots: { ...plan.spots, [d.name]: moveSpot(plan.spots?.[d.name], keys.shift ? [round(s.x), round(s.y)] : [half(s.x), half(s.y)]) } })
      return
    }
    if (Math.hypot(px - d.x, py - d.y) < 2 && this.plan === plan) return
    d.click = false
    const b = plan.blocks[d.grabbed], step = keys.shift ? round : half, now = under(px, py, d.z), then = under(d.x, d.y, d.z)
    let by: Pt = [step(now[0] - then[0]), step(now[1] - then[1])]
    const free = keys.alt && !d.base, snap = !free && !keys.shift && !keys.ctrl && !isLink(b)
    if (free) by = [round(now[0] - then[0]), round(now[1] - then[1])]
    if (b.at && isThing(b) && d.moving.size === 1) {
      // everything comes down on whatever is under its foot, like somebody puts it there
      const who = this.drawing.blocks[d.grabbed].who, foot: Pt = [atX(...b.at) + px - d.x, atY(...b.at, d.z) + py - d.y]
      d.seen ??= seenOf(this.drawing, (w) => w === who, b)
      d.was.floors.delete(b)
      const at = this.slid(d, d.seen, b.at, by), rest = at ? { at, z: this.standsAt(d.seen, at, d.z) } : this.rest(d.seen, b, ...foot, keys.shift || free ? 0.1 : 0.5)
      if (snap && rest.at) rest.at = this.snapped(d, plan, [rest.at[0] - b.at[0], rest.at[1] - b.at[1]]).map((v, k) => round(b.at![k] + v)) as Pt
      const went: Pt = [rest.at![0] - b.at[0], rest.at![1] - b.at[1]], rose = (rest.z ?? this.drawing.floor(...rest.at!) ?? 0) - d.z
      return this.show({ ...plan, blocks: this.along(d, plan.blocks.map((q, i) => (i === d.grabbed ? tidied({ ...b, on: undefined, ...rest }) : q)), went, rose) }, undefined, true)
    }
    const whole = this.wholeOf(d)
    if (whole) {
      // a thing out of many pieces does the same, and all of it stays together
      const { mid, low, zs } = whole, foot: Pt = [atX(...mid) + px - d.x, atY(...mid, low) + py - d.y], s = surfaceAt(d.seen!, ...foot), on = !this.slid(d, d.seen!, mid, by) && (s.what !== 'thing' || s.flat) && !s.wall, up = on ? s.h - low : 0
      if (on) by = [step(s.x - mid[0]), step(s.y - mid[1])]
      if (snap) by = this.snapped(d, plan, by)
      return this.show({ ...withSpots(plan, d.spots, ([x, y]) => [round(x + by[0]), round(y + by[1])]), blocks: this.along(d, plan.blocks.map((q, i) => {
        if (!zs.has(i)) return q
        const to = shifted(q, ...by), z = round(zs.get(i)! + up), f = this.drawing.floor(...to.at!) ?? 0
        return tidied({ ...to, on: undefined, z: Math.abs(z - f) < 0.12 ? undefined : z })
      }), by, up) }, undefined, true)
    }
    if (b.at && isThing(b) && !this.slid(d, { d: this.drawing, pieces: [] }, b.at, by)) {
      const foot: Pt = [atX(...b.at) + px - d.x, atY(...b.at, d.z - (b.on ?? 0)) + py - d.y], s = this.drawing.spotAt(...foot), [x, y] = s ? [s.x, s.y] : under(...foot, d.z)
      by = [step(x) - b.at[0], step(y) - b.at[1]]
    }
    if (snap) by = this.snapped(d, plan, by)
    const blocks = this.along(d, plan.blocks.map((q, i) => (d.moving.has(i) ? shifted(q, ...by) : q)), by, 0)
    if (d.moving.size === 1 && isLink(b)) blocks[d.grabbed] = connect(blocks[d.grabbed], [now[0], now[1]], groundWithout(this.drawing, [...d.moving]), 5, keys.shift) ?? blocks[d.grabbed]
    this.show({ ...withSpots(plan, d.spots, ([x, y]) => [round(x + by[0]), round(y + by[1])]), blocks }, d.was, true)
  }

  /** what is tied to the things that move goes along: the end of a rope, or what hangs on one */
  private along(d: Extract<Drag, { way: 'move' }>, blocks: Block[], by: Pt, up: number): Block[] {
    d.ties ??= tiedTo(d.was.plan.blocks, d.moving, (i) => this.heightOf(i), this.drawing.floor)
    if (!d.ties.length || d.base) return blocks
    const out = [...blocks], go = (p: Pt): Pt => [round(p[0] + by[0]), round(p[1] + by[1])]
    for (const { i, end } of d.ties) {
      const b = out[i]
      if (end === 'all') out[i] = tidied({ ...shifted(b, ...by), ...(b.z !== undefined ? { z: round(b.z + up) } : {}) })
      else if (end === 'from') out[i] = { ...b, from: go(b.from!), h: round((b.h ?? 6.5) + up), h2: b.h2 ?? b.h ?? 6.5 }
      else out[i] = { ...b, to: go(b.to as Pt), h2: round((b.h2 ?? b.h ?? 6.5) + up) }
    }
    return out
  }

  /** where one thing comes down: on whatever is seen under the mouse. only a shape can hang on a wall */
  private rest(v: Seen, b: Block, px: number, py: number, step = 0.5): Pick<Block, 'at' | 'z' | 'parts'> {
    if (isHole(b)) { const on = slid(v, b, px, py); if (on) return on }
    // or on a rope that goes over it
    const { blocks } = this.plan, tall = roomOf(b, 0).z1
    if (tall < 6 && blocks.some((q) => q !== b && strung(q))) { const on = hung(blocks.filter((q) => q !== b), this.drawing.floor, px, py, tall); if (on) return on }
    if (b.kind === 'model' || !surfaceAt(v, px, py).wall) return restAt(v, px, py, sizeOf(b), step)
    const s = this.under(px, py)
    return { at: [half(s.x), half(s.y)], z: undefined }
  }
  /** a group, or a thing with others on it, that moves as one: the middle of its foot, how low it stands and how high every piece of it does */
  private wholeOf(d: Extract<Drag, { way: 'move' }>): { mid: Pt; low: number; zs: Map<number, number> } | null {
    if (d.whole !== undefined) return d.whole
    const { blocks } = this.plan, all = [...d.moving], floors = all.filter((i) => blocks[i].z === undefined && !blocks[i].on).map((i) => this.heightOf(i))
    if (all.length < 2 || !(this.group || this.chosen.length === 1) || !all.every((i) => blocks[i].at && isThing(blocks[i]) && !blocks[i].locked) || (floors.length && Math.max(...floors) - Math.min(...floors) > 0.3)) return (d.whole = null)
    const zs = new Map(all.map((i) => [i, this.heightOf(i)])), low = Math.min(...zs.values()), r = roomsOf(all.filter((i) => zs.get(i)! < low + 0.6).map((i) => roomOf(blocks[i], 0))), whos = new Set(all.map((i) => this.drawing.blocks[i]?.who))
    d.seen ??= seenOf(this.drawing, (w) => whos.has(w), blocks[d.grabbed])
    return (d.whole = { mid: [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2], low, zs })
  }

  /** the lines that show what it's in a row with, while somebody moves something */
  guides: { way: 'x' | 'y'; at: number; from: number; to: number; h: number }[] = []
  /** a bit over, so an edge or the middle fits to the edge or the middle of something close by */
  private snapped(d: Extract<Drag, { way: 'move' }>, plan: Plan, by: Pt): Pt {
    const mine = this.chosen.map((i) => plan.blocks[i]), me = roomsOf(mine.map((b) => roomOf(b, 0))), out: Pt = [...by], near = 0.32
    d.around ??= plan.blocks.flatMap((b, i) => (d.moving.has(i) || b.hidden || isLink(b) || (isLaid(b) && !!b.along) || b.kind === 'beach' ? [] : [{ i, r: roomOf(b, 0) }]))
    for (const [k, lo, hi, olo, ohi, way] of [[0, 'x0', 'x1', 'y0', 'y1', 'x'], [1, 'y0', 'y1', 'x0', 'x1', 'y']] as const) {
      let best = near, hit: { at: number; r: Room3 } | null = null
      const spots = [me[lo] + by[k], (me[lo] + me[hi]) / 2 + by[k], me[hi] + by[k]], o = 1 - k
      for (const { r } of d.around) {
        // only what's close by, so a tree on the other side doesn't pull on it
        if (r[olo] - 9 > me[ohi] + by[o] || r[ohi] + 9 < me[olo] + by[o]) continue
        const all = [r[lo], (r[lo] + r[hi]) / 2, r[hi]]
        for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) {
          if ((a === 1) !== (c === 1)) continue
          const far = Math.abs(all[c] - spots[a])
          if (far < best - 0.001) best = far, hit = { at: all[c], r }, out[k] = round(by[k] + all[c] - spots[a])
        }
      }
      if (hit) this.guides.push({ way, at: hit.at, from: Math.min(me[olo] + by[o], hit.r[olo]), to: Math.max(me[ohi] + by[o], hit.r[ohi]), h: d.z })
    }
    return out
  }

  /** while something in front hides the foot of a thing it slides along on its own floor, so it doesn't jump onto that */
  private slid(d: Extract<Drag, { way: 'move' }>, v: Seen, at: Pt, by: Pt): Pt | null {
    const to: Pt = [round(at[0] + by[0]), round(at[1] + by[1])], low = this.drawing.floor(...to), was = this.drawing.floor(...at)
    d.hid = (d.hid ?? hides(v, at, d.z)) && low !== null && was !== null && Math.abs(low - was) < 0.3 && hides(v, to, d.z)
    return d.hid ? to : null
  }
  /** how high a thing out of shapes stands at a spot. nothing when that's the floor */
  private standsAt(v: Seen, at: Pt, z: number) {
    const h = below(v, ...at, z)
    return h - (this.drawing.floor(...at) ?? 0) < 0.05 ? undefined : h
  }

  up(px?: number, py?: number) {
    const d = this.drag
    if (d?.way === 'tweak') return
    this.drag = null
    if (!d) return
    if (d.way === 'move' && d.click && px !== undefined) {
      // a second click on the same spot takes what is behind it
      const all = this.near(px, py!), k = all.indexOf(d.grabbed)
      if (all.length > 1) this.chosen = this.unit(all[(k + 1) % all.length])
      return this.changed()
    }
    this.guides = []
    if (this.plan === d.was.plan) return this.changed()
    if (d.way === 'move' && d.base === this.plan) {
      // nobody pulled the second one away
      this.chosen = d.old!
      this.show(d.was.plan)
      return this.changed()
    }
    this.keep(d.was)
  }

  /** back to how it was before the drag */
  cancel() {
    const d = this.drag
    this.drag = null
    if (!d) return
    this.chosen = []
    this.show(d.was.plan)
  }

  /** the block at a pixel, by itself. the beach becomes a block when somebody wants something from it */
  pickAt(px: number, py: number) {
    const [top] = this.near(px, py), p = Math.floor(py) * PAPER.w + Math.floor(px), beach: Block = { kind: 'beach' }, wild = this.wildAt(px, py)
    if (wild) return this.adopt(wild)
    if (top !== undefined || this.drawing.sheet.who[p] !== BEACH) {
      if (top === undefined || (this.inside && !pathOf(this.plan, top).includes(this.inside))) this.inside = null
      return this.choose(top === undefined ? [] : this.unit(top))
    }
    this.make({ blocks: [...this.plan.blocks, beach], made: [beach] })
  }

  // things that hang on the mouse

  /** a new block or a group of them, with 0,0 at a pixel of the paper. it gets chosen */
  put(blocks: Block[], px: number, py: number) {
    this.carry(blocks)
    this.move(px, py)
    this.up()
  }

  /** the same, but it hangs on the mouse until up() is called */
  carry(blocks: Block[], name = '') {
    this.lying = null
    // more than one block with a name of its own is a group from the start
    const id = blocks.length > 1 && name ? freshId(this.plan) : null
    this.drag = { way: 'carry', was: this.was(), blocks: id ? blocks.map((b) => ({ ...b, group: id })) : blocks, ...(id ? { groups: { ...this.plan.groups, [id]: { name: freshName(this.plan, name) } } } : {}) }
  }

  /** a brush full of one thing, until up() is called. with `away` it takes them off again */
  brush(of: Block[], name: string, look: Brush, away = false) {
    const was = this.was(), { drawing, plan } = this, stroke = new Stroke(drawing, plan, of, name, look)
    this.chosen = []
    this.drag = { way: 'brush', lies: true, was, go: away ? (x, y) => this.cleared(swept(drawing, this.plan, of, x, y, look.wide), x, y, Math.max(1, look.wide / 2)) : (x, y) => stroke.to(x, y)?.plan ?? null }
  }

  /** the plan without what grows by itself round a pixel */
  private cleared(now: Plan | null, px: number, py: number, r: number): Plan | null {
    const s = this.drawing.spotAt(px, py), plan = now ?? this.plan, free = ((plan.free as [number, number, number][] | undefined) ?? [])
    if (!s || !this.drawing.extra.some((b) => Math.hypot(b.at![0] - s.x, b.at![1] - s.y) < r && !free.some(([x, y, q]) => Math.hypot(b.at![0] - x, b.at![1] - y) < q))) return now
    return { ...plan, free: [...free, [round(s.x), round(s.y), r]] }
  }

  /** a new shape that gets as big as the mouse goes, until up() is called */
  grow(shape: (px: number, py: number, fine: boolean) => Block) { this.drag = { way: 'grow', was: this.was(), shape } }

  /** puts a spot of the game somewhere, like the place where the host stands */
  spot(name: string, px: number, py: number) {
    this.grabSpot(name)
    this.move(px, py)
    this.up()
  }

  grabSpot(name: string) { this.drag = { way: 'spot', was: this.was(), name } }

  private lay(blocks: Block[], px: number, py: number, was: Was) {
    const s = this.under(px, py), things = blocks.every((b) => b.at && isThing(b)), one = blocks.length === 1 && things ? blocks[0] : null
    if (things) this.lying ??= seenOf(this.drawing, undefined, blocks[0])
    let now: Block[]
    if (one) { const at = this.rest(this.lying!, one, px, py); now = [tidied({ ...one, ...at, on: at.z === undefined ? one.on : undefined })] }
    else {
      const t = things ? surfaceAt(this.lying!, px, py) : null, up = t && t.what === 'thing' && t.flat && !t.wall ? round(t.h - (this.drawing.floor(t.x, t.y) ?? 0)) : 0
      now = up > 0.1 ? placed(blocks, half(t!.x), half(t!.y), t!.h).map((b) => (b.z === undefined ? { ...b, on: round((b.on ?? 0) + up) } : b)) : placed(blocks, half(s.x), half(s.y), s.h)
    }
    if (now.length === 1 && isLink(now[0])) {
      const { drawing } = this, g = groundWithout(drawing, drawing.plan.blocks.flatMap((b, i) => (was.plan.blocks.includes(b) ? [] : [i])))
      // nobody gets to a dock in a lake, but a pier can stand there
      const lake = now[0].kind === 'dock' && drawing.floor(s.x, s.y) !== null && !drawing.dry(s.x, s.y)
      if (lake) now = [{ kind: 'pier', along: [[half(s.x - 3.5), half(s.y)], [half(s.x + 3.5), half(s.y)]], wide: 2.5, ...(now[0].name ? { name: now[0].name } : {}) }]
      else now = now[0].kind === 'dock' ? docked(now[0], [s.x, s.y], g) ?? now : [connect(now[0], [s.x, s.y], g, 9) ?? now[0]]
    }
    const all = inserted(was.plan.blocks, now)
    this.chosen = now.map((b) => all.indexOf(b))
    this.show({ ...was.plan, blocks: all }, undefined, true)
  }
}

/** how wide and how tall a thing out of shapes is */
function sizeOf(b: Block): [number, number] {
  const s = (b.parts ?? []).filter((p) => p.size).map((p) => ({ w: Math.min(p.size![0], p.size![1]), h: (p.at?.[2] ?? 0) + p.size![2] }))
  return s.length ? [Math.min(...s.map((q) => q.w)), Math.max(...s.map((q) => q.h))] : [1, 1]
}
