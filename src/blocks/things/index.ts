import { barrel, bench, chair, crate, fence, fountain, stall, table } from './furniture.ts'
import { house, roof, tower } from './houses.ts'
import { bunting, fire, flag, floodlight, lamp, lights } from './lights.ts'
import { model } from './model.ts'
import { bush, flowers, hedge, rock, tree } from './plants.ts'
import { banner, board, screen } from './signs.ts'
import type { Draw } from './stand.ts'

export const DRAW: Record<string, Draw> = {
  house, tower, roof, model, tree, bush, flowers, hedge, rock, lamp, lights, bunting, floodlight, fire, flag, banner, screen, board, table, bench, chair, crate,
  barrel, stall, fountain, fence,
}
/** these roll dice, so the same block can come out in another way */
export const ROLLS = (b: { kind: string; of?: string; color?: unknown }) => b.kind === 'flowers' || (b.kind === 'hedge' && !!b.color) || (b.kind === 'tree' && b.of === 'willow')
