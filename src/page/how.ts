import type { Picked } from './tools.ts'
import { DRAWN, stays } from './tools.ts'

/** a few words about what somebody just took, for when he doesn't use it, and the name of the trick. he reads each one only until he did it once */
export function howTo({ tool, thing, shape, fill, cut, pen }: Picked): [trick: string, say: string] {
  if (tool === 'brush') return ['', '']
  const kind = thing?.blocks.length === 1 ? thing.blocks[0].kind : ''
  if (kind === 'stairs') return ['stairs', 'Click next to a hill.']
  if (kind === 'bridge') return ['bridge', 'Drag it over the water.']
  if (thing) return stays(thing) ? ['row', 'Drag for a whole row.'] : ['', '']
  if (cut) return ['', '']
  if (tool === 'path' && !fill) return ['path', 'Start at the dock, go uphill.']
  if (tool === 'shape' && shape === DRAWN) return ['rope', 'A closed line gets filled.']
  return tool === 'water' && pen === 'free' ? ['river', 'A line makes a river.'] : ['', '']
}
