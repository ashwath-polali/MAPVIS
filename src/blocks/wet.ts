import { outlineOf } from './draw/ground.ts'
import type { Line } from './draw/lines.ts'
import { curve, inside, offLine } from './draw/lines.ts'
import type { Block } from './plan.ts'

/** the bank of a river. nobody can stand that close to the water */
export const BANK = 0.4

/** a river on its line, or a pond with its edge */
export interface Water { b: Block; line?: Line; edge?: Line }

export const watersOf = (blocks: Block[]): Water[] =>
  blocks.flatMap((b): Water[] => (b.kind === 'stream' && b.along ? [{ b, line: curve(b.along, false) }] : b.kind === 'pool' && (b.round || b.box || b.shape) ? [{ b, edge: outlineOf(b, true) }] : []))

/** how far a spot is from some water. less than nothing is in it */
export const offWater = ({ b, line, edge }: Water, x: number, y: number) => (line ? offLine(line, x, y) - (b.wide ?? 1.6) / 2 : (inside(edge!, x, y) ? -1 : 1) * offLine(edge!, x, y, true))

const known = new WeakMap<Block[], Water[]>()
/** is a spot far enough from every river and pond that somebody can stand there */
export function isDry(blocks: Block[], x: number, y: number, room = BANK) {
  let all = known.get(blocks)
  if (!all) known.set(blocks, (all = watersOf(blocks)))
  return all.every((w) => offWater(w, x, y) >= room)
}
