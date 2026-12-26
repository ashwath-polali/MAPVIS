import { cellsOf } from '../blocks/art.ts'
import { spotsOn } from '../blocks/boards.ts'
import { Drawing } from '../blocks/drawing.ts'
import { PAPER } from '../blocks/draw/space.ts'
import type { Plan } from '../blocks/plan.ts'
import type { Look } from './look.ts'

/** a big side with nothing on it. a plain side comes back as a plain side, so somebody should draw on it first */
export interface Flat { block: number; part: number; id: string; name: string; side: string; size: number; at: [number, number] }
const SIDES: Record<string, string> = { 'left side': 'left', 'right side': 'right', top: 'top', front: 'front', back: 'back' }

/** the biggest empty side of every thing that takes up some of the picture. 1300 pixels are about five people next to each other.
    nobody draws on a ball, a rope or a rail, and what other things lie on isn't empty */
export function flats(plan: Plan, all: Look[], least = 1300): Flat[] {
  const big = all.filter((s) => s.kind === 'model' && s.own && s.many === 1 && s.part > 0.05)
  if (!big.length) return []
  const d = new Drawing().draw(plan)
  return big.flatMap((s) => s.who.flatMap((i) => {
    const b = plan.blocks[i], t = d.sidesAt(i), own = d.blocks[i]?.who
    if (!t || b.hidden || b.kind !== 'model') return []
    // what's really seen of it, because twenty keys can lie on a keyboard
    let seen = 0, whole = 0, x_ = 0, y_ = 0
    for (let y = t.s.y0, k = 0; y < t.s.y1; y++) for (let x = t.s.x0; x < t.s.x1; x++, k++) if (t.s.part[k]) { whole++; if (d.sheet.who[y * PAPER.w + x] === own && d.sheet.part[y * PAPER.w + x]) { seen++; x_ += x; y_ += y } }
    if (!whole || seen < whole * 0.75) return []
    return spotsOn(d, i).flatMap((q): Flat[] => {
      const part = b.parts![q.part], art = part?.art?.[q.id], cells = art ? cellsOf(art) : null, thin = part?.size ? Math.min(...part.size.slice().sort((m, n) => m - n).slice(1)) < 1 : true
      if (q.size < least || thin || !['box', 'wedge', 'drawn'].includes(part?.shape ?? '') || (cells && cells.reduce((n, c) => n + (c > 0 ? 1 : 0), 0) > cells.length * 0.1)) return []
      return [{ block: i, part: q.part, id: q.id, name: s.name, side: SIDES[q.name] ?? q.name, size: q.size, at: [Math.round(s.box[0] + (s.box[2] - s.box[0]) / 2), Math.round(s.box[1] + (s.box[3] - s.box[1]) / 2)] }]
    })
  }).sort((a, b) => b.size - a.size).slice(0, 1)).sort((a, b) => b.size - a.size)
}
