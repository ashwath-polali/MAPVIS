import { seenOf } from '../blocks/pencil/rest.ts'
import { newHole } from '../blocks/pencil/holes.ts'
import type { Line, Pt } from '../blocks/draw/lines.ts'
import { PAPER, STEP, atX, atY, under } from '../blocks/draw/space.ts'
import { THOR } from '../blocks/exact.ts'
import type { Keys } from '../blocks/hands.ts'
import { newShape } from '../blocks/pencil/shapes.ts'
import type { Block } from '../blocks/plan.ts'
import { isFloor } from '../blocks/plan.ts'
import { Walk } from '../blocks/walk/walk.ts'
import type { Knob } from './knobs.ts'
import { OnPage } from './onpage.ts'
import type { Ring } from './rings.ts'
import { keepRing } from './rings.ts'
import { Thor } from './thor.ts'
import { onTrace } from './trace.ts'
import { OUTSIDE } from './shelves.ts'
import type { Picked, Tool } from './tools.ts'
import { DRAWN, PENCILS, drawn, liveLine, row, rowLine, small, stays, SHEET } from './tools.ts'

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
export const keysOf = (e: MouseEvent | KeyboardEvent): Keys => ({ shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, alt: e.altKey })

/** a thing only starts to move after the mouse went this far, so a click never pushes anything */
const SLIP = 4

/** what the mouse does with the tool that is picked */
export class Mouse extends OnPage {
  /** the view goes along with the mouse. what a press without a drag does then: Thor walks there, a thing goes away, a block gets chosen, or the menu comes */
  protected pan: { from: Pt; view: Pt; moved: boolean; click: 'walk' | 'drop' | 'pick' | 'menu' | null } | null = null
  /** fingers on the screen, and what two of them had between them at the start */
  private fingers = new Map<number, Pt>()
  private pinch: { far: number; zoom: number; at: Pt } | null = null
  /** where he took something, until he really pulls on it */
  private took: Pt | null = null
  /** the hand: every drag moves the view, like with Space, and a click only says what lies there. it's out when the page opens, so nothing changes by a slip */
  grabs = true
  /** the shape somebody drew last, so S takes it again */
  private shaped = 'box'
  /** the right button without a drag: where on the window, and what lies there */
  asked: (x: number, y: number, i: number | null) => void = () => {}
  /** when a trackpad moved the view the last time, because it sends the same events as a wheel */
  private slid = 0
  /** a line that is being drawn */
  protected line: { p: Line; cut: boolean; moved: boolean; row?: boolean; with: Picked; ring?: Ring | null } | null = null
  /** a frame for a drawing was pulled: where its lower edge stands and how wide and high it is, in steps */
  sheet: (at: Pt, size: Pt, called: string, /** the line he pulled, from 0 to 1 over the sheet */ outline?: Pt[]) => void = () => {}
  /** somebody clicked on water with something that only stands on land */
  wet: () => void = () => {}
  /** a press on something that is only a click so far */
  protected pressed: { at: Pt; from: Pt; box: boolean; sheet?: boolean; line?: Pt[] } | null = null
  /** an answer of the idea that is being pulled to another spot */
  protected ring: { r: Ring; from: Pt; by: Pt; h: number; px: Pt; moved: boolean } | null = null
  /** where the mouse went since the last picture */
  protected next: [number, number, Keys] | null = null
  protected mouse: Pt | null = null
  /** how far the mouse went since it took a thing. nobody puts something down where the shelf just was */
  protected went = 0
  /** one of these is down already, and the next one comes as soon as the mouse goes on */
  protected more = false
  /** somebody just took it and hasn't used it yet */
  fresh = false
  /** where in the plan the last one is that was put down */
  private laid: { i: number; many: number } | null = null
  /** how long the mouse has not moved */
  protected still = 0
  /** where the next shape would go */
  protected hover: Pt | null = null
  /** keys that are held */
  protected down = new Set<string>()

  /** the tool that a drag uses. shapes and things are only in the hand until they're down */
  get tool(): Tool {
    const { tool, shape, thing } = this.picked
    return (tool === 'shape' && !shape) || ((tool === 'things' || tool === 'brush') && !thing) ? 'move' : tool
  }

  /** another tool, or something else about it */
  pick(more: Partial<Picked>) {
    const { hanging, laid, hands } = this
    if (more.tool === 'shape' && more.shape === undefined) more = { ...more, shape: this.shaped }
    if (more.shape && more.shape !== SHEET) this.shaped = more.shape
    if (more.tool && more.tool !== 'move') this.grabs = false
    if (hanging) hands.cancel()
    this.hanging = this.more = false
    this.laid = null
    // the one that was put down last can be changed now
    if (laid && hands.plan.blocks.length === laid.many) hands.chosen = [laid.i]
    if (more.tool || more.thing || more.shape) this.naming = null
    if (more.tool || more.thing) this.fresh = true, this.view.tracing = false
    this.view.over = null
    // the round knobs of the last thing are in the way of the next one
    if (more.shape || more.thing || (more.tool && PENCILS.includes(more.tool))) this.hands.chosen = []
    this.picked = { ...this.picked, ...(more.tool ? { thing: null, shape: null, cut: false, called: '' } : {}), ...more }
    // a brush is never empty, and a spot of the game isn't something for a brush
    if (this.picked.tool === 'brush' && this.picked.thing && !this.picked.thing.blocks.length) this.picked.tool = 'things'
    // a brush takes whatever somebody clicked last on the shelf
    if (more.thing?.blocks.length) this.full = more.thing
    if (this.picked.tool === 'brush') this.picked.thing = this.full = this.picked.thing ?? this.full
    else this.view.brush = null
    if (more.tool && this.view.thor) this.walk()
    if (this.picked.thing && this.picked.tool !== 'brush') this.hang()
    this.told()
  }

  /** what the brush was full of last */
  private full: NonNullable<Picked['thing']> = OUTSIDE[0]

  /** the thing that is picked hangs on the mouse */
  protected hang() {
    const { thing, called } = this.picked
    if (!thing) return
    if (thing.id === 'host' || thing.id === 'game') this.hands.grabSpot(thing.id)
    else this.hands.carry(thing.blocks.map((b, i) => (called && !i && thing.blocks.length < 2 ? { ...b, ...this.named(called) } : b)), called || thing.name)
    this.hanging = true
    this.went = 0
  }

  /** the name of a thing, and which answer of the idea it is. somebody can change the name later */
  protected named(called: string): Partial<Block> { return { name: called, ...(this.rings.some((r) => r.says === called) ? { answers: called } : {}) } }

  /** it's down and chosen, so the numbers and Delete are about it. with Shift the next one comes right away */
  private putDown(more = false) {
    const { hands } = this
    this.more = more && stays(this.picked.thing, this.picked.called)
    this.hanging = this.fresh = false
    this.went = 0
    this.laid = hands.chosen.length ? { i: hands.chosen[0], many: hands.plan.blocks.length } : null
    this.picked = { ...this.picked, called: '', ...(this.more ? {} : { thing: null }) }
    this.told()
  }

  /** the whole island comes into the window, and softly when it doesn't have to get smaller for that */
  private all() {
    const { view } = this, { x, y, zoom } = view
    view.fit()
    if (view.zoom === zoom) this.glide = { from: [x, y], by: [view.x - x, view.y - y], since: 0 }, view.x = x, view.y = y
    this.old = true
  }

  /** undo and redo, also while a thing hangs on the mouse */
  back(way: 'undo' | 'redo') {
    const { hanging } = this
    if (hanging) this.hands.cancel()
    this.hands[way]()
    if (hanging) this.hang()
  }

  /** the answer of the idea that the next click is about: whatever it hits is that answer */
  naming: Ring | null = null
  names(r: Ring | null) {
    if (this.tool !== 'move') this.pick({ tool: 'move' })
    this.naming = r && this.naming?.id === r.id ? null : r
    this.told()
  }

  /** a click on a ring: what it takes to draw that answer is in the hand, or waits on the shelf */
  protected answer(r: Ring) {
    if (!this.hands.plan.blocks.some(isFloor)) return this.pick({ tool: 'land' })
    const dock: Block = { kind: 'dock', from: [-3.5, 0], to: [3.5, 0] }
    this.pick(r.kind === 'dock' ? { tool: 'things', thing: { id: 'Dock', blocks: [dock] } } : r.kind === 'game' ? { tool: 'things', thing: { id: 'game', blocks: [] } } : { tool: 'things', asks: r.says, called: r.says })
  }

  walk() {
    if (this.picked.thing) this.pick({ thing: null })
    this.glide = null
    this.hands.finish()
    this.view.thor = this.view.thor ? null : new Thor(new Walk(this.hands.drawing))
    this.view.over = this.view.near = null
    this.down.clear()
    this.paintSoon()
    this.changed()
  }

  /** somebody pulls on the middle of a circle that isn't made yet */
  private mids = false
  middled: ((m: { cx?: number; cy?: number; cz?: number }) => void) | null = null
  private middle_([px, py]: Pt) {
    const c = this.hands.circle, two = (v: number) => Math.round((v / THOR) * 4) / 4
    if (!c) return
    if (c.way === 'flat') { const s = this.hands.drawing.spotAt(px, py), [x, y] = s ? [s.x, s.y] : under(px, py, 0); return this.middled?.({ cx: two(x), cy: two(y) }) }
    // a wheel stays in its own plane: over and up
    const over = (px - PAPER.cx) / STEP, [x, y] = c.way === 'x' ? [over + c.cy * THOR, c.cy * THOR] : [c.cx * THOR, c.cx * THOR - over]
    this.middled?.({ cx: two(x), cy: two(y), cz: two((PAPER.cy + ((x + y) * STEP) / 2 - py) / STEP) })
  }

  /** the photo lies somewhere else now */
  protected laid_() {}
  /** the photo is being moved */
  private lays: { by: Pt } | null = null
  /** a group that is being turned */
  private spin: { about: Pt; from: number; turn: number; last: number } | null = null
  /** how far round a spot on the ground the mouse is, in degrees */
  private angle([x, y]: Pt, p: Pt) { return (Math.atan2((p[1] - y) * 2, p[0] - x) * 180) / Math.PI }

  protected at(e: MouseEvent): Pt {
    const r = this.canvas.getBoundingClientRect()
    return this.view.toPaper((e.clientX - r.left) * devicePixelRatio, (e.clientY - r.top) * devicePixelRatio)
  }

  protected knobAt(e: MouseEvent): Knob | null {
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
    return this.view.knobs().map((k) => ({ k, far: Math.hypot(k.x - x, k.y - y) })).filter((q) => q.far < q.k.r + 4).sort((a, b) => a.far - b.far)[0]?.k ?? null
  }

  /** what was copied comes down where the mouse is */
  paste() { this.hands.paste(this.here && this.mouse ? this.mouse : undefined) }
  private here = false

  protected ringOf(e: MouseEvent): Ring | null {
    const r = this.canvas.getBoundingClientRect()
    return this.view.ringAt(e.clientX - r.left, e.clientY - r.top)
  }

  protected press(e: PointerEvent) {
    this.glide = null
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (e.pointerType === 'touch') {
      this.fingers.set(e.pointerId, [e.clientX, e.clientY])
      if (this.fingers.size > 1) return this.two()
    }
    const p = this.at(e), { hands, picked, tool } = this, right = e.button === 2, look = (click: 'walk' | 'drop' | 'pick' | 'menu' | null) => void (this.pan = { from: [e.clientX, e.clientY], view: [this.view.x, this.view.y], moved: false, click })
    if (e.button === 1 || right || this.down.has(' ') || this.grabs || this.view.thor || !this.may) return look(right ? (this.hanging ? 'drop' : this.view.thor || !this.may ? null : 'menu') : this.view.thor && e.button === 0 ? 'walk' : this.grabs && this.may && e.button === 0 && !this.down.has(' ') ? 'pick' : null)
    if (this.hanging) {
      if (this.went < 14) return
      this.line = picked.thing!.blocks.length === 1 ? { p: [p], cut: false, moved: false, row: true, with: picked } : null
      return
    }
    // it's still in the hand, but nobody puts two of them on the same spot
    if (this.more && picked.thing) return
    if (hands.circle && this.knobAt(e)?.h.id === 'gmid') return void (this.mids = true)
    if (hands.busy) return
    hands.reach = (8 * devicePixelRatio) / this.view.zoom
    if (tool === 'brush') {
      const { thing, brush, cut } = picked
      this.fresh = false
      hands.brush(thing!.blocks, thing!.name || thing!.id, brush, cut || e.altKey)
      return hands.move(...p)
    }
    const { trace } = this.view
    if (trace && this.view.tracing && onTrace(trace, ...p)) return void (this.lays = { by: [trace.x - p[0], trace.y - p[1]] })
    const knob = this.knobAt(e)
    if (knob?.h.id === 'gspin') {
      const r = hands.box()!, about: Pt = [(r.x0 + r.x1) / 2, r.y1 - (r.x1 - r.x0) / 4], turn = hands.numbers()?.turn ?? 0
      return void (this.spin = { about, from: this.angle(about, p), turn, last: turn })
    }
    if (knob) return hands.grab(knob.h, ...p)
    // a click on something real is always about that thing
    if (this.naming) {
      const [i] = hands.near(...p)
      if (i === undefined) return
      const r = this.naming
      this.naming = null
      hands.choose(hands.unit(i))
      return hands.answers(r.says)
    }
    const real = hands.near(...p)[0], free = real === undefined || isFloor(hands.plan.blocks[real])
    // a shape gets drawn right into its ring, and a pencil goes over the words
    const pencil = PENCILS.includes(tool), ring = tool === 'shape' || !free ? null : this.ringOf(e)
    if (ring && !pencil) {
      const h = hands.drawing.floor(...ring.at) ?? 0
      return void (this.ring = { r: ring, from: ring.at, by: [atX(...ring.at) - p[0], atY(...ring.at, h) - p[1]], h, px: [e.clientX, e.clientY], moved: false })
    }
    if (pencil) return void (this.line = { p: [p], cut: e.altKey || picked.cut, moved: false, with: picked, ring })
    if (tool === 'shape' && picked.shape === SHEET) return void (this.pressed = { at: p, from: [e.clientX, e.clientY], box: false, sheet: true, line: [p] })
    // what is chosen can still be moved, everywhere else the next one gets drawn
    const mine = tool === 'shape' && hands.chosen.includes(hands.at(...p)[0])
    if (tool === 'shape' && !mine && picked.shape === DRAWN) return void (this.line = { p: [p], cut: false, moved: false, with: picked })
    if (tool === 'shape' && !mine) {
      this.view.lands = null
      const bore = picked.cut || e.altKey ? newHole(seenOf(hands.drawing), picked.shape!, p) : null
      const make = bore ?? newShape(hands.drawing, picked.shape!, p, picked.color), { called } = picked, name = bore ? this.named('Hole') : called && !hands.plan.blocks.some((b) => b.name === called) ? this.named(called) : {}
      hands.grow((x, y, fine) => ({ ...make(x, y, fine), ...name }))
      return hands.move(...p)
    }
    const top = hands.near(...p)[0], floor = top === undefined || isFloor(hands.plan.blocks[top])
    // land only moves when it is chosen already. until then a drag on it pulls a frame over the things on it, like on the water. a finger moves the view
    if (floor && !(top !== undefined && hands.chosen.includes(top) && !e.shiftKey)) {
      if (e.pointerType === 'touch') return look('pick')
      return void (this.pressed = { at: p, from: [e.clientX, e.clientY], box: false })
    }
    this.took = [e.clientX, e.clientY]
    hands.down(...p, { ...keysOf(e), ctrl: e.ctrlKey || e.metaKey || e.shiftKey })
  }

  protected drag(e: PointerEvent) {
    if (this.fingers.has(e.pointerId)) this.fingers.set(e.pointerId, [e.clientX, e.clientY])
    if (this.pinch) return this.squeeze()
    const { pan, view, hands } = this, p = this.at(e)
    // a menu lies over the island, and what's in it is about the spot under its corner
    if (e.target === this.canvas || !document.querySelector('.p-menu')) this.mouse = p, this.here = e.target === this.canvas
    this.still = 0
    if (this.tool === 'brush') this.view.brush = e.target === this.canvas && !view.thor && this.may ? { at: p, r: this.picked.brush.wide / 2, cut: this.picked.cut || e.altKey } : null, this.old = true
    this.went += Math.hypot(e.movementX, e.movementY)
    if (this.more && !this.hanging && this.went > 14 && !e.buttons && e.target === this.canvas) {
      this.hang()
      this.went = 99
    }
    if (pan) {
      const x = e.clientX - pan.from[0], y = e.clientY - pan.from[1]
      if (!pan.moved && Math.hypot(x, y) < 5) return
      pan.moved = true
      this.canvas.style.cursor = 'grabbing'
      view.x = pan.view[0] - (x * devicePixelRatio) / view.zoom
      view.y = pan.view[1] - (y * devicePixelRatio) / view.zoom
      this.old = true
      return
    }
    if (this.lays) {
      Object.assign(view.trace!, { x: p[0] + this.lays.by[0], y: p[1] + this.lays.by[1] })
      this.old = true
      return
    }
    if (this.mids) return this.middle_(p)
    if (this.spin) {
      const { about, from, turn, last } = this.spin, step = e.altKey ? 1 : 15, v = Math.round((turn + this.angle(about, p) - from) / step) * step
      if (v !== last) hands.setNumber('turn', (this.spin.last = v), true), this.old = true
      return
    }
    if (this.ring) {
      if (!this.ring.moved && Math.hypot(e.clientX - this.ring.px[0], e.clientY - this.ring.px[1]) < SLIP) return
      const { r, by, h } = this.ring, [x, y] = under(p[0] + by[0], p[1] + by[1], h).map((v) => Math.max(-32, Math.min(32, Math.round(v * 2) / 2)))
      if (x === r.at[0] && y === r.at[1]) return
      r.at = [x, y]
      this.ring.moved = this.old = true
      return
    }
    if (this.line) {
      const { p: line } = this.line, [first] = line, all = e.getCoalescedEvents?.() ?? []
      // a slow computer gets many small steps of the mouse at once
      for (const c of all.length ? all : [e]) {
        const a = this.at(c), z = line[line.length - 1]
        if (Math.hypot(a[0] - z[0], a[1] - z[1]) > 1.2) line.push(a)
      }
      if (Math.hypot(p[0] - first[0], p[1] - first[1]) * view.zoom > 7 * devicePixelRatio) this.line.moved = true
      if (this.line.moved) view.live = this.line.row ? rowLine(hands, this.line.p) : liveLine(hands, this.line.with, this.line.p, this.line.cut)
      this.old = true
      if (!this.line.row || this.line.moved) return
    }
    if (this.pressed) {
      const far = Math.hypot(e.clientX - this.pressed.from[0], e.clientY - this.pressed.from[1])
      if (far > 6) this.pressed.box = true
      const { line } = this.pressed
      // his line over the island is what the thing looks like, and how big it is
      if (line) { const [x, y] = line.at(-1)!; if (Math.hypot(p[0] - x, p[1] - y) > 1.5) line.push(p); if (this.pressed.box) view.live = { line: line.map((q): Pt => under(...q, 0)), pen: 'free', color: '#fff3e0', h: 0 } }
      else if (this.pressed.box) view.box = [this.pressed.at, p]
      this.old = true
      return
    }
    if (hands.busy) {
      // whatever lies there stays there until he really pulls on it
      if (this.took && Math.hypot(e.clientX - this.took[0], e.clientY - this.took[1]) < SLIP) return
      this.took = null
      if (!this.hanging || e.target === this.canvas) this.next = [...p, keysOf(e)]
      return
    }
    this.hovers = e
  }

  /** what a click here takes. it lights up with its name before anybody clicks */
  private wouldTake(p: Pt): number | null {
    const { hands } = this
    hands.reach = (8 * devicePixelRatio) / this.view.zoom
    const wild = hands.wild(...p)
    return wild >= 0 ? wild : (hands.near(...p)[0] ?? null)
  }

  /** what lies under the mouse only has to be known once in every frame */
  protected hovers: PointerEvent | null = null
  protected under(e: PointerEvent) {
    const { view } = this, p = this.at(e), here = e.target === this.canvas, near = here && this.may && !this.grabs ? (this.knobAt(e)?.h.id ?? null) : null, ring = here && this.may && !near && this.tool !== 'shape' && !this.hanging ? this.ringOf(e) : null, over = here && !near && !ring && this.tool === 'move' && !view.thor && !this.grabs ? this.wouldTake(p) : null
    this.hover = here && this.tool === 'shape' && !!this.picked.shape && this.picked.shape !== DRAWN && this.picked.shape !== SHEET && !near ? p : null
    if (!this.hover && view.lands) view.lands = null, this.old = true
    if (near !== view.near || over !== view.over || (ring?.id ?? null) !== view.overRing) this.old = true
    view.near = near
    view.over = over
    view.overRing = ring?.id ?? null
    this.canvas.style.cursor = view.thor ? 'default' : this.down.has(' ') ? 'grab' : near || (ring && !PENCILS.includes(this.tool)) || (over !== null && this.tool === 'move' && !this.steady(over)) ? 'pointer' : this.tool === 'move' ? (this.grabs ? 'grab' : 'default') : 'crosshair'
  }

  protected release(e: PointerEvent) {
    const { hands, view, line, pressed } = this
    this.fingers.delete(e.pointerId)
    if (this.pinch) {
      if (this.fingers.size < 2) this.pinch = null
      return
    }
    if (this.pan) {
      const { moved, click } = this.pan
      this.pan = null
      this.canvas.style.cursor = this.tool === 'move' ? (this.grabs ? 'grab' : 'default') : 'crosshair'
      // a click sends Thor there or lets go of a thing, and a drag moves the view
      if (!moved && click === 'walk') view.thor?.goTo(this.at(e))
      if (!moved && click === 'drop') this.pick({ thing: null })
      if (!moved && click === 'pick') hands.pickAt(...this.at(e))
      if (!moved && click === 'menu') this.asked(e.clientX, e.clientY, hands.at(...this.at(e))[0] ?? null)
      return
    }
    if (this.lays) {
      this.lays = null
      return this.laid_()
    }
    if (this.mids) return void (this.mids = false)
    if (this.spin) {
      const { turn, last } = this.spin
      this.spin = null
      return void (hands.busy && hands.setNumber('turn', last), turn)
    }
    if (this.ring) {
      const { r, moved } = this.ring
      this.ring = null
      if (!moved) return this.answered(r, e)
      keepRing(hands.plan.id, r)
      return this.wait(true)
    }
    view.live = view.box = null
    this.line = this.pressed = null
    this.old = true
    const p = this.at(e)
    if (pressed?.sheet) {
      const all = pressed.line!, xs = all.map((q) => q[0]), ys = all.map((q) => q[1]), a: Pt = [Math.min(...xs), Math.min(...ys)], z: Pt = [Math.max(...xs), Math.max(...ys)], w = Math.max(1, z[0] - a[0]), h = Math.max(1, z[1] - a[1]), foot: Pt = [(a[0] + z[0]) / 2, Math.max(a[1], z[1])], s = hands.drawing.spotAt(...foot), [x, y] = s ? [s.x, s.y] : under(...foot, 0), { called } = this.picked, half = (v: number) => Math.round(v * 2) / 2
      this.pick({ tool: 'move' })
      return this.sheet([half(x), half(y)], pressed.box ? [Math.max(1, Math.abs(z[0] - a[0]) / (8 * Math.SQRT2)), Math.max(1, Math.abs(z[1] - a[1]) / 8)] : [6, 6], called, pressed.box && all.length > 5 ? all.map(([x_, y_]): Pt => [(x_ - a[0]) / w, (y_ - a[1]) / h]) : undefined)
    }
    if (pressed) {
      const { chosen } = hands, more = e.shiftKey || keysOf(e).ctrl
      if (pressed.box) return hands.choose([...new Set([...(more ? chosen : []), ...hands.inBox(pressed.at, p)])])
      if (!more) return hands.pickAt(...p)
      const [i] = hands.near(...p)
      return i === undefined ? undefined : hands.choose(chosen.includes(i) ? chosen.filter((k) => k !== i) : [...chosen, i])
    }
    if (line?.row && line.moved) {
      hands.cancel()
      const made = row(hands, this.picked.thing!.blocks, line.p), { called } = this.picked, [first] = made?.made ?? [], named = first && called ? { ...first, ...this.named(called) } : first, same = (b: Block) => (b === first ? named : b)
      if (made) hands.make({ blocks: made.blocks.map(same), made: made.made.map(same) })
      // every one in the row is a thing of its own
      const n = this.picked.thing!.blocks.length, all = hands.chosen
      if (made && n > 1 && all.length % n === 0) for (let i = 0; i < all.length; i += n) hands.chosen = all.slice(i, i + n), hands.toGroup(this.picked.thing!.name || called || 'Thing')
      return this.putDown(e.shiftKey)
    }
    if (line && !line.row) {
      if (line.moved) {
        const made = drawn(hands, line.with, line.p, line.cut, line.with.called ? this.named(line.with.called) : {}), { tool } = line.with, first = !hands.plan.blocks.length
        this.fresh = false
        // a path or a river is followed by the next one, land by pulling it up, and a pattern by its second color
        // the first land takes what the idea says it's made of
        if (made && this.guess !== 'lawn' && !hands.plan.nature && !hands.plan.blocks.length) { hands.nature(this.guess); const again = drawn(hands, line.with, line.p, line.cut); if (again) hands.make(again); hands.asOne(2); this.all(); return this.told() }
        if (made) hands.make((tool === 'path' && !line.with.pattern) || tool === 'water' ? { ...made, made: [] } : made)
        // the first land brings a mountain along, and nobody has to look for the top of it
        if (made && first) this.all()
        // the next drag pulls on what is there now
        if (made && tool === 'shape') this.told()
        return
      }
      return line.ring ? this.answered(line.ring, e) : hands.pickAt(...p)
    }
    if (!hands.busy) return
    // let go over the list: the thing stays on the mouse until the next click on the island
    if (this.hanging && (e.target !== this.canvas || this.went < 14)) return
    // nobody plants a tree in the water or stands there, so it stays in the hand
    if (this.hanging && (small(this.picked.thing) || !this.picked.thing?.blocks.length) && !hands.drawing.ground.part[Math.floor(p[1]) * PAPER.w + Math.floor(p[0])]) return this.wet()
    this.next = [...p, keysOf(e)]
    this.flush()
    hands.up(...p)
    if (this.hanging) return this.putDown(e.shiftKey)
    this.told()
  }

  /** what answers a ring hangs on the mouse right away, and the next click puts it down */
  private answered(r: Ring, e: PointerEvent) {
    this.answer(r)
    this.went = 99
    this.next = [...this.at(e), keysOf(e)]
  }

  /** shows where a shape is going to stand, also on top of another one */
  protected landing() {
    const { hover, hands, view, picked } = this
    if (!hover || hands.busy || !picked.shape) return
    this.hover = null
    const b = newShape(hands.drawing, picked.shape, hover, picked.color)(...hover, false)
    view.lands = b.at ? { x: b.at[0], y: b.at[1], h: b.z ?? hands.drawing.floor(...b.at) ?? 0, wide: Math.max(1, b.parts?.[0].size?.[0] ?? 1) } : null
    this.old = true
  }

  protected flush() {
    if (this.next) this.hands.move(...this.next)
    this.next = null
  }

  protected wheel(e: WheelEvent) {
    e.preventDefault()
    const r = this.canvas.getBoundingClientRect(), at: Pt = [(e.clientX - r.left) * devicePixelRatio, (e.clientY - r.top) * devicePixelRatio], now = performance.now()
    // two fingers that pull apart on a trackpad come as a wheel with ctrl
    if (e.ctrlKey) return this.zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.011), ...at)
    // and two that slide have small steps in both directions, which no wheel has
    const pad = e.deltaMode === 0 && (e.deltaX !== 0 || Math.abs(e.deltaY) < 40 || now - this.slid < 160)
    if (!pad) return this.zoomTo(e.deltaY < 0 ? 1 : -1, ...at)
    this.slid = now
    this.slide(e.deltaX, e.deltaY)
  }

  /** the view goes a bit to the side, in pixels of the window */
  protected slide(x: number, y: number) {
    this.glide = null
    this.view.x += (x * devicePixelRatio) / this.view.zoom
    this.view.y += (y * devicePixelRatio) / this.view.zoom
    this.old = true
  }

  /** a second finger: whatever the first one was doing is off, and from now on both of them hold the island */
  private two() {
    const [a, b] = [...this.fingers.values()], { view, hands } = this, r = this.canvas.getBoundingClientRect()
    this.pan = this.line = this.pressed = this.ring = null
    view.live = view.box = null
    if (hands.busy && !this.hanging) hands.cancel()
    this.pinch = { far: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), zoom: view.zoom, at: view.toPaper(((a[0] + b[0]) / 2 - r.left) * devicePixelRatio, ((a[1] + b[1]) / 2 - r.top) * devicePixelRatio) }
    this.old = true
  }
  private squeeze() {
    const [a, b] = [...this.fingers.values()], { view, canvas } = this, { far, zoom, at } = this.pinch!, r = canvas.getBoundingClientRect()
    if (!b) return
    view.zoom = Math.max(ZOOMS[0], Math.min(10, (zoom * Math.hypot(a[0] - b[0], a[1] - b[1])) / far))
    view.x = at[0] - (((a[0] + b[0]) / 2 - r.left) * devicePixelRatio - canvas.width / 2) / view.zoom
    view.y = at[1] - (((a[1] + b[1]) / 2 - r.top) * devicePixelRatio - canvas.height / 2) / view.zoom
    this.old = true
  }

  /** a drag on these pulls a frame */
  private steady(i: number) { const b = this.hands.plan.blocks[i]; return !!b && isFloor(b) && !this.hands.chosen.includes(i) }

  /** one step closer or further away. the spot at x and y of the canvas stays where it is */
  protected zoomTo(way: 1 | -1, x: number, y: number) {
    const { view } = this, k = way > 0 ? (ZOOMS.find((z) => z > view.zoom + 0.01) ?? view.zoom) : ([...ZOOMS].reverse().find((z) => z < view.zoom - 0.01) ?? view.zoom)
    this.zoomBy(k / view.zoom, x, y)
  }
  protected zoomBy(times: number, x: number, y: number) {
    this.glide = null
    const { view } = this, [px, py] = view.toPaper(x, y), k = Math.max(ZOOMS[0], Math.min(ZOOMS[ZOOMS.length - 1], view.zoom * times))
    view.x = px - ((px - view.x) * view.zoom) / k
    view.y = py - ((py - view.y) * view.zoom) / k
    view.zoom = k
    this.old = true
  }

  /** the panels get out of the way while somebody draws or holds a thing */
  protected clear() {
    const { line, pressed, hands, hanging } = this, page = this.canvas.parentElement!.classList
    page.toggle('drawing', !!line?.moved || !!pressed?.box || (hands.growing && !hanging))
    page.toggle('holding', hanging && !this.more)
    page.toggle('held', (this.view.held = hanging || this.more))
    this.view.pencils = PENCILS.includes(this.tool)
  }
}
