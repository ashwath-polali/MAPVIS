import type { Pt } from './draw/lines.ts'
import { inside } from './draw/lines.ts'
import type { Drawing } from './drawing.ts'
import type { Block } from './plan.ts'
import { isFloor, isLaid, isLink, isThing } from './plan.ts'
import { middleOf } from './turn.ts'

/** what goes along when a floor is moved: everything on top of it, and the stairs that hang on it */
export function goesAlong(d: Drawing, blocks: Block[], i: number): number[] {
  const b = d.blocks[i], high = b?.h ?? 0, plate = b && isFloor(b) ? d.plates.find((q) => q.b === b) : undefined
  if (!plate) return []
  const on = new Set([i]), here = (p: Pt) => inside(plate.p, ...p)
  blocks.forEach((q, k) => {
    if (k === i || !isFloor(q)) return
    const other = d.plates.find((w) => w.b === d.blocks[k])
    if (other && other.h > high && other.p.filter(here).length > other.p.length * 0.7) on.add(k)
  })
  const mine = (p: Pt) => {
    const top = d.plateAt(...p)
    return !!top && on.has(d.blocks.indexOf(top.b))
  }
  blocks.forEach((q, k) => {
    if (isLink(q) ? !!q.from && Array.isArray(q.to) && (mine(q.from) || mine(q.to)) : isThing(q) || isLaid(q) ? mine(q.at ?? q.from ?? (q.along ? q.along[q.along.length >> 1] : middleOf(q))) : false) on.add(k)
  })
  on.delete(i)
  return [...on]
}
