// a round of the game the way Play it plays it. the python the page writes does the same with the game's own library, so the numbers in here are the ones from minigame.py.
// nothing in here knows a browser
import { allThens, GOES, HARM, jobOf, rulesOf, usesSpace, type Job, type Then } from './jobs.ts'
import { along, barOf, base, squareAt, squaresOf, type Area, type Kept, type Thing } from './kept.ts'
import type { Size } from './edit.ts'
import { step, STEP, type Room } from './walk.ts'

/** how far down on the ground two things still touch, and how much of Thor something in the air hits */
export const DEEP = 22, HEAD = 60, OVER = 30
const JUMP = { high: 70, secs: 0.7 }, REACH = 46, STAND = 16, FOOT = 14
const HOPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const WAYS = ['1,0', '1,1', '0,1', '-1,1', '-1,0', '-1,-1', '0,-1', '1,-1']

type Trip = { x: number; y: number; z: number; ax: number; ay: number; az: number; high: number; secs: number; gone: number; then?: () => void }
export type Body = {
  t: Thing; x: number; y: number; z: number; w: number; h: number; angle: number
  seen: boolean; gone: boolean
  /** who has it on his head, and what he has there */
  on: Body | null; has: Body | null
  say: { text: string; look?: Thing; until: number } | null
  wish: string | null
  /** which point of its line it goes to, and which way */
  leg: number; way: number; walked: number; faces: number
  trip: Trip | null; air: number; jumps: { gone: number } | null
  clock: number; beats: number[]; shakes: number
  /** how much is in a bar, 0 to 100 */
  value: number
}
export type Float = { text: string; x: number; y: number; at: number; tone: 'good' | 'bad' | 'plain' }

/** what the stars are for when nobody said it */
export function starsOf(k: Kept): [number, number, number] {
  const { stars, done } = k.rules ?? {}, gives = k.things.map((t) => ({ t, n: allThens(t).filter((a) => a.do === 'point').reduce((n, a) => n + (a.n ?? 1), 0) })).filter((o) => o.n > 0)
  if (stars) return stars
  const once = gives.every(({ t }) => rulesOf(t).some((r) => r.then.some((a) => a.do === 'gone' || (a.do === 'take' && !a.more))) && !jobOf(t, 'wants')), all = done ?? (once && gives.length ? gives.reduce((n, o) => n + o.n, 0) : 0), most = Math.max(1, ...gives.map((o) => o.n))
  return all ? [Math.max(1, Math.ceil(all / 3)), Math.max(1, Math.ceil((all * 2) / 3)), all] : [5 * most, 10 * most, 20 * most]
}
/** what could end it. a game with none of it goes on forever */
export const pointsIn = (k: Kept): boolean => k.things.some((t) => allThens(t).some((a) => a.do === 'point'))
/** Space is free for a jump */
export const jumps = (k: Kept): boolean => { const me = k.things.find((t) => t.kind === 'thor'); return !!me && !me.still && !usesSpace(k.things) }
/** Thor goes from square to square */
export const hops = (k: Kept): boolean => !!k.grid && k.things.some((t) => t.kind === 'thor' && t.squares)
export const ends = (k: Kept): boolean => !!(k.rules?.clock || k.rules?.done || (k.rules?.lives && k.things.some((t) => allThens(t).some((a) => a.do === 'heart')))) || k.things.some((t) => allThens(t).some((a) => a.do === 'win' || a.do === 'lose'))
/** how many hearts he has, or null when nothing can hurt him */
export const heartsOf = (k: Kept): number | null => k.rules?.lives ?? (k.things.some((t) => allThens(t).some((a) => a.do === 'heart')) ? 3 : null)

export class Round {
  time = 0
  score = 0
  streak = 0
  lives: number | null
  clock: number | null
  over: { title: string; won: boolean; stars: number } | null = null
  readonly bodies: Body[] = []
  readonly hero: Body | null = null
  /** what space is for right now */
  near: Body | null = null
  arrows: [number, number] = [0, 0]
  floats: Float[] = []
  /** what somebody hears right now. whoever plays it takes them out */
  heard: string[] = []
  /** the keys that are down, and where the mouse is */
  held = new Set<string>()
  mouse: { x: number; y: number } | null = null
  private grabbed: { b: Body; dx: number; dy: number } | null = null
  /** his hearts stay, so somebody can look at the end of his own game */
  mercy = false
  /** seconds until it starts */
  wait: number
  /** the things that fall together, and how long until they do it again */
  private rains: { all: Body[]; secs: number; left: number }[] = []
  /** he can't lose the next heart before this */
  private safe = 0
  private close = new Set<string>()
  private later: { at: number; go: () => void }[] = []
  private room: Room
  readonly rides: boolean
  readonly kept: Kept
  private readonly rand: () => number

  constructor(kept: Kept, floor: Area, size: Size, rand: () => number = Math.random, wait = 0) {
    this.kept = kept
    this.rand = rand
    this.wait = wait
    this.lives = heartsOf(kept)
    this.clock = kept.rules?.clock ?? null
    for (const t of kept.things) if (!t.off || t.does?.length) {
      const { w, h } = size(t), one = (): Body => ({ t, x: t.x, y: t.y, z: 0, w, h, angle: t.angle ?? 0, seen: !t.later, gone: false, on: null, has: null, say: null, wish: null, leg: 0, way: 1, walked: 0, faces: 2, trip: null, air: 0, jumps: null, clock: 0, beats: rulesOf(t, 'every').map((r) => r.secs ?? 3), shakes: 0, value: jobOf(t, 'holds')?.start ?? 0 }), b = one(), falls = jobOf(t, 'falls')
      this.bodies.push(b)
      if (t.kind === 'thor') this.hero = b
      if (falls?.many) { const all = [b, ...Array.from({ length: falls.many - 1 }, one)]; this.bodies.push(...all.slice(1)); this.rains.push({ all, secs: falls.secs, left: 0 }) }
    }
    this.rides = !!this.hero && !!jobOf(this.hero.t, 'line')
    this.room = { floor, walls: [] }
    this.walls()
    if (this.hero && hops(kept)) { const { x, y } = this.square(this.hero.x, this.hero.y); this.hero.x = x; this.hero.y = y }
    for (const r of this.rains) this.rain(r)
    for (const b of this.bodies) { this.falls(b); if (jobOf(b.t, 'wants')) this.asks(b) }
  }

  // ---- who is who ----

  /** all of the same ones, like every egg when a job says egg */
  same(id: string | undefined): Body[] {
    const t = id && this.kept.things.find((o) => o.id === id)
    return t ? this.bodies.filter((b) => b.t.kind !== 'thor' && base(b.t.name) === base(t.name)) : []
  }
  private is = (b: Body, id: string | undefined) => { const t = id && this.kept.things.find((o) => o.id === id); return !!t && base(t.name) === base(b.t.name) }
  private there = (b: Body) => !b.gone && b.seen && !b.on

  /** what he can't walk through right now */
  private walls() {
    this.room.walls = [...this.kept.walls, ...this.bodies.filter((b) => this.there(b) && jobOf(b.t, 'stops')).map((b) => ({ x: b.x - b.w / 2, y: b.y - FOOT, w: b.w, h: FOOT }))]
  }
  /** he's next to something nothing can hurt him behind */
  get hidden(): boolean { const me = this.hero; return !!me && this.bodies.some((b) => this.there(b) && jobOf(b.t, 'hides') && Math.hypot(b.x - me.x, b.y - me.y) < b.w / 2 + 20) }

  /** they come together. who is high enough jumps over it, and what hangs over the floor counts when it looks like it */
  touches(a: Body, b: Body): boolean {
    const up = a.y - a.z - b.y + b.z, wide = (a.t.kind === 'thor' ? 16 : a.w) + b.w
    return this.there(a) && this.there(b) && Math.abs(a.x - b.x) * 2 < wide && up > -OVER && up < HEAD && (Math.abs(a.y - b.y) < DEEP || Math.min(a.y, b.y) < this.room.floor.y)
  }
  /** true once, in the moment they come together */
  private meets(a: Body, b: Body): boolean {
    const key = `${a.t.id} ${b.t.id}`, now = this.touches(a, b), fresh = now && !this.close.has(key)
    if (now) this.close.add(key); else this.close.delete(key)
    return fresh
  }

  // ---- what happens ----

  private float(text: string, b: Body, tone: Float['tone']) { this.floats = [...this.floats.filter((f) => this.time - f.at < 1.2), { text, x: b.x, y: b.y - b.z - Math.min(b.h, 80), at: this.time, tone }] }
  /** a star is for points. a game that has none counts the hearts that are left */
  private stars(): number {
    const { kept, lives } = this, all = heartsOf(kept)
    return pointsIn(kept) ? starsOf(kept).filter((g) => this.score >= g).length : lives === null || !all ? 3 : Math.max(1, Math.floor((3 * lives) / all))
  }
  private finish(title: string, won: boolean) {
    if (this.over) return
    this.over = { title, won, stars: won ? this.stars() : 0 }
    this.heard.push(won ? 'win' : 'wrong')
  }
  /** the middle of the square something stands on */
  private square(x: number, y: number) { const g = this.kept.grid!, { i, j } = squareAt(g, this.room.floor, x, y); return squaresOf(g, this.room.floor)[j * g.across + i] }
  private somewhere(): { x: number; y: number } {
    const f = this.room.floor, { grid } = this.kept
    if (grid) { const all = squaresOf(grid, f); return all[Math.min(all.length - 1, Math.floor(this.rand() * all.length))] }
    return { x: Math.round(f.x + 20 + this.rand() * Math.max(0, f.w - 40)), y: Math.round(f.y + 8 + this.rand() * Math.max(0, f.h - 12)) }
  }
  /** all of them come down in the same moment, every one on a square of its own, so the ones that are left are safe */
  private rain(r: { all: Body[]; secs: number; left: number }) {
    const { grid } = this.kept, f = this.room.floor, spots = grid ? squaresOf(grid, f) : []
    r.left = r.secs
    r.all.forEach((b, i) => {
      if (grid) { const at = spots.length ? spots.splice(Math.min(spots.length - 1, Math.floor(this.rand() * spots.length)), 1)[0] : null; if (!at) { b.seen = false; return } b.x = at.x; b.y = at.y }
      else { b.x = Math.round(f.x + 20 + (((i + this.rand()) / r.all.length) % 1) * Math.max(0, f.w - 40)); b.y = b.t.y }
      b.seen = true
      b.z = 320
      this.toss(b, b.x, b.y, 0, r.secs, 0, () => this.lands(b))
    })
  }
  /** more or less in a bar. it says so in the moment it's full or empty */
  private fill(b: Body, much: number) {
    const was = b.value
    b.value = Math.max(0, Math.min(100, was + much))
    if (b.value === 100 && was < 100) for (const r of rulesOf(b.t, 'full')) this.does(b, r.then)
    if (b.value === 0 && was > 0) for (const r of rulesOf(b.t, 'empty')) this.does(b, r.then)
  }
  private does(b: Body, all: Then[]) { for (const t of all) { if (this.over) return; this.one(b, t) } }
  private one(b: Body, t: Then) {
    const me = this.hero, to = this.same(t.to)
    if (t.do === 'point') { this.streak++; const won = (t.n ?? 1) * (this.streak >= 6 ? 3 : this.streak >= 3 ? 2 : 1); this.score += won; this.float(`+${won}`, b, 'good'); this.heard.push(`right ${Math.min(7, this.streak - 1)}`) }
    else if (t.do === 'heart') { /* whoever stays in the fire gets burned again */ if (me) this.close.delete(`${me.t.id} ${b.t.id}`); if (this.time < this.safe) return; this.safe = this.time + 1; if (!this.mercy) this.lives = (this.lives ?? 3) - 1; this.wrong(b); this.heard.push('wrong') }
    else if (t.do === 'sound') this.heard.push(t.say || 'cork_pop')
    else if (t.do === 'fill') for (const o of this.same(barOf(this.kept, b.t, t))) this.fill(o, t.n ?? 10)
    else if (t.do === 'door') { const [o] = to; if (me && o) { me.x = o.x; me.y = o.y; me.trip = null; this.close.add(`${me.t.id} ${o.t.id}`) } }
    else if (t.do === 'into') { const o = to.find((x) => x !== b && !this.there(x)) ?? to.find((x) => x !== b); if (o) { o.x = b.x; o.y = b.y; o.z = b.z; o.gone = false; o.seen = true; b.seen = false } }
    else if (t.do === 'home') { if (me) { me.x = me.t.x; me.y = me.t.y; me.leg = 0; me.way = 1 } }
    else if (t.do === 'gone') b.gone = true
    else if (t.do === 'again' && jobOf(b.t, 'falls')?.many) { b.trip = null; b.seen = false }
    else if (t.do === 'again') { b.x = b.t.x; b.y = b.t.y; b.z = 0; b.leg = 0; b.way = 1; b.trip = null; this.falls(b) }
    else if (t.do === 'else') { b.trip = jobOf(b.t, 'falls') ? b.trip : null; Object.assign(b, this.somewhere()) }
    else if (t.do === 'take') this.takes(b, !!t.more)
    else if (t.do === 'say') b.say = { text: t.say || '...', until: this.time + 2 }
    else if (t.do === 'show') for (const o of to) o.seen = true
    else if (t.do === 'hide') for (const o of to) o.seen = false
    else if (t.do === 'fly') { const [o] = to.filter((o) => o !== b); if (o) this.toss(b, o.x, o.y, o.z, 0.5, 60) }
    else if (t.do === 'jump') this.jump()
    else if (t.do === 'win') this.finish('You did it!', true)
    else if (t.do === 'lose') { if (this.mercy) this.wrong(b); else this.finish('Game over!', false) }
  }
  private wrong(b: Body) { this.streak = 0; b.shakes = this.time + 0.4 }
  private takes(b: Body, more: boolean) {
    const me = this.hero
    if (!me || me.has) return
    let it = b
    if (more) { it = { ...b, t: { ...b.t, does: undefined }, say: null, beats: [] }; this.bodies.push(it) }
    it.trip = null
    it.on = me
    me.has = it
  }
  private toss(b: Body, x: number, y: number, z: number, secs: number, high: number, then?: () => void) { b.trip = { x, y, z, ax: b.x, ay: b.y, az: b.z, high, secs, gone: 0, then } }
  /** what he carries flies over there and is gone */
  private gives(to: Body) {
    const me = this.hero!, it = me.has!
    me.has = null
    it.on = null
    it.x = me.x; it.y = me.y; it.z = me.z + HEAD
    this.toss(it, to.x, to.y, 0, 0.3, 40, () => { it.gone = true })
  }
  private asks(b: Body) {
    const all = jobOf(b.t, 'wants')!.all.flatMap((id) => this.kept.things.find((t) => t.id === id) ?? [])
    if (!all.length || b.gone) return
    const it = all[Math.floor(this.rand() * all.length)]
    b.wish = base(it.name)
    b.say = { text: it.name.replace(/ \d+$/, ''), look: it, until: Infinity }
  }
  jump() { const me = this.hero; if (!me || this.over) return; if (!me.jumps && !me.z) me.jumps = { gone: 0 } }

  private falls(b: Body) {
    const j = jobOf(b.t, 'falls'), f = this.room.floor
    if (!j || b.gone || j.many) return
    if (j.any) { if (this.kept.grid) Object.assign(b, this.somewhere()); else b.x = Math.round(f.x + 20 + this.rand() * Math.max(0, f.w - 40)) }
    b.z = 320
    this.toss(b, b.x, b.y, 0, j.secs, 0, () => { this.lands(b); if (!b.on && !b.trip) this.falls(b) })
  }
  private lands(b: Body) { for (const r of rulesOf(b.t, 'lands')) this.does(b, r.then) }

  /** where Thor would go when nobody plays: to the next good thing, and away from what hurts. only for showing a game */
  think(): [number, number] {
    const me = this.hero
    if (!me || this.rides) return [0, 0]
    let best: Body | null = null, far = Infinity, bad: Body | null = null, close = 70
    for (const b of this.bodies) {
      if (b === me || !this.there(b)) continue
      const all = allThens(b.t), d = Math.hypot(b.x - me.x, b.y - me.y), hurts = all.some((t) => HARM.includes(t.do)) && !jobOf(b.t, 'wants')
      if (hurts) { if (d < close) { close = d; bad = b } continue }
      const takes = all.some((t) => t.do === 'take'), gives = !!jobOf(b.t, 'wants') || rulesOf(b.t, 'gets').length > 0, good = me.has ? gives : takes || all.some((t) => t.do === 'point' || t.do === 'win') && !gives
      if (good && d < far) { far = d; best = b }
    }
    if (this.near && (this.near === best || me.has)) this.press(' ')
    const go = (d: number) => (Math.abs(d) < 6 ? 0 : Math.sign(d))
    if (bad) return [go(me.x - bad.x) || 1, go(me.y - bad.y)]
    return best ? [go(best.x - me.x), go(best.y - me.y)] : [0, 0]
  }

  // ---- the hands ----

  press(key: string) {
    if (this.over || this.wait > 0) return
    const b = this.near, me = this.hero
    for (const o of [...this.bodies]) if (o === me || this.there(o)) for (const r of rulesOf(o.t, 'key')) if ((r.key ?? ' ') === key) this.does(o, r.then)
    if (me && HOPS[key] && hops(this.kept)) return this.hop(me, HOPS[key])
    if (key !== ' ') return
    if (b && !this.rides) return this.use(b)
    if (me?.has && !this.rides) { const it = me.has; me.has = null; it.on = null; it.x = me.x; it.y = me.y; it.z = 0; it.gone = !it.t.does; return }
    if (jumps(this.kept)) this.jump()
  }
  /** one square further, unless there's a wall or the end of the floor */
  private hop(me: Body, [dx, dy]: [number, number]) {
    const g = this.kept.grid!, f = this.room.floor, { i, j } = squareAt(g, f, me.trip?.x ?? me.x, me.trip?.y ?? me.y), [a, b] = [i + dx, j + dy]
    if (a < 0 || b < 0 || a >= g.across || b >= g.down) return
    const { x, y } = squaresOf(g, f)[b * g.across + a]
    if (this.room.walls.some((w) => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h)) return
    me.faces = WAYS.indexOf(`${dx},${dy}`)
    me.walked += 12
    this.toss(me, x, y, 0, 0.12, 0)
  }
  /** the mouse goes down on something he can hold */
  grab(b: Body, at: { x: number; y: number }) { if (!this.over && this.wait <= 0 && jobOf(b.t, 'drag') && this.there(b)) this.grabbed = { b, dx: b.x - at.x, dy: b.y - at.y } }
  letGo() { this.grabbed = null }
  click(b: Body) {
    if (this.over || this.wait > 0 || !this.there(b)) return
    for (const r of rulesOf(b.t, 'click')) this.does(b, r.then)
  }
  private use(b: Body) {
    const me = this.hero!, w = jobOf(b.t, 'wants'), it = me.has
    if (it && w && b.wish) {
      const right = base(it.t.name) === b.wish
      this.gives(b)
      if (!right) { this.wrong(b); return this.does(b, w.wrong) }
      b.say = null
      b.wish = null
      this.does(b, w.then)
      this.later.push({ at: this.time + 1, go: () => this.asks(b) })
      return
    }
    const got = it && rulesOf(b.t, 'gets').filter((r) => this.is(it, r.of))
    if (got && got.length) { this.gives(b); for (const r of got) this.does(b, r.then); return }
    if (it && !rulesOf(b.t, 'space').length) return this.wrong(b)
    for (const r of rulesOf(b.t, 'space')) this.does(b, r.then)
  }
  /** can somebody press space next to it */
  private used = (b: Body) => this.there(b) && !b.trip && (rulesOf(b.t, 'space').length > 0 || rulesOf(b.t, 'gets').length > 0 || !!jobOf(b.t, 'wants'))

  // ---- a sixtieth of a second ----

  step(dt = STEP) {
    this.floats = this.floats.filter((f) => this.time - f.at < 1.2)
    if (this.over) return
    if (this.wait > 0) { this.wait -= dt; return }
    this.time += dt
    const me = this.hero, due = this.later.filter((l) => l.at <= this.time)
    if (due.length) { this.later = this.later.filter((l) => l.at > this.time); for (const l of due) l.go() }
    for (const b of this.bodies) if (!b.gone && !b.on) {
      const j = jobOf(b.t, 'blinks')
      if (j) { b.clock += dt; const long = b.seen ? j.on : j.off; if (b.clock >= long) { b.clock -= long; b.seen = !b.seen } }
      rulesOf(b.t, 'every').forEach((r, i) => { b.beats[i] -= dt; if (b.beats[i] <= 0) { b.beats[i] += r.secs ?? 3; if (b.seen) this.does(b, r.then) } })
    }
    for (const b of this.bodies) { const j = jobOf(b.t, 'holds'); if (j && !b.gone) this.fill(b, (j.key && this.held.has(j.key) ? j.up : j.down) * dt) }
    for (const r of this.rains) { r.left -= dt; if (r.left <= 0) this.rain(r) }
    if (this.grabbed && this.mouse) { const { b, dx, dy } = this.grabbed; b.trip = null; b.x = this.mouse.x + dx; b.y = this.mouse.y + dy }
    if (me && !this.rides) {
      const [dx, dy] = hops(this.kept) ? [0, 0] : this.arrows
      if (dx || dy) { const to = step(this.room, me, dx, dy, me.t.speed), far = Math.hypot(to.x - me.x, to.y - me.y); me.faces = WAYS.indexOf(`${dx},${dy}`); me.walked = far > 0.05 ? me.walked + far : 0; me.x = to.x; me.y = to.y } else me.walked = 0
      let best = Infinity
      this.near = null
      for (const b of this.bodies) { if (b === me || !this.used(b)) continue; const far = Math.hypot(b.x - me.x, b.y + STAND - me.y); if (far < Math.max(REACH, b.w / 2 + 30) && far < best) { best = far; this.near = b } }
    }
    for (const b of this.bodies) this.moves(b, dt)
    if (me) for (const b of this.bodies) if (jobOf(b.t, 'with') && !b.on) { b.x = me.x + b.t.x - me.t.x; b.y = me.y + b.t.y - me.t.y; b.z = me.z; b.angle = me.angle + (b.t.angle ?? 0) }
    this.walls()
    const { hidden } = this
    for (const b of this.bodies) {
      if (b === me) continue
      const touch = rulesOf(b.t, 'touch')
      if (me && touch.length && this.meets(me, b)) for (const r of touch) if (!(hidden && r.then.some((t) => HARM.includes(t.do)))) this.does(b, r.then)
      for (const r of rulesOf(b.t, 'meets')) for (const o of this.same(r.of)) if (o !== b && this.meets(b, o)) this.does(b, r.then)
      if (this.over) return
    }
    const { done } = this.kept.rules ?? {}
    if (done && this.score >= done) this.finish('You did it!', true)
    if (this.lives !== null && this.lives <= 0) this.finish('Game over!', false)
    if (this.clock !== null && !this.over) { this.clock -= dt; if (this.clock <= 0) { this.clock = 0; this.finish('Time!', !this.late()) } }
  }

  /** the time is up before he got where he had to go. with points it's over either way, and the points say how good it was */
  private late() { return !pointsIn(this.kept) && this.kept.things.some((t) => allThens(t).some((a) => a.do === 'win')) }

  private moves(b: Body, dt: number) {
    if (b.jumps) { b.jumps.gone += dt; const k = Math.min(1, b.jumps.gone / JUMP.secs); b.z = JUMP.high * 4 * k * (1 - k); if (k === 1) { b.jumps = null; b.z = 0 } }
    if (b.say && this.time >= b.say.until) b.say = null
    if (b.on) { b.x = b.on.x; b.y = b.on.y; b.z = b.on.z + HEAD; return }
    if (b.gone) return
    if (b.trip) {
      const t = b.trip
      t.gone += dt
      const k = Math.min(1, t.gone / t.secs)
      b.x = t.ax + (t.x - t.ax) * k
      b.y = t.ay + (t.y - t.ay) * k
      b.z = t.az + (t.z - t.az) * k + t.high * 4 * k * (1 - k)
      if (k === 1) { b.trip = null; t.then?.() }
      return
    }
    const spin = jobOf(b.t, 'spins'), go = b.t.does?.find((j) => GOES.includes(j.how)), me = this.hero
    if (spin) b.angle += (360 / spin.secs) * dt
    if (go?.how === 'line') this.along(b, go, dt)
    else if ((go?.how === 'after' || go?.how === 'away') && me && b.seen) {
      const dx = me.x - b.x, dy = me.y - b.y, far = Math.hypot(dx, dy), f = this.room.floor
      if (go.how === 'after') { const s = Math.min(far, go.fast * dt); if (far > 1) { b.x += (dx / far) * s; b.y += (dy / far) * s } }
      else if (far < 110 && far > 0) { b.x = Math.max(f.x + 10, Math.min(f.x + f.w - 10, b.x - (dx / far) * go.fast * dt)); b.y = Math.max(f.y, Math.min(f.y + f.h, b.y - (dy / far) * go.fast * dt)) }
    }
  }
  /** a bit further on its line. at the end it comes back, starts again or stays */
  private along(b: Body, j: Extract<Job, { how: 'line' }>, dt: number) {
    const all: [number, number][] = [[b.t.x, b.t.y], ...j.to], at = b.leg + b.way, to = all[at], bar = j.by ? this.same(j.by)[0] : undefined
    if (bar) {
      const [x, y] = along(all, bar.value / 100)
      if (b === this.hero && Math.abs(x - b.x) > 0.05) { b.faces = x < b.x ? 4 : 0; b.walked += Math.abs(x - b.x) } else if (b === this.hero) b.walked = 0
      b.x = x
      b.y = y
      return
    }
    if (!to) return
    const dx = to[0] - b.x, dy = to[1] - b.y, far = Math.hypot(dx, dy), s = j.fast * dt
    if (b === this.hero && far > 0.5) b.angle = (Math.atan2(dx < 0 ? -dy : dy, Math.abs(dx)) * 180) / Math.PI, (b.faces = dx < 0 ? 4 : 0)
    if (far > s) { b.x += (dx / far) * s; b.y += (dy / far) * s; return }
    b.x = to[0]
    b.y = to[1]
    b.leg = at
    if (b.way < 0 ? at > 0 : at < all.length - 1) return
    if (b.way > 0) { this.lands(b); if (b.gone || b.leg !== at) return }
    if (j.end === 'stay') { b.leg = all.length + 5; return }
    if (j.end === 'again') { b.x = all[0][0]; b.y = all[0][1]; b.leg = 0; return }
    b.way = -b.way
  }
}
