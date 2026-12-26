import type { Pt } from '../blocks/draw/lines.ts'
import { STEP, atX, atY } from '../blocks/draw/space.ts'
import type { Ring } from './rings.ts'

interface Screen { toScreen(px: number, py: number): Pt; dots: number; zoom: number }
/** how a ring looks right now. `full` is when something stands in it already, and `gone` goes from 0 to 1 when it's done */
interface Now { h: number; over?: boolean; full?: boolean; gone?: number; /** words that are there already */ taken?: Plate[]; /** says if something stands in front of a spot */ hid?: (x: number, y: number, h: number) => boolean }
/** where the words are, in pixels of the screen */
export interface Plate { r: Ring; x0: number; y0: number; x1: number; y1: number; /** a small ring can be taken anywhere */ ring?: [number, number, number, number] }

const INK = '#14212a', LIGHT = '#fff6dc', TEAL = '#8fdcc6', GOLD = '#f0bd5c'
/** a line of words, and the space round them */
export const TALL = 18, SPACE = 5

/** two lines of about the same length when one would be too long */
export function twoLines(s: string, most = 15): string[] {
  if (s.length <= most) return [s]
  const [best] = [...s.matchAll(/ /g)].map((m) => m.index).sort((a, b) => Math.abs(a - s.length / 2) - Math.abs(b - s.length / 2))
  return best === undefined ? [s] : [s.slice(0, best), s.slice(best + 1)]
}
/** half as wide as the ring is on a screen with zoom 1. it's half as tall as it's wide */
export const halfOf = (r: Ring) => r.wide * STEP * Math.SQRT2

/** soft dots on the ground with the words of an answer. they're only on the screen and never in the drawing */
export function paintRing(ctx: CanvasRenderingContext2D, to: Screen, r: Ring, { h, over = false, full = false, gone = 0, taken = [], hid }: Now): Plate {
  const s = to.dots, [x, y] = to.toScreen(atX(...r.at), atY(...r.at, h)), rx = halfOf(r) * to.zoom * (1 + gone * 0.3), ry = rx / 2, long = Math.PI * 2 * Math.sqrt((rx * rx + ry * ry) / 2), small = r.wide < 4
  const many = Math.max(8, Math.round(long / (13 * s))), wide = r.wide * (1 + gone * 0.3)
  const dots = Array.from({ length: many }, (_, i) => [r.at[0] + wide * Math.cos((i * 2 * Math.PI) / many), r.at[1] + wide * Math.sin((i * 2 * Math.PI) / many)]).filter(([u, v]) => !hid?.(u, v, h)).map(([u, v]) => to.toScreen(atX(u, v), atY(u, v, h)))
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.globalAlpha = 1 - gone
  for (const [w, c] of [[9, `${INK}66`], [5, gone ? GOLD : over ? TEAL : `${LIGHT}dd`]] as const) {
    ctx.lineWidth = w * s
    ctx.strokeStyle = c
    ctx.beginPath()
    for (const [u, v] of dots) {
      ctx.moveTo(u, v)
      ctx.lineTo(u + 0.1, v)
    }
    ctx.stroke()
  }
  const lines = twoLines(r.short), tall = lines.length * TALL * s, below = y + ry + SPACE * s
  ctx.font = `${16 * s}px Deckhand`
  const half = Math.max(...lines.map((t) => ctx.measureText(t).width)) / 2 + SPACE * s, free = (a: number) => taken.every((p) => x + half < p.x0 || x - half > p.x1 || a + tall < p.y0 || a > p.y1), places = [...(small || full ? [] : [y - tall / 2]), below, y - ry - SPACE * s - tall]
  // words never lie on other words
  const y0 = places.find(free) ?? places[0]
  if (!gone) {
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.lineWidth = 7 * s
    ctx.strokeStyle = `${INK}e6`
    ctx.fillStyle = over ? TEAL : LIGHT
    lines.forEach((t, i) => ctx.strokeText(t, x, y0 + (i + 0.5) * TALL * s))
    lines.forEach((t, i) => ctx.fillText(t, x, y0 + (i + 0.5) * TALL * s))
  }
  ctx.restore()
  return { r, x0: x - half, y0, x1: x + half, y1: y0 + tall, ...(small && { ring: [x, y, rx, ry] as [number, number, number, number] }) }
}

/** the ring whose words are at a pixel of the screen */
export const ringAt = (plates: Plate[], x: number, y: number): Ring | null =>
  plates.findLast((p) => (x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1) || (p.ring && ((x - p.ring[0]) / p.ring[2]) ** 2 + ((y - p.ring[1]) / p.ring[3]) ** 2 < 1.1))?.r ?? null
