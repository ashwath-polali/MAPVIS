import { outlineOf } from '../blocks/draw/ground.ts'
import type { Pt } from '../blocks/draw/lines.ts'
import type { Rect } from '../blocks/draw/space.ts'
import { PAPER, STEP, atX, atY } from '../blocks/draw/space.ts'
import type { Hands } from '../blocks/hands.ts'
import { boxed, oval } from '../blocks/pencil/between.ts'
import type { Pen } from '../blocks/pencil/land.ts'
import type { Block } from '../blocks/plan.ts'
import { strip } from './labels.ts'
import { middleOf } from '../blocks/turn.ts'

type Ctx = CanvasRenderingContext2D
/** where a pixel of the paper is on the screen */
export interface On { toScreen(px: number, py: number): Pt; zoom: number; dots: number }
/** a line that is being drawn right now, in pixels of the paper */
export interface Live { line: Pt[]; pen: Pen; color: string; /** how thick it is on the ground, in steps. without it the inside counts */ wide?: number; h: number; /** it makes the island bigger, and it has so much below it, in pixels */ adds?: number }

const INK = '#14212a', LIGHT = '#fff6dc'

/** words on a dark strip */
export function word(ctx: Ctx, { dots: s }: On, text: string, x: number, y: number) {
  ctx.font = `${16 * s}px Deckhand`
  ctx.textBaseline = 'middle'
  const w = ctx.measureText(text).width
  ctx.fillStyle = `${INK}dd`
  ctx.fillRect(x - 6 * s, y - 10 * s, w + 12 * s, 20 * s)
  ctx.fillStyle = '#f7ead0'
  ctx.fillText(text, x, y + s)
}

/** a small post with a name over a place of the game. it's as high as it takes to reach its words */
export function flag(ctx: Ctx, on: On, name: string, px: number, py: number, words: Rect) {
  const [x, y] = on.toScreen(px, py), s = on.dots, high = Math.max(18 * s, y - words.y1), foot = (r: number, color: string) => {
    ctx.beginPath()
    ctx.ellipse(x, y, r * s, (r > 6 ? 5 : 3) * s, 0, 0, 7)
    ctx.fillStyle = color
    ctx.fill()
  }
  ctx.fillStyle = `${INK}dd`
  ctx.fillRect(x - 1.5 * s, y - high, 3 * s, high)
  foot(9, `${INK}dd`)
  foot(6, '#f0bd5c')
  strip(ctx, s, [name], words)
}
/** the gold dot at the foot of a post */
export function footOf(on: On, px: number, py: number): Rect {
  const [x, y] = on.toScreen(px, py), s = on.dots
  return { x0: x - 10 * s, x1: x + 10 * s, y0: y - 6 * s, y1: y + 6 * s }
}

/** where the words of a post can be, the best place first */
export function overPost(ctx: Ctx, on: On, name: string, px: number, py: number): Pt[] {
  const [x, y] = on.toScreen(px, py), s = on.dots, side = ctx.measureText(name).width / 2 - 2 * s
  return [20, 42, 64].flatMap((up): Pt[] => [[x + side, y - up * s], [x - side, y - up * s]])
}

/** ground he doesn't go on can't be seen in the drawing, so it gets a dashed line here */
export function closed(ctx: Ctx, on: On, hands: Hands, b: Block) {
  const h = hands.drawing.floor(...middleOf(b)) ?? 0, s = on.dots
  ctx.setLineDash([6 * s, 5 * s])
  ctx.lineWidth = 2 * s
  ctx.strokeStyle = '#f0957a'
  ctx.beginPath()
  for (const p of outlineOf(b)) ctx.lineTo(...on.toScreen(atX(...p), atY(...p, h)))
  ctx.closePath()
  ctx.stroke()
  ctx.setLineDash([])
}

/** how long the place of a new hint can be seen by itself, in seconds */
export const FLASH = 3
/** where a hint is about. with `since` it gets bigger and smaller, and then it goes away */
/** how much a brush reaches */
export function brushRing(ctx: Ctx, on: On, { at, r, cut }: { at: Pt; r: number; cut: boolean }) {
  const [x, y] = on.toScreen(...at), s = on.dots, wide = Math.max(4 * s, r * STEP * Math.SQRT2 * on.zoom)
  for (const [w, c] of [[4, `${INK}99`], [2, cut ? '#ff8a78' : '#fff6dc']] as const) {
    ctx.lineWidth = w * s
    ctx.strokeStyle = c
    ctx.beginPath()
    ctx.ellipse(x, y, wide, wide / 2, 0, 0, 7)
    ctx.stroke()
  }
}

export function ring(ctx: Ctx, on: On, px: number, py: number, since?: number) {
  const [x, y] = on.toScreen(px, py), s = on.dots * (since === undefined ? 1 : 1.15 + 0.25 * Math.sin(since * 6.3))
  ctx.globalAlpha = since === undefined ? 1 : Math.min(1, since * 5, (FLASH - since) * 2)
  for (const [w, c] of [[7, INK], [3, '#f0bd5c']] as const) {
    ctx.lineWidth = w * s
    ctx.strokeStyle = c
    ctx.beginPath()
    ctx.ellipse(x, y, 30 * s, 17 * s, 0, 0, 7)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

/** a box pulled over things to choose them */
export function pulledBox(ctx: Ctx, on: On, [a, z]: [Pt, Pt]) {
  const [x0, y0] = on.toScreen(...a), [x1, y1] = on.toScreen(...z)
  ctx.fillStyle = '#f0bd5c22'
  ctx.strokeStyle = '#f0bd5c'
  ctx.lineWidth = 2 * on.dots
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
  ctx.strokeRect(x0, y0, x1 - x0, y1 - y0)
}

/** how far the island goes when the line that is being drawn is part of it */
export function cover(l: Live): Rect {
  const p = corners(l), x = p.map((q) => q[0]), y = p.map((q) => q[1]), low = l.adds ?? 0
  return { x0: Math.min(...x) - low / 3, x1: Math.max(...x) + low / 3, y0: Math.min(...y), y1: Math.max(...y) + low }
}

/** the line somebody draws, and what it will cover */
export function stroke(ctx: Ctx, on: On, l: Live) {
  const { zoom, dots } = on, p = l.line, a = p[0], z = p[p.length - 1]
  ctx.save()
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.beginPath()
  for (const q of corners(l)) ctx.lineTo(...on.toScreen(...q))
  if (l.pen !== 'free') ctx.closePath()
  if (l.wide === undefined) {
    ctx.fillStyle = `${l.color}88`
    ctx.fill()
  } else {
    ctx.strokeStyle = `${l.color}bb`
    ctx.lineWidth = Math.max(2 * dots, l.wide * STEP * zoom * 0.95)
    ctx.stroke()
  }
  for (const [w, c] of [[6, INK], [3, LIGHT]] as const) {
    ctx.lineWidth = w * dots
    ctx.strokeStyle = c
    ctx.stroke()
  }
  if (l.pen === 'free' && l.wide === undefined) {
    ctx.setLineDash([3 * dots, 7 * dots])
    ctx.beginPath()
    ctx.moveTo(...on.toScreen(...z))
    ctx.lineTo(...on.toScreen(...a))
    ctx.stroke()
  }
  ctx.restore()
}

/** the edge of a line, of a box or of an oval, the way it lies on the ground */
function corners({ line, pen, h }: Live): Pt[] {
  if (pen === 'free') return line
  const made = (pen === 'square' ? boxed : oval)(line[0], line[line.length - 1], h, 0.02)
  return made ? outlineOf({ kind: 'land', ...made }, true).map((p): Pt => [atX(...p), atY(...p, h)]) : line
}

/** a shape in the air: a line of dots goes down from it to where it would land, and its shadow lies there */
export function inTheAir(ctx: Ctx, on: On, hands: Hands) {
  const low = hands.landing(), [i] = hands.chosen, { dots } = on
  if (!low) return
  const { sheet, blocks } = hands.drawing, who = blocks[i]?.who, px = atX(low.x, low.y), end = atY(low.x, low.y, low.h)
  let from = atY(low.x, low.y, hands.heightOf(i))
  while (from < end - 1 && sheet.who[Math.floor(from) * PAPER.w + Math.floor(px)] === who) from++
  const [x, y0] = on.toScreen(px, from), [, y1] = on.toScreen(px, end), r = Math.max(14 * dots, low.wide * 0.62 * STEP * on.zoom)
  ctx.save()
  ctx.fillStyle = '#0a141c70'
  ctx.beginPath()
  ctx.ellipse(x, y1, r, r / 2, 0, 0, 7)
  ctx.fill()
  ctx.lineCap = 'round'
  for (const [w, color] of [[6, INK], [3, LIGHT]] as const) {
    ctx.setLineDash([0.1, 8 * dots])
    ctx.lineWidth = w * dots
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.moveTo(x, y1)
    ctx.lineTo(x, y0)
    ctx.stroke()
  }
  ctx.restore()
}

/** a pencil that draws an island by itself until somebody else does it. `wide` when it goes round the answers of an idea */
export function showing(ctx: Ctx, on: On, seconds: number, wide: boolean) {
  const { dots } = on, t = Math.min(1, (seconds % 5) / 3.4), fade = Math.min(1, Math.max(0, 5 - (seconds % 5)) / 0.8), n = 90, at = (i: number): Pt => {
    const a = (i / n) * 6.283 - 2.2, wave = 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5), c = Math.cos(a), s = Math.sin(a), out = (v: number) => Math.sign(v) * Math.abs(v) ** 0.65
    return wide ? on.toScreen(PAPER.cx + 220 * (1 + wave / 4) * out(c), PAPER.cy + 44 + 112 * (1 + wave / 4) * out(s)) : on.toScreen(PAPER.cx + 170 * (1 + wave) * c, PAPER.cy + 88 * (1 + wave) * s)
  }
  ctx.save()
  ctx.globalAlpha = 0.75 * fade
  ctx.lineCap = 'round'
  ctx.setLineDash([2 * dots, 9 * dots])
  ctx.lineWidth = 4 * dots
  ctx.strokeStyle = LIGHT
  ctx.beginPath()
  for (let i = 0; i <= n * t; i++) ctx.lineTo(...at(i))
  ctx.stroke()
  ctx.setLineDash([])
  ctx.globalAlpha = fade
  pencil(ctx, at(n * t), dots * 1.6)
  ctx.restore()
}

function pencil(ctx: Ctx, at: Pt, size: number) {
  ctx.translate(...at)
  ctx.scale(size, size)
  ctx.rotate(0.6)
  for (const [c, x, y, w, h] of [[INK, -5, -29, 10, 25], ['#f0bd5c', -3, -27, 6, 19], ['#f0957a', -3, -27, 6, 4]] as const) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  for (const [c, r, tip] of [[INK, 5, 2], [LIGHT, 3, -2]] as const) {
    ctx.fillStyle = c
    ctx.beginPath()
    for (const q of [[-r, -8], [r, -8], [0, tip]] as Pt[]) ctx.lineTo(...q)
    ctx.fill()
  }
}
