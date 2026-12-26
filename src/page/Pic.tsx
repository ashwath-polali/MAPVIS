import { memo, useReducer } from 'react'
import type { Block } from '../blocks/plan.ts'
import { keyOf, thumb } from './thumbs.ts'

/** what only lies on the ground has nothing to show without it, so it gets the picture from the shelf */
const FLAT: Record<string, string> = { path: 'path', patch: 'patch', line: 'line', stream: 'stream', pool: 'pool', closed: 'closed-ground', beach: 'cove' }
export const Pic = memo(function Pic({ blocks }: { blocks: Block[] }) {
  const flat = blocks.length === 1 ? FLAT[blocks[0].kind] : undefined
  return flat ? <img src={`/icons/${flat}.png`} alt="" draggable={false} /> : <Drawn blocks={blocks} />
}, (a, b) => a.blocks === b.blocks || (a.blocks.length === b.blocks.length && a.blocks[0]?.kind === b.blocks[0]?.kind && keyOf(a.blocks) === keyOf(b.blocks)))
function Drawn({ blocks }: { blocks: Block[] }) {
  const [, again] = useReducer((n: number) => n + 1, 0), src = thumb(blocks, again)
  return src ? <img src={src} alt="" draggable={false} /> : null
}

