import type { Pt } from '../blocks/draw/lines.ts'
import type { Rect } from '../blocks/draw/space.ts'

const INK = '#14212a', LIGHT = '#f7ead0'
/** a line of words, and the space round them */
const LINE = 18, SPACE = 6

/** a long name in lines that aren't much longer than the longest word */
export function wrapped(text: string, most = 18): string[] {
  const lines: string[] = []
  for (const w of text.split(/\s+/).filter((q) => q)) {
    const last = lines[lines.length - 1]
    if (last !== undefined && last.length + w.length < most) lines[lines.length - 1] = `${last} ${w}`
    else lines.push(w)
  }
  return lines
}

const apart = (a: Rect, b: Rect) => a.x1 <= b.x0 || a.x0 >= b.x1 || a.y1 <= b.y0 || a.y0 >= b.y1

/** dark strips with words on one picture. they never lie on each other */
export class Labels {
  private taken: Rect[]
  constructor(taken: Rect[] = []) { this.taken = [...taken] }

  /** finds the first of some places that is free. a place is the middle of the lower edge */
  place(ctx: CanvasRenderingContext2D, dots: number, lines: string[], places: Pt[]): Rect {
    ctx.font = `${16 * dots}px Deckhand`
    const half = Math.max(...lines.map((t) => ctx.measureText(t).width)) / 2 + SPACE * dots, tall = (lines.length * LINE + 4) * dots, all = places.map(([x, y]): Rect => ({ x0: x - half, x1: x + half, y0: y - tall, y1: y }))
    const r = all.find((q) => this.taken.every((t) => apart(q, t))) ?? all[0]
    this.taken.push(r)
    return r
  }
}

/** writes the lines on their strip */
export function strip(ctx: CanvasRenderingContext2D, dots: number, lines: string[], r: Rect) {
  ctx.fillStyle = `${INK}dd`
  ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0)
  ctx.save()
  ctx.font = `${16 * dots}px Deckhand`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = LIGHT
  lines.forEach((t, i) => ctx.fillText(t, (r.x0 + r.x1) / 2, r.y0 + (2 + (i + 0.5) * LINE + 1) * dots))
  ctx.restore()
}
