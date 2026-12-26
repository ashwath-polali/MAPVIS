import type { Block } from './plan.ts'

/** a block without settings that say nothing */
export function tidied(b: Block): Block {
  const out = { ...b } as Record<string, unknown>
  if (out.on === 0) delete out.on
  for (const k in out) if (out[k] === undefined) delete out[k]
  return out as unknown as Block
}
