import { H, W } from '../../paint/stage.ts'
import { BUILDS, Dark } from './dark.ts'
import { angleOf, area, around, areaOf, change, grouped, put, pulled, repeated, ropeOf, scaled, shift, snap, thingOf, turnedTo, twice, whatIs, type Guide, type Now, type Size } from './edit.ts'
import { behind, isFar } from './far.ts'
import { jobOf } from './jobs.ts'
import { floorOf, hangs, HIGH, lookOf, offOf, pieces, squareAt, squaresOf, WIDE, wideOf, type Area, type Kept, type Thing } from './kept.ts'
import { order, row } from './order.ts'
import { laid, type Pic, type Pictures } from './pictures.ts'
import { Round, type Body } from './playing.ts'
import { STEP } from './walk.ts'

// the screen of a minigame on one canvas, and the hands on it: choosing, moving, pulling, drawing a box, and Thor walking when somebody tries it

/** they hang over everything, also over the dark */
const sign = (t: Thing) => t.kind === 'words' || t.kind === 'button'
export type Tool = 'move' | 'box' | 'wall' | 'floor' | 'words' | 'line' | 'put'
export type Told = {
  /** what's there while somebody still moves something, and once more when he lets go */
  now(n: Now, done: boolean): void
  pick(ids: string[]): void
  /** he pulled a copy off these with Alt, so the next one with Ctrl D goes just as far */
  twin?(from: string[], to: string[]): void
  /** a box somebody pulled with one of the tools. a click alone has no size */
  drew(tool: Tool, a: Area, clicked: boolean): void
  menu(x: number, y: number, id: string | null): void
  open(id: string): void
  view(zoom: number, whole: boolean): void
  over(at: { x: number; y: number } | null): void
  /** somebody is inside of a group now, and out of it with null */
  into(group: string | null): void
  /** the round he plays is over, or it's one he stopped */
  ended(r: Round): void
  /** a sound of the game */
  hear?(say: string): void
  /** somebody pulled a line from here to there */
  line?(from: P, to: P): void
}
type Hold =
  | { how: 'look'; x: number; y: number; from: { x: number; y: number }; right: boolean; moved: boolean }
  | { how: 'move'; x: number; y: number; from: Now; ids: string[]; box: Area; click: string; more: boolean; copy: boolean; moved: boolean }
  | { how: 'row'; from: Now; id: string; box: Area; gx: number; gy: number; x: number; y: number; made: { now: Now; ids: string[] } | null; moved: boolean }
  | { how: 'pull'; from: Now; id: string; box: Area; gx: number; gy: number; x: number; y: number; turn: number; moved: boolean }
  | { how: 'turn'; from: Now; id: string; x: number; y: number; off: number; moved: boolean }
  | { how: 'point'; from: Now; id: string; i: number; fresh: boolean; moved: boolean; x: number; y: number }
  | { how: 'new'; x: number; y: number; tool: Tool; to: Area | null; moved: boolean }
  | { how: 'many'; x: number; y: number; to: Area | null; had: string[]; moved: boolean }

const INK = '#f7ead0', DARK = '#0b1a22', GOLD = '#f0bd5c', TEAL = '#8fdcc6', RED = '#f7a58c'
export const FACE = '16px Deckhand, monospace'
/** Thor's sheet, and how far he goes in one round of his walk */
const CELL = { w: 72, h: 78, tall: 67, wide: 34, foot: 74 }, ROUND = 62
/** a sky or a floor full of tiles. somebody who starts to pull on it wants to choose several, and not the sky */
const wide = (a: Area) => a.w * a.h > W * H * 0.22
const GRAB = 7
/** how long one number of 3 2 1 stays */
const BEAT = 0.7
type P = { x: number; y: number }
const spun = ({ x, y }: P, m: P, deg: number): P => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return { x: m.x + (x - m.x) * c - (y - m.y) * s, y: m.y + (x - m.x) * s + (y - m.y) * c } }
const middle = (a: Area): P => ({ x: a.x + a.w / 2, y: a.y + a.h / 2 })
/** a handle of what's chosen: a side or a corner, the knob that turns it, or a point of its line */
type Grip = { id: string; gx: number; gy: number; turn?: true; point?: number; fresh?: true; /** the side of a picture: more of the same next to it */ row?: true }

export class Board {
  now!: Now
  picked: string[] = []
  tool: Tool = 'move'
  may = true
  /** the picture behind everything, and if somebody painted it. then its pieces are in it already */
  back: CanvasImageSource | null = null
  painted = false
  lit: string | null = null
  zoom = 1
  x = 0
  y = 0
  private whole = true
  private hold: Hold | null = null
  /** where the mouse is in the picture, and null when it isn't on it */
  mouse: { x: number; y: number } | null = null
  private guides: Guide[] = []
  private hover: Grip | null = null
  /** what hangs on the mouse until somebody puts it down */
  brings: Omit<Thing, 'id'> | null = null
  /** copies nobody made yet */
  ghosts: Now | null = null
  /** the group somebody opened with a double click */
  inside: string | null = null
  private space = false
  private dirty = 0
  round: Round | null = null
  private down = new Set<string>()
  private loop = 0
  private readonly ctx: CanvasRenderingContext2D
  private readonly end: (() => void)[] = []

  readonly canvas: HTMLCanvasElement
  private readonly pics: Pictures
  private readonly tell: Told

  constructor(canvas: HTMLCanvasElement, pics: Pictures, tell: Told) {
    this.canvas = canvas
    this.pics = pics
    this.tell = tell
    this.ctx = canvas.getContext('2d')!
    const on = <K extends keyof HTMLElementEventMap>(name: K, f: (e: HTMLElementEventMap[K]) => void) => { canvas.addEventListener(name, f, { passive: false }); this.end.push(() => canvas.removeEventListener(name, f)) }
    on('pointerdown', (e) => this.press(e))
    on('pointermove', (e) => this.moves(e))
    on('pointerup', (e) => this.lets(e))
    on('pointercancel', () => { this.hold = null; this.guides = []; this.draw() })
    on('pointerleave', () => { this.mouse = null; this.hover = null; this.tell.over(null); this.draw() })
    on('wheel', (e) => this.wheel(e))
    on('contextmenu', (e) => e.preventDefault())
    on('dblclick', (e) => {
      if (!this.may || this.round || this.tool !== 'move') return
      const p = this.to(e), g = this.handle(p), id = this.at(p)[0]
      // a point of a line goes away again, and a double click on a group goes inside
      if (g?.point !== undefined && !g.fresh) { const t = thingOf(this.now, g.id)!, line = jobOf(t, 'line')!; if (line.to.length > 1) this.tell.now(change(this.now, [g.id], { does: t.does!.map((j) => (j === line ? { ...line, to: line.to.filter((_, i) => i !== g.point) } : j)) }), true); return }
      const group = id ? this.groupOf(id) : undefined
      if (group && this.inside !== group) { this.inside = group; this.tell.into(group); return this.tell.pick([id]) }
      if (id) this.tell.open(id)
    })
    const sizes = new ResizeObserver(() => this.sizes())
    sizes.observe(canvas)
    this.end.push(() => sizes.disconnect())
    pics.told = () => this.draw()
    void document.fonts?.load(FACE).then(() => this.draw())
  }
  close() { this.end.forEach((f) => f()); cancelAnimationFrame(this.dirty); cancelAnimationFrame(this.loop); this.pics.told = () => {} }

  // ---- where the screen lies ----

  private sizes() {
    const { clientWidth: w, clientHeight: h } = this.canvas, dots = devicePixelRatio || 1
    if (!w || !h) return
    this.canvas.width = Math.round(w * dots)
    this.canvas.height = Math.round(h * dots)
    if (this.whole) this.fit()
    else this.draw()
  }
  private get wide() { return this.now ? wideOf(this.now.kept) : WIDE }
  /** all of the screen, as big as it gets. a long game shows one screen of it, and a bit of the next one */
  fit(screen = 0) {
    const { clientWidth: w, clientHeight: h } = this.canvas, long = this.wide > WIDE && !this.round
    this.zoom = Math.max(0.2, Math.min((w - 28) / (WIDE * (long ? 1.15 : 1)), (h - 28) / HIGH))
    this.x = long ? Math.round(14 - Math.min(screen * WIDE * this.zoom, Math.max(0, this.wide * this.zoom - w + 28))) : Math.round((w - WIDE * this.zoom) / 2)
    this.y = Math.round((h - HIGH * this.zoom) / 2)
    this.whole = true
    this.tell.view(this.zoom, true)
    this.draw()
  }
  /** a spot of the canvas stays where it is while everything around it grows. without one it's the middle */
  zoomBy(k: number, at = { x: this.canvas.clientWidth / 2, y: this.canvas.clientHeight / 2 }) {
    const to = Math.max(0.3, Math.min(12, this.zoom * k))
    this.x = at.x - ((at.x - this.x) / this.zoom) * to
    this.y = at.y - ((at.y - this.y) / this.zoom) * to
    this.zoom = to
    this.moved()
  }
  private moved() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    this.x = Math.max(60 - this.wide * this.zoom, Math.min(w - 60, this.x))
    this.y = Math.max(60 - HIGH * this.zoom, Math.min(h - 60, this.y))
    this.whole = false
    this.tell.view(this.zoom, false)
    this.draw()
  }
  private wheel(e: WheelEvent) {
    e.preventDefault()
    const r = this.canvas.getBoundingClientRect(), at = { x: e.clientX - r.left, y: e.clientY - r.top }
    // two fingers on a touchpad come in small steps and sideways too, and a wheel only in big ones
    if (e.ctrlKey || (!e.deltaX && Math.abs(e.deltaY) >= 50 && !e.shiftKey)) return this.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey && Math.abs(e.deltaY) < 50 ? 0.01 : 0.0016)), at)
    this.x -= e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX
    this.y -= e.shiftKey && !e.deltaX ? 0 : e.deltaY
    this.moved()
  }
  to(e: { clientX: number; clientY: number }) { const r = this.canvas.getBoundingClientRect(); return { x: (e.clientX - r.left - this.x) / this.zoom + (this.round ? this.cam : 0), y: (e.clientY - r.top - this.y) / this.zoom } }

  // ---- how big everything is ----

  /** the picture of a thing, and which part of it when it's in the middle of a move */
  private pic(t: Thing): Pic | null {
    const look = lookOf(t, this.art)
    return !look || t.kind === 'thor' ? null : this.pics.of(t.kind === 'who' ? 'who' : 'thing', look)
  }
  art: Record<string, unknown> = {}
  size: Size = (t) => {
    const k = t.scale ?? 1
    if (t.kind === 'thor') return { w: CELL.wide * k, h: CELL.tall * k }
    if (t.kind === 'rope') { const a = areaOf(t, this.size); return { w: a.w, h: a.h } }
    if (t.kind === 'words' || t.kind === 'button') {
      this.ctx.save()
      this.ctx.font = FACE
      const w = this.ctx.measureText(t.text || t.name).width / 2, s = t.kind === 'words' ? (t.size ?? 1) : 1
      this.ctx.restore()
      return t.kind === 'words' ? { w: Math.max(6, w * s), h: 10 * s } : { w: w + 18, h: 26 }
    }
    const p = this.pic(t)
    return p ? { w: p.w * k, h: p.h * k } : { w: t.w, h: t.h }
  }
  natural(t: Thing): { w: number; h: number } | null { const p = this.pic(t); return p && { w: p.w, h: p.h } }
  private hidden(id: string) { const { kept } = this.now; return !!(kept.things.find((t) => t.id === id) ?? kept.walls.find((w) => w.id === id))?.off }
  private held(id: string) { const { kept } = this.now; return !!(kept.things.find((t) => t.id === id) ?? kept.walls.find((w) => w.id === id))?.held }
  /** from the back to the front, like the game draws them */
  order(): Thing[] { return order(this.now.kept.things) }
  groupOf(id: string): string | undefined { const { kept } = this.now; return (kept.things.find((t) => t.id === id) ?? kept.walls.find((w) => w.id === id))?.group }
  /** all of its group, unless somebody is inside of it already */
  all(id: string): string[] {
    const g = this.groupOf(id), { kept } = this.now
    return !g || g === this.inside ? [id] : [...kept.things, ...kept.walls].filter((o) => o.group === g).map((o) => o.id)
  }
  /** everything under a spot, from the front to the back */
  at({ x, y }: { x: number; y: number }): string[] {
    // something thin can be hit from a bit further away
    const near = (n: number) => Math.max(3, 8 - (n * this.zoom) / 2) / this.zoom, on = (a: Area, deg = 0) => { const p = deg ? spun({ x, y }, middle(a), -deg) : { x, y }, nx = near(a.w), ny = near(a.h); return p.x >= a.x - nx && p.x <= a.x + a.w + nx && p.y >= a.y - ny && p.y <= a.y + a.h + ny }, ok = (id: string) => !this.hidden(id) && !this.held(id), { kept, place } = this.now
    const out = this.order().reverse().filter((t) => ok(t.id) && (t.kind === 'rope' ? toRope({ x, y }, ropeOf(t)) < t.w / 2 + 6 / this.zoom : on(areaOf(t, this.size), t.angle))).map((t) => t.id)
    for (const w of [...kept.walls].reverse()) if (ok(w.id) && on(w)) out.push(w.id)
    const f = floorOf(kept, place), edge = 5 / this.zoom
    if (on(f) && (Math.min(Math.abs(x - f.x), Math.abs(x - f.x - f.w)) < edge || Math.min(Math.abs(y - f.y), Math.abs(y - f.y - f.h)) < edge)) out.push('floor')
    if (!this.painted) for (const p of pieces(place, offOf(kept)).reverse()) { const q = p.turn ? spun({ x, y }, middle(p), -p.turn) : { x, y }; if (p.kind === 'box' ? on(p, p.turn) : ((q.x - p.x - p.w / 2) / (p.w / 2)) ** 2 + ((q.y - p.y - p.h / 2) / (p.h / 2)) ** 2 <= 1) out.push(p.id) }
    return out
  }
  private pulls(id: string): 'all' | 'corners' | null {
    const t = thingOf(this.now, id)
    return !t ? 'all' : t.kind === 'thor' || t.kind === 'words' || t.kind === 'button' || t.kind === 'rope' || t.kind === 'light' ? null : this.pic(t) ? 'corners' : 'all'
  }
  /** the corner or the edge under a spot of the canvas. they lie outside, so there's always something left to grab in the middle */
  private handle(at: P): Grip | null {
    if (this.picked.length !== 1 || !this.may || this.tool !== 'move') return null
    const [id] = this.picked, how = this.pulls(id), a = area(this.now, id, this.size), own = thingOf(this.now, id)
    if (!a) return null
    // the points of its line, and the half ones between them that make a new one
    if (own && (own.kind === 'rope' || jobOf(own, 'line'))) for (const g of this.dots(own)) if (Math.hypot(at.x - g.x, at.y - g.y) * this.zoom < (g.fresh ? 9 : 11)) return { id, gx: 0, gy: 0, point: g.i, ...(g.fresh && { fresh: true as const }) }
    const deg = angleOf(this.now, id), p = deg ? spun(at, middle(a), -deg) : at
    if (this.turns(id)) { const k = this.knob(a); if (Math.hypot(p.x - k.x, p.y - k.y) * this.zoom < 11) return { id, gx: 0, gy: 0, turn: true } }
    if (!how) return null
    const out = 5 / this.zoom, grab = GRAB / this.zoom, l = a.x - out, r = a.x + a.w + out, t = a.y - out, b = a.y + a.h + out, close = (v: number, to: number) => Math.abs(v - to) <= grab
    for (const gx of [1, -1]) for (const gy of [1, -1]) if (close(p.x, gx > 0 ? r : l) && close(p.y, gy > 0 ? b : t)) return { id, gx, gy }
    const row = how === 'corners' && { row: true as const }
    if (row && deg) return null
    if (p.y > t && p.y < b) for (const gx of [1, -1]) if (close(p.x, (gx > 0 ? r : l) - (gx * out) / 2)) return { id, gx, gy: 0, ...row }
    if (p.x > l && p.x < r) for (const gy of [1, -1]) if (close(p.y, (gy > 0 ? b : t) - (gy * out) / 2)) return { id, gx: 0, gy, ...row }
    return null
  }

  private turns(id: string) { const t = thingOf(this.now, id); return t ? !['thor', 'button', 'bar', 'rope', 'light'].includes(t.kind) : whatIs(id) === 'piece' }
  private knob(a: Area): P { return { x: a.x + a.w / 2, y: a.y - 26 / this.zoom } }
  /** where the points of a line are, and a half one between two of them */
  private dots(t: Thing): (P & { i: number; fresh?: true })[] {
    // a line has its two ends, and its middle hangs as far as somebody pulls it
    if (t.kind === 'rope') { const p = ropeOf(t), at = (i: number, k: number) => ({ x: p[k][0], y: p[k][1], i }); return [at(0, 0), at(1, p.length - 1), at(2, (p.length - 1) / 2)] }
    const to = jobOf(t, 'line')?.to ?? [], all = [[t.x, t.y], ...to]
    return [...to.map(([x, y], i) => ({ x, y, i })), ...to.flatMap(([x, y], i) => (Math.hypot(x - all[i][0], y - all[i][1]) * this.zoom > 44 ? [{ x: (x + all[i][0]) / 2, y: (y + all[i][1]) / 2, i, fresh: true as const }] : []))]
  }

  // ---- the hands ----

  private press(e: PointerEvent) {
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    const p = this.to(e)
    this.canvas.setPointerCapture(e.pointerId)
    if (this.round && !e.button) { const b = this.hits(p); this.round.held.add('mouse'); this.down.add('mouse'); this.round.mouse = p; if (b) { this.round.grab(b, p); this.round.click(b) } return }
    if (e.button === 1 || e.button === 2 || this.space || this.round) { e.preventDefault(); this.hold = { how: 'look', x: e.clientX, y: e.clientY, from: { x: this.x, y: this.y }, right: e.button === 2, moved: false }; return this.cursor() }
    if (e.button) return
    const pull = this.handle(p)
    if (pull?.point !== undefined) { this.hold = { how: 'point', from: this.now, id: pull.id, i: pull.point, fresh: !!pull.fresh, x: p.x, y: p.y, moved: false }; return }
    if (pull?.turn) { const m = middle(area(this.now, pull.id, this.size)!); this.hold = { how: 'turn', from: this.now, id: pull.id, x: p.x, y: p.y, off: angleOf(this.now, pull.id) - (Math.atan2(p.y - m.y, p.x - m.x) * 180) / Math.PI, moved: false }; return }
    if (pull?.row) { this.hold = { how: 'row', from: this.now, id: pull.id, box: area(this.now, pull.id, this.size)!, gx: pull.gx, gy: pull.gy, x: p.x, y: p.y, made: null, moved: false }; return }
    if (pull) { this.hold = { how: 'pull', from: this.now, id: pull.id, box: area(this.now, pull.id, this.size)!, gx: pull.gx, gy: pull.gy, x: p.x, y: p.y, turn: angleOf(this.now, pull.id), moved: false }; return }
    if (this.tool !== 'move' && this.may) { this.hold = { how: 'new', x: p.x, y: p.y, tool: this.tool, to: null, moved: false }; return }
    const more = e.shiftKey || e.ctrlKey || e.metaKey, under = this.at(p), mine = under.find((id) => this.picked.includes(id)), id = !more && mine ? mine : under[0]
    const a = id && area(this.now, id, this.size), far = !!a && whatIs(id) === 'piece' && wide(a) && !this.picked.includes(id)
    if (id && !far && this.may) {
      const own = this.all(id), ids = more ? (this.picked.includes(id) ? this.picked : [...this.picked, ...own]) : this.picked.includes(id) ? this.picked : own
      this.again = !more && this.picked.length === own.length && this.picked.includes(id) && e.timeStamp - this.last > 400 ? under : []
      if (this.inside && this.groupOf(id) !== this.inside) { this.inside = null; this.tell.into(null) }
      this.hold = { how: 'move', x: p.x, y: p.y, from: this.now, ids, box: around(ids.map((i) => area(this.now, i, this.size)!).filter(Boolean)), click: id, more, copy: e.altKey, moved: false }
      if (!this.picked.includes(id) && !more) this.tell.pick(ids)
    } else {
      if (this.inside && !id) { this.inside = null; this.tell.into(null) }
      this.hold = { how: 'many', x: p.x, y: p.y, to: null, had: more ? this.picked : [], moved: false }
      if (!more && !id) this.tell.pick([])
    }
  }

  /** everything under a click on what was chosen already, so the next one behind it gets its turn */
  private again: string[] = []
  private last = 0

  private others(ids: string[]): Area[] {
    const { kept, place } = this.now, screen = { x: 0, y: 0, w: this.wide, h: HIGH }, f = floorOf(kept, place), line = { x: 0, y: place.line - offOf(kept).y, w: this.wide, h: 0 }
    return [screen, ...(ids.includes('floor') ? [] : [f]), ...(kept.scene ? [] : [line]), ...kept.things.filter((t) => !ids.includes(t.id) && !t.off).map((t) => areaOf(t, this.size)), ...kept.walls.filter((w) => !ids.includes(w.id)), ...(this.painted ? [] : pieces(place, offOf(kept)).filter((q) => !ids.includes(q.id)))]
  }

  private moves(e: PointerEvent) {
    const p = (this.mouse = this.to(e)), h = this.hold
    if (this.round) this.round.mouse = p
    this.tell.over(p)
    if (!h) {
      const next = this.round ? null : this.handle(p), b = this.round && this.hits(p), id = next ? null : b ? b.t.id : !this.round && this.tool === 'move' ? this.at(p)[0] : undefined, was = this.hover
      this.hover = next ?? (id ? { id, gx: 0, gy: 0 } : null)
      if (this.brings || was?.id !== this.hover?.id || was?.gx !== this.hover?.gx || was?.gy !== this.hover?.gy || was?.turn !== this.hover?.turn || was?.point !== this.hover?.point) this.draw()
      return this.cursor()
    }
    if (h.how === 'look') {
      if (!h.moved && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 4) return
      h.moved = true
      this.x = h.from.x + e.clientX - h.x
      this.y = h.from.y + e.clientY - h.y
      return this.moved()
    }
    if (!h.moved && Math.hypot(p.x - h.x, p.y - h.y) * this.zoom < (h.how === 'new' ? 3 : 4)) return
    const first = !h.moved, near = e.ctrlKey || e.metaKey ? 0 : 6 / this.zoom
    h.moved = true
    if (h.how === 'move') {
      if (first && h.copy) { const t = twice(h.from, h.ids, 0, 0); if (t.ids.length) { this.tell.twin?.(h.ids, t.ids); h.from = t.now; h.ids = t.ids; this.tell.pick(t.ids) } }
      else if (first && h.more) this.tell.pick(h.ids)
      let dx = p.x - h.x, dy = p.y - h.y
      // with shift it goes straight
      if (e.shiftKey && !h.more) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0 }
      // on squares somebody stands in the middle of one
      const { grid } = this.now.kept, one = grid && near && h.ids.length === 1 ? thingOf(h.from, h.ids[0]) : undefined
      if (grid && one && one.kind !== 'words' && one.kind !== 'button' && one.kind !== 'bar' && one.kind !== 'rope') {
        const f = floorOf(this.now.kept, this.now.place), x = one.x + dx, y = one.y + dy, { i, j } = squareAt(grid, f, x, y), to = squaresOf(grid, f)[j * grid.across + i]
        if (Math.abs(to.x - x) < f.w / grid.across && Math.abs(to.y - y) < f.h / grid.down) { this.guides = []; return this.tell.now(shift(h.from, h.ids, to.x - one.x, to.y - one.y), false) }
      }
      const s = snap({ ...h.box, x: h.box.x + dx, y: h.box.y + dy }, this.others(h.ids), near)
      this.guides = near ? s.guides : []
      return this.tell.now(shift(h.from, h.ids, Math.round(dx + s.dx), Math.round(dy + s.dy)), false)
    }
    if (h.how === 'point' && thingOf(h.from, h.id)!.kind === 'rope') {
      const t = thingOf(h.from, h.id)!, x = Math.max(0, Math.min(this.wide, Math.round(p.x))), y = Math.max(0, Math.min(HIGH, Math.round(p.y))), [ex, ey] = [t.x + (t.to?.[0] ?? 0), t.y + (t.to?.[1] ?? 0)], tied = [...(t.tied ?? ['', ''])] as [string, string]
      if (h.i === 2) { const sag = Math.round(p.y - (t.y + ey) / 2); return this.tell.now(change(h.from, [h.id], { sag: Math.abs(sag) < 4 ? undefined : sag }), false) }
      // an end that lands on something is tied to it and goes along with it
      const on = e.ctrlKey || e.metaKey ? undefined : this.at(p).find((id) => id !== h.id && whatIs(id) === 'thing')
      tied[h.i] = on ?? ''
      this.lit = on ?? null
      return this.tell.now(change(h.from, [h.id], { ...(h.i ? { to: [x - t.x, y - t.y] as [number, number] } : { x, y, to: [ex - x, ey - y] as [number, number] }), tied: tied.some(Boolean) ? tied : undefined }), false)
    }
    if (h.how === 'point') {
      // the end of a line never leaves the stage, or nobody can grab it any more
      p.x = Math.max(0, Math.min(this.wide, p.x)); p.y = Math.max(0, Math.min(HIGH, p.y))
      const t = thingOf(h.from, h.id)!, line = jobOf(t, 'line')!, at: [number, number] = [Math.round(p.x), Math.round(p.y)], prev = h.i ? line.to[h.i - 1] : [t.x, t.y], next = line.to[h.fresh ? h.i : h.i + 1]
      // straight on from the point before it or after it, when it's nearly that anyway
      for (const o of near ? [prev, next] : []) if (o) { if (Math.abs(at[0] - o[0]) < near) at[0] = o[0]; if (Math.abs(at[1] - o[1]) < near) at[1] = o[1] }
      const to = h.fresh ? [...line.to.slice(0, h.i), at, ...line.to.slice(h.i)] : line.to.map((q, i) => (i === h.i ? at : q))
      return this.tell.now(change(h.from, [h.id], { does: t.does!.map((j) => (j === line ? { ...line, to } : j)) }), false)
    }
    if (h.how === 'turn') {
      const m = middle(area(h.from, h.id, this.size)!), raw = (((Math.atan2(p.y - m.y, p.x - m.x) * 180) / Math.PI + h.off + 540) % 360) - 180, step = Math.round(raw / 15) * 15, deg = near && Math.abs(raw - step) < 4 ? step : Math.round(raw)
      return this.tell.now(turnedTo(h.from, h.id, deg), false)
    }
    if (h.how === 'row') {
      // as many as fit up to the hand, and they lie side by side
      const far = h.gx ? (p.x - h.x) * h.gx / h.box.w : (p.y - h.y) * h.gy / h.box.h, many = Math.min(60, Math.max(1, 1 + Math.round(far)))
      h.made = many > 1 ? repeated(h.from, [h.id], { many, x: h.gx * h.box.w, y: h.gy * h.box.h, circle: false, far: 0 }) : null
      this.ghosts = h.made?.now ?? null
      return this.draw()
    }
    if (h.how === 'pull' && h.turn) {
      // it gets pulled the way it's turned, and the side across from the hand stays where it is
      const t = thingOf(h.from, h.id)!, natural = this.natural(t), m = middle(h.box), a0 = spun({ x: h.x, y: h.y }, m, -h.turn), a1 = spun(p, m, -h.turn), a = pulled(h.box, h.gx, h.gy, a1.x - a0.x, a1.y - a0.y, !!natural || e.shiftKey), c = spun(middle(a), m, h.turn), b = { x: c.x - a.w / 2, y: c.y - a.h / 2, w: a.w, h: a.h }
      return this.tell.now(natural ? scaled(h.from, h.id, b, natural) : put(h.from, h.id, b), false)
    }
    if (h.how === 'pull') {
      const t = thingOf(h.from, h.id), natural = t && this.natural(t), keep = !!natural || e.shiftKey
      let a = pulled(h.box, h.gx, h.gy, p.x - h.x, p.y - h.y, keep)
      const s = keep ? { dx: 0, dy: 0 } : snap(a, this.others([h.id]), near, h.gx ? [h.gx < 0 ? 0 : 2] : [], h.gy ? [h.gy < 0 ? 0 : 2] : [])
      if (s.dx || s.dy) a = pulled(h.box, h.gx, h.gy, p.x - h.x + s.dx, p.y - h.y + s.dy)
      const next = natural ? scaled(h.from, h.id, a, natural) : put(h.from, h.id, a)
      this.now = next
      this.guides = near && !keep ? snap(area(next, h.id, this.size)!, this.others([h.id]), 0, h.gx ? [h.gx < 0 ? 0 : 2] : [], h.gy ? [h.gy < 0 ? 0 : 2] : []).guides : []
      return this.tell.now(next, false)
    }
    const from = { x: h.x, y: h.y, w: 0, h: 0 }
    let a = { x: Math.min(h.x, p.x), y: Math.min(h.y, p.y), w: Math.abs(p.x - h.x), h: Math.abs(p.y - h.y) }
    if (h.how === 'new') {
      const o = this.others([]), s0 = snap(from, o, near), s = snap({ x: p.x, y: p.y, w: 0, h: 0 }, o, near), x0 = h.x + s0.dx, y0 = h.y + s0.dy, x1 = p.x + s.dx, y1 = p.y + s.dy
      a = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }
      this.guides = near ? snap(a, o, 0, [0, 2], [0, 2]).guides : []
      h.to = a
    } else {
      h.to = a
      const hit = (b: Area) => b.x < a.x + a.w && b.x + b.w > a.x && b.y < a.y + a.h && b.y + b.h > a.y, { kept, place } = this.now
      const ids = [...kept.things.filter((t) => !t.off && !t.held && hit(areaOf(t, this.size))).map((t) => t.id), ...kept.walls.filter((w) => !w.off && !w.held && hit(w)).map((w) => w.id), ...(this.painted ? [] : pieces(place, offOf(kept)).filter((q) => hit(q) && !wide(q)).map((q) => q.id))]
      const all = [...new Set([...h.had, ...ids.flatMap((id) => this.all(id))])]
      if (all.join() !== this.picked.join()) this.tell.pick(all)
    }
    this.draw()
  }

  private lets(e: PointerEvent) {
    const h = this.hold
    this.hold = null
    this.guides = []
    if (this.round) { this.down.delete('mouse'); this.round.held.delete('mouse'); this.round.letGo() }
    if (!h) return
    if (h.how === 'point') this.lit = null
    if (h.how === 'row') { this.ghosts = null; if (h.made) { const ids = [h.id, ...h.made.ids]; this.tell.now(grouped(h.made.now, ids), true); this.tell.pick(ids) } this.cursor(); return this.draw() }
    if (h.how === 'new' && h.tool === 'line') { const p = this.to(e); this.tell.line?.({ x: h.x, y: h.y }, h.moved ? p : { x: h.x + 120, y: h.y }); this.cursor(); return this.draw() }
    this.last = e.timeStamp
    if (h.how === 'look') { if (!h.moved && h.right && !this.round) { const [id] = this.at(this.to(e)); if (id && !this.picked.includes(id)) this.tell.pick(this.all(id)); this.tell.menu(e.clientX, e.clientY, id ?? null) } }
    else if (h.how === 'new') this.tell.drew(h.tool, h.to ?? { x: h.x, y: h.y, w: 0, h: 0 }, !h.moved)
    else if (h.how === 'many') { if (!h.moved) { const [id] = this.at(this.to(e)), own = id ? this.all(id) : []; this.tell.pick(id ? (h.had.includes(id) ? h.had.filter((o) => !own.includes(o)) : [...h.had, ...own]) : h.had) } }
    else if (h.moved) this.tell.now(this.now, true)
    else if (h.how === 'move') {
      const own = this.all(h.click), next = this.again[this.again.indexOf(h.click) + 1]
      if (h.more) this.tell.pick(this.picked.includes(h.click) ? this.picked.filter((id) => !own.includes(id)) : h.ids)
      else if (this.picked.length > own.length) this.tell.pick(own)
      else if (next && whatIs(next) !== 'floor') this.tell.pick(this.all(next))
    }
    this.cursor()
    this.draw()
  }

  /** the space bar held down moves the view with any tool */
  hand(on: boolean) { this.space = on; this.cursor() }
  private cursor() {
    const h = this.hold, o = this.hover
    const lean = o?.turn || o?.point !== undefined ? 'grab' : o && (o.gx || o.gy) ? (o.gx && o.gy ? (o.gx === o.gy ? 'nwse-resize' : 'nesw-resize') : o.gx ? 'ew-resize' : 'ns-resize') : ''
    this.canvas.style.cursor = h?.how === 'look' ? 'grabbing' : this.round ? (o ? 'pointer' : 'default') : this.space ? 'grab' : this.tool === 'put' ? 'copy' : lean || (this.tool !== 'move' && this.may ? 'crosshair' : o && this.may ? 'move' : 'default')
  }

  // ---- trying it ----

  get playing() { return !!this.round }
  /** a round with everything the things do. false when there's no Thor */
  play(wait = BEAT * 3, shown?: Kept): boolean {
    const { kept: own, place } = this.now, kept = shown ?? own
    if (!kept.things.some((o) => o.kind === 'thor')) return false
    if (!this.round) this.before = { zoom: this.zoom, x: this.x, y: this.y, whole: this.whole }
    const r = (this.round = new Round(kept, floorOf(kept, place), this.size, Math.random, wait)), long = wideOf(kept)
    r.held = this.down
    r.mercy = this.mercy
    this.cam = Math.max(0, Math.min(long - WIDE, (r.hero?.x ?? 0) - WIDE / 2 + 60))
    if (long > WIDE) this.fit()
    this.down.clear()
    this.hover = null
    this.space = false
    cancelAnimationFrame(this.loop)
    let was = performance.now(), left = 0, told = false
    const next = (at: number) => {
      if (this.round !== r) return
      left = Math.min(0.1, left + (at - was) / 1000)
      was = at
      const on = (a: string, b: string) => Number(this.down.has(a)) - Number(this.down.has(b))
      r.arrows = [on('ArrowRight', 'ArrowLeft'), on('ArrowDown', 'ArrowUp')]
      for (; left >= STEP; left -= STEP) { if (shown) r.arrows = r.think(); r.step() }
      if (long > WIDE && r.hero) { const lead = r.arrows[0] * 60; this.cam += (Math.max(0, Math.min(long - WIDE, r.hero.x + lead - WIDE / 2)) - this.cam) * Math.min(1, 8 / 60) }
      if (!shown) for (const s of r.heard.splice(0)) this.tell.hear?.(s)
      this.paint()
      if (shown && r.over && !told) { told = true; setTimeout(() => { if (this.round === r) this.play(0, shown) }, 900) }
      if (r.over && !told) { told = true; this.tell.ended(r) }
      this.loop = requestAnimationFrame(next)
    }
    this.loop = requestAnimationFrame(next)
    this.cursor()
    return true
  }
  stop() {
    if (this.round && this.before) { Object.assign(this, this.before); this.before = null; this.tell.view(this.zoom, this.whole) }
    this.round = null
    this.hover = null
    this.cam = 0
    cancelAnimationFrame(this.loop)
    this.cursor()
    this.draw()
  }
  /** how far the view went along with Thor, and how somebody looked at the stage before he played */
  private cam = 0
  private before: { zoom: number; x: number; y: number; whole: boolean } | null = null
  /** nobody loses a heart, so somebody gets to the end of his own game */
  mercy = false
  easy(on: boolean) { this.mercy = on; if (this.round) this.round.mercy = on }
  /** a key while somebody plays. held says it's the same one again, because he never let go */
  key(name: string, on: boolean, held = false) { if (!on) { this.down.delete(name); return } this.down.add(name); if (!held) this.round?.press(name) }
  /** the window lost the keys, so nobody holds one anymore */
  rest() { this.down.clear(); this.space = false; this.cursor() }
  /** what a click hits while somebody plays. only what a click does something to */
  private hits(p: P): Body | null {
    const r = this.round
    if (!r) return null
    return [...order(r.kept.things)].reverse().flatMap((t) => r.bodies.filter((b) => b.t.id === t.id)).find((b) => b.seen && !b.gone && !b.on && b.t.does?.some((j) => j.how === 'drag' || (j.how === 'when' && j.is === 'click')) && Math.abs(p.x - b.x) < b.w / 2 + 4 && p.y > b.y - b.z - b.h - 4 && p.y < b.y - b.z + 4) ?? null
  }

  // ---- drawing ----

  draw() { if (!this.dirty && !this.round) this.dirty = requestAnimationFrame(() => { this.dirty = 0; this.paint() }) }

  private thor(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, way = 2, gone = 0, turn = 0) {
    const { thor } = this.pics
    if (!thor.complete || !thor.naturalWidth) return
    ctx.save()
    ctx.translate(x, y)
    if (turn) ctx.rotate((turn * Math.PI) / 180)
    ctx.drawImage(thor, (gone ? 1 + (Math.floor((gone / ROUND) * 6) % 5) : 0) * CELL.w, way * CELL.h, CELL.w, CELL.h, -(CELL.w / 2) * k, -CELL.foot * k, CELL.w * k, CELL.h * k)
    ctx.restore()
  }
  private one(ctx: CanvasRenderingContext2D, t: Thing, time: number, moves = this.picked.includes(t.id)) {
    if (t.kind === 'thor') return this.thor(ctx, t.x, t.y, t.scale ?? 1)
    if (t.kind === 'rope') return this.rope(ctx, ropeOf(t), t)
    if (t.kind === 'light') return this.bulb(ctx, t)
    if (t.kind === 'bar') return this.bar(ctx, t, jobOf(t, 'holds')?.start ?? 50)
    const turn = ((t.angle ?? 0) * Math.PI) / 180, p = this.pic(t), k = t.scale ?? 1, look = lookOf(t, this.art), m = p && t.move && moves ? this.pics.move(look!, t.move) : null, { w, h } = m ? { w: m.w * k, h: m.h * k } : this.size(t)
    // everything turns round its middle
    ctx.save()
    ctx.translate(t.x, t.y - h / 2)
    if (turn) ctx.rotate(turn)
    if (p) {
      if (t.flip) ctx.scale(-1, 1)
      if (m) ctx.drawImage(m.pic, (Math.floor(time * 12) % m.many) * m.w, 0, m.w, m.h, -w / 2, -h / 2, w, h)
      else ctx.drawImage(p.pic, -w / 2, -h / 2, w, h)
      return ctx.restore()
    }
    ctx.translate(0, h / 2)
    if (t.kind === 'words' || t.kind === 'button') {
      const s = t.kind === 'words' ? (t.size ?? 1) : 1
      if (t.kind === 'button') { ctx.fillStyle = '#7a4a1c'; ctx.fillRect(-w / 2, -h, w, h); ctx.fillStyle = GOLD; ctx.fillRect(-w / 2 + 1, -h + 1, w - 2, h - 4) }
      if (t.plate && t.kind === 'words') { ctx.fillStyle = 'rgba(24,32,40,.86)'; ctx.fillRect(-w / 2 - 5 * s, -h - 3 * s, w + 10 * s, h + 5 * s) }
      ctx.imageSmoothingEnabled = true
      ctx.font = `${8 * s}px Deckhand, monospace`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      const words = t.text || t.name, y = t.kind === 'button' ? -h / 2 + 2 : -2 * s
      if (t.kind === 'words' && !t.plate) { ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.strokeStyle = DARK; ctx.strokeText(words, 0, y) }
      ctx.fillStyle = t.kind === 'button' ? '#2b1a0b' : t.color ?? '#ffffff'
      ctx.fillText(words, 0, y)
    } else {
      ctx.fillStyle = 'rgba(11,26,34,.55)'
      ctx.fillRect(-t.w / 2, -t.h, t.w, t.h)
      ctx.fillStyle = t.color ?? '#9aa0aa'
      ctx.fillRect(-t.w / 2 + 1 / this.zoom, -t.h + 1 / this.zoom, t.w - 2 / this.zoom, t.h - 2 / this.zoom)
    }
    ctx.restore()
  }

  private dark = new Dark()
  /** a light without a picture is only there while somebody builds */
  private bulb(ctx: CanvasRenderingContext2D, t: Thing) {
    const x = Math.round(t.x), y = Math.round(t.y - t.h / 2)
    for (const [fill, by] of [[DARK, 1], ['#ffe08a', 0]] as const) { ctx.fillStyle = fill; for (const [l, u, w, h] of [[-3, -3, 6, 6], [-1, -7, 2, 2], [-1, 5, 2, 2], [-7, -1, 2, 2], [5, -1, 2, 2]]) ctx.fillRect(x + l - by, y + u - by, w + 2 * by, h + 2 * by) }
  }
  /** how far the light of something goes, as long as it's chosen */
  private reach(ctx: CanvasRenderingContext2D, t: Thing) {
    ctx.save(); ctx.strokeStyle = GOLD; ctx.lineWidth = 1 / this.zoom; ctx.setLineDash([4 / this.zoom, 4 / this.zoom]); ctx.beginPath(); ctx.arc(t.x, t.y - this.size(t).h / 2, t.shines!, 0, 7); ctx.stroke(); ctx.restore()
  }

  private rope(ctx: CanvasRenderingContext2D, p: [number, number][], t: Thing) {
    ctx.save()
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.lineWidth = t.w
    ctx.strokeStyle = t.color ?? '#ffffff'
    ctx.beginPath()
    p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
    ctx.restore()
  }
  private bar(ctx: CanvasRenderingContext2D, t: Thing, value: number) {
    const x = t.x - t.w / 2, y = t.y - t.h
    ctx.fillStyle = '#20232b'
    ctx.fillRect(x, y, t.w, t.h)
    ctx.fillStyle = t.color ?? TEAL
    ctx.fillRect(x + 2, y + 2, Math.max(1, ((t.w - 4) * value) / 100), t.h - 4)
  }
  /** a line that's tied to somebody goes along with him */
  private tied(r: Round, t: Thing): [number, number][] {
    const end = (i: 0 | 1): [number, number] => { const x = t.x + (i ? t.to?.[0] ?? 0 : 0), y = t.y + (i ? t.to?.[1] ?? 0 : 0), id = t.tied?.[i], o = id ? r.bodies.find((b) => b.t.id === id) : undefined; return o ? [o.x + x - o.t.x, o.y - o.z + y - o.t.y] : [x, y] }, [a, b] = [end(0), end(1)]
    return hangs(...a, ...b, t.sag)
  }

  /** everybody in a round where he is right now */
  private acts(ctx: CanvasRenderingContext2D, r: Round, time: number) {
    const rows = order(r.kept.things).map((t) => t.id), level = (b: Body) => { const t = b.on ? b.on.t : b.t; return row(t) }
    const all = r.bodies.filter((b) => b.seen && !b.gone && !b.t.off).sort((a, b) => level(a) - level(b) || (level(a) === 1 ? (a.on ?? a).y - (b.on ?? b).y : 0) || Number(!!a.on) - Number(!!b.on) || rows.indexOf(a.t.id) - rows.indexOf(b.t.id))
    const hides = r.hidden
    // something nobody can see goes on shining, the same as in the game
    let day = !r.kept.dark
    const night = () => { if (!day) this.dark.over(ctx, r.kept.dark!, Math.floor(this.cam) - 1, WIDE + 3, r.bodies.filter((b) => b.t.shines && !b.gone).map((b) => ({ x: b.x, y: b.y - b.z - b.h / 2, far: b.t.shines! }))); day = true }
    for (const b of all) {
      if (b.t.kind === 'light') continue
      if (sign(b.t)) night()
      const x = b.x + (b.shakes > r.time ? Math.sin(r.time * 70) * 3 : 0), y = b.y - b.z
      if (b.t.kind === 'rope') { this.rope(ctx, this.tied(r, b.t), b.t); continue }
      if (b.t.kind === 'bar') { this.bar(ctx, { ...b.t, x, y }, b.value); continue }
      if (b.z > 2 && !b.on) { ctx.fillStyle = 'rgba(11,26,34,.28)'; ctx.beginPath(); ctx.ellipse(b.x, b.y, Math.min(18, b.w / 2), 4, 0, 0, 7); ctx.fill() }
      if (r.near === b) { ctx.save(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(x - b.w / 2 - 3, y - b.h - 3, b.w + 6, b.h + 6); ctx.restore() }
      if (b === r.hero) { ctx.globalAlpha = hides ? 0.55 : 1; this.thor(ctx, x, y, b.t.scale ?? 1, b.faces, r.rides ? 0 : b.walked, b.angle); ctx.globalAlpha = 1 }
      else this.one(ctx, { ...b.t, x, y, angle: b.angle }, time, true)
    }
    night()
    ctx.imageSmoothingEnabled = true
    for (const b of all) if (b.say) this.bubble(ctx, b)
    ctx.font = '8px Deckhand, monospace'
    ctx.textAlign = 'center'
    for (const f of r.floats) { const k = (r.time - f.at) / 1.2; ctx.globalAlpha = Math.max(0, 1 - k * k); ctx.lineWidth = 1.8; ctx.strokeStyle = DARK; ctx.fillStyle = f.tone === 'bad' ? RED : f.tone === 'good' ? '#ffe08a' : INK; ctx.strokeText(f.text, f.x, f.y - 6 - k * 22); ctx.fillText(f.text, f.x, f.y - 6 - k * 22) }
    ctx.globalAlpha = 1
  }
  private bubble(ctx: CanvasRenderingContext2D, b: Body) {
    const { text, look } = b.say!, p = look && this.pic(look), k = p ? Math.min(1, 30 / p.w, 30 / p.h) : 1
    ctx.font = '8px Deckhand, monospace'
    ctx.textAlign = 'center'
    const w = p ? p.w * k + 10 : look ? 30 : ctx.measureText(text).width + 12, h = p ? p.h * k + 8 : look ? 26 : 16, x = Math.max(this.cam + w / 2 + 2, Math.min(this.cam + WIDE - w / 2 - 2, b.x)), y = Math.max(h + 2, b.y - b.z - b.h - 8)
    ctx.fillStyle = '#fdf6e3'
    ctx.fillRect(x - w / 2, y - h, w, h)
    ctx.beginPath(); ctx.moveTo(x - 4, y - 0.5); ctx.lineTo(x + 4, y - 0.5); ctx.lineTo(x, y + 5); ctx.fill()
    if (p) { ctx.imageSmoothingEnabled = false; ctx.drawImage(p.pic, x - (p.w * k) / 2, y - h + 4, p.w * k, p.h * k); ctx.imageSmoothingEnabled = true }
    else if (look) { const j = Math.min(1, 20 / look.w, 16 / look.h); ctx.fillStyle = look.color ?? '#9aa0aa'; ctx.fillRect(x - (look.w * j) / 2, y - h / 2 - (look.h * j) / 2, look.w * j, look.h * j) }
    else { ctx.fillStyle = '#2b1a0b'; ctx.fillText(text, x, y - 5) }
  }
  /** hearts, points and the time, the way the game shows them on top */
  private tops(r: Round, x: number, y: number, w: number) {
    const { ctx } = this, { done } = r.kept.rules ?? {}, said: string[] = []
    ctx.font = FACE
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    if (r.lives !== null) for (let i = 0; i < r.lives; i++) { const l = x + 10 + i * 20, t = y + 12; ctx.fillStyle = '#d9594a'; for (const [a, b, c, d] of [[1, 0, 5, 3], [8, 0, 5, 3], [0, 2, 14, 4], [2, 6, 10, 3], [4, 9, 6, 2], [6, 11, 2, 2]]) ctx.fillRect(l + a, t + b, c, d) }
    if (r.score || done || r.kept.things.some((t) => t.does?.some((j) => 'then' in j && j.then.some((a) => a.do === 'point')))) said.push(done ? `${Math.min(r.score, done)} of ${done}` : `${r.score}`)
    if (r.clock !== null) said.push(`${Math.ceil(r.clock)} s`)
    let at = x + w - 8
    for (const s of said.reverse()) { const wide = ctx.measureText(s).width + 16; ctx.fillStyle = 'rgba(11,26,34,.8)'; ctx.fillRect(at - wide, y + 8, wide, 24); ctx.fillStyle = INK; ctx.fillText(s, at - wide + 8, y + 25); at -= wide + 6 }
  }

  private paint() {
    const { ctx, canvas, zoom, now, round } = this
    if (!now) return
    const dots = devicePixelRatio || 1, cw = canvas.width / dots, ch = canvas.height / dots, time = performance.now() / 1000, { kept, place } = now
    ctx.setTransform(dots, 0, 0, dots, 0, 0)
    ctx.fillStyle = DARK
    ctx.fillRect(0, 0, cw, ch)
    const left = Math.round((this.x - (round ? this.cam * zoom : 0)) * dots) / dots, off = offOf(kept), long = wideOf(kept), px = (a: Area): [number, number, number, number] => [left + a.x * zoom, this.y + a.y * zoom, a.w * zoom, a.h * zoom]
    ctx.save()
    ctx.transform(zoom, 0, 0, zoom, left, this.y)
    ctx.imageSmoothingEnabled = false
    // a long place is the same one again and again, and every other one is turned over
    if (isFar(kept)) behind(ctx, this.back, kept, place, this.pics, long, round ? this.cam : Math.max(0, Math.min(long - WIDE, -this.x / zoom)))
    else for (let i = 0; i * W - off.x < long; i++) {
      ctx.save()
      ctx.translate(i * W - off.x + (i % 2 ? W : 0), -off.y)
      if (i % 2) ctx.scale(-1, 1)
      if (this.back) ctx.drawImage(this.back, 0, 0, W, H)
      else { ctx.fillStyle = place.wall; ctx.fillRect(0, 0, W, place.line); ctx.fillStyle = place.floor; ctx.fillRect(0, place.line, W, H - place.line) }
      ctx.restore()
    }
    // a painting has its board in it already
    if (!this.painted || kept.scene) laid(ctx, kept, place, this.pics, long, off)
    if (kept.grid && !round && (this.painted || !kept.grid.colors)) this.squares(ctx, kept.grid, floorOf(kept, place))
    ctx.restore()
    const isFloor = this.picked.includes('floor') || this.tool === 'floor'
    // where he can walk, and what's in his way
    if (!round) {
      this.flat(px(floorOf(kept, place)), TEAL, isFloor ? 0.18 : 0, this.picked.includes('floor') ? 1 : 0.5, !this.picked.includes('floor'))
      for (const w of kept.walls) if (!w.off) this.stripes(px(w), this.picked.includes(w.id) ? 0.75 : this.tool === 'wall' ? 0.6 : 0.42)
    }
    ctx.save()
    ctx.transform(zoom, 0, 0, zoom, left, this.y)
    ctx.imageSmoothingEnabled = false
    if (round) this.acts(ctx, round, time)
    else {
      const all = this.order().filter((t) => !t.off), lies = (t: Thing) => { ctx.globalAlpha = t.later ? 0.4 : 1; this.one(ctx, t, time); ctx.globalAlpha = 1 }, over = (t: Thing) => sign(t) || t.kind === 'light'
      for (const t of all) if (!kept.dark || !over(t)) lies(t)
      if (kept.dark) { this.dark.over(ctx, Math.min(BUILDS, kept.dark), 0, long, all.filter((t) => t.shines).map((t) => ({ x: t.x, y: t.y - this.size(t).h / 2, far: t.shines! }))); all.filter(over).forEach(lies) }
      for (const t of all) if (t.shines && this.picked.includes(t.id)) this.reach(ctx, t)
      if (this.ghosts) { const had = new Set(kept.things.map((t) => t.id)); ctx.globalAlpha = 0.55; for (const t of order(this.ghosts.kept.things)) if (!had.has(t.id)) this.one(ctx, t, time); ctx.globalAlpha = 1 }
      if (this.brings && this.mouse && this.tool === 'put') { ctx.globalAlpha = 0.65; this.one(ctx, { ...this.brings, id: '', ...this.puts(this.mouse) } as Thing, time); ctx.globalAlpha = 1 }
    }
    ctx.restore()
    // what's outside of the screen is painted too, but nobody sees it in the game
    const [, sy, , sh] = px({ x: 0, y: 0, w: WIDE, h: HIGH }), sx = round ? this.x : left, sw = (round ? WIDE : long) * zoom, out = px({ x: -off.x, y: -off.y, w: Math.max(long + 2 * off.x, W), h: H })
    ctx.fillStyle = round ? DARK : 'rgba(11,26,34,.8)'
    ctx.beginPath()
    if (round) ctx.rect(0, 0, cw, ch)
    else ctx.rect(out[0] - 1, out[1] - 1, out[2] + 2, out[3] + 2)
    ctx.rect(sx + sw, sy, -sw, sh)
    ctx.fill('evenodd')
    if (round) { this.tops(round, sx, sy, sw); if (round.wait > 0) this.counts(Math.ceil(round.wait / BEAT), sx + sw / 2, sy + sh / 2) }
    else this.marks(px)
    // where one screen ends and the next one begins
    if (!round) for (let i = 1; i * WIDE < long; i++) { const x = Math.round(left + i * WIDE * zoom) + 0.5; ctx.save(); ctx.strokeStyle = 'rgba(247,234,208,.5)'; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.moveTo(x, sy); ctx.lineTo(x, sy + sh); ctx.stroke(); ctx.restore() }
    ctx.strokeStyle = 'rgba(247,234,208,.35)'
    ctx.lineWidth = 1
    ctx.strokeRect(Math.round(sx) - 0.5, Math.round(sy) - 0.5, Math.round(sw) + 1, Math.round(sh) + 1)
    // somebody who's chosen and can do something does it
    if (!round && this.now.kept.things.some((t) => t.move && this.picked.includes(t.id) && !t.off)) this.draw()
  }
  /** 3, 2, 1, so his hands get to the keys first */
  private counts(n: number, x: number, y: number) {
    const { ctx } = this
    ctx.save()
    ctx.font = '64px Deckhand, monospace'
    ctx.textAlign = 'center'
    ctx.lineWidth = 8
    ctx.lineJoin = 'round'
    ctx.strokeStyle = DARK
    ctx.fillStyle = INK
    ctx.strokeText(String(n), x, y + 16)
    ctx.fillText(String(n), x, y + 16)
    ctx.restore()
  }
  /** the lines between the squares, only while somebody builds */
  private squares(ctx: CanvasRenderingContext2D, g: NonNullable<Kept['grid']>, f: Area) {
    const w = f.w / g.across, h = f.h / g.down
    ctx.strokeStyle = 'rgba(143,220,198,.45)'
    ctx.lineWidth = 1 / this.zoom
    ctx.beginPath()
    for (let i = 1; i < g.across; i++) { ctx.moveTo(f.x + i * w, f.y); ctx.lineTo(f.x + i * w, f.y + f.h) }
    for (let j = 1; j < g.down; j++) { ctx.moveTo(f.x, f.y + j * h); ctx.lineTo(f.x + f.w, f.y + j * h) }
    ctx.stroke()
  }
  /** its feet stand under the mouse, so it hangs from its middle */
  puts(at: P): P { const h = this.brings ? this.size(this.brings as Thing).h : 0; return { x: Math.round(at.x), y: Math.round(at.y + h / 2) } }

  private flat([x, y, w, h]: [number, number, number, number], color: string, fill: number, line: number, dashed = false) {
    const { ctx } = this
    ctx.save()
    if (fill) { ctx.globalAlpha = fill; ctx.fillStyle = color; ctx.fillRect(x, y, w, h) }
    ctx.globalAlpha = line
    ctx.strokeStyle = color
    ctx.lineWidth = 1.5
    if (dashed) ctx.setLineDash([6, 5])
    ctx.strokeRect(x, y, w, h)
    ctx.restore()
  }
  private stripes([x, y, w, h]: [number, number, number, number], much: number) {
    const { ctx } = this
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, w, h)
    ctx.clip()
    ctx.globalAlpha = much * 0.55
    ctx.fillStyle = RED
    ctx.fillRect(x, y, w, h)
    ctx.globalAlpha = much
    ctx.strokeStyle = DARK
    ctx.lineWidth = 2
    ctx.beginPath()
    for (let i = -h; i < w; i += 10) { ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + h, y) }
    ctx.stroke()
    ctx.restore()
    ctx.save()
    ctx.globalAlpha = Math.min(1, much + 0.25)
    ctx.strokeStyle = RED
    ctx.lineWidth = 1.5
    ctx.strokeRect(x, y, w, h)
    ctx.restore()
  }
  /** a word on a dark plate, with its middle at x */
  private tag(say: string, x: number, y: number, ink = INK, lit = false) {
    const { ctx } = this, w = Math.ceil(ctx.measureText(say).width) + 12, l = Math.round(Math.max(2, Math.min(this.canvas.clientWidth - w - 2, x - w / 2))), t = Math.round(Math.max(2, Math.min(this.canvas.clientHeight - 24, y)))
    ctx.fillStyle = lit ? GOLD : 'rgba(11,26,34,.88)'
    ctx.fillRect(l, t, w, 22)
    ctx.fillStyle = lit ? '#2b1a0b' : ink
    ctx.fillText(say, l + 6, t + 16)
  }

  /** the line something goes along, and where something falls down from */
  private ways(id: string, px: (a: Area) => [number, number, number, number]) {
    const { ctx } = this, t = thingOf(this.now, id), line = t && jobOf(t, 'line'), at = (x: number, y: number) => { const [u, v] = px({ x, y, w: 0, h: 0 }); return [u, v] as const }
    if (!t) return
    ctx.save()
    ctx.strokeStyle = TEAL
    ctx.lineWidth = 2
    ctx.setLineDash([7, 5])
    if (line) { ctx.beginPath(); ctx.moveTo(...at(t.x, t.y)); for (const p of line.to) ctx.lineTo(...at(...p)); ctx.stroke() }
    if (jobOf(t, 'falls')) { const [x, y] = at(t.x, t.y - this.size(t).h), top = at(t.x, 0)[1]; if (y > top + 8) { ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, y - 6); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(x - 6, y - 12); ctx.lineTo(x, y - 5); ctx.lineTo(x + 6, y - 12); ctx.stroke() } }
    ctx.setLineDash([])
    if ((line || t.kind === 'rope') && this.may) for (const g of this.dots(t)) { const [x, y] = at(g.x, g.y); ctx.fillStyle = DARK; ctx.beginPath(); ctx.arc(x, y, g.fresh ? 5 : 8, 0, 7); ctx.fill(); ctx.fillStyle = g.fresh ? 'rgba(143,220,198,.75)' : TEAL; ctx.beginPath(); ctx.arc(x, y, g.fresh ? 3 : 6, 0, 7); ctx.fill() }
    ctx.restore()
  }

  /** names, lines around what's chosen, and everything somebody needs while he pulls */
  private marks(px: (a: Area) => [number, number, number, number]) {
    const { ctx, now, picked } = this, { place } = now, h = this.hold
    ctx.font = FACE
    ctx.textBaseline = 'alphabetic'
    const moving = !!h && h.how !== 'look' && 'moved' in h && h.moved
    // the name of a plain box is written on it, when it fits
    for (const t of this.order()) {
      if (t.off || t.kind !== 'box' || this.pic(t)) continue
      if (t.angle) continue
      const [x, y, w, hh] = px(areaOf(t, this.size)), lines = t.name.split(' ').filter(Boolean), long = Math.max(...lines.map((l) => ctx.measureText(l).width))
      if (long + 6 > w || lines.length * 18 > hh) continue
      ctx.fillStyle = light(t.color ?? '#9aa0aa') ? '#20232b' : '#f7ead0'
      lines.forEach((l, i) => ctx.fillText(l, Math.round(x + w / 2 - ctx.measureText(l).width / 2), Math.round(y + hh / 2 + 5 + (i - (lines.length - 1) / 2) * 18)))
    }
    /** the frame turns with the thing */
    const turned = (a: Area, deg: number, draw: (x: number, y: number, w: number, h: number) => void) => { const [x, y, w, hh] = px(a); if (!deg) return draw(Math.round(x), Math.round(y), Math.round(w), Math.round(hh)); ctx.save(); ctx.translate(x + w / 2, y + hh / 2); ctx.rotate((deg * Math.PI) / 180); draw(-w / 2, -hh / 2, w, hh); ctx.restore() }
    const angle = (id: string) => angleOf(now, id)
    const outline = (a: Area, color: string, wide = 1.5, deg = 0) => turned(a, deg, (x, y, w, hh) => { ctx.strokeStyle = color; ctx.lineWidth = wide; ctx.strokeRect(x - 1.5, y - 1.5, w + 3, hh + 3) })
    const name = (id: string) => { const what = whatIs(id), g = this.all(id).length > 1 ? this.groupOf(id) : undefined; return g ? now.kept.groups?.[g] ?? 'Group' : what === 'floor' ? 'the floor' : what === 'wall' ? 'wall' : what === 'piece' ? place.shapes[Number(id.slice(1))]?.name ?? 'part of the place' : thingOf(now, id)?.name ?? '' }
    const soft = this.lit ?? (!h && this.hover && !this.hover.gx && !this.hover.gy && !this.hover.turn && this.hover.point === undefined ? this.hover.id : null)
    if (soft && !picked.includes(soft)) { const a = area(now, soft, this.size); if (a) { for (const o of this.all(soft)) { const b = area(now, o, this.size); if (b) outline(b, INK, 1.5, angle(o)) } const [x, y, w] = px(a); this.tag(name(soft), x + w / 2, y - 28) } }
    const boxes = picked.map((id) => ({ id, a: area(now, id, this.size) })).filter((o): o is { id: string; a: Area } => !!o.a)
    for (const { id, a } of boxes) outline(a, GOLD, 2, angle(id))
    if (boxes.length === 1) this.ways(boxes[0].id, px)
    if (boxes.length === 1 && !moving) {
      // with another tool in his hand a corner can't be pulled, so there's none to see
      const [{ id, a }] = boxes, [x, y, w, hh] = px(a), moves = this.may && this.tool === 'move', how = moves && this.pulls(id)
      if (how) turned(a, angle(id), (x, y, w, hh) => { for (const cx of [x - 5, x + w + 5]) for (const cy of [y - 5, y + hh + 5]) { ctx.fillStyle = DARK; ctx.fillRect(cx - 5, cy - 5, 10, 10); ctx.fillStyle = INK; ctx.fillRect(cx - 4, cy - 4, 8, 8) } })
      if (moves && this.turns(id)) turned(a, angle(id), (x, y, w) => { ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + w / 2, y - 2); ctx.lineTo(x + w / 2, y - 20); ctx.stroke(); ctx.fillStyle = DARK; ctx.beginPath(); ctx.arc(x + w / 2, y - 26, 7, 0, 7); ctx.fill(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x + w / 2, y - 26, 5, 0, 7); ctx.fill() })
      // the spot x and y are about
      ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(x + w / 2, y + hh, 4, 0, 7); ctx.fill(); ctx.fillStyle = DARK; ctx.beginPath(); ctx.arc(x + w / 2, y + hh, 1.5, 0, 7); ctx.fill()
      this.tag(name(id), x + w / 2, y + hh + 12, INK, true)
    }
    if (boxes.length > 1) { const a = around(boxes.map((b) => b.a)); ctx.save(); ctx.setLineDash([4, 4]); outline({ x: a.x - 3 / this.zoom, y: a.y - 3 / this.zoom, w: a.w + 6 / this.zoom, h: a.h + 6 / this.zoom }, GOLD, 1); ctx.restore() }
    for (const g of this.guides) {
      ctx.strokeStyle = TEAL
      ctx.lineWidth = 1
      ctx.beginPath()
      if (g.x !== undefined) { const x = Math.round(this.x + g.x * this.zoom) + 0.5; ctx.moveTo(x, this.y + g.from * this.zoom - 8); ctx.lineTo(x, this.y + g.to * this.zoom + 8) }
      else { const y = Math.round(this.y + g.y! * this.zoom) + 0.5; ctx.moveTo(this.x + g.from * this.zoom - 8, y); ctx.lineTo(this.x + g.to * this.zoom + 8, y) }
      ctx.stroke()
    }
    if (h && (h.how === 'new' || h.how === 'many') && h.to) {
      const [x, y, w, hh] = px(h.to)
      if (h.how === 'new' && h.tool === 'line') { const [ax, ay] = px({ x: h.x, y: h.y, w: 0, h: 0 }), m = this.mouse ?? h, [bx, by] = px({ x: m.x, y: m.y, w: 0, h: 0 }); ctx.save(); ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.restore() }
      else if (h.how === 'new' && h.tool === 'wall') this.stripes([x, y, w, hh], 0.7)
      else this.flat([x, y, w, hh], h.how === 'new' ? (h.tool === 'floor' ? TEAL : GOLD) : INK, 0.14, 1)
      if (h.how === 'new' && h.tool !== 'line') this.tag(`${Math.round(h.to.w)} x ${Math.round(h.to.h)}`, x + w / 2, y + hh + 8)
    }
    if (h && moving && boxes.length && (h.how === 'move' || h.how === 'pull')) {
      const a = around(boxes.map((b) => b.a)), [x, y, w, hh] = px(a), t = boxes.length === 1 && whatIs(boxes[0].id) === 'thing' ? thingOf(now, boxes[0].id) : null
      this.tag(h.how === 'pull' ? `${Math.round(a.w)} x ${Math.round(a.h)}` : t ? `x ${Math.round(t.x)}  y ${Math.round(t.y)}` : `x ${Math.round(a.x)}  y ${Math.round(a.y)}`, x + w / 2, y + hh + 10)
    }
  }
}

/** how far a spot is from a line */
function toRope(at: P, p: [number, number][]): number {
  let best = Infinity
  for (let i = 1; i < p.length; i++) { const [ax, ay] = p[i - 1], [bx, by] = p[i], dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((at.x - ax) * dx + (at.y - ay) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(at.x - ax - dx * k, at.y - ay - dy * k)) }
  return best
}
/** dark letters are easier to read on it than light ones */
export const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 > 128 }
