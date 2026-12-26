import { dusk, lightOf } from '../blocks/draw/evening.ts'
import { called, pathOf } from '../blocks/groups.ts'
import type { Pt } from '../blocks/draw/lines.ts'
import type { Rect } from '../blocks/draw/space.ts'
import { PAPER, around, atX, atY, both, isEmpty } from '../blocks/draw/space.ts'
import { edgeOf } from '../blocks/edge.ts'
import { ownPaper, shrunk } from '../blocks/picture.ts'
import { roomFor } from '../blocks/room.ts'
import type { Hands } from '../blocks/hands.ts'
import type { Hint } from '../blocks/hints/hints.ts'
import { measured } from '../blocks/measured.ts'
import { briefly } from '../blocks/names.ts'
import type { Block, Plan } from '../blocks/plan.ts'
import { frame } from './frame.ts'
import { Halo } from './halo.ts'
import { bright } from '../ui/bright.ts'
import type { Knob } from './knobs.ts'
import { KEYS, SAYS, knobsOf, paintKnob } from './knobs.ts'
import { besideIt } from './thor.ts'
import type { Live } from './marks.ts'
import { Labels, strip, wrapped } from './labels.ts'
import { brushRing, closed, cover, flag, footOf, inTheAir, overPost, pulledBox, ring, showing, stroke, word } from './marks.ts'
import type { Plate } from './paintRings.ts'
import { paintRing, ringAt } from './paintRings.ts'
import type { Ring } from './rings.ts'
import { paintWords, seenBy } from './saying.ts'
import type { Thor } from './thor.ts'
import type { Trace } from './trace.ts'
import { paintTrace } from './trace.ts'

const LIGHT = '#fff6dc', PLACES: Record<string, string> = { host: 'Host', game: 'Game', spawn: 'Start' }
/** how much of the ocean one screen shows before there is an island */
const FIRST: Rect = { x0: 524 - 290, y0: 480 - 235, x1: 524 + 290, y1: 480 + 235 }

/** the island on the screen, with everything that shows what the mouse does */
/** what a click on a block takes, by name: the group it is in, or the block itself */
function nameOf(hands: Hands, i: number): string {
  const { plan, inside } = hands, b = plan.blocks[i], all = pathOf(plan, i), g = inside && all.includes(inside) ? all[all.indexOf(inside) + 1] : all[0]
  return b ? (g ? plan.groups?.[g]?.name ?? called(b) : called(b)) : ''
}

export class View {
  zoom = 2
  x = PAPER.cx
  y = PAPER.cy
  /** how much of the window something else covers: left, top, right and bottom. without it only the panels do */
  covered?: [number, number, number, number]
  hint: Hint | null = null
  thor: Thor | null = null
  live: Live | null = null
  /** a box pulled over things to choose them */
  box: [Pt, Pt] | null = null
  over: number | null = null
  /** what the thing under the mouse is called */
  private tag = ''
  near: string | null = null
  /** something hangs on the mouse, so nobody needs the knobs of it */
  held = false
  /** the mouse is on the question if shapes that touch are one thing, so all of them light up */
  offers = false
  /** a pencil is picked, and the corners would only be in its way */
  pencils = false
  /** the place that a new hint is about, for a moment */
  flash: { x: number; y: number; since: number } | null = null
  /** answers from the idea that nobody has drawn yet, and the ones that were finished a moment ago */
  rings: Ring[] = []
  gone: { r: Ring; since: number }[] = []
  overRing: string | null = null
  private plates: Plate[] = []
  /** the edge of the painting shows up while somebody changes something near it. how well it can be seen, from 0 to 1 */
  edged = 0
  private ink: Rect = { x0: 0, y0: 0, x1: 0, y1: 0 }
  /** says where the pencil goes while the ocean is empty */
  pencil = 0
  private paper = document.createElement('canvas')
  private big = document.createElement('canvas')
  private halo = new Halo()
  private image: ImageData
  private edge: number[] = []
  private glow: number[] = []
  private glowing: number | null = null
  private offered: number[] | null = null

  readonly canvas: HTMLCanvasElement
  readonly sea: HTMLElement
  readonly hands: Hands

  constructor(canvas: HTMLCanvasElement, sea: HTMLElement, hands: Hands) {
    this.canvas = canvas
    this.sea = sea
    this.hands = hands
    this.paper.width = PAPER.w
    this.paper.height = PAPER.h
    this.image = new ImageData(hands.pixels as Uint8ClampedArray<ArrayBuffer>, PAPER.w, PAPER.h)
    this.fresh(true)
  }

  /** the light belongs to the island. somebody who builds in it can turn it off for a while, and then only his page is bright */
  private night: ImageData | null = null
  private shown: string | undefined
  get time() { return bright.on ? undefined : this.hands.plan.time }

  /** takes over what was drawn last */
  fresh(all = false) {
    const { time } = this
    if (time !== this.shown) this.shown = time, this.sea.classList.toggle('dusk', !!time), this.sea.classList.toggle('night', time === 'night'), all = true
    const { hands } = this, r = hands.take(), ctx = this.paper.getContext('2d')!, some = all || !isEmpty(r), { floats } = hands
    this.stale ||= some
    if (time && some) {
      this.night ??= new ImageData(PAPER.w, PAPER.h)
      dusk(this.image.data, this.night.data, lightOf(hands.drawing.blocks, hands.drawing.floor), { x0: 0, y0: 0, x1: PAPER.w, y1: PAPER.h }, time === 'night')
      ctx.putImageData(this.night, 0, 0)
    } else if (all) ctx.putImageData(this.image, 0, 0)
    else if (some) ctx.putImageData(this.image, 0, 0, r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0)
    // the water round it and the edge of the painting only have to be right when nothing moves
    this.behind ||= some
    if (this.behind && !hands.busy && !hands.working) this.halo.of(this.paper, this.time), this.ink = hands.ink(), this.behind = false
    if (floats) this.edge = floats.edge ?? this.edge
    else if (!hands.working && (this.stale || this.edged_ !== hands.chosen)) this.edge = edgeOf(hands.drawing, (this.edged_ = hands.chosen)), this.stale = false
    if (some) this.glowing = this.offered = null
  }
  private behind = false
  private stale = false
  /** what the line round something was made for */
  private edged_: number[] | null = null

  get dots() { return devicePixelRatio }

  /** the island without the ocean, as big as it goes in a small picture */
  small(w: number, h: number): string {
    const { bounds, pixels } = this.hands.drawing, b = both(bounds, { x0: 0, y0: 0, x1: PAPER.w, y1: PAPER.h })
    if (isEmpty(b)) return ''
    const p = shrunk(pixels, b, w, h), c = document.createElement('canvas')
    Object.assign(c, { width: p.w, height: p.h })
    // the graphics card would let everything wait for a picture this small
    c.getContext('2d', { willReadFrequently: true })!.putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0)
    return c.toDataURL('image/webp', 0.86)
  }

  /** from the screen to the paper and back */
  toPaper(sx: number, sy: number): Pt { return [(sx - this.canvas.width / 2) / this.zoom + this.x, (sy - this.canvas.height / 2) / this.zoom + this.y] }
  toScreen(px: number, py: number): Pt { return [(px - this.x) * this.zoom + this.canvas.width / 2, (py - this.y) * this.zoom + this.canvas.height / 2] }

  /** the whole island in the middle of the free part of the window, as big as it goes */
  fit(all = this.hands.drawing.bounds) {
    const b = isEmpty(all) ? FIRST : all, [l, t, r, m] = (this.covered ?? [12, 12, 12, 12]).map((v) => v * this.dots), w = this.canvas.width - l - r, h = this.canvas.height - t - m
    this.zoom = Math.max(0.5, Math.min(8, Math.floor(Math.min(w / (b.x1 - b.x0 + 16), h / (b.y1 - b.y0 + 16)) * 4) / 4))
    this.x = (b.x0 + b.x1) / 2 - (l - r) / 2 / this.zoom
    this.y = (b.y0 + b.y1) / 2 - (t - m) / 2 / this.zoom
  }

  knobs(): Knob[] {
    if (this.thor) return []
    const { hands, dots } = this, all = hands.handles().filter((h) => !this.pencils || h.look !== 'size'), to = (x: number, y: number): [number, number] => { const [a, b] = this.toScreen(x, y); return [a / dots, b / dots] }
    if (!all.length) return []
    const r = hands.box(), [x0, y0] = r ? to(r.x0, r.y0) : [0, 0], [x1, y1] = r ? to(r.x1, r.y1) : [0, 0]
    if (hands.chosen.length > 1 && !this.pencils && hands.numbers()?.turn !== null) all.push({ id: 'gspin', look: 'turn', x: 0, y: 0 })
    return knobsOf(all, to, r && { x0, y0, x1, y1 }, [this.canvas.width / dots, this.canvas.height / dots])
  }

  private island(ctx: CanvasRenderingContext2D) {
    const { canvas, zoom } = this, [x0, y0] = this.toScreen(0, 0), [w, h] = [PAPER.w * zoom, PAPER.h * zoom]
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(this.halo.picture, x0, y0, w, h)
    ctx.imageSmoothingEnabled = false
    if (zoom === Math.floor(zoom)) return void ctx.drawImage(this.paper, Math.round(x0), Math.round(y0), w, h)
    // pixels of the same size first, and then all of it a little smaller
    const k = Math.ceil(zoom), [ax, ay] = this.toPaper(0, 0).map((v) => Math.max(0, Math.floor(v))), [zx, zy] = this.toPaper(canvas.width, canvas.height), cw = Math.min(PAPER.w, Math.ceil(zx)) - ax, ch = Math.min(PAPER.h, Math.ceil(zy)) - ay
    if (cw < 1 || ch < 1) return
    if (this.big.width < cw * k || this.big.height < ch * k) Object.assign(this.big, { width: cw * k, height: ch * k })
    const b = this.big.getContext('2d')!, [sx, sy] = this.toScreen(ax, ay)
    b.imageSmoothingEnabled = false
    b.clearRect(0, 0, this.big.width, this.big.height)
    b.drawImage(this.paper, ax, ay, cw, ch, 0, 0, cw * k, ch * k)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(this.big, 0, 0, cw * k, ch * k, sx, sy, cw * zoom, ch * zoom)
    ctx.imageSmoothingEnabled = false
  }

  paint() {
    const { canvas, zoom, hands, dots } = this, ctx = canvas.getContext('2d')!, [x0, y0] = this.toScreen(0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    this.sea.style.setProperty('--x', `${x0 / dots}px`)
    this.sea.style.setProperty('--y', `${y0 / dots}px`)
    this.sea.style.setProperty('--z', `${zoom / dots}`)
    if (this.trace && !this.trace.over && !this.thor) paintTrace(ctx, this.trace, (x, y) => this.toScreen(x, y), zoom, this.tracing, dots)
    this.island(ctx)
    if (this.trace?.over && !this.thor) paintTrace(ctx, this.trace, (x, y) => this.toScreen(x, y), zoom, this.tracing, dots)
    if (this.thor) return this.thor.paint(ctx, this)
    this.painting(ctx)
    const [gx, gy] = hands.floats?.by ?? [0, 0]
    if (this.over !== null && !hands.chosen.includes(this.over)) {
      const wild = this.over >= hands.plan.blocks.length
      if (this.glowing !== this.over) this.glowing = this.over, this.glow = edgeOf(hands.drawing, wild ? [this.over] : hands.unit(this.over)), this.tag = wild ? 'Grew by itself' : nameOf(hands, this.over)
      this.dots_(ctx, this.glow, '#fff6dcaa')
    }
    this.waiting(ctx)
    this.dots_(ctx, this.edge, LIGHT, gx, gy)
    const spots = hands.spots(), labels = new Labels([...this.plates, ...spots.map((s) => footOf(this, s.x, s.y))]), posts = spots.map((s) => {
      const name = PLACES[s.name] ?? s.name
      ctx.font = `${16 * dots}px Deckhand`
      return { ...s, name, words: labels.place(ctx, dots, [name], overPost(ctx, this, name, s.x, s.y)) }
    })
    hands.plan.blocks.forEach((b, i) => (b.kind === 'closed' ? closed(ctx, this, hands, b) : b.says && this.says(ctx, b, i, labels)))
    for (const s of posts) flag(ctx, this, s.name, s.x, s.y, s.words)
    if (this.hint?.x !== undefined) ring(ctx, this, this.hint.x, this.hint.y!)
    else if (this.flash) ring(ctx, this, this.flash.x, this.flash.y, this.flash.since)
    if (this.live) stroke(ctx, this, this.live)
    this.help(ctx)
    if (this.over !== null && !hands.busy && !this.box && !hands.chosen.includes(this.over) && this.tag && this.glow.length) {
      // the name sits on top of whatever a click would take
      let [x0, x1] = [PAPER.w, 0]
      for (const p of this.glow) { const x = p % PAPER.w; if (x < x0) x0 = x; if (x > x1) x1 = x }
      const [x, y] = this.toScreen((x0 + x1) / 2, Math.floor(this.glow[0] / PAPER.w))
      ctx.font = `${16 * dots}px Deckhand`
      word(ctx, this, this.tag, x - ctx.measureText(this.tag).width / 2, Math.max(14 * dots, y - 16 * dots))
    }
    if (this.box) pulledBox(ctx, this, this.box)
    inTheAir(ctx, this, hands)
    if (this.brush) brushRing(ctx, this, this.brush)
    if (this.offers) this.dots_(ctx, (this.offered ??= edgeOf(hands.drawing, hands.touching())), '#f0bd5c')
    else this.offered = null
    if (hands.growing) this.howBig(ctx)
    else if (!this.held && !hands.moving && (!hands.busy || hands.sizing || hands.chosen.length === 1)) for (const k of this.knobs()) this.knob(ctx, k)
    if (!hands.plan.blocks.length && this.pencil && !this.live) showing(ctx, this, this.pencil, this.rings.length > 0)
  }

  /** pixels of the paper in one color, so many further. a big thing has thousands of them round it, so they are one little picture */
  /** the brush that somebody holds: where it is, how big, and if it takes away */
  brush: { at: Pt; r: number; cut: boolean } | null = null

  private dots_(ctx: CanvasRenderingContext2D, list: number[], color: string, by = 0, down = 0) {
    if (!list.length) return
    let line = this.lined.get(list)
    if (!line) {
      let [x0, x1] = [PAPER.w, 0]
      const y0 = Math.floor(list[0] / PAPER.w), y1 = Math.floor(list[list.length - 1] / PAPER.w) + 1
      for (const p of list) { const x = p % PAPER.w; if (x < x0) x0 = x; if (x >= x1) x1 = x + 1 }
      const w = x1 - x0, pic = Object.assign(document.createElement('canvas'), { width: w, height: y1 - y0 }), all = new Uint32Array(w * (y1 - y0)), k = color.slice(1).match(/../g)!.map((v) => parseInt(v, 16)), c = (((k[3] ?? 255) << 24) | (k[2] << 16) | (k[1] << 8) | k[0]) >>> 0
      for (const p of list) all[(Math.floor(p / PAPER.w) - y0) * w + (p % PAPER.w) - x0] = c
      pic.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(all.buffer), w, y1 - y0), 0, 0)
      this.lined.set(list, (line = { pic, x: x0, y: y0 }))
    }
    const [x, y] = this.toScreen(line.x + by, line.y + down), { width: w, height: h } = line.pic
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(line.pic, Math.round(x), Math.round(y), Math.round(w * this.zoom), Math.round(h * this.zoom))
  }
  private lined = new WeakMap<number[], { pic: HTMLCanvasElement; x: number; y: number }>()

  /** a photo to draw after, and if somebody is moving it right now */
  trace: Trace | null = null
  tracing = false
  /** somebody is at the sizes, so Thor stands next to the thing */
  beside = false
  /** where the next shape will stand, before anybody clicks */
  lands: { x: number; y: number; h: number; wide: number } | null = null
  /** lines to what it's in a row with, a ring where the next one goes, and Thor to compare */
  private help(ctx: CanvasRenderingContext2D) {
    const { hands, dots } = this
    ctx.lineWidth = 1.5 * dots
    ctx.strokeStyle = '#8fdcc6'
    for (const { way, at, from, to, h } of hands.guides) {
      const [a, b] = [from - 1, to + 1].map((v) => (way === 'x' ? this.toScreen(atX(at, v), atY(at, v, h)) : this.toScreen(atX(v, at), atY(v, at, h))))
      ctx.beginPath()
      ctx.moveTo(...a)
      ctx.lineTo(...b)
      ctx.stroke()
    }
    if (this.lands) {
      const { x, y, h, wide } = this.lands, w = wide / 2, all = ([[-w, -w], [w, -w], [w, w], [-w, w]] as const).map(([a, b]) => this.toScreen(atX(x + a, y + b), atY(x + a, y + b, h)))
      for (const [width, color] of [[5, '#14212a'], [2.4, '#f0bd5c']] as const) {
        ctx.lineWidth = width * dots
        ctx.strokeStyle = color
        ctx.beginPath()
        all.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)))
        ctx.closePath()
        ctx.stroke()
      }
    }
    if ((this.beside || (hands.busy && this.near && KEYS[this.near] && this.near !== 'gturn' && this.near !== 'gspin')) && hands.chosen.length) {
      const r = hands.box()
      if (r) besideIt(ctx, this, r.x0 - 12, r.y1)
    }
  }

  /** the edge of the painting, when only a little is left up to it. a painted island has its paper already */
  private painting(ctx: CanvasRenderingContext2D) {
    const { hands: { plan }, live, ink } = this, all = live?.adds ? around(ink, cover(live)) : ink
    if (ownPaper(plan, all)) return
    // it's there from the first second, and a new island starts in the middle of it with room for everything that's high
    if (isEmpty(all)) return frame(ctx, this, roomFor({ x0: PAPER.cx - 190, x1: PAPER.cx + 190, y0: PAPER.cy - 170, y1: PAPER.cy + 130 }, plan.size === 'small'), all, 0.55)
    const room = roomFor(all, plan.size === 'small'), light = room.over ? 1 : Math.max(room.near ? this.edged : 0, this.pencils || live ? 0.45 : 0.2)
    if (room.over) {
      // whatever sticks out is red
      const [x0, y0] = this.toScreen(room.box.x0, room.box.y0), [x1] = this.toScreen(room.box.x1, 0), { width, height } = this.canvas
      ctx.save()
      ctx.globalCompositeOperation = 'source-atop'
      ctx.fillStyle = '#e0402c77'
      ctx.fillRect(0, 0, width, y0)
      ctx.fillRect(0, y0, x0, height - y0)
      ctx.fillRect(x1, y0, width - x1, height - y0)
      ctx.restore()
    }
    frame(ctx, this, room, all, light)
  }

  /** the answers of the idea */
  private waiting(ctx: CanvasRenderingContext2D) {
    const { drawing, plan } = this.hands, high = (r: Ring) => drawing.floor(...r.at) ?? 0
    const hid = (x: number, y: number, h: number) => (drawing.sheet.near[Math.round(atY(x, y, h)) * PAPER.w + Math.round(atX(x, y))] ?? -1) > x + y + h + 0.6
    this.plates = []
    for (const r of this.rings) this.plates.push(paintRing(ctx, this, r, { h: high(r), hid, taken: this.plates, over: this.overRing === r.id, full: plan.blocks.some((b) => b.at && Math.hypot(b.at[0] - r.at[0], b.at[1] - r.at[1]) < r.wide) }))
    for (const { r, since } of this.gone) paintRing(ctx, this, r, { h: high(r), gone: Math.min(1, since / 0.9) })
  }
  /** the ring at a spot of the canvas */
  ringAt(x: number, y: number): Ring | null { return this.thor ? null : ringAt(this.plates, x * this.dots, y * this.dots) }

  /** what a block stands for, on its side or over it */
  private says(ctx: CanvasRenderingContext2D, b: Block, i: number, labels: Labels) {
    const { hands, dots } = this, z = hands.heightOf(i), { sheet, blocks } = hands.drawing
    if (!b.at || !b.name || paintWords(ctx, b, z, this, seenBy(sheet.who, blocks[i]?.who, (x, y) => this.toPaper(x, y)))) return
    const [x, y] = this.toScreen(atX(...b.at), atY(...b.at, z + (b.parts?.[0].size?.[2] ?? 2))), [, low] = this.toScreen(atX(...b.at), atY(...b.at, z)), lines = this.lines(b.name), high = (lines.length * 18 + 4) * dots
    strip(ctx, dots, lines, labels.place(ctx, dots, lines, [[x, y - 7 * dots], [x, low + high + 12 * dots], [x, y - 40 * dots], [x, y - 70 * dots]]))
  }
  /** a name in two lines. if it needs more, the short name has to do */
  private lines(name: string): string[] {
    const all = wrapped(name), { plan } = this.hands
    if (all.length < 3) return all
    if (this.brief.of !== plan) this.brief = { of: plan, say: briefly(plan) }
    return wrapped(this.brief.say(name))
  }
  private brief: { of: Plan | null; say: (text: string) => string } = { of: null, say: (t) => t }

  /** how big a new shape is while somebody still draws it, right under it */
  private howBig(ctx: CanvasRenderingContext2D) {
    const n = this.hands.numbers(), r = this.hands.box(), short = (v: number | null) => String(Math.round((v ?? 0) * 100) / 100)
    if (!n || !r) return
    const [x, y] = this.toScreen((r.x0 + r.x1) / 2, r.y1), say = `${short(n.wide)} by ${short(n.deep)}`
    ctx.font = `${16 * this.dots}px Deckhand`
    word(ctx, this, say, x - ctx.measureText(say).width / 2, y + 22 * this.dots)
  }

  private knob(ctx: CanvasRenderingContext2D, k: Knob) {
    const { hands } = this, near = this.near === k.h.id, s = this.dots, [i] = hands.chosen, n = near && hands.busy ? hands.numbers() : null, key = KEYS[k.h.id], two = (v: number | null) => (v === null ? '' : String(Math.round(v * 100) / 100)), say = near && (!n ? [SAYS[k.h.id] ?? '', ''].join('') : key ? `${two(n[key])}${key === 'turn' ? ' degrees' : ` ${key === 'up' ? 'off the ground' : key}`}` : n.wide !== null && n.deep !== null ? `${two(n.wide)} x ${two(n.deep)}${n.high === null ? '' : ` x ${two(n.high)}`}` : measured(hands.plan.blocks[i], k.h.id, hands.heightOf(i)))
    paintKnob(ctx, { ...k, x: k.x * s, y: k.y * s }, near, s)
    if (say) word(ctx, this, say, k.x * s + 22 * s, k.y * s)
  }
}
