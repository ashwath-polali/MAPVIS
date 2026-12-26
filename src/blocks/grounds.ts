import { glowsOf } from './draw/glow.ts'
import { natureOf, shoreOf } from './nature.ts'
import { calm } from './draw/blur.ts'
import { Wrong, shades } from './draw/colors.ts'
import { opened, without } from './draw/cut.ts'
import { Dice } from './draw/dice.ts'
import { Flat } from './draw/flat.ts'
import type { Door, Named, Noise, Plate } from './draw/ground.ts'
import { cover, edgeOf, highAt, lift, onTop, plateOf, within, dressed } from './draw/ground.ts'
import { bridge, deckOf, dock, endsOf, pier, pierLine, stairFloors, stairs } from './draw/joins.ts'
import { decksOf } from './decks.ts'
import type { Ground } from './sides.ts'
import type { Lay } from './draw/laid.ts'
import { layOf, levelOf, glowOf } from './draw/laid.ts'
import { castOf } from './draw/light.ts'
import type { Line, Pt } from './draw/lines.ts'
import { area, middle, offLine, roundTheSameWay, strip } from './draw/lines.ts'
import { inner, softened } from './draw/mound.ts'
import { Pen } from './draw/pen.ts'
import { WALK } from './draw/sheet.ts'
import { SHORE, shoreline } from './draw/shore.ts'
import { TOP } from './draw/space.ts'
import { Memory } from './memory.ts'
import { movedBy, round } from './moved.ts'
import { bareName, doing, them } from './names.ts'
import type { Known } from './numbered.ts'
import type { Piece } from './pieces.ts'
import { pushed } from './pieces.ts'
import type { Plan } from './plan.ts'
import { FLOORS, LAID, LINKS, isThing } from './plan.ts'
import { isDry } from './wet.ts'

export interface Problem { who: number; text: string }

export interface Join { b: Named; from: number; to: number }

/** the number of a beach that nobody asked for */
export const BEACH = 30000

/** what everything is drawn with, one thing after the other */
export const pen = new Pen()

/** a thing that takes longer than this to draw gets pushed along whenever that is possible */
const SLOW = 8

/** how high the highest of these floors is at a spot */
export function floorIn(plates: Plate[], x: number, y: number) {
  let best: number | null = null
  for (const q of plates) {
    if (best !== null && q.h <= best) continue
    const h = highAt(q, x, y)
    if (h !== null && (best === null || h > best)) best = h
  }
  return best
}

/** the land of a plan with everything that belongs to it: the sand, stairs, bridges, docks and paths */
export class Grounds {
  plan!: Plan
  blocks: Named[] = []
  problems: Problem[] = []
  /** how many blocks couldn't be drawn at all */
  failed = 0
  plates: Plate[] = []
  joins: Join[] = []
  docks: Named[] = []
  piers: Named[] = []
  /** the tops of things he can walk on. they are floor for stairs, a dock, the host and Thor, and nothing else stands on them by itself */
  decks: Plate[] = []
  shore: Line = []
  /** the lines round every piece of land, the longest one first */
  shores: Line[] = []
  /** the sand the way it was drawn last, and the land it lies round */
  protected sand: { plate: Plate; feet: Line[]; piece?: Piece; rocks?: Piece } | null = null
  protected waits = false
  protected bare = false
  protected lays: Lay[] = []
  protected grounds: Piece[] = []
  protected memory = new Memory()
  protected last = new Map<number, Piece>()
  protected known: Known[] = []

  /** everything that is ground, stairs and docks too */
  get floors() { return this.grounds }

  /** the floor on top at a spot */
  plateAt(x: number, y: number) {
    let best: Plate | null = null
    for (const q of this.plates) if ((!best || q.h > best.h) && onTop(q, x, y)) best = q
    return best
  }

  /** the same with the tops of things he can walk on */
  overAt(x: number, y: number) {
    let best = this.plateAt(x, y)
    for (const q of this.decks) if ((!best || q.h > best.h) && onTop(q, x, y)) best = q
    return best
  }

  /** how high the floor is at a spot */
  floor = (x: number, y: number) => floorIn(this.plates, x, y)

  /** how high somebody stands at a spot, on the ground or on a thing he can walk on */
  over = (x: number, y: number) => (this.decks.length ? floorIn([...this.plates, ...this.decks], x, y) : this.floor(x, y))
  /** all of that, for stairs, bridges and docks */
  get ways(): Ground { return { plates: this.decks.length ? [...this.plates, ...this.decks] : this.plates, floor: this.over, dry: this.dry } }

  /** can somebody stand at a spot without getting wet feet */
  dry = (x: number, y: number) => isDry(this.plan.blocks, x, y) || this.plates.some((q) => q.b.kind === 'pier' && onTop(q, x, y)) || this.decks.some((q) => onTop(q, x, y))

  /** while a block is being dragged its old picture just gets pushed along. something big may lie half a pixel off until the mouse rests */
  protected moved(b: Named, z: number): Piece | null {
    const old = this.memory.hold || (this.memory.calm && isThing(b)) ? this.last.get(b.who) : undefined, by = old && old.b !== b ? movedBy({ ...old.b, z: b.z, on: b.on }, b) : null
    if (!old || !by) return null
    const big = (old.took ?? 0) > SLOW, whole = [by[0] * 2, by[1] * 2, (z - old.z) * 8].every((v) => Math.abs(v - Math.round(v)) < 1e-6)
    return whole || big || this.memory.calm ? this.memory.keep([b, 'moved', old, z], () => pushed(old, b, by, z - old.z, whole && big)) : null
  }

  protected wrong(b: Named, e: unknown) {
    // what it had drawn of it so far doesn't belong to the next one
    pen.take()
    if (!(e instanceof Wrong)) {
      this.failed++
      console.warn(e)
    }
    this.problems.push({ who: b.who, text: e instanceof Wrong ? e.message : `${doing(b.name, "can't", "can't")} be drawn, so take ${them(b.name)} away.` })
  }

  protected *makeGround(dice: Dice, noise: Noise): Generator<void, void> {
    this.plates = []
    this.joins = []
    this.docks = []
    this.piers = []
    this.decks = []
    this.grounds = []
    for (const b of this.blocks)
      if (FLOORS.includes(b.kind))
        try {
          const edge = this.memory.rolled([b.shape ?? b.box ?? b.round ?? b.along ?? b, 'edge', b.kind, b.rough, b.soft, b.side, b.wide, b.holes, this.plan.since], dice, () => edgeOf(b, dice, !!this.plan.since))
          this.plates.push(this.memory.keep([b, 'plate', edge], () => plateOf(b, edge)))
        } catch (e) {
          this.wrong(b, e)
        }
    yield
    this.plates = this.plates.map((q) => (q.b.side ? this.soft(q) : q))
    const piers = this.blocks.filter((b) => b.kind === 'pier' && (b.along?.length ?? 0) > 1).map((b) => this.pierOf(b))
    this.decks = [...piers, ...decksOf(this.blocks, (x, y) => floorIn([...this.plates, ...piers], x, y), (b, on, f) => this.memory.keep([b, 'decks', String(on)], f))]
    // land with round sides swims in the ocean, so there is no sand round it
    const round = this.plates.filter((q) => q.b.side === 'round' && q.b.kind === 'land'), floors = this.plates.filter((q) => !round.some((o) => o === q || onTop(o, ...middle(q.p))))
    this.shore = []
    this.shores = []
    this.bare = !floors.length && round.length > 0
    const look = this.coast = shoreOf(this.plan, this.blocks.find((q) => q.kind === 'beach'))
    if (look.of !== 'none' && !this.bare) yield* this.beach(dice, floors, look)
    yield
    const { edge } = natureOf(this.plan), ends = this.blocks.filter((b) => b.kind === 'stairs').map((b) => this.stairEnds(b)).filter((q) => !!q)
    const ways = this.blocks.filter((b) => ['stairs', 'bridge', 'dock'].includes(b.kind) && b.from && Array.isArray(b.to)).map((b): Door => [b.from as Pt, b.to as Pt, (b.wide ?? 2.4) / 2 + 0.6])
    for (const plate of this.plates) try {
      const beach = plate.b.kind === 'beach', doors = beach ? [] : ways.filter(([a, z]) => offLine(plate.p, ...a, true) < 3 || offLine(plate.p, ...z, true) < 3)
      const { parts, cuts, seams } = this.memory.keep([plate, 'cut', ...(beach ? [] : ends)], () => (beach && !plate.holes ? { parts: [plate.p], cuts: [], seams: [] } : this.carved(plate, beach ? [] : ends))), low = beach || plate.mound ? 0 : this.standsOn(plate)
      const sand = beach && this.sand?.piece, piece = (sand && plate.by ? this.memory.keep([plate, 'pushed', sand], () => pushed(sand, plate.b, plate.by!, 0)) : this.moved(plate.b, plate.h)) ?? this.memory.rolled([plate, 'floor', low, edge, String(doors), ...cuts], dice, () => {
        if (beach)
          for (const q of [...parts, ...(plate.more ?? [])]) {
            q.forEach((a, i) => {
              const z = q[(i + 1) % q.length]
              pen.face([[...a, -0.6], [...z, -0.6], [...z, 0.3], [...a, 0.3]], shades(plate.b.top!), 2, [z[1] - a[1], a[0] - z[0], 0])
            })
            pen.face(q.map((a) => [...a, 0.3]), shades(plate.b.top!)[1], TOP, [0, 0, 1], { glow: true })
          }
        else if (plate.mound) (cuts.length ? softened({ ...plate, p: plate.foot! }, plate.mound.low, cuts).mound! : plate.mound).draw(pen, plate.b, plate.foot!)
        else for (const p of parts) lift(pen, p, plate.h, plate.b, cuts, dice, seams, low, doors)
        const s = pen.take(), flags = cover(s, plate, noise)
        dressed(s, plate, edge)
        return { who: plate.b.who, b: plate.b, s, flags, cast: castOf(s.casts), solid: [], over: [], z: plate.h }
      })
      if (this.sand?.plate === plate) this.sand.piece = piece
      if (!this.last.has(plate.b.who) || this.last.get(plate.b.who) !== piece) yield
      this.grounds.push(piece)
    } catch (e) {
      // nobody can stand on it either
      this.plates = this.plates.filter((q) => q !== plate)
      this.wrong(plate.b, e)
    }
    this.decks = this.decks.filter((q) => q.b.kind !== 'pier')
    for (const q of piers) try {
      const lakes = this.plan.blocks.filter((b) => b.kind === 'pool' || b.kind === 'stream'), land = this.plates.filter((o) => o.b.kind !== 'beach')
      const deep = (x: number, y: number) => { const f = floorIn(land, x, y); return f === null ? -1.2 : isDry(lakes, x, y, 0) ? null : f - 0.1 }
      this.grounds.push(this.memory.keep([q, 'pier', ...lakes, ...land], () => {
        pier(pen, q.b, q.h, deep)
        const s = pen.take(), flags = s.part.map((v) => (v === TOP ? WALK : 0))
        return { who: q.b.who, b: q.b, s, flags, cast: castOf(s.casts), solid: [], over: [], z: q.h }
      }))
      this.plates.push(q)
      this.piers.push(q.b)
    } catch (e) {
      this.wrong(q.b, e)
    }
    for (const b of this.blocks)
      if (LINKS.includes(b.kind))
        try {
          this.join(b, ends)
          yield
        } catch (e) {
          this.wrong(b, e)
        }
    this.lays = []
    // water and paint lie on the land, also where a pier goes over them
    const land = piers.length ? this.plates.filter((q) => q.b.kind !== 'pier') : this.plates, floor = (x: number, y: number) => floorIn(land, x, y)
    for (const b of this.blocks)
      if (LAID.includes(b.kind) && b.kind !== 'pier')
        try {
          const h = levelOf(b, floor)
          this.lays.push(this.memory.keep([b, 'lay', String(h)], () => layOf(b, h)))
          yield
        } catch (e) {
          this.wrong(b, e)
        }
    // what shines throws its light on the ground round it
    for (const b of this.blocks) for (const [i, q] of this.memory.keep([b, 'glows'], () => glowsOf(b)).entries()) {
      const [x, y] = b.at ?? middle(q.p), h = b.kind === 'stream' ? this.floor(...b.along![0]) : b.z === undefined && !b.on ? this.floor(x, y) : null
      if (h !== null) this.lays.push(this.memory.keep([b, 'glow', i, String(h)], () => glowOf(b, q.p, h, q.wide, q.warm, q.much)))
    }
  }

  /** what the shore is made of */
  coast: ReturnType<typeof shoreOf> = { of: 'sand', color: 'sand', wide: 2.2 }

  /** a pier with its height. without one it lies on the lower one of the shores it touches, on a lake just over the water, and out on the ocean as high as a dock */
  protected pierOf(b: Named): Plate {
    const land = this.plates.filter((q) => q.b.kind !== 'beach')
    return this.memory.keep([b, 'pier', ...land], () => {
      const { p, left, right } = pierLine(b), ends = [p[0], p[p.length - 1]].map((q) => floorIn(land, ...q)).filter((h) => h !== null), all = p.map((q) => floorIn(land, ...q)).filter((h) => h !== null)
      const h = b.h ?? (ends.length ? Math.min(...ends) + 0.35 : all.length ? Math.max(...all) + 0.35 : 1.4)
      return { p: roundTheSameWay([...left, ...[...right].reverse()]), h, b: { ...b, walk: true, top: 'wood' } }
    })
  }

  /** how high the ground lies that a floor stands on */
  protected standsOn(q: Plate): number {
    return this.memory.keep([q, 'on', ...this.plates], () => {
      const others = this.plates.filter((o) => o !== q && o.h < q.h), under = q.p.filter((_, i) => i % 5 === 0).map(([x, y]) => others.reduce((m, o) => (o.h > m && onTop(o, x, y) ? o.h : m), 0)).sort((a, b) => a - b)
      return { h: under[under.length >> 1] ?? 0 }
    }).h
  }

  protected *beach(dice: Dice, floors: Plate[], look: ReturnType<typeof shoreOf>): Generator<void, void> {
    const b = this.blocks.find((q) => q.kind === 'beach'), who = b?.who ?? BEACH
    const noise = this.memory.rolled(['shore'], dice, () => calm(dice.floats(SHORE * SHORE), SHORE, SHORE, 34))
    // a hill in the middle of the land has no shore, so it changes nothing about the sand
    const feet = floors.filter((q) => !floors.some((o) => o !== q && !o.holes && within(q, o))).map((q) => q.foot ?? q.p), on = (quick: boolean) => ['shoreline', noise, quick, look.wide, this.plan.since, ...feet]
    // a quick one is only needed while the land itself changes
    const quick = this.memory.hold && !this.memory.has(on(false)), old = quick && this.waits ? this.along(feet) : null
    if (old) return void this.plates.unshift(old)
    const all = this.memory.keep(on(quick), () => shoreline(feet, noise, look.wide, quick ? 2 : 1, !!this.plan.since)), [p = [], ...more] = all
    this.shore = p
    this.shores = all
    this.sand = null
    if (!p.length) return
    const plate = this.memory.keep([all, 'beach', b, who, String(look.color), look.of, ...floors.flatMap((q) => q.holes ?? [])], () => ({ p, ...(more.length ? { more } : {}), ...lagoons(floors), h: 0.3, b: { kind: 'beach', name: 'beach', ...b, who, top: look.color, walk: b?.walk ?? false } }))
    this.sand = { plate, feet }
    this.plates.unshift(plate)
  }

  /** the old sand. when all the land goes the same way it comes along */
  protected along(feet: Line[]): Plate | null {
    const { sand } = this
    if (!sand) return null
    const [x, y] = [0, 1].map((i) => round(feet[0][0][i] - (sand.feet[0]?.[0][i] ?? 0))), go = (a: Pt): Pt => [a[0] + x, a[1] + y]
    const whole = [2 * x, 2 * y].every((v) => Math.abs(v - Math.round(v)) < 1e-6)
    if (!whole || (!x && !y) || feet.length !== sand.feet.length || !feet.every((f, i) => f.length === sand.feet[i].length && f.every((a, k) => Math.abs(a[0] - sand.feet[i][k][0] - x) + Math.abs(a[1] - sand.feet[i][k][1] - y) < 0.01))) return sand.plate
    const { plate } = sand
    return this.memory.keep([plate, 'along', x, y], () => ({ ...plate, p: plate.p.map(go), ...(plate.more ? { more: plate.more.map((o) => o.map(go)) } : {}), holes: plate.holes?.map((o) => o.map(go)), by: [x, y] as Pt }))
  }

  protected stairEnds(b: Named) {
    try {
      const { a, z, d } = endsOf(b), { up, low } = stairFloors(b, this.over)
      if (up !== null && low === null) this.problems.push({ who: b.who, text: `There is no floor below the ${bareName(b.name)}. Put land there, or move ${them(b.name)} next to a hill.` })
      else if (up === null || low === null || up < low + 0.4) this.problems.push({ who: b.who, text: `${doing(b.name, 'leads', 'lead')} nowhere. Put ${them(b.name)} next to a hill.` })
      const gone = strip([a, [z[0] + d[0] * 1.6, z[1] + d[1] * 1.6]], b.wide ?? 3)
      return this.memory.keep([b, 'ends', up, low], () => ({ b, up: up ?? (low ?? 0) + 2, low: low ?? Math.max(0, (up ?? 2) - 2), gone }))
    } catch (e) {
      this.wrong(b, e)
      return null
    }
  }

  /** a floor with soft sides. they end on whatever most of its edge stands on */
  protected soft(q: Plate): Plate {
    const others = this.plates.filter((o) => o !== q && o.h < q.h), under = q.p.filter((_, i) => i % 4 === 0).map(([x, y]) => others.reduce((m, o) => (o.h > m && onTop(o, x, y) ? o.h : m), 0)).sort((a, b) => a - b), low = under[under.length >> 1]
    return this.memory.keep([q, 'soft', low], () => softened(q, low, []))
  }

  /** a floor without its holes and the stairs that are cut into it, and the edges that were cut */
  protected carved({ p, h, holes, foot }: Plate, ends: { up: number; low: number; gone: Line }[]) {
    let parts: Line[] = foot ? [foot] : [[...p.slice(1), p[0]]]
    const cuts: Line[] = [], seams: Line[] = []
    for (const o of holes ?? []) {
      const open = opened(parts, o)
      parts = open.parts
      seams.push(...open.seams)
    }
    if (!foot) cuts.push(...seams)
    const size = (q: Line[]) => q.reduce((s, a) => s + area(a), 0)
    for (const { up, low, gone } of ends) {
      if (h <= Math.min(up, low) + 0.3) continue
      const left = parts.flatMap((q) => without(q, gone))
      if (size(parts) - size(left) <= 0.3) continue
      parts = left
      cuts.push(gone)
    }
    return { parts: parts.filter((q) => area(q) > 0.4), cuts, seams }
  }

  protected join(b: Named, ends: { b: Named; up: number; low: number }[]) {
    const { a, z, d } = endsOf(b)
    let from: number, to: number
    if (b.kind === 'stairs') {
      const e = ends.find((q) => q.b === b)!
      from = e.up
      to = e.low
    } else if (b.kind === 'bridge') {
      const p = this.over(a[0] - d[0] * 0.5, a[1] - d[1] * 0.5), q = this.over(z[0] + d[0] * 0.5, z[1] + d[1] * 0.5)
      if (p === null || q === null) this.problems.push({ who: b.who, text: `${doing(b.name, 'ends', 'end')} in the air. Both ends have to touch a floor.` })
      from = p ?? q ?? 0
      to = q ?? p ?? 0
    } else {
      const h = this.over(a[0] - d[0] * 0.6, a[1] - d[1] * 0.6)
      if (h === null) this.problems.push({ who: b.who, text: `${doing(b.name, "doesn't", "don't")} touch the shore.` })
      else if (h > 2.6) this.problems.push({ who: b.who, text: `${doing(b.name, 'is', 'are')} too high. Pull the land there lower.` })
      if (this.floor(...z) !== null) this.problems.push({ who: b.who, text: `${doing(b.name, 'ends', 'end')} on land. The other end belongs on the water.` })
      from = to = h ?? 0.3
    }
    this.grounds.push(
      this.memory.keep([b, 'join', from, to, ...(b.kind === 'dock' ? this.plates : [])], () => {
        if (b.kind === 'stairs') stairs(pen, b, from, to)
        else if (b.kind === 'bridge') bridge(pen, b, from, to)
        else dock(pen, b, from, this.floor)
        const s = pen.take(), flags = s.part.map((v) => (v === TOP ? WALK : 0))
        return { who: b.who, b, s, flags, cast: castOf(s.casts), solid: [], over: [], z: Math.max(from, to) }
      }),
    )
    if (b.kind === 'dock') {
      this.plates.push(this.memory.keep([b, 'deck', from], () => ({ p: deckOf(b), h: from, b: { ...b, walk: true, top: 'wood' } })))
      this.docks.push(b)
    } else this.joins.push({ b, from, to })
  }
}

/** a hole in the land that goes down to the water has sand round it too */
function lagoons(floors: Plate[]): { holes?: Line[] } {
  const holes = floors.flatMap((q) => (q.holes ?? []).filter((o) => !floors.some((f) => f !== q && onTop(f, ...middle(o))))).map((o) => inner(new Flat(o), 1.1)).filter((p) => p.length > 5)
  return holes.length ? { holes } : {}
}
