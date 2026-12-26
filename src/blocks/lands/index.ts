import type { Line, Pt } from '../draw/lines.ts'
import { area, middle } from '../draw/lines.ts'
import { outlineOf } from '../draw/ground.ts'
import { atX, atY } from '../draw/space.ts'
import type { Block, Plan } from '../plan.ts'
import { NATURAL } from '../plan.ts'
import { usedOf } from '../room.ts'
import { bowl } from './bowl.ts'
import { flat } from './flat.ts'
import { pair } from './pair.ts'
import { peak } from './peak.ts'
import { plain } from './plain.ts'
import { ring } from './ring.ts'
import { steps } from './steps.ts'
import { stilts } from './stilts.ts'

// what the first line on the ocean can become. every kind is one file in this folder with one function. all of its land stays inside
// his line, and all of it is made of blocks he can pull on, move and delete

/** p is his outline, start is where his line begins, and tall goes down from 1 when the rock has to be lower */
export type Make = (p: Line, start: Pt, b: Block, plan: Pick<Plan, 'nature'>, tall: number) => Block[]
export interface Land { id: string; name: string; tip: string; make: Make }

export const LANDS: Land[] = [
  { id: 'steps', name: 'Steps', tip: 'A floor, a terrace next to it, and rock behind them', make: steps },
  { id: 'flat', name: 'Flat', tip: 'Low sand and pools, with room for something giant', make: flat },
  { id: 'bowl', name: 'Bowl', tip: 'A field with steps to sit on around it', make: bowl },
  { id: 'peak', name: 'Mountain', tip: 'One high mountain with a way that goes up around it', make: peak },
  { id: 'ring', name: 'Ring', tip: 'Land around a lagoon that opens to the sea', make: ring },
  { id: 'pair', name: 'Two islands', tip: 'A low one and a high one with a long bridge between them', make: pair },
  { id: 'stilts', name: 'On the water', tip: 'Wooden decks on posts, and no ground at all', make: stilts },
  { id: 'plain', name: 'Just land', tip: 'Only your line, at one height. You build the rest', make: plain },
]

const TRIES = [[1, 1], [1, 0.85], [1, 0.72], [0.96, 0.72], [0.92, 0.7], [0.88, 0.68], [0.84, 0.65], [0.8, 0.62], [0.75, 0.6], [0.7, 0.6], [0.65, 0.6], [0.6, 0.6], [0.5, 0.6], [0.4, 0.6]]
const FULL = 0.96
const round = (v: number) => Math.round(v * 100) / 100 + 0

/** how much of one painting it takes, with the sand round it and the trees that grow on it */
function partOf(blocks: Block[]) {
  const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  // sand has no shape of its own, it lies round everything
  for (const b of blocks) for (const [x, y] of b.kind === 'beach' ? [] : b.from ? [b.from, b.to as Pt] : b.at ? [b.at] : outlineOf(b, true)) {
    const h = b.from || b.at ? 1 : Number(b.h ?? 2)
    r.x0 = Math.min(r.x0, atX(x, y) - 20), r.x1 = Math.max(r.x1, atX(x, y) + 20), r.y0 = Math.min(r.y0, atY(x, y, h) - (b.from || b.at ? 0 : NATURAL.includes(b.kind) ? 46 : 14)), r.y1 = Math.max(r.y1, atY(x, y, 0) + 22)
  }
  return usedOf(r).part
}

/** what this line becomes as this kind of land. it always fits into one painting: first the rock gets lower, then all of it a little smaller */
export function landOf(kind: string, block: Block, plan: Pick<Plan, 'nature'>, start?: Pt): Block[] {
  const { make } = LANDS.find((k) => k.id === kind) ?? LANDS[0], p = outlineOf({ ...block, kind: 'land' }, true), m = middle(p)
  // a small rock stays a small rock
  if (Math.sqrt(Math.abs(area(p))) < 9) return [block]
  const s = start ?? (block.shape as Line | undefined)?.[0] ?? p[0], small = ([x, y]: Pt, k: number): Pt => [round(m[0] + (x - m[0]) * k), round(m[1] + (y - m[1]) * k)]
  let all: Block[] = [], was = 0, by = 1
  for (const [k, tall] of TRIES) {
    const line = k === 1 ? p : p.map((q) => small(q, k)), last = k === TRIES[TRIES.length - 1][0]
    // a size that is a lot too big isn't worth building
    if (!last && (was * (k / by) ** 2 * 0.92 >= FULL || partOf([{ kind: 'quay', shape: line, h: 1 }]) >= FULL)) continue
    all = make(line, small(s, k), block, plan, tall)
    was = partOf(all), by = k
    if (was < FULL) break
  }
  // a line that is too small for this kind is still an island where a ship can land
  return all.some((b) => b.kind === 'dock') ? all : plain(p, s, block, plan, 1)
}
