import type { Sprite } from './draw/pen.ts'
import { both, isEmpty } from './draw/space.ts'
import type { Piece } from './pieces.ts'
import type { Block } from './plan.ts'

/** a hole is a shape that isn't there: it takes away from whatever it goes through. windows, doors, eyes, caves and bowls are all the same thing */
export const isHole = (b: Block | undefined) => !!b && b.hole === true && b.kind === 'model'

/** how much closer something has to be to count as in front, so two sides at the same spot don't flicker */
export const EDGE = 0.07

/** it's darker in there than outside */
export const DIM = 0.62

/** does a hole go through a thing. one that is in a group only goes through its group */
export const through = (h: Piece, p: Piece) => p.who >= 0 && !p.front && !isEmpty(both(h.s, p.s)) && (h.b.group === undefined || h.b.group === p.b.group)

/** takes a hole out of a solid. front and back are where the solid starts and ends at every pixel, inner is what the wall of the hole looks like in it. gives how many pixels are left the way they were */
export function bored(front: Sprite, back: Sprite | null, h: Piece, inner: Sprite): number {
  const q = both(front, h.s), wf = front.x1 - front.x0, wh = h.s.x1 - h.s.x0, hf = h.front!, whf = hf.x1 - hf.x0, wi = inner.x1 - inner.x0
  let gone = 0
  for (let y = q.y0; y < q.y1; y++) for (let x = q.x0; x < q.x1; x++) {
    const i = (y - front.y0) * wf + x - front.x0, j = (y - h.s.y0) * wh + x - h.s.x0
    if (!front.part[i] || !h.s.part[j] || x < hf.x0 || x >= hf.x1 || y < hf.y0 || y >= hf.y1) continue
    const k = (y - hf.y0) * whf + x - hf.x0, deep = front.near[i], ends = h.s.near[j]
    if (!hf.part[k] || deep > hf.near[k] + EDGE || deep <= ends + EDGE) continue
    let end = deep - 7.5
    if (back) {
      const X = x - back.x0, Y = y - back.y0, w = back.x1 - back.x0
      end = X >= 0 && Y >= 0 && X < w && y < back.y1 && back.part[Y * w + X] ? back.near[Y * w + X] : deep
    }
    gone++
    const n = (y - inner.y0) * wi + x - inner.x0
    if (ends <= end + EDGE || x < inner.x0 || x >= inner.x1 || y < inner.y0 || y >= inner.y1 || !inner.part[n]) { front.part[i] = 0; front.near[i] = -1e6; continue }
    front.near[i] = ends
    front.sunny[i] = 0
    front.how[i] = 0
    for (let c = 0; c < 3; c++) front.rgb[3 * i + c] = inner.rgb[3 * n + c] * DIM
  }
  return gone
}

/** a sprite somebody can cut into, without changing the one it comes from */
export const own = (s: Sprite): Sprite => ({ ...s, near: s.near.slice(), rgb: s.rgb.slice(), sunny: s.sunny.slice(), part: s.part.slice(), how: s.how.slice() })

/** what of a sprite is closer comes over another one of the same size and place or bigger */
export function overlaid(on: Sprite, s: Sprite) {
  const w = on.x1 - on.x0, ws = s.x1 - s.x0, q = both(on, s)
  for (let y = q.y0; y < q.y1; y++) for (let x = q.x0; x < q.x1; x++) {
    const p = (y - on.y0) * w + x - on.x0, i = (y - s.y0) * ws + x - s.x0
    if (!s.part[i] || (on.part[p] && s.near[i] <= on.near[p] + 0.02)) continue
    on.near[p] = s.near[i]
    on.part[p] = s.part[i]
    on.how[p] = s.how[i]
    on.sunny[p] = s.sunny[i]
    for (let c = 0; c < 3; c++) on.rgb[3 * p + c] = s.rgb[3 * i + c]
  }
}
