import { Drawing } from './drawing.ts'
import type { Hint } from './hints/hints.ts'
import { hintsFor } from './hints/hints.ts'
import { inked } from './picture.ts'
import type { Block, Plan } from './plan.ts'
import { PAPER } from './draw/space.ts'
import type { Goal } from './walk/walk.ts'
import { Walk } from './walk/walk.ts'

export interface Small { id: string; w: number; h: number; rgba: Uint8ClampedArray<ArrayBuffer> }
export interface Found { hints: Hint[]; goals: Goal[] }

/** works next to the page, so small pictures and looking at the way never stop the mouse */
const d = new Drawing()
let old = new Map<string, Block[]>()

/** blocks that didn't change are the same ones as last time, and don't get drawn again */
function known(plan: Plan): Plan {
  const now = new Map<string, Block[]>()
  const blocks = plan.blocks.map((b) => {
    const k = JSON.stringify(b), same = old.get(k)?.shift() ?? b
    now.set(k, [...(now.get(k) ?? []), same])
    return same
  })
  old = now
  return { ...plan, blocks }
}

function small(id: string, plan: Plan): Small {
  const r = inked(d.draw(plan)), w = Math.max(1, r.x1 - r.x0), h = Math.max(1, r.y1 - r.y0), rgba = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < r.y1 - r.y0; y++) rgba.set(d.pixels.subarray(4 * ((y + r.y0) * PAPER.w + r.x0), 4 * ((y + r.y0) * PAPER.w + r.x1)), 4 * y * w)
  return { id, w, h, rgba }
}

self.onmessage = ({ data }: MessageEvent<{ id?: string; plan: Plan }>) => {
  if (data.id !== undefined) return self.postMessage(small(data.id, data.plan))
  const walk = new Walk(d.draw(known(data.plan)))
  self.postMessage({ hints: hintsFor(d, walk), goals: walk.goals } satisfies Found)
}
