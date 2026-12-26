import type { Line } from '../draw/lines.ts'
import { along } from '../draw/lines.ts'
import { PAPER, STEP } from '../draw/space.ts'
import { atX, atY } from '../draw/space.ts'
import type { Drawing } from '../drawing.ts'
import type { Block } from '../plan.ts'
import { outlineOf } from '../draw/ground.ts'
import { inside } from '../draw/lines.ts'
import type { Made } from './land.ts'
import { groundAt } from './water.ts'

/** takes away everything of some kinds that a line goes over */
export function rubbed(d: Drawing, line: Line, kinds: string[]): Made | null {
  const spots = along(line, 3, false), hit = (b: Block, i: number) => {
    const who = d.blocks[i]?.who
    return spots.some(([px, py]) => {
      const x = Math.floor(px), y = Math.floor(py)
      if (x < 0 || y < 0 || x >= PAPER.w || y >= PAPER.h) return false
      if (d.ground.who[y * PAPER.w + x] === who) return true
      if (!b.along && !b.box && !b.round && !b.shape) return !!b.from && Array.isArray(b.to) && Math.hypot(px - (atX(...b.from) + atX(...b.to)) / 2, py - (atY(...b.from, d.floor(...b.from) ?? 0) + atY(...b.to, d.floor(...b.to) ?? 0)) / 2) < STEP * 2
      const g = groundAt(d, px, py)
      return b.along && b.kind !== 'path' ? b.along.some((p) => Math.hypot(p[0] - g.x, p[1] - g.y) < 1.5) : inside(outlineOf(b, true), g.x, g.y)
    })
  }
  const blocks = d.plan.blocks.filter((b, i) => !(kinds.includes(b.kind) && hit(b, i)))
  return blocks.length < d.plan.blocks.length ? { blocks, made: [] } : null
}
