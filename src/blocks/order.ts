import type { Block } from './plan.ts'
import { isFloor, isLaid, isLink } from './plan.ts'

const rank = (b: Block) => (isFloor(b) || b.kind === 'beach' ? 0 : isLaid(b) ? 1 : isLink(b) ? 2 : 3)

/** new blocks go where they belong in the list, so the file stays easy to read */
export function inserted(old: Block[], more: Block[]): Block[] {
  const all = old.slice()
  for (const b of more) {
    let i = all.length
    while (i > 0 && rank(all[i - 1]) > rank(b)) i--
    all.splice(i, 0, b)
  }
  return all
}
