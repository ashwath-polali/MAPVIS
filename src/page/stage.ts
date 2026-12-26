import { under, atX, atY } from '../blocks/draw/space.ts'
import { isFloor } from '../blocks/plan.ts'
import type { Plan, Block } from '../blocks/plan.ts'
import type { Hint } from '../blocks/hints/hints.ts'
import type { Desk } from './desk.ts'
import { FLASH } from './marks.ts'
import { Mouse, keysOf } from './mouse.ts'
import { TOOLS } from './tools.ts'
import type { View } from './view.ts'
import { keepTrace, oldTrace, traceOf, type Trace } from './trace.ts'
import { doneBy, isDone, type Ring } from './rings.ts'
import { moveSpot } from '../blocks/spots.ts'
import { bright } from '../ui/bright.ts'

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
/** the letter of each tool, the same ones as in Tools.tsx */
const KEYS: Record<string, (typeof TOOLS)[number]> = { v: 'move', l: 'land', h: 'hill', w: 'water', p: 'path', s: 'shape', t: 'things', b: 'brush' }
interface Box4 { x0: number; y0: number; x1: number; y1: number }
const around_ = (all: Box4[]) => (all.length ? all.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) })) : null)
const typing = (e: Event) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement

/** the mouse, the keys and the pictures of one island. it draws at most once a frame */
export class Stage extends Mouse {
  /** the last frames, in thousandths of a second */
  times: number[] = []
  private last = 0
  /** runs when somebody looks closer or from further away */
  zoomed: () => void = () => {}
  private close = 0

  constructor(canvas: HTMLCanvasElement, sea: HTMLElement, desk: Desk, covered?: View['covered']) {
    super(canvas, sea, desk, covered)
    const { plan } = this.hands, { signal } = this.off, on = <K extends keyof WindowEventMap>(name: K, f: (e: WindowEventMap[K]) => void) => addEventListener(name, f, { signal })
    signal.addEventListener('abort', bright.hears(() => { this.view.fresh(true); this.old = true; this.changed() }))
    canvas.addEventListener('pointerdown', (e) => this.safely(() => this.press(e)), { signal })
    canvas.addEventListener('dblclick', (e) => this.twice(e), { signal })
    canvas.addEventListener('wheel', (e) => this.wheel(e), { signal, passive: false })
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    on('pointermove', (e) => this.drag(e))
    on('pointerup', (e) => this.safely(() => this.release(e)))
    on('pointercancel', (e) => this.safely(() => this.release(e)))
    on('keydown', (e) => this.key(e))
    on('keyup', (e) => this.down.delete(e.key))
    on('blur', () => this.down.clear())
    canvas.addEventListener('dragover', (e) => e.preventDefault(), { signal })
    canvas.addEventListener('drop', (e) => { e.preventDefault(); const f = [...e.dataTransfer?.files ?? []].find((q) => q.type.startsWith('image/')); if (f && this.may) void this.lay(f, this.at(e)) }, { signal })
    on('paste', (e) => { const f = [...e.clipboardData?.files ?? []].find((q) => q.type.startsWith('image/')); if (f && this.may && !typing(e)) void this.lay(f) })
    void oldTrace(plan.id).then((t) => { if (t && !this.view.trace) this.view.trace = t, this.old = true, this.changed() })
    const seen = new ResizeObserver(() => this.resized())
    seen.observe(canvas)
    signal.addEventListener('abort', () => seen.disconnect())
    on('pagehide', () => this.keepPast())
    this.hands.inSteps = true
    this.claimed()
    this.size()
    this.view.fit()
    if (plan.blocks.length) this.shown()
    this.watch.ask(plan)
    requestAnimationFrame((t) => this.frame(t))
  }

  /** another size of the window, or a panel that's gone. whatever he looks at stays on its spot */
  private resized() {
    const { canvas, view } = this, r = canvas.getBoundingClientRect(), mid = [r.left + r.width / 2, r.top + r.height / 2], k = devicePixelRatio / view.zoom
    this.middle ??= mid
    if (Math.round(r.width * devicePixelRatio) === canvas.width && Math.round(r.height * devicePixelRatio) === canvas.height) return
    view.x += (mid[0] - this.middle[0]) * k
    view.y += (mid[1] - this.middle[1]) * k
    this.middle = mid
    this.size()
    this.clear()
    view.paint()
  }
  private middle: number[] | null = null

  /** everything the idea wants on the island, and which blocks it already is */
  ideas(): { r: Ring; at: number[]; done: boolean }[] {
    const { plan } = this.hands
    return this.rings.map((r) => ({ r, at: doneBy(r, plan), done: isDone(r, plan) }))
  }
  /** something changed that isn't a drag, so the picture is old */
  old_() { this.old = true; this.changed() }
  /** one of the places of the game, chosen like a thing */
  place: string | null = null
  atPlace(name: string | null) { this.hands.choose([]); this.place = name; if (name) this.show(name); this.changed() }
  movePlace(name: string, x: number, y: number) { const { plan } = this.hands; this.hands.replan({ ...plan, spots: { ...plan.spots, [name]: moveSpot(plan.spots?.[name], [x, y]) } }) }
  /** and what it takes to make one of them is in the hand */
  start(r: Ring) { this.answer(r) }

  /** a double click goes inside a group */
  private twice(e: MouseEvent) {
    if (!this.may || this.view.thor || this.tool !== 'move' || this.hanging) return
    const [i] = this.hands.at(...this.at(e))
    if (i !== undefined) this.hands.enter(i)
  }

  /** the view goes to these blocks when they can't be seen */
  bring(which: number[]) {
    const { view, canvas, hands: { drawing } } = this, who = new Set(which.map((i) => drawing.blocks[i]?.who)), b = around_(drawing.pieces.concat(drawing.floors).filter((p) => who.has(p.who)).map((p) => p.s))
    if (!b) return
    const mid: [number, number] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], [x, y] = view.toScreen(...mid)
    if (x < 20 || y < 20 || x > canvas.width - 20 || y > canvas.height - 20) this.glide = { from: [view.x, view.y], by: [mid[0] - view.x, mid[1] - view.y], since: 0 }
  }
  /** and to one of the places of the game */
  show(name: string) {
    const s = this.hands.spots().find((q) => q.name === name)
    if (!s) return
    this.view.flash = { x: s.x, y: s.y, since: 0 }
    this.glide = { from: [this.view.x, this.view.y], by: [s.x - this.view.x, s.y - this.view.y], since: 0 }
  }

  /** somebody pressed Delete, and these are gone. the page says so, with Undo next to it */
  lost?: (what: Block[]) => void

  /** from now on every drag moves the view, or not anymore */
  hand(on: boolean) {
    if (this.picked.tool !== 'move') this.pick({ tool: 'move' })
    this.grabs = on
    this.changed()
  }

  /** a step closer or away, around the middle */
  closer(way: 1 | -1) { this.zoomTo(way, this.canvas.width / 2, this.canvas.height / 2) }
  /** all of it on the screen */
  whole() { this.glide = null; this.view.fit(); this.old = true }

  /** something comes down in the middle of what he sees, and it's chosen */
  drop(blocks: Block[], name: string) {
    const [x, y] = this.center(), h = this.hands.drawing.floor(x, y) ?? 0
    this.pick({ tool: 'move' })
    this.hands.carry(blocks, name)
    this.hands.move(atX(x, y), atY(x, y, h))
    this.hands.up()
    this.told()
  }

  /** a free spot of the ground, as close to the middle of what he sees as it gets */
  center(): [number, number] {
    const { drawing, plan } = this.hands, { canvas, view } = this, [mx, my] = view.toPaper(canvas.width / 2, canvas.height / 2), half = (v: number) => Math.round(v * 2) / 2
    for (let r = 0; r < 420; r += 14) for (let i = 0, n = r ? 10 : 1; i < n; i++) {
      const x = mx + r * Math.cos((i / n) * 2 * Math.PI), y = my + r * 0.6 * Math.sin((i / n) * 2 * Math.PI), free = [[0, 0], [-18, 0], [18, 0], [0, -26]].every(([a, b]) => { const [on] = this.hands.at(x + a, y + b); return on !== undefined && (isFloor(plan.blocks[on]) || ['path', 'patch', 'line'].includes(plan.blocks[on].kind)) }), s = free ? drawing.spotAt(x, y) : null
      if (s) return [half(s.x), half(s.y)]
    }
    const p = drawing.plates.find((q) => q.b.kind === 'land')?.p ?? [[0, 0]]
    return [half(p.reduce((n, q) => n + q[0], 0) / p.length), half(p.reduce((n, q) => n + q[1], 0) / p.length)]
  }
  /** the whole island a quarter further */
  turn() {
    this.pick({ thing: null })
    this.hands.turnAll()
    this.fit()
  }

  /** a photo to draw after, right where somebody dropped it */
  async lay(file: Blob, [x, y] = [this.view.x, this.view.y]) {
    try { this.view.trace = await traceOf(file, x, y) } catch { return this.changed() }
    this.tracing(true)
    // under an island nobody would see it
    this.photo({ over: this.hands.plan.blocks.length > 0 })
  }
  /** the photo is in the hand, so a drag moves it */
  tracing(on: boolean) {
    if (on) this.pick({ tool: 'move' }), this.hands.choose([])
    this.view.tracing = on && !!this.view.trace
    this.old = true
    this.changed()
  }
  protected laid_() { this.photo({}) }
  /** somebody is at Repeat, and its middle gets pulled */
  repeats = false

  /** something about the photo. null takes it away */
  photo(more: Partial<Trace> | null) {
    this.view.trace = more && this.view.trace ? { ...this.view.trace, ...more } : null
    if (!more) this.view.tracing = false
    keepTrace(this.hands.plan.id, this.view.trace)
    this.old = true
    this.changed()
  }

  /** Thor stands next to what's chosen for as long as somebody is at its size */
  beside(on: boolean) { if (this.view.beside !== on) this.view.beside = on, this.old = true }

  /** shows what a hint is about */
  look(h: Hint | null) {
    this.view.hint = h
    if (h) this.hands.choose(h.block === undefined ? [] : [h.block])
    this.paintSoon()
    this.changed()
  }

  /** a new hint shows its place by itself */
  flash(h: Hint | null) { this.view.flash = h?.x === undefined ? null : { x: h.x, y: h.y!, since: 0 } }

  private key(e: KeyboardEvent) {
    if (typing(e)) {
      // in a number box the keys with Ctrl are about the thing and not about the digits
      const f = e.target as HTMLInputElement, k = e.key.toLowerCase(), some = f.selectionStart !== f.selectionEnd && (f.selectionEnd ?? 0) - (f.selectionStart ?? 0) < f.value.length
      if (!this.may || this.view.thor || !f.closest('.p-num') || !(e.ctrlKey || e.metaKey) || !'dgzycvx'.includes(k) || ('cvx'.includes(k) && some)) return
      f.blur()
      this.hands.done()
    }
    if (this.view.thor) {
      if (e.key === 'Escape' || (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement))) this.walk()
      if (ARROWS[e.key]) this.down.add(e.key)
      return ARROWS[e.key] && e.preventDefault()
    }
    if (!this.may) return
    if (e.key === ' ') {
      this.down.add(' ')
      return e.preventDefault()
    }
    if (e.key === 'Escape') {
      if (this.naming) return this.names(null)
      if (this.ring) {
        this.ring.r.at = this.ring.from
        this.ring = null
        this.old = true
        return
      }
      this.line = null
      this.view.live = null
      if (this.hands.busy && !this.hanging) this.hands.cancel()
      if (this.picked.shape) return this.pick({ tool: 'move' })
      if (this.picked.thing) return this.hand(true)
      if (this.view.tracing) return this.tracing(false)
      if (this.hands.leave()) return
      if (!this.grabs && !this.hands.chosen.length) return this.hand(true)
      return this.hands.choose([])
    }
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey, k = e.key.toLowerCase()
    if (plain && k === '0') return this.whole()
    if (plain && (k === '+' || k === '=')) return this.closer(1)
    if (plain && k === '-') return this.closer(-1)
    if (plain && (k === '[' || k === ']') && this.picked.tool === 'brush') return this.pick({ brush: { ...this.picked.brush, wide: Math.max(0, Math.min(20, this.picked.brush.wide + (k === '[' ? -1 : 1))) } })
    if (plain && KEYS[k]) {
      // whoever wants a thing types what it is
      if (k === 't') setTimeout(() => document.querySelector<HTMLInputElement>('input[aria-label="What do you need?"]')?.focus())
      return this.pick({ tool: KEYS[k] })
    }
    // with nothing in the hand the arrows move the view, for as long as somebody holds them
    if (plain && ARROWS[e.key] && !this.hands.chosen.length) return this.down.add(e.key), e.preventDefault()
    if (this.hanging) {
      const way = e.ctrlKey || e.metaKey ? (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z') ? 'redo' : e.key.toLowerCase() === 'z' ? 'undo' : null) : null
      if (way) this.back(way), e.preventDefault()
      return
    }
    if (keysOf(e).ctrl && k === 'v' && !e.shiftKey) return e.preventDefault(), this.paste()
    const { chosen, plan } = this.hands, n = plan.blocks.length, lost = e.key === 'Delete' || e.key === 'Backspace' ? chosen.map((i) => plan.blocks[i]) : []
    if (this.hands.key(e.key, keysOf(e))) e.preventDefault()
    if (lost.length && this.hands.plan.blocks.length < n) this.lost?.(lost)
  }

  /** the spot on the ground under the mouse */
  get spot() { return this.mouse && under(...this.mouse, 0) }

  /** runs in every frame somebody pulls on something in, so the numbers go along */
  pulled: () => void = () => {}
  private pulls: Plan | null = null
  /** it has its painting already */
  fixed = false
  private frame(now: number) {
    if (this.off.signal.aborted) return
    // the next one comes even if something goes wrong in this one
    requestAnimationFrame((t) => this.frame(t))
    const { thor } = this.view, seconds = Math.min(0.05, (now - this.last) / 1000)
    this.times.push(now - this.last)
    if (this.times.length > 600) this.times.shift()
    this.last = now
    this.still += seconds
    const { hovers } = this
    this.hovers = null
    this.safely(() => { this.flush(); this.hands.glance(() => { if (hovers && !this.hands.busy) this.under(hovers); this.landing() }); if (this.idle > 0.3 && !this.line) this.hands.sprout(); this.hands.work(Math.max(3, 11 - this.cost)) })
    const worked = performance.now()
    // before an island runs out of paper it goes back to the middle, and the view goes along so nobody sees it. under a painting nothing moves
    if (!this.fixed && !thor && this.idle > 0.4 && !this.line && !this.pressed && !this.hands.busy && !this.hands.working) { const by = this.hands.backToMiddle(); if (by) this.view.x += by[0], this.view.y += by[1], this.old = true }
    if (this.checks && !this.hands.working) this.checked()
    if (this.cold && this.quiet > 1.2 && this.idle > 1 && !this.hands.busy && !this.hands.working) this.cold = false, this.hands.warm()
    if (this.hands.busy && this.hands.plan !== this.pulls) this.pulls = this.hands.plan, this.pulled()
    if (thor) {
      const go = [...this.down].filter((k) => ARROWS[k]).reduce((s, k) => [s[0] + ARROWS[k][0], s[1] + ARROWS[k][1]], [0, 0])
      thor.go(Math.sign(go[0]), Math.sign(go[1]), seconds)
      this.old = true
    }
    else {
      const go = [...this.down].reduce((s, k) => [s[0] + (ARROWS[k]?.[0] ?? 0), s[1] + (ARROWS[k]?.[1] ?? 0)], [0, 0])
      if (go[0] || go[1]) this.slide(go[0] * seconds * 700, go[1] * seconds * 700)
    }
    if (!this.hands.plan.blocks.length && this.picked.tool === 'land') {
      this.view.pencil += seconds
      this.old = true
    }
    if (this.view.gone.length) {
      this.view.gone = this.view.gone.map((q) => ({ ...q, since: q.since + seconds })).filter((q) => q.since < 0.9)
      this.old = true
    }
    if (this.view.flash) {
      if ((this.view.flash.since += seconds) > FLASH) this.view.flash = null
      this.old = true
    }
    if (this.glide) {
      const { from, by } = this.glide, t = Math.min(1, (this.glide.since += seconds) / 0.25), far = 1 - (1 - t) ** 3
      Object.assign(this.view, { x: from[0] + by[0] * far, y: from[1] + by[1] * far })
      if (t === 1) this.glide = null
      this.old = true
    }
    // the edge of the painting shows for as long as somebody works, and a little longer
    this.idle += seconds
    const edged = Math.max(0, Math.min(1, this.view.edged + (this.idle < 2.5 || this.view.live ? 5 : -2) * seconds))
    if (edged !== this.view.edged) this.old = true
    this.view.edged = edged
    // the exact picture as soon as nobody does anything, because it can take a moment
    this.quiet += seconds
    if (this.quiet > 0.35 && (this.still > 0.2 || this.quiet > 2) && !this.line && !this.pan && !this.hands.busy && !this.hands.working) this.exact()
    if (this.quiet > 0.8 && this.past && !this.hands.busy && !this.hands.working) this.keepPast()
    if (this.view.zoom !== this.close) this.close = this.view.zoom, this.zoomed()
    if (this.old) {
      this.old = false
      this.clear()
      this.hands.glance(() => { this.view.fresh(); this.view.paint() })
    }
    // the picture that's on its way gets the time that nothing else needs
    this.cost = performance.now() - worked
  }
  private cost = 0
  private cold = true
}
