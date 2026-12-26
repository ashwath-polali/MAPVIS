import { inserted } from '../blocks/order.ts'
import { landOf } from '../blocks/lands/index.ts'
import type { Hands } from '../blocks/hands.ts'
import type { LandLook, Made, Pen } from '../blocks/pencil/land.ts'
import type { Brush } from '../blocks/pencil/brush.ts'
import { ROPE, closes, drawFigure } from '../blocks/pencil/figure.ts'
import { drawLand } from '../blocks/pencil/land.ts'
import { rubbed } from '../blocks/pencil/rub.ts'
import { drawWater, groundAt } from '../blocks/pencil/water.ts'
import { drawLink, drawRow, drawWay } from '../blocks/pencil/way.ts'
import type { Block, Color } from '../blocks/plan.ts'
import { isLink, isFloor } from '../blocks/plan.ts'
import type { Line } from '../blocks/draw/lines.ts'
import { under } from '../blocks/draw/space.ts'
import type { Live } from './marks.ts'
import { hexOf } from './swatches.ts'

export const DRAWN = 'drawn'
/** a frame on the island for something he draws on paper */
export const SHEET = 'sheet'
export const TOOLS = ['move', 'land', 'hill', 'water', 'path', 'shape', 'things', 'brush'] as const
export type Tool = (typeof TOOLS)[number]
export const PENCILS: Tool[] = ['land', 'hill', 'water', 'path']

/** what is picked next to the tools */
export interface Picked {
  tool: Tool
  pen: Pen
  /** the pencil takes away instead of adding */
  cut: boolean
  side: { land: LandLook['side']; hill: LandLook['side'] }
  /** which kind of land the first line on the ocean becomes, see src/blocks/lands */
  lands: string
  wide: { water: number; path: number }
  /** what the water tool pours. nothing is what belongs on this island, or what is in the lake where the line starts */
  flows: string | null
  /** the path tool paints everything inside its line, in one color or with a pattern */
  fill: boolean
  /** the path tool builds planks on posts */
  pier: boolean
  pattern: string | null
  way: Color
  /** the shape that the next drag makes. DRAWN is whatever somebody draws */
  shape: string | null
  color: Color
  /** the thing that hangs on the mouse */
  thing: { id: string; blocks: Block[]; name?: string } | null
  /** how the brush puts it down */
  brush: Brush
  /** what somebody wrote in the field over the shelf */
  asks: string
  /** what the next shapes are going to be. the first one gets it as its name */
  called: string
}

export const START: Picked = { tool: 'land', pen: 'free', cut: false, side: { land: undefined, hill: undefined }, lands: 'steps', wide: { water: 1.6, path: 2 }, flows: null, fill: false, pier: false, pattern: null, way: 'sand', shape: null, color: 'cream', thing: null, brush: { size: 1, wide: 5, many: 3 }, asks: '', called: '' }

/** whatever somebody took stays in the hand until Escape, also his own things. only an answer of the idea and a place of the game are there once */
export const stays = (t: Picked['thing'], called = '') => !!t?.blocks.length && !called
/** small things that nobody puts into the water */
const MANY = ['tree', 'bush', 'flowers', 'hedge', 'rock', 'lamp', 'floodlight', 'flag', 'fire', 'bench', 'chair', 'table', 'crate', 'barrel', 'fence', 'bunting', 'lights']
export const small = (t: Picked['thing']) => t?.blocks.length === 1 && MANY.includes(t.blocks[0].kind)

/** what a line does with the tool that is picked. a figure gets the name that was asked for, as long as nothing has it */
export function drawn(hands: Hands, k: Picked, line: Line, cut: boolean, named: Partial<Block> = {}): Made | null {
  const d = hands.drawing, s = { line, pen: k.pen, cut }
  if (k.tool === 'shape') return drawFigure(d, line, { ...(hands.plan.blocks.some((b) => b.name === named.name) ? {} : named), color: k.color })
  if (k.tool === 'land') {
    const made = drawLand(d, s, { kind: 'land', up: 2, side: k.side.land }), { plan } = hands
    // the first line on the ocean becomes a whole island of the kind that is picked, and the ship lands where the line begins
    if (!made || cut || k.pen !== 'free' || k.side.land || plan.blocks.some(isFloor)) return made
    const [b] = made.made, all = landOf(k.lands, b, plan, under(...line[0], b.h))
    return { blocks: inserted(plan.blocks, all), made: all.filter(isFloor).slice(0, 1) }
  }
  if (k.tool === 'hill') return drawLand(d, s, { kind: 'hill', up: 4, side: k.side.hill })
  if (cut) return rubbed(d, line, k.tool === 'water' ? ['stream', 'pool'] : ['path', 'patch', 'line', 'stairs', 'bridge', 'dock', 'pier'])
  if (k.tool === 'water') {
    const made = drawWater(d, s, k.wide.water), [b] = made?.made ?? [], from = d.blocks.find((q) => q.who === groundAt(d, ...line[0]).who), of = k.flows ?? (b?.kind === 'stream' && from?.kind === 'pool' ? (from.of as string | undefined) : undefined)
    if (!made || !b || !of) return made
    const now = { ...b, of }
    return { blocks: made.blocks.map((q) => (q === b ? now : q)), made: [now] }
  }
  return drawWay(d, s, k.pier ? { wide: Math.max(2.5, k.wide.path), pier: true } : { wide: k.wide.path, fill: k.fill, ...(k.fill && k.pattern ? { pattern: k.pattern } : {}), ...(k.way === 'sand' ? {} : { color: k.way }) })
}

/** what the line looks like while somebody draws it */
export function liveLine(hands: Hands, k: Picked, line: Line, cut: boolean): Live {
  const d = hands.drawing, { tool, pen, wide } = k, under = groundAt(d, ...line[0]), h = tool === 'land' && !cut ? (under.part ? (d.spotAt(...line[0])?.h ?? 2) : 2) : under.h
  if (tool === 'shape') return { line, pen: 'free', color: hexOf(k.color), h: 0, adds: 0, ...(closes(line) ? {} : { wide: ROPE }) }
  // land has a cliff and a beach below its edge
  if (tool === 'land' || tool === 'hill') return { line, pen, color: cut ? '#d0443a' : '#a49c46', h, ...(cut ? {} : { adds: tool === 'land' ? 26 : 0 }) }
  if (cut) return { line, pen: 'free', color: '#d0443a', wide: 1, h }
  if (tool === 'water') return { line, pen, color: '#74b8b0', h, ...(pen === 'free' ? { wide: wide.water } : {}) }
  if (k.pier) return { line, pen: 'free', color: '#c08058', h: under.part ? under.h + 0.35 : 1.4, wide: Math.max(2.5, wide.path) }
  return { line, pen, color: hexOf(k.way), h, ...(k.fill ? {} : { wide: wide.path }) }
}
export const rowLine = (hands: Hands, line: Line): Live => ({ line, pen: 'free', color: '#f0bd5c', wide: 0.3, h: groundAt(hands.drawing, ...line[0]).h })

/** how far things in a row are from each other */
const GAPS: Record<string, number> = { lamp: 5, tree: 2.6, bush: 1.7, flowers: 2, rock: 2.4, crate: 1.4, barrel: 1.4, bench: 3, chair: 1.8, table: 3.4, flag: 4, house: 6.5, floodlight: 8 }
export function row(hands: Hands, blocks: Block[], line: Line): Made | null {
  const [b] = blocks, size = b.size ? Math.max(...b.size) + 1 : 3.5
  if (blocks.length === 1 && isLink(b)) return drawLink(hands.drawing, { line, pen: 'free' }, b)
  return drawRow(hands.drawing, { line, pen: 'free' }, blocks, GAPS[b.kind] ?? size)
}
