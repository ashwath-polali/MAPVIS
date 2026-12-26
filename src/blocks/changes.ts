import { PAPER, STEP } from './draw/space.ts'
import { rich } from '../paint/rich.ts'
import type { Room3 } from './exact.ts'
import { onTop } from './draw/ground.ts'
import { backOf } from './landform.ts'
import { inNature } from './nature.ts'
import type { Rect } from './draw/space.ts'
import { goesAlong } from './along.ts'
import type { Pt } from './draw/lines.ts'
import { under } from './draw/space.ts'
import { Copies } from './copies.ts'
import { Drawing } from './drawing.ts'
import { dyed } from './dyes.ts'
import { without } from './handles.ts'
import { Island, type Pull, type Was } from './island.ts'
import { round, shifted } from './moved.ts'
import { inserted } from './order.ts'
import { cardOf, dyedCard } from './painted.ts'
import type { Made } from './pencil/land.ts'
import { seenOf, surfaceAt } from './pencil/rest.ts'
import { apart, together } from './pencil/shapes.ts'
import { inked, tooBig } from './picture.ts'
import { copiedGroups, freshName, grouped, membersOf, moved, pathOf, tidyGroups, ungrouped } from './groups.ts'
import { GROWN, type Grown } from './plan.ts'
import type { Block, Color, Plan } from './plan.ts'
import { isFloor, isThing, spotAt } from './plan.ts'
import { repeated, startOf, type Repeating } from './repeat.ts'
import { flipped, flippedAlong, mirroredPart, numbersOf, roomOf, roomsOf, withNumber, type Numbers, type Spun, type Which } from './exact.ts'
import { named } from './names.ts'
import { resizedAll } from './resized.ts'
import { usedOf } from './room.ts'
import { moveSpot, spotsOn, withSpots } from './spots.ts'
import { tidied } from './tidied.ts'
import { middleOf, turned } from './turn.ts'

export interface Keys { shift?: boolean; ctrl?: boolean; alt?: boolean }

export const half = (v: number) => Math.round(v * 2) / 2

/** everything that happens to the chosen blocks with one press of a key or a button */
export class Changes extends Island {
  private copies = new Copies()

  /** what a pencil made becomes part of the island */
  make({ blocks, made }: Made) {
    const was = this.was()
    this.chosen = made.map((b) => blocks.indexOf(b)).filter((i) => i >= 0)
    this.show({ ...this.plan, blocks }, undefined, this.pencil)
    this.keep(was)
  }

  /** changes settings of the chosen blocks, like their color */
  set(more: Partial<Block>) { this.change(this.plan.blocks.map((b, i) => (this.chosen.includes(i) ? tidied({ ...b, ...more }) : b))) }

  /** one color of everything that is chosen becomes another one, also when only the island says that it has it */
  dye(from: Color, to: Color) {
    this.change(this.plan.blocks.map((b, i) => {
      if (!this.chosen.includes(i)) return b
      const seen = inNature(b, this.plan), now = dyed(seen, from, to)
      return { ...b, ...Object.fromEntries(Object.entries(now).filter(([k, v]) => v !== seen[k as keyof Block])) }
    }))
  }
  /** every painted picture that is chosen in shades of one color, or in its own ones again */
  dyeCards(to: Color | null) {
    this.change(this.plan.blocks.map((b, i) => { const p = this.chosen.includes(i) ? cardOf(b) : null; return p ? { ...b, parts: [dyedCard(p, to)] } : b }))
  }
  /** what the island is made of. every color somebody picked himself stays */
  nature(nature: string) { this.replan({ ...this.plan, nature }) }
  /** what lies round its foot */
  shore(more: Partial<Block>) {
    const { blocks } = this.plan
    this.replan({ ...this.plan, blocks: blocks.some((b) => b.kind === 'beach') ? blocks.map((b) => (b.kind === 'beach' ? tidied({ ...b, ...more }) : b)) : [...blocks, { kind: 'beach', ...more }] })
  }
  /** the paper ends somewhere. an island that comes close to its edge goes back into the middle with everything on it, as part of the last step. says how many pixels it went */
  backToMiddle(): Pt | null {
    const { x0, y0, x1, y1 } = this.drawing.bounds, { w, h } = PAPER, near = 20
    if (!this.plan.blocks.length || (x0 > near && y0 > near && x1 < w - near && y1 < h - near)) return null
    const a = x1 - x0 > w - 2 * near ? 0 : (w / 2 - (x0 + x1) / 2) / STEP, b = y1 - y0 > h - 2 * near ? 0 : (h / 2 - (y0 + y1) / 2) / (STEP / 2), dx = Math.round((a + b) / 2), dy = Math.round((b - a) / 2)
    if (Math.abs(dx) + Math.abs(dy) < 2) return null
    const spots = this.plan.spots && Object.fromEntries(Object.entries(this.plan.spots).map(([k, s]) => [k, Array.isArray(s) ? [s[0] + dx, s[1] + dy] : s && { ...s, at: [s.at[0] + dx, s.at[1] + dy] }])) as Plan['spots'], free = (this.plan.free as [number, number, number][] | undefined)?.map(([x, y, r]) => [x + dx, y + dy, r])
    this.replan({ ...this.plan, blocks: this.plan.blocks.map((q) => shifted(q, dx, dy)), ...(spots && { spots }), ...(free && { free: free as Plan['free'] }) })
    this.asOne(2)
    return [(dx - dy) * STEP, ((dx + dy) * STEP) / 2]
  }
  /** what grows by itself. somebody who turns on one thing on a bare island only gets that */
  comesUp(what: Grown, on: boolean) {
    const bare = this.plan.edges === 'bare', now = Object.fromEntries(GROWN.map((k) => [k, k === what ? on : !bare && this.plan.grows?.[k] !== false])), off = GROWN.filter((k) => !now[k])
    this.replan({ ...this.plan, edges: undefined, grows: off.length ? Object.fromEntries(off.map((k) => [k, false as const])) : undefined })
  }
  /** when it's played on this island */
  light(time: Plan['time']) { this.replan({ ...this.plan, time }) }
  /** nothing grows by itself, or everything that belongs on this island */
  grown(on: boolean) { const { edges: _e, ...rest } = this.plan; this.replan(on ? { ...rest, free: undefined } as Plan : { ...rest, edges: 'bare' } as Plan) }
  /** rock along the back of the chosen land */
  raise() {
    const [i] = this.chosen, b = this.plan.blocks[i], made = b ? backOf(b, this.plan) : []
    if (made.length) this.make({ blocks: inserted(this.plan.blocks, made), made: made.slice(-1) })
  }

  /** another list of blocks, for example an empty one */
  all(blocks: Block[]) {
    this.chosen = []
    this.change(blocks)
  }

  /** another plan, one step for undo. whatever stays chosen is up to who calls it */
  replan(plan: Plan) {
    const was = this.was()
    this.show(plan, undefined, this.pencil)
    this.keep(was)
  }

  /** what's chosen becomes a group, and it can be one of the answers of the idea */
  toGroup(name = freshName(this.plan, 'Group'), answers?: string) {
    const all = this.units(this.chosen)
    if (all.length < 2 || this.group) return
    const now = grouped(this.plan, all, name, this.inside, answers)
    this.chosen = all
    this.replan(now.plan)
  }
  /** the group is gone and its pieces stay */
  ungroup() {
    const { group } = this
    if (group) this.replan(ungrouped(this.plan, group))
  }
  /** what somebody dragged onto a line of the list */
  putInto(blocks: number[], ids: string[], to: string | null) { this.replan(moved(this.plan, blocks, ids, to)) }
  /** the name of a group or of a block */
  call(what: string | number, name: string, answers?: string) {
    if (typeof what === 'number') return this.change(this.plan.blocks.map((b, i) => (i === what ? { ...b, name: name.trim() || undefined, ...(answers ? { answers } : {}) } : b)))
    const g = this.plan.groups?.[what]
    if (g && name.trim()) this.replan({ ...this.plan, groups: { ...this.plan.groups, [what]: { ...g, name: name.trim(), ...(answers ? { answers } : {}) } } })
  }
  /** what's chosen is this answer of the idea. it keeps the name somebody gave it */
  answers(says: string) {
    const { group, chosen, plan } = this
    if (group) return this.replan({ ...plan, groups: { ...plan.groups, [group]: { ...plan.groups![group], answers: says } } })
    if (chosen.length > 1) return this.toGroup(says, says)
    if (chosen.length) this.change(plan.blocks.map((b, i) => (i === chosen[0] ? { ...b, name: b.name ?? says, answers: says } : b)))
  }
  /** hides blocks or holds them where they are */
  flag(which: number[], key: 'hidden' | 'locked', on: boolean) {
    this.change(this.plan.blocks.map((b, i) => {
      if (!which.includes(i)) return b
      const { [key]: _was, ...rest } = b
      return on ? { ...rest, [key]: true } : rest
    }))
  }

  /** the chosen shapes become one thing with a name, and maybe it's an answer of the idea. gives everything that was chosen, to use it again */
  join(name: string, answers?: string): Block[] {
    const all = this.chosen.map((i) => this.plan.blocks[i]), highs = this.chosen.map((i) => this.heightOf(i)), made = all.some((b) => b.parts) ? together(all, highs, name) : null, one = made && answers ? { ...made, answers } : made
    const rest = all.filter((b) => !b.parts), gone = new Set(this.chosen.filter((i) => this.plan.blocks[i].parts))
    if (one) this.make({ blocks: inserted(this.plan.blocks.filter((_, i) => !gone.has(i)), [one]), made: [one, ...rest] })
    return [...(one ? [one] : []), ...rest]
  }

  /** a thing becomes its shapes again */
  split() {
    const [i] = this.chosen, b = this.plan.blocks[i]
    if (!b?.parts || b.parts.length < 2) return
    const made = apart(b, this.heightOf(i))
    this.make({ blocks: this.plan.blocks.flatMap((q, k) => (k === i ? made : [q])), made })
  }

  remove() {
    const [i] = this.chosen, b = this.plan.blocks[i], less = this.corner && b ? without(b, this.corner) : null
    this.corner = null
    if (less) return this.change(this.plan.blocks.map((q, k) => (k === i ? less : q)))
    if (!this.chosen.length) return
    const gone = new Set(this.chosen.filter((k) => !this.plan.blocks[k].locked))
    if (!gone.size) return
    this.chosen = []
    this.replan(tidyGroups({ ...this.plan, blocks: this.plan.blocks.filter((_, k) => !gone.has(k)) }))
  }

  turn() {
    const all = this.chosen.map((i) => this.plan.blocks[i]), now = this.numbers()?.turn
    if (!all.length) return
    if (now !== null && now !== undefined && all.every((b) => b.parts?.every((p) => p.shape))) return this.setNumber('turn', (((now + 90) % 360) + 360) % 360)
    const ms = all.map(middleOf), about: Pt | undefined = all.length > 1 ? [half(ms.reduce((s, m) => s + m[0], 0) / ms.length), half(ms.reduce((s, m) => s + m[1], 0) / ms.length)] : undefined
    // a painted picture always looks at us, so it only looks the other way
    const around = (b: Block) => (b.parts?.some((p) => p.painted) ? { ...b, parts: b.parts.map((p) => (p.painted ? mirroredPart(p) : p)) } : b)
    this.change(this.plan.blocks.map((b, i) => (this.chosen.includes(i) ? around(turned(b, about)) : b)))
  }

  /** the whole island a quarter further, to look at it from another side */
  turnAll() {
    const was = this.was(), spots = this.plan.spots && Object.fromEntries(Object.entries(this.plan.spots).map(([name, s]) => [name, moveSpot(s, [round(-spotAt(s)[1]), round(spotAt(s)[0])])]))
    this.chosen = []
    this.show({ ...this.plan, blocks: this.plan.blocks.map((b) => turned(b, [0, 0])), ...(spots ? { spots } : {}) }, undefined, this.pencil)
    this.keep(was)
  }

  /** brings everything that stands in the water to the closest land. gives how many that were */
  ashore(): number {
    const { plan, drawing } = this, r = inked(drawing), mid = under((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0)
    let n = 0
    const nearer = (at: Pt): Pt => [round(at[0] + (mid[0] - at[0]) * 0.04), round(at[1] + (mid[1] - at[1]) * 0.04)]
    const blocks = plan.blocks.map((b) => {
      if (!b.at || !isThing(b) || b.locked || b.hidden || b.on !== undefined || b.z !== undefined || drawing.floor(...b.at) !== null) return b
      let at = b.at
      for (let k = 0; k < 50 && drawing.floor(...at) === null; k++) at = nearer(at)
      if (drawing.floor(...at) === null) return b
      // a bit further in than the edge
      if (drawing.floor(...nearer(at)) !== null) at = nearer(at)
      n++
      return { ...b, at }
    })
    if (n) this.replan({ ...plan, blocks })
    return n
  }

  /** how many times too big it is for one painting. 1 when it fits */
  get tooMuch() { return tooBig(this.drawing)?.times ?? 1 }
  /** until one painting can hold it: only less land, so everything on it stays as big as it is, or all of it smaller. gives how big it is now, next to how it was */
  fit(way: 'all' | 'land' = 'all'): number {
    const { plan, drawing } = this, was = { ...this.was(), floors: new Map() }, r = inked(drawing), about = under((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0), floors = plan.blocks.map((b) => (b.at && drawing.floor(...b.at)) || 0)
    let k = 1
    this.chosen = []
    const neat = (v: number | undefined) => (v === undefined || v < 1 ? v : Math.round(v * 4) / 4)
    const smaller = (by: number): Plan => {
      const p = resizedAll(plan, by, about, floors), blocks = p.blocks.map((b, i): Block => {
        const old = plan.blocks[i]
        if (!b.at || isFloor(b)) return b
        return way === 'land' ? { ...old, at: b.at } : tidied({ ...b, h: neat(b.h), wide: neat(b.wide) })
      })
      // nothing that stood on land ends up in the water
      const d = new Drawing().draw({ ...p, blocks })
      return { ...p, blocks: blocks.map((b, i) => {
        if (!b.at || !isThing(b) || drawing.floor(...plan.blocks[i].at!) === null) return b
        let at = b.at
        for (let n = 0; n < 24 && d.floor(...at) === null; n++) at = [round(at[0] + (about[0] - at[0]) * 0.05), round(at[1] + (about[1] - at[1]) * 0.05)]
        return at === b.at ? b : { ...b, at }
      }) }
    }
    // heights and rocks don't get smaller with it, so it can take another try. what grows by itself counts too, because the painter gets it
    let small = plan
    for (let i = 0, big = tooBig(drawing) ?? tooBig(new Drawing().draw(plan)); i < 8 && big; i++, big = tooBig(new Drawing().draw(small))) small = smaller((k *= 0.99 / big.times))
    for (let i = 0; k < 1 && i < 4 && tooBig(new Drawing().draw(rich(small))); i++) small = smaller((k *= 0.975))
    if (k < 1) { this.forget(); this.show(small); this.keep(was) }
    return k
  }

  /** how much of one painting this island takes */
  used() { return usedOf(this.ink(), this.plan.size === 'small') }
  /** the box round everything that's drawn. it takes a moment, so it's only looked for once in every picture */
  ink() {
    const { drawing } = this
    if (this.inks?.of !== drawing.plan || this.inks.many !== drawing.many) this.inks = { of: drawing.plan, many: drawing.many, r: inked(drawing) }
    return this.inks.r
  }
  private inks: { of: Plan; many: number; r: Rect } | null = null

  /** a bit over, on the screen: right, down and up from the floor */
  nudge(right: number, down: number, up = 0) {
    if (this.chosen.some((k) => this.plan.blocks[k].locked)) return
    const moving = new Set(this.chosen.flatMap((i) => [i, ...this.standingOn(i)])), by: Pt = [(right + down) / 2, (down - right) / 2]
    if (!this.chosen.length) return
    if (!up) return this.change(this.plan.blocks.map((b, i) => (moving.has(i) ? shifted(b, ...by) : b)), withSpots(this.plan, spotsOn(this.drawing, moving), ([x, y]) => [round(x + by[0]), round(y + by[1])]).spots)
    this.change(this.plan.blocks.map((b, i) => (!this.chosen.includes(i) ? b : isFloor(b) ? { ...b, h: Math.max(0.5, round((b.h ?? 0) + up)) } : isThing(b) ? tidied({ ...b, on: round((b.on ?? 0) + up) }) : b)))
  }

  // exact numbers

  /** where the chosen things are and how big, in Thors */
  numbers(each = false): Numbers | null {
    const { chosen, plan } = this, of = (which: number[], group: string | null) => numbersOf(plan, which, which.map((i) => this.heightOf(i)), which.map((i) => this.lowest(i)), group, this.spun)
    if (!chosen.length) return null
    const things = each ? this.things() : []
    if (things.length < 2) return of(chosen, this.group)
    // one number for all of them where they have the same one
    const all = things.map((w) => of(w, this.groupOf(w))), together = of(chosen, null)
    return Object.fromEntries(Object.keys(together).map((k) => { const key = k as Which, [v] = all.map((n) => n[key]); return [k, key === 'x' || key === 'y' || key === 'up' ? together[key] : all.every((n) => n[key] === v) ? v : all.some((n) => n[key] !== null) ? NaN : null] })) as unknown as Numbers
  }
  /** the group that these blocks are, when they are exactly one */
  private groupOf(which: number[]): string | null { return pathOf(this.plan, which[0]).find((g) => membersOf(this.plan, g).length === which.length) ?? null }
  /** how far loose things were turned together. it counts for as long as the same ones are chosen */
  private spins: { of: string; by: Spun } = { of: '', by: {} }
  private get spun(): Spun { return !this.group && this.chosen.length > 1 && this.spins.of === this.chosen.join() ? this.spins.by : {} }
  /** how high the ground under a block is, without what it stands on */
  private lowest(i: number) {
    const b = this.plan.blocks[i], { drawing } = this
    if (!isFloor(b)) return b.at ? drawing.floor(...b.at) ?? 0 : 0
    // a hill is as high as it sticks out of whatever it stands on
    const m = middleOf(b), mine = drawing.blocks[i]?.who
    return Math.max(0, ...drawing.plates.filter((q) => q.b.who !== mine && q.b.kind !== 'beach' && q.h < (b.h ?? 0) && onTop(q, ...m)).map((q) => q.h))
  }
  private pulling: { was: Was; base: Plan; which: number[]; along: Set<number>; zs: number[]; floors: number[]; group: string | null; spun: Spun; each: { which: number[]; group: string | null }[] | null } | null = null
  /** another number for what's chosen. a whole pull is one step for undo, and `live` says that it isn't over yet */
  setNumber(key: Which, v: number, live = false, each = false) {
    if (this.chosen.some((i) => this.plan.blocks[i].locked)) return
    const p = (this.pulling ??= { was: this.was(), base: this.plan, which: this.chosen, along: new Set(this.chosen.flatMap((i) => this.standingOn(i)).filter((i) => !this.chosen.includes(i))), zs: this.chosen.map((i) => this.heightOf(i)), floors: this.chosen.map((i) => this.lowest(i)), group: this.group, spun: this.spun, each: null })
    p.each ??= each && !['x', 'y', 'up'].includes(key) && this.things().length > 1 ? this.things().map((which) => ({ which, group: this.groupOf(which) })) : null
    this.drag ??= { way: 'tweak', was: p.was } as Pull
    const of = (which: number[], from: number[]) => which.map((i) => from[p.which.indexOf(i)])
    this.show(p.each ? p.each.reduce((q, t) => withNumber(q, t.which, new Set(), of(t.which, p.zs), of(t.which, p.floors), t.group, key, v), p.base) : withNumber(p.base, p.which, p.along, p.zs, p.floors, p.group, key, v, false, p.spun), p.was, true)
    if (!p.each && !p.group && p.which.length > 1 && ['turn', 'tilt', 'roll'].includes(key)) this.spins = { of: p.which.join(), by: { ...p.spun, [key]: v || undefined } }
    if (live) return
    this.pulling = this.drag = null
    this.keep(p.was)
  }

  /** each thing that is chosen, a group as one, with its blocks */
  things(): number[][] {
    const left = new Set(this.chosen), out: number[][] = []
    for (const i of this.chosen) if (left.has(i)) { const u = this.unit(i).filter((k) => left.has(k)); u.forEach((k) => left.delete(k)); out.push(u) }
    return out
  }
  private middles() { return this.things().map((all) => { const r = roomsOf(all.map((i) => roomOf(this.plan.blocks[i], this.heightOf(i)))); return { all, m: [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2] as Pt } }) }
  private shiftEach(all: { all: number[]; by: Pt }[]) {
    const by = new Map<number, Pt>()
    for (const q of all) for (const i of q.all) for (const k of [i, ...this.standingOn(i)]) if (!by.has(k)) by.set(k, q.by)
    this.change(this.plan.blocks.map((b, i) => (by.has(i) && !b.locked ? shifted(b, ...by.get(i)!) : b)))
  }
  /** all of them in one row, down to the right or down to the left */
  lineUp(way: 'x' | 'y') {
    const all = this.middles(), k = way === 'x' ? 1 : 0, mid = half(all.reduce((s, q) => s + q.m[k], 0) / Math.max(1, all.length))
    if (all.length > 1) this.shiftEach(all.map((q) => ({ all: q.all, by: (k ? [0, mid - q.m[1]] : [mid - q.m[0], 0]) as Pt })))
  }
  /** the edges or the middles of all of them right over each other on the screen, or their feet or tops as high */
  lineUpTo(way: 'left' | 'middle' | 'right' | 'feet' | 'tops' | 'hearts') {
    const all = this.things().map((which) => ({ all: which, r: roomsOf(which.map((i) => roomOf(this.plan.blocks[i], this.heightOf(i)))) }))
    if (all.length < 2) return
    if (way === 'hearts') {
      const mids = all.map((q) => (q.r.z0 + q.r.z1) / 2), to = mids.reduce((s, v) => s + v, 0) / mids.length, up = new Map(all.flatMap((q, n) => q.all.map((i) => [i, to - mids[n]] as const)))
      return this.change(this.plan.blocks.map((b, i) => { const by = up.get(i); return !by || !b.at || !isThing(b) ? b : tidied({ ...b, z: undefined, on: round(this.heightOf(i) + by - this.lowest(i)) || undefined }) }))
    }
    if (way === 'feet' || way === 'tops') {
      const k = way === 'feet' ? 'z0' : 'z1', to = way === 'feet' ? Math.min(...all.map((q) => q.r[k])) : Math.max(...all.map((q) => q.r[k])), up = new Map(all.flatMap((q) => q.all.map((i) => [i, to - q.r[k]] as const)))
      return this.change(this.plan.blocks.map((b, i) => { const by = up.get(i); return !by || !b.at || !isThing(b) ? b : tidied({ ...b, z: undefined, on: round(this.heightOf(i) + by - this.lowest(i)) || undefined }) }))
    }
    const at = (r: Room3) => (way === 'left' ? r.x0 - r.y1 : way === 'right' ? r.x1 - r.y0 : (r.x0 + r.x1 - r.y0 - r.y1) / 2), each = all.map((q) => at(q.r)), to = way === 'left' ? Math.min(...each) : way === 'right' ? Math.max(...each) : each.reduce((s, v) => s + v, 0) / each.length
    this.shiftEach(all.map((q, i) => ({ all: q.all, by: [(to - each[i]) / 2, (each[i] - to) / 2] as Pt })))
  }
  /** what repeating the chosen ones starts with */
  repeating() { return startOf(this.plan, this.chosen, this.chosen.map((i) => this.heightOf(i)), (i) => this.heightOf(i)) }
  private repeats: { was: Was; which: number[]; zs: number[]; o: Repeating } | null = null
  /** the circle somebody makes right now, so the page can show its middle */
  get circle() { return this.repeats && this.repeats.o.way !== 'row' ? this.repeats.o : null }
  /** more of what is chosen, shown on the island while somebody still changes the numbers. nothing puts it back the way it was */
  tries(o: Repeating | null) {
    if (!o) {
      const r = this.repeats
      if (!r) return
      this.repeats = this.drag = null
      this.chosen = r.which
      return this.show(r.was.plan)
    }
    const r = (this.repeats ??= { was: this.was(), which: this.chosen, zs: this.chosen.map((i) => this.heightOf(i)), o })
    r.o = o
    this.drag ??= { way: 'tweak', was: r.was, lies: true } as Pull
    const { plan, first } = repeated(r.was.plan, r.which, r.zs, this.drawing.floor, o)
    this.chosen = first
    this.show(plan, undefined, true)
  }
  /** and all of them stay */
  repeat(o: Repeating) {
    const r = this.repeats, was = r?.was ?? this.was(), which = r?.which ?? this.chosen, zs = r?.zs ?? which.map((i) => this.heightOf(i))
    this.repeats = this.drag = null
    const { plan, all } = repeated(was.plan, which, zs, this.drawing.floor, o)
    this.chosen = all
    this.show(plan)
    this.keep(was)
  }
  /** the same way from each one to the next. the first and the last stay */
  spaceOut() {
    const all = this.middles(), far = (k: 0 | 1) => Math.max(...all.map((q) => q.m[k])) - Math.min(...all.map((q) => q.m[k])), k = far(0) >= far(1) ? 0 : 1, row = [...all].sort((a, b) => a.m[k] - b.m[k]), [a] = row, z = row[row.length - 1]
    if (all.length > 2) this.shiftEach(row.map((q, i) => { const to = a.m[k] + ((z.m[k] - a.m[k]) * i) / (row.length - 1) - q.m[k]; return { all: q.all, by: (k ? [0, to] : [to, 0]) as Pt } }))
  }
  /** left and right change places. with `copy` the chosen ones stay and a second one comes on the other side of the thing they're part of */
  flip(copy = false, along: 'x' | 'y' | null = null) {
    const flip_ = (b: Block, c: Pt) => (along ? flippedAlong(b, along, c) : flipped(b, c))
    const all = this.chosen, { plan } = this, rooms = (which: number[]) => roomsOf(which.map((i) => roomOf(plan.blocks[i], this.heightOf(i))))
    if (!all.length || all.some((i) => plan.blocks[i].locked)) return
    const rest = (this.inside ? membersOf(plan, this.inside) : []).filter((i) => !all.includes(i)), r = rooms(copy && rest.length ? rest : all), about: Pt = [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2]
    if (!copy) return this.change(plan.blocks.map((b, i) => (all.includes(i) ? flip_(b, about) : b)))
    if (!rest.length && along) about[along === 'x' ? 0 : 1] += (along === 'x' ? r.x1 - r.x0 : r.y1 - r.y0) / 2 + 0.5
    else if (!rest.length) about[0] += (r.x1 - r.x0 + r.y1 - r.y0) / 4 + 0.5, about[1] -= (r.x1 - r.x0 + r.y1 - r.y0) / 4 + 0.5
    const made = copiedGroups(plan, all, named(all.map((i) => flip_(plan.blocks[i], about)), plan.blocks), plan), blocks = inserted(plan.blocks, made.now)
    this.chosen = made.now.map((b) => blocks.indexOf(b))
    this.replan({ ...made.plan, blocks })
  }

  protected standingOn(i: number) { return goesAlong(this.drawing, this.plan.blocks, i) }

  /** how far a second one goes: right beside the first, as far as that is wide. to the side where it stands on the same ground and in nothing else */
  private beside(): [number, number, number] {
    const { plan, chosen, drawing } = this, rooms = chosen.map((i) => roomOf(plan.blocks[i], 0)).filter((r) => r.x1 > r.x0)
    if (!rooms.length) return [2, 0, 0]
    const [x0, y0] = [Math.min(...rooms.map((r) => r.x0)), Math.min(...rooms.map((r) => r.y0))], [x1, y1] = [Math.max(...rooms.map((r) => r.x1)), Math.max(...rooms.map((r) => r.y1))], w = Math.max(1, round(x1 - x0)), d = Math.max(1, round(y1 - y0)), x = (x0 + x1) / 2, y = (y0 + y1) / 2, h = drawing.floor(x, y)
    const others = plan.blocks.flatMap((b, i) => (b.at && isThing(b) && !chosen.includes(i) ? [roomOf(b, 0)] : [])), ways: Pt[] = [[w, 0], [0, -d], [0, d], [-w, 0]]
    const free = ways.find(([a, b]) => { const q = drawing.floor(x + a, y + b); return (h === null ? q === null : q !== null && Math.abs(q - h) < 0.6) && !others.some((o) => o.x0 < x1 + a - 0.1 && o.x1 > x0 + a + 0.1 && o.y0 < y1 + b - 0.1 && o.y1 > y0 + b + 0.1) })
    return [...(free ?? ways[0]), 0]
  }

  copy() { this.copies.take(this.plan.blocks, this.chosen, this.beside()); this.pasted = null; this.from = { plan: this.plan, which: this.chosen } }
  private from: { plan: Plan; which: number[] } | null = null
  private pasted: Pt | null = null

  /** a second one of everything that is chosen, on the same spot. it gets chosen, and `was` is how it was before */
  protected double(): void {
    this.copy()
    const { now, plan } = copiedGroups(this.plan, this.chosen, this.copies.same(this.plan.blocks), this.plan), all = inserted(this.plan.blocks, now)
    this.chosen = now.map((b) => all.indexOf(b))
    this.show({ ...plan, blocks: all })
    this.copies.put(this.chosen, all.length)
  }

  /** with a pixel it lands there, on whatever is seen there. a second one on the same spot goes beside it */
  paste(to?: Pt) {
    const { from, drawing } = this
    if (to && from?.which.length) {
      const old = this.copies.now, again = this.pasted && Math.hypot(this.pasted[0] - to[0], this.pasted[1] - to[1]) < 6 && this.chosen.length
      if (again) this.copies.take(this.plan.blocks, this.chosen, this.beside()), this.copies.far(this.beside()), this.from = { plan: this.plan, which: this.chosen }
      else {
        const s = surfaceAt(seenOf(drawing, undefined, old[0]), ...to), rooms = old.map((b) => roomOf(b, 0)), x = (Math.min(...rooms.map((r) => r.x0)) + Math.max(...rooms.map((r) => r.x1))) / 2, y = (Math.min(...rooms.map((r) => r.y0)) + Math.max(...rooms.map((r) => r.y1))) / 2, low = (k: 'z' | 'on') => Math.min(...old.map((b) => (b[k] as number | undefined) ?? (k === 'on' ? 0 : Infinity)))
        const at: Pt = [half(s.x - x), half(s.y - y)], up = old.some((b) => b.z !== undefined) ? s.h - low('z') : s.h - (drawing.floor(x + at[0], y + at[1]) ?? 0) - low('on')
        this.copies.far([...at, Math.abs(up) < 0.1 ? 0 : round(up)])
      }
      this.pasted = to
    }
    const next = this.copies.next(this.plan.blocks), was = this.was()
    if (!next.length) return
    const { now, plan } = copiedGroups(this.from!.plan, this.from!.which, next, this.plan), all = inserted(this.plan.blocks, now)
    this.chosen = now.map((b) => all.indexOf(b))
    this.show({ ...plan, blocks: all })
    this.keep(was)
    this.copies.put(this.chosen, all.length)
  }

  /** the usual keys. true when it was one of them */
  key(key: string, keys: Keys = {}): boolean {
    const k = key.toLowerCase(), far = keys.shift ? 0.5 : 1
    const usual: Record<string, () => void> = keys.ctrl
      ? { z: () => (keys.shift ? this.redo() : this.undo()), y: () => this.redo(), c: () => this.copy(), x: () => (this.copy(), this.remove()), v: () => this.paste(), d: () => (this.copy(), this.paste()), g: () => (keys.shift ? this.ungroup() : this.toGroup()), a: () => this.choose(this.plan.blocks.map((_, i) => i)) }
      : {
          delete: () => this.remove(), backspace: () => this.remove(), r: () => this.turn(), m: () => this.flip(!!keys.shift), escape: () => this.choose([]), arrowleft: () => this.nudge(-far, 0), arrowright: () => this.nudge(far, 0),
          arrowup: () => this.nudge(0, -far), arrowdown: () => this.nudge(0, far), pageup: () => this.nudge(0, 0, 0.5), pagedown: () => this.nudge(0, 0, -0.5),
        }
    if (!usual[k]) return false
    usual[k]()
    return true
  }
}
