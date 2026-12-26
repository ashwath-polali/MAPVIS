import { FULL } from '../blocks/pencil/brush.ts'
import type { Hands } from '../blocks/hands.ts'
import type { Picked } from './tools.ts'
import { DRAWN, stays, SHEET } from './tools.ts'

/** what a click or a drag does right now, for the line at the bottom */
export function does(now: Picked, hands: Hands): string {
  const { tool, cut, fill, shape, thing, wide } = now
  if (tool === 'brush') return cut ? 'Drag over what goes away.' : hands.plan.blocks.length >= FULL ? "That's as many as fit." : 'Drag over the map.'
  if (thing) return thing.id === 'host' ? 'Click where the host stands.' : thing.id === 'game' ? 'Click where the game is.' : stays(thing, now.called) ? 'Click for one, drag for a row. Esc when you have enough.' : 'Click to put it down.'
  // what he just put down can be moved right away
  if ((tool === 'things' || (tool === 'shape' && !shape)) && hands.chosen.some((i) => hands.plan.blocks[i].at)) return 'Drag to move it.'
  if (cut) return 'Drag around what goes away.'
  if (tool === 'land') return hands.plan.blocks.length ? 'Drag to draw more land.' : 'Draw a map.'
  if (tool === 'hill') return 'Drag to draw a hill.'
  if (tool === 'water') return 'Drag a river, or a round line for a lake.'
  if (tool === 'path') return fill ? 'Drag around what gets the color.' : wide.path < 1 ? 'Drag a painted line.' : 'Drag a path. Uphill it makes stairs.'
  if (shape === SHEET) return 'Drag a frame where it goes. What you draw is exactly that big.'
  if (tool === 'shape' && shape) return shape === DRAWN ? 'Draw a line. Esc when you have enough.' : 'Drag it as big as you want it. Esc when you have enough.'
  if (tool === 'shape') return 'Pick a shape.'
  if (tool === 'things') return 'Pick a thing.'
  return hands.chosen.length ? 'Drag to move it.' : 'Click something. Space and drag moves the view.'
}
