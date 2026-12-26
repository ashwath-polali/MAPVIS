// when only one thing on a painting gets painted again, the rest of it stays still
import { canvasOf, easel, paper, type Pix } from './pics.ts'
import type { Box } from './piece.ts'
import { Reveal, Waiting } from './reveal.ts'

/** a piece of a picture. without its mask it's a square, and with it only those pixels are there */
function cropped(p: Pix, [x, y, w, h]: Box, mask?: Uint8Array): Pix {
  const out = new ImageData(w, h)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (y + j) * p.width + x + i; if (!mask || mask[k]) out.data.set(p.data.subarray(k * 4, k * 4 + 4), (j * w + i) * 4) }
  return out
}

/** what's new on a painting, and where, or null when it's the same one. the brush goes a little over it */
export function news(was: Pix, now: Pix): { box: Box; mask: Uint8Array } | null {
  const { width: w, height: h } = now, mask = new Uint8Array(w * h)
  if (was.width !== w || was.height !== h) return null
  let x0 = w, y0 = h, x1 = 0, y1 = 0
  for (let i = 0; i < w * h; i++) {
    const k = i * 4, a = was.data, b = now.data
    if (a[k + 3] === b[k + 3] && (!a[k + 3] || (a[k] === b[k] && a[k + 1] === b[k + 1] && a[k + 2] === b[k + 2]))) continue
    const x = i % w, y = (i - x) / w
    for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let l = Math.max(0, x - 1); l <= Math.min(w - 1, x + 1); l++) mask[j * w + l] = 1
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
  }
  if (x1 < x0) return null
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(w - 1, x1 + 1); y1 = Math.min(h - 1, y1 + 1)
  return { box: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], mask }
}

/** a big picture that stands still, with a small one on it that moves */
function over(still: Pix, [x, y]: Box) {
  const under = canvasOf(still), [all, c] = paper(still.width, still.height), on = easel()
  return (p: Pix) => { c.clearRect(0, 0, all.width, all.height); c.drawImage(under, 0, 0); c.drawImage(on(p), x, y); return all }
}

/** the new thing gets painted into the old picture. it's quick, because there's not much of it */
export class Repaint {
  readonly long: number
  private show: Reveal
  private lay: (p: Pix) => HTMLCanvasElement
  constructor(was: Pix, now: Pix, { box, mask }: { box: Box; mask: Uint8Array }) {
    const rest = new ImageData(new Uint8ClampedArray(was.data), was.width, was.height)
    for (let i = 0; i < mask.length; i++) if (mask[i]) rest.data[i * 4 + 3] = 0
    this.show = new Reveal(cropped(was, box, mask), cropped(now, box, mask), undefined, 0.45)
    this.lay = over(rest, box)
    this.long = this.show.long
  }
  at(t: number) { return this.lay(this.show.at(t)) }
}

/** the painter works on one square of it */
export class Working {
  private wait: Waiting
  private lay: (p: Pix) => HTMLCanvasElement
  constructor(still: Pix, box: Box) {
    this.wait = new Waiting(cropped(still, box))
    this.lay = over(still, box)
  }
  after(t: number) { return this.lay(this.wait.after(t)) }
}
