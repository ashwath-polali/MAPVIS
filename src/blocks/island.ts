import { growing } from '../paint/rich.ts'
import { membersOf, pathOf } from './groups.ts'
import type { Afloat } from './afloat.ts'
import { Drawing, ROCKS } from './drawing.ts'
import { within } from './draw/ground.ts'
import type { Pt } from './draw/lines.ts'
import type { Rect } from './draw/space.ts'
import { BEACH } from './grounds.ts'
import { History } from './history.ts'
import { groundWithout, joined, rejoin } from './links.ts'
import { movedBy, round } from './moved.ts'
import { pushed } from './pieces.ts'
import type { Piece } from './pieces.ts'
import type { Block, Plan } from './plan.ts'
import { walks } from './sides.ts'
import { ledTo } from './stairs.ts'
import { isFloor, isLaid, isLink, isThing } from './plan.ts'
import { tidied } from './tidied.ts'
import { middleOf } from './turn.ts'

/** what was chosen when somebody changed a plan, so undo can choose it again */
const CHOSE = new WeakMap<Plan, number[]>()

/** how everything stood before a change: the plan, the floor under things that have a height of their own, and what hung loose already */
export interface Was { plan: Plan; floors: Map<Block, number | null>; loose: Set<Block>; /** the floor every other thing stood on, and nothing over the water */ stood?: Map<Block, { who: number; h: number } | null> }

/** something the mouse is doing */
export interface Pull { was: Was; /** what comes new is down already and doesn't hang on the mouse */ lies?: boolean }

/** what hangs on the mouse: the layer it's on, and every block of it the way it was when it was taken off the paper */
interface Up { it: Afloat; of: Map<number, { b: Block; z: number; p: Piece }>; /** floors go along with everything on them */ floors: boolean; /** it isn't just what was taken off the paper */ changed?: boolean; edge?: number[] }

const near = (a: number, b: number) => Math.abs(a - b) < 0.05

/** one island: its plan, its drawing and everything undo can go back to */
export class Island {
  plan: Plan
  private own = new Drawing(true)
  /** which blocks are chosen, as places in the plan */
  chosen: number[] = []
  /** the group somebody opened with a double click. a click in there takes one piece of it and not all of it */
  inside: string | null = null
  /** the corner that was touched last, so Delete can take it away */
  corner: string | null = null
  /** drawn land has one grip and not one for every corner. the exact picture waits until finish() */
  pencil = false
  /** runs after every change */
  changed: () => void = () => {}
  /** the last change was undo or redo */
  wentBack = false
  /** a page draws in small steps, so nothing ever stands still while a picture is on its way. work() does them */
  inSteps = false

  protected drag: Pull | null = null
  private past_ = new History()
  private rough = false
  /** what the last step of a drag asked for */
  private asked: Block[] | null = null
  /** the newest thing somebody pulled on that has no picture yet */
  private wanted: { plan: Plan; was?: Was } | null = null
  private jobs: Generator<void, void>[] = []
  private inJob = false
  private glances = false
  private last: Drawing | null = null
  private up_: Up | null = null

  constructor(plan: Plan) {
    this.plan = plan
    this.own.draw(plan)
  }

  /** the drawing. while the next picture is on its way a pull sees the last one, and everybody else waits until it's there */
  get drawing(): Drawing {
    if (!this.jobs.length || this.inJob) return this.own
    if (this.drag || this.glances) return this.last!
    this.done()
    return this.own
  }
  /** a picture is on its way */
  get working() { return this.jobs.length > 0 || this.tells }
  /** only looks at the island, so nobody has to wait for the next picture */
  glance<T>(f: () => T): T {
    const was = this.glances
    this.glances = true
    try { return f() } finally { this.glances = was }
  }
  /** a bit of the picture that's still to do, for about so many thousandths of a second */
  work(ms: number) {
    if (this.tells && !this.jobs.length) return void ((this.tells = false), this.changed())
    const until = performance.now() + ms
    while (this.jobs.length) {
      this.step_()
      if (performance.now() > until) return
    }
  }
  /** all of it, right now */
  done() {
    while (this.jobs.length && !this.inJob) this.step_()
    if (this.tells && !this.inJob) this.tells = false, this.changed()
  }
  private step_() {
    const [job] = this.jobs
    this.inJob = true
    try {
      if (job.next().done) this.jobs.shift()
    } catch (e) {
      this.jobs = []
      throw e
    } finally {
      this.inJob = false
    }
    if (this.jobs.length) return
    this.last = null
    if (this.wanted) this.follow()
    if (this.jobs.length) return
    // the panels have a lot to do then, so on a page they get the next frame for themselves
    if (this.inSteps) this.tells = true
    else this.changed()
  }
  private tells = false

  /** the page shows what grows by itself, the same plants the painter gets */
  grows = false
  private grownFor: Plan | null = null
  /** lets everything grow that belongs on this island now. it comes a moment after what somebody did, so nobody waits for it */
  sprout() { if (this.grows && !this.drag && !this.jobs.length && !this.inJob && this.grownFor !== this.plan) this.run(this.sprouting()) }
  private *sprouting(): Generator<void, void> {
    const { own, plan } = this, now = plan.edges === 'bare' || !plan.blocks.some(isFloor) ? [] : yield* growing(plan, 1, own)
    if (this.plan !== plan) return
    this.grownFor = plan
    yield
    if (now.length === own.extra.length && now.every((b, i) => b === own.extra[i])) return
    own.extra = now
    yield* own.steps(plan)
  }
  private run(job: Generator<void, void>) {
    if (!this.jobs.length) this.last = this.own.still()
    this.jobs.push(job)
    if (!this.inSteps) this.done()
  }
  /** the part of the picture that's new since somebody asked the last time */
  take(): Rect { return this.own.take() }
  /** all of its pixels, also while the next ones are on their way */
  get pixels() { return this.own.pixels }
  /** what hangs on the mouse: how many pixels it went, its box and the line round it */
  get floats(): { by: Pt; box: Rect; /** nothing as long as it looks like it did on the paper */ edge: number[] | null } | null {
    const u = this.up_
    if (!u) return null
    const { it } = u, [x, y] = it.by
    return { by: it.by, box: { x0: it.box.x0 + x, y0: it.box.y0 + y, x1: it.box.x1 + x, y1: it.box.y1 + y }, edge: u.changed ? (u.edge ??= it.edge()) : null }
  }

  get busy() { return this.drag !== null }
  get canUndo() { return this.past_.before.length > 0 }
  get canRedo() { return this.past_.after.length > 0 }

  /** other blocks while somebody draws on one of them. `more` goes on with the same step, and `rough` is while the mouse is still down */
  draws(blocks: Block[], more = false, rough = false) {
    this.done()
    if (!more) this.step(this.plan)
    this.show({ ...this.plan, blocks }, undefined, rough)
  }
  /** so many steps are only one from now on */
  asOne(many: number) { this.done(), this.past_.asOne(many) }

  undo() { this.done(), this.back(this.past_.undo(this.plan)) }
  /** so many steps back at once, or forward when it's less than 0. only the last one is drawn */
  goBack(many: number) {
    this.done()
    let p: Plan | null = null, now = this.plan
    for (let i = 0; i < Math.abs(many); i++) { const next = many > 0 ? this.past_.undo(now) : this.past_.redo(now); if (!next) break; p = now = next }
    this.back(p)
  }
  redo() { this.done(), this.back(this.past_.redo(this.plan)) }
  private back(p: Plan | null) {
    if (!p) return
    this.wentBack = true
    // what it brought back is chosen, so the next key or number is about that
    const was = new Set(this.plan.blocks), now = p.key !== this.plan.key ? [] : p.blocks.flatMap((b, i) => (was.has(b) || b.locked ? [] : [i]))
    const then = p.key === this.plan.key ? CHOSE.get(p)?.filter((i) => i < p.blocks.length && !p.blocks[i].locked) : undefined
    this.chosen = now.length && (now.length < p.blocks.length || now.length === 1) ? now : then?.length ? then : p.key === this.plan.key && p.blocks.length === this.plan.blocks.length ? this.chosen.filter((i) => p.blocks[i].kind === this.plan.blocks[i].kind) : []
    this.show(p, undefined, this.pencil)
    this.rough = this.pencil
  }

  /** everything undo and redo can go to, to keep it somewhere else */
  get past() { return { before: this.past_.before, after: this.past_.after } }
  /** what was done before this page was opened */
  addPast(before: Plan[], after: Plan[]) {
    this.done()
    this.past_.addOld(before, after)
    this.changed()
  }

  /** another island on the table. undo goes back to the one before */
  open(plan: Plan, undoes = true) {
    this.done()
    const old = this.plan
    this.drag = null
    this.chosen = []
    this.corner = null
    if (undoes) this.step(old)
    this.forget()
    this.show(plan)
  }

  /** another name for the island. `first` is the first letter somebody types, so undo takes the whole word */
  rename(name: string, first: boolean) {
    if (first) this.step(this.plan)
    this.plan = { ...this.plan, name }
    this.changed()
  }

  /** the same island with its whole past under another key, also what comes back later */
  rekey(key: string) {
    this.done()
    const now = this.past_.rekey(this.plan.key!, key)
    this.plan = now(this.plan)
    if (this.drag) this.drag.was = { ...this.drag.was, plan: now(this.drag.was.plan) }
  }

  choose(which: number[], inside: string | null = this.inside && this.plan.groups?.[this.inside] && which.every((i) => pathOf(this.plan, i).includes(this.inside!)) ? this.inside : null) {
    this.chosen = which
    this.inside = inside
    this.corner = null
    this.changed()
  }

  /** everything that goes along with a block: its whole group, or only a piece of the one that's open */
  unit(i: number): number[] {
    const path = pathOf(this.plan, i), g = path[path.indexOf(this.inside ?? '') + 1]
    return g ? membersOf(this.plan, g) : [i]
  }
  units(which: number[]): number[] { return [...new Set(which.flatMap((i) => this.unit(i)))] }
  /** the group that is chosen, when it's exactly one */
  get group(): string | null {
    const [i] = this.chosen, { chosen, plan } = this
    if (chosen.length < 1 || !plan.groups) return null
    return pathOf(plan, i).find((g) => { const all = membersOf(plan, g); return all.length === chosen.length && all.every((k) => chosen.includes(k)) }) ?? null
  }
  /** a double click goes into a group, and gives if there was one */
  enter(i: number): boolean {
    const path = pathOf(this.plan, i), g = path[path.indexOf(this.inside ?? '') + 1]
    if (!g) return false
    this.inside = g
    this.choose(this.unit(i), g)
    return true
  }
  /** and one step out again */
  leave(): boolean {
    const g = this.inside
    if (!g) return false
    this.choose(membersOf(this.plan, g), this.plan.groups?.[g]?.in ?? null)
    return true
  }

  /** how high the floor under a block is, or how high it is itself when it is one */
  heightOf(i: number): number {
    const b = this.plan.blocks[i]
    if (!b) return 0
    if (isFloor(b)) return b.h ?? 0
    const p = b.at ?? b.from ?? b.along?.[0] ?? middleOf(b), h = b.z ?? this.drawing.floor(...p) ?? this.drawing.floor(...middleOf(b)) ?? 0
    return b.kind === 'stairs' ? this.drawing.joins.find((q) => q.b === this.drawing.blocks[i])?.from ?? h : h + (b.on ?? 0)
  }

  /** the next picture is made from the start, the same one the painter gets */
  protected forget() { this.own.forget() }

  /** the picture the way it stays. everything before was quick */
  finish() {
    if (!this.rough || this.busy) return false
    this.rough = false
    this.run(this.own.steps(this.plan))
    return true
  }

  // how it hangs together

  private step(plan: Plan) {
    this.wentBack = false
    if (!CHOSE.has(plan)) CHOSE.set(plan, this.chosen)
    this.past_.add(plan)
  }

  protected was(): Was {
    this.done()
    CHOSE.set(this.plan, this.chosen)
    const all = this.plan.blocks, own = all.filter((b) => isThing(b) && b.z !== undefined && b.at)
    return { plan: this.plan, floors: new Map(own.map((b) => [b, this.drawing.floor(...b.at!)])), loose: new Set(all.filter((b) => isLink(b) && !joined(b, this.drawing.ways))), stood: new Map(all.filter((b) => isThing(b) && b.at).map((b) => { const q = this.drawing.plateAt(...b.at!); return [b, q && { who: q.b.who, h: q.h }] })) }
  }

  protected change(blocks: Block[], spots = this.plan.spots) {
    const was = this.was()
    this.show({ ...this.plan, blocks, ...(spots && { spots }) }, was, true)
    this.keep(was)
  }

  /** draws it the way it stays, joins stairs and bridges again that lost their floor, and remembers how it was. where new ones lead to, Thor can walk */
  protected keep(was: Was) {
    this.asked = this.wanted = null
    this.run(this.keeping(was))
  }
  private *keeping(was: Was): Generator<void, void> {
    yield* this.now(this.plan, was, this.pencil)
    this.rough = this.pencil
    const links = this.plan.blocks.map((b, i) => (isLink(b) && !was.loose.has(b) && !joined(b, this.own.ways) && b.from ? rejoin(b, middleOf(b), groundWithout(this.own, [i])) ?? b : b))
    const open = ledTo(links.filter((b) => isLink(b) && !was.plan.blocks.includes(b)), this.own), blocks = links.map((b, i) => (isFloor(b) && open.has(this.own.blocks[i]?.who) && !walks(b) ? { ...b, walk: true } : b))
    if (blocks.some((b, i) => b !== this.plan.blocks[i])) yield* this.now((this.plan = { ...this.plan, blocks }), was, this.pencil)
    this.step(was.plan)
  }

  protected show(plan: Plan, was?: Was, hold = false) {
    if (!plan.since && plan.blocks.some(isFloor) && !this.plan.blocks.some(isFloor)) plan = { ...plan, since: 2 }
    if (!hold || !this.drag) {
      this.asked = this.wanted = null
      this.plan = plan
      return this.run(this.now(plan, was, hold))
    }
    // most steps of the mouse are too small to change anything
    const old = this.asked ?? this.plan.blocks
    if (old.length === plan.blocks.length && plan.blocks.every((b, i) => b === old[i] || JSON.stringify(b) === JSON.stringify(old[i]))) return
    this.asked = plan.blocks
    if (!this.drag.lies && this.hangs(plan, was)) return this.changed()
    // land, stairs and water change everything round them. it's always the newest one that gets drawn next
    this.wanted = { plan, was }
    this.plan = plan
    if (this.jobs.length) this.changed()
    else this.run(this.pictures())
  }
  private *pictures(): Generator<void, void> {
    for (let w; (w = this.wanted); this.last = this.own.still(), this.changed()) this.wanted = null, yield* this.now(w.plan, w.was, true)
  }

  private *now(plan: Plan, was: Was | undefined, hold: boolean): Generator<void, void> {
    const { own } = this, drawn = own.plan.blocks, first = plan, still = plan.blocks.length === drawn.length && plan.blocks.every((b, i) => b === drawn[i] || (isThing(b) && isThing(drawn[i])))
    // floors that stay where they are can be asked before anything is drawn
    if (was && still) plan = this.withHeights(plan, was, true)
    yield* own.steps(plan, hold)
    this.up_ = null
    const last = was && !still ? this.withHeights(plan, was, false) : plan
    if (last !== plan) yield* own.steps((plan = last), hold)
    // somebody can have pulled further in between
    if (this.plan === first) this.plan = plan
  }

  /** things that go somewhere else or get bigger only hang on the mouse, and the island under them stays as it is */
  private hangs(plan: Plan, was?: Was): boolean {
    if (this.jobs.length) return false
    const { own } = this, before = own.plan.blocks, many = plan.blocks.length === before.length, old = new Set(before), some = plan.blocks.flatMap((b, i) => (old.has(b) ? [] : [i]))
    if (!some.length) return false
    if (some.some((i) => !isThing(plan.blocks[i]))) {
      const by = many ? movedBy(before[some[0]], plan.blocks[some[0]]) : null
      if (!by || !some.every((i) => { const w = movedBy(before[i], plan.blocks[i]); return w && near(w[0], by[0]) && near(w[1], by[1]) })) return false
      if (!this.up_?.floors) {
        const who = this.goes(plan, some)
        return !!who && this.lifts(plan, was, who, new Map(), true)
      }
      this.plan = plan
      own.touch(this.up_.it.to(by[0], by[1], 0))
      return true
    }
    if (was) plan = this.withHeights(plan, was, true)
    const now = new Map(some.map((i, k) => { const b = plan.blocks[i]; return [many ? own.blocks[i].who : NEW + k, { b, z: (b.z ?? own.floor(...(b.at ?? b.from ?? b.along![0])) ?? 0) + (b.on ?? 0) }] as const }))
    let up = this.up_
    if (!up || up.floors || up.of.size !== now.size || ![...now.keys()].every((w) => up!.of.has(w))) {
      // what isn't on the island yet only has to be drawn on its own
      const all = [...own.pieces], of = new Map([...now].flatMap(([w]) => { const p = all.find((q) => q.who === w); return p ? [[w, { b: before[own.blocks.indexOf(p.b)], z: p.z, p }] as const] : [] }))
      if (many) return this.lifts(plan, was, new Set(now.keys()), of, false)
      up = { it: own.float(), of, floors: false }
    }
    this.up_ = up
    this.plan = plan
    let way: [number, number, number] | null = null
    for (const [w, { b, z }] of now) {
      const o = up.of.get(w), by = o && went(o.b, b)
      if (!by || (way && !(near(way[0], by[0]) && near(way[1], by[1]) && near(way[2], z - o.z)))) { way = null; break }
      way = [...by, z - o.z]
    }
    if (!way) {
      // it isn't the same thing any more, or a part of it is on another floor now
      const same = [...now].map(([w, { b, z }]) => { const o = up!.of.get(w), by = o && went(o.b, b); return by ? pushed(o.p, o.p.b, by, z - o.z) : own.apart([{ b, who: w }])[0] })
      up.of = new Map([...now].map(([w, { b, z }], k) => [w, { b, z, p: same[k] }]))
      up.edge = undefined
      up.changed = true
      own.touch(up.it.take(same.map((p) => ({ p }))))
    } else own.touch(up.it.to(...way))
    return true
  }

  /** takes it off the paper in small steps, and then it goes to where the mouse is by now */
  private lifts(plan: Plan, was: Was | undefined, who: Set<number>, of: Up['of'], floors: boolean): boolean {
    const { own } = this
    this.plan = plan
    this.wanted = { plan, was }
    this.run(function* (this: Island) {
      this.up_ = { it: yield* own.lift(who), of, floors }
      this.last = own.still()
    }.call(this))
    return true
  }
  /** the first pull in a browser is always the slowest one, so nobody has to do it. it takes the smallest thing off the paper and puts it back, and nobody sees it. a plant that grew by itself can be gone a moment later, so it's never one of those */
  warm() {
    const { own } = this, [one] = own.pieces.filter((p) => p.who > 0 && !own.wild(p.who) && p.s.x1 > p.s.x0).sort((a, b) => (a.s.x1 - a.s.x0) * (a.s.y1 - a.s.y0) - (b.s.x1 - b.s.x0) * (b.s.y1 - b.s.y0))
    if (!one || this.jobs.length || this.drag) return
    const { plan } = this, { rough } = this
    this.run(function* (this: Island) {
      for (let k = 0; k < 3; k++) {
        const it = yield* own.lift(new Set([one.who]))
        for (let i = 0; i < 16; i++) it.to(i / 4, 0, 0), i % 4 || (yield)
        it.edge()
        yield* own.steps(plan, rough)
      }
      this.last = own.still()
    }.call(this))
  }

  /** what somebody pulled on while something else was still on its way */
  private follow() {
    const { wanted } = this
    this.wanted = null
    if (!wanted || !this.drag || this.hangs(wanted.plan, wanted.was)) return
    this.wanted = wanted
    this.run(this.pictures())
  }

  /** hills with everything on them, or all the land with its sand. a piece of land needs new sand round it, and that has to be drawn */
  private goes(plan: Plan, some: number[]): Set<number> | null {
    const { own } = this, who = new Set(some.map((i) => own.blocks[i].who)), all = plan.blocks.every((b, i) => !isFloor(b) || who.has(own.blocks[i].who)), up = own.plates.filter((q) => who.has(q.b.who))
    if (all) for (const p of own.floors) if (p.b.kind === 'beach') who.add(p.who)
    if (all) who.add(BEACH), who.add(ROCKS)
    else if (!up.length || up.some((q) => q.b.kind !== 'dock' && q.b.kind !== 'pier' && !own.plates.some((o) => !who.has(o.b.who) && o.b.kind !== 'beach' && within(q, o)))) return null
    // what's painted on the ground can only come along with the ground
    if (!all && some.some((i) => isLaid(plan.blocks[i]) && !own.liesOn(own.blocks[i], up))) return null
    return who
  }

  private withHeights(plan: Plan, was: Was, still: boolean): Plan {
    const blocks = this.settled(plan, was, still)
    return blocks.some((b, i) => b !== plan.blocks[i]) ? { ...plan, blocks } : plan
  }

  /** what hangs over a spot stays there when somebody puts a floor under it, and a thing out of many pieces never falls apart over it. what would be inside of the new floor stands on it */
  private stays(to: Plan, plan: Plan, stood: NonNullable<Was['stood']>, same: boolean): Map<number, Block> {
    const out = new Map<number, Block>(), { own } = this, units = new Map<string, { i: number; b: Block; high: number; stands: boolean; now: { who: number; h: number } | null; moved: boolean }[]>()
    to.blocks.forEach((b, i) => {
      if (!isThing(b) || !b.at) return
      const old = same ? plan.blocks[i] : b, s = stood.get(old)
      if (s === undefined || old.at?.[0] !== b.at[0] || old.at?.[1] !== b.at[1] || old.on !== b.on || old.z !== b.z) return
      const q = own.plateAt(...b.at), now = q && { who: q.b.who, h: q.h }, path = pathOf(to, i), key = path[0] ?? `one ${i}`
      units.set(key, [...(units.get(key) ?? []), { i, b, high: b.z ?? (s?.h ?? 0) + (b.on ?? 0), stands: b.z === undefined && !b.on, now, moved: (now?.who ?? -1) !== (s?.who ?? -1) && Math.abs((now?.h ?? 0) - (s?.h ?? 0)) > 0.05 }])
    })
    for (const all of units.values()) {
      if (!all.some((q) => q.moved) || (all.length === 1 && all[0].stands)) continue
      const low = all.reduce((m, q) => (q.high < m.high ? q : m)), top = Math.max(...all.map((q) => q.now?.h ?? 0)), up = low.stands ? (low.now?.h ?? 0) - low.high : Math.max(0, top - low.high)
      for (const q of all) out.set(q.i, tidied({ ...q.b, z: undefined, on: round(q.high + up - (q.now?.h ?? 0)) || undefined }))
    }
    return out
  }

  /** a height of its own goes along with the floor, and is dropped when it says nothing new */
  private settled(to: Plan, { plan, floors, stood }: Was, still: boolean): Block[] {
    const now = to.blocks, same = now.length === plan.blocks.length, held = still || !stood ? null : this.stays(to, plan, stood, same)
    return now.map((b, i) => {
      if (held?.has(i)) return held.get(i)!
      const old = same ? plan.blocks[i] : b, from = floors.get(old)
      if (typeof from !== 'number' || b.z === undefined || !b.at || (still && same && b === old)) return b
      const low = this.own.floor(...b.at), own = old.z ?? 0
      if (low === null || (near(from, low) && b.z === own)) return b
      return near(own, from) ? tidied({ ...b, z: undefined }) : { ...b, z: round(own - from + low) }
    })
  }
}

/** how far a thing went, no matter how high it is now */
const went = (a: Block, b: Block): Pt | null => movedBy({ ...a, z: b.z, on: b.on }, b)

/** the numbers of things that aren't on the paper yet */
const NEW = 20000
