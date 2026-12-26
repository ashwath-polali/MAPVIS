import { FALL, LIP, WALK, WET } from '../blocks/draw/sheet.ts'
import { PAPER } from '../blocks/draw/space.ts'
import { Drawing } from '../blocks/drawing.ts'
import { picture, type Picture } from '../blocks/picture.ts'
import type { Plan } from '../blocks/plan.ts'

/** the drawing of an island the way python takes it. every array is cut to the paper the painter had */
export interface HandOver {
  drawing: Drawing
  picture: Picture
  size: [number, number]
  middle: [number, number]
  arrays: Record<'part' | 'who' | 'near' | 'ground part' | 'ground who' | 'ground near' | 'flag', Uint8Array | Int16Array | Float32Array>
  /** stairs and bridges: which block, and how high its two ends are */
  joins: [number, number, number][]
  docks: [number, number][]
  /** where the landmarks touch the ground */
  solid: Record<string, [number, number][][]>
  /** and where the ones that stand on something else would, because they still hide him */
  over: Record<string, [number, number][][]>
}

/** guide is guide.json, which says where on its paper the island lay when it was painted */
export function handOver(plan: Plan, guide: { origin?: [number, number]; paper?: [number, number] } | null): HandOver {
  const drawing = new Drawing().draw({ ...plan, ...(guide?.origin && { origin: guide.origin }), ...(guide?.paper && { paper: guide.paper }) }), p = picture(drawing), { w, h, origin } = p
  const dx = PAPER.cx - origin[0], dy = PAPER.cy - origin[1]
  const cut = <T extends Uint8Array | Int16Array | Float32Array>(from: T, out: T, empty = 0): T => {
    if (empty) out.fill(empty)
    for (let y = Math.max(0, -dy); y < Math.min(h, PAPER.h - dy); y++) {
      const x0 = Math.max(0, -dx), x1 = Math.min(w, PAPER.w - dx), at = (y + dy) * PAPER.w + dx
      if (x1 > x0) out.set(from.subarray(at + x0, at + x1), y * w + x0)
    }
    return out
  }
  // a fence next to the edge closes the thin strip behind it too, and only the page knows that strip
  const standing = (k: 'solid' | 'over') => Object.fromEntries(drawing.pieces.filter((q) => (q.b.kind === 'model' || (k === 'solid' && q.b.kind === 'fence')) && q[k].length).map((q) => [q.who, q[k] as [number, number][][]]))
  const { sheet, ground } = drawing, n = w * h, whole = (v: { who: ArrayLike<number> }) => Int16Array.from(v.who)
  return {
    drawing, picture: p, size: [w, h], middle: origin,
    arrays: {
      part: cut(Uint8Array.from(sheet.part), new Uint8Array(n)), who: cut(whole(sheet), new Int16Array(n)), near: cut(Float32Array.from(sheet.near), new Float32Array(n), -1e6),
      'ground part': cut(Uint8Array.from(ground.part), new Uint8Array(n)), 'ground who': cut(whole(ground), new Int16Array(n)), 'ground near': cut(Float32Array.from(ground.near), new Float32Array(n), -1e6),
      flag: cut(Uint8Array.from(ground.flag), new Uint8Array(n)),
    },
    joins: drawing.joins.map((q) => [q.b.who, q.from, q.to]),
    docks: drawing.docks.map((b) => [b.who, drawing.plates.find((q) => q.b.who === b.who)?.h ?? 1.5]),
    solid: standing('solid'),
    over: standing('over'),
  }
}

export { FALL, LIP, WALK, WET }
