import { round, shifted } from '../moved.ts'
import type { Block } from '../plan.ts'
import { isFloor } from '../plan.ts'

/** blocks that were made round 0,0 on flat ground, put at a spot on ground that is `h` high */
export const placed = (blocks: Block[], x: number, y: number, h: number): Block[] =>
  blocks.map((b) => ({ ...shifted(b, x, y), ...(isFloor(b) ? { h: round((b.h ?? 0) + h) } : {}), ...(b.z !== undefined ? { z: round(b.z + h) } : {}) }))
