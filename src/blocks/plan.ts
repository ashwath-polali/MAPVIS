import type { Art } from './art.ts'
import type { Rgb } from './draw/colors.ts'
import type { Line, Pt } from './draw/lines.ts'

export type Color = string | Rgb
export type Spot3 = [number, number, number]

/** a plain shape of any size. at is the middle of its foot, turn and tilt are degrees */
export interface Solid {
  shape: string
  /** how many corners something round has. a crystal has six */
  corners?: number
  at: Spot3
  size: Spot3
  turn?: number
  tilt?: number
  /** one side up, in degrees. `tilt` is one end up */
  roll?: number
  /** how wide its upper end is, 1 is as wide as the lower one */
  top?: number
  /** the line of something drawn, from 0 to 1 across and up */
  line?: Line
  /** it lies on the ground, and its size is wide, high and thick */
  lies?: boolean
  /** cut out of a board, and not blown up */
  flat?: boolean
  /** a painted picture that always looks at us and keeps its own light, see things/card.ts */
  painted?: boolean | string
  /** somebody gave a painted picture another color, and own are the ones it came with */
  dyed?: Color
  own?: string[]
  /** what somebody drew on its sides */
  art?: Record<string, Art>
}

export interface Part extends Partial<Solid> {
  box?: number[]
  cylinder?: number[]
  cone?: number[]
  dome?: number[]
  ball?: number[]
  beam?: Spot3[]
  ring?: number[]
  panel?: Spot3[]
  bulb?: Spot3
  smoke?: Spot3
  color?: Color
  cap?: Color
  ribs?: Color
  wide?: number
  lit?: boolean | string
  hangs?: boolean
  solid?: boolean
  /** false on something so tall that its shadow would lie over the whole island */
  shadow?: boolean
}

/** one line of a plan. every kind uses only some of these */
export interface Block {
  kind: string
  name?: string
  h?: number
  box?: [number, number, number, number]
  round?: number | number[]
  shape?: Line
  holes?: Line[]
  /** what the sides of land look like. without it they are cliffs */
  side?: 'soft' | 'round' | 'peak'
  /** which one of many rocks that look a little different */
  seed?: number
  /** how far its top is pulled together, from 0 for flat to 1 for a sharp point. and how much of a mountain has a cap, in the color behind it */
  tip?: number
  snow?: number
  /** the sheet somebody drew it on, wide and high. it opens as the same sheet again */
  paper?: [number, number]
  cap?: Color
  along?: Line
  soft?: boolean
  rough?: number | boolean
  wide?: number
  walk?: boolean
  /** he walks through the middle of it, like a gate. only a painted picture has that */
  through?: boolean
  top?: Color
  rock?: Color
  wall?: Color
  slab?: number
  /** checkers, stripes, stripes y or rings, in its own color and color2 */
  pattern?: string
  /** how many squares a floor of checkers has both ways */
  across?: number
  down?: number
  rim?: number
  closed?: boolean
  of?: string
  from?: Pt
  to?: Pt | string
  arch?: number | boolean
  at?: Pt
  z?: number
  on?: number
  solid?: boolean
  size?: Pt
  roof?: string
  ridge?: string
  rise?: number
  color?: Color
  color2?: Color
  tiles?: Color
  ribs?: Color
  post?: Color | boolean
  posts?: number
  lamps?: number
  door?: string | null
  gate?: number
  windows?: boolean
  chimney?: boolean
  label?: string
  lean?: number
  heads?: number
  h2?: number
  sag?: number
  colors?: Color[]
  long?: number
  faces?: string
  up?: number
  back?: boolean
  cloth?: Color
  goods?: Color
  gap?: number
  parts?: Part[]
  /** it stands for something else, and its name says what. the page writes it on the block, and the painter reads it */
  says?: boolean
  /** the answer of the idea that this is. it stays when somebody changes the name */
  answers?: string
  /** what somebody drew on it: on the sides of a house or a sign, or on the ground when it's a patch */
  art?: Record<string, Art>
  /** the group it's in, see groups.ts */
  group?: string
  /** it isn't there and takes away from what it goes through, see holes.ts */
  hole?: boolean
  /** all its round parts have so many corners */
  corners?: number
  /** not drawn, so the painter doesn't see it either */
  hidden?: boolean
  /** the mouse goes right through it, and nothing moves it */
  locked?: boolean
}

export type Spot = Pt | { at: Pt; label?: string; facing?: string; [more: string]: unknown }

/** what comes by itself: trees, everything low, loose stones, and lamps along the way */
export const GROWN = ['trees', 'plants', 'stones', 'lamps'] as const
export type Grown = (typeof GROWN)[number]

export interface Plan {
  /** which island in the list of this browser it is. it never goes in the file */
  key?: string
  id: string
  name: string
  place?: string
  size?: string
  look?: string
  /** what the whole island is made of, see nature.ts */
  nature?: string
  /** how its edges and its shore are drawn. a painting lies over the drawing it was made from, so an island that began before keeps its old edges */
  since?: 2
  /** the painting lies on the drawing exactly, for a court or a floor with squares. without it the painter takes the drawing as a sketch */
  exact?: boolean
  /** what doesn't grow by itself here. nothing means all of it does */
  grows?: Partial<Record<Grown, false>>
  /** when it's played: golden hour when it says nothing. everybody sees the same light on every page */
  time?: 'evening' | 'night'
  host?: string
  light?: number
  origin?: Pt
  paper?: Pt
  beach?: boolean
  rocks?: boolean
  blocks: Block[]
  spots?: Record<string, Spot>
  /** what belongs together, see groups.ts */
  groups?: Record<string, { name: string; in?: string; answers?: string; brushed?: boolean }>
  [more: string]: unknown
}

export const FLOORS = ['land', 'hill', 'ledge', 'plaza', 'quay']
export const NATURAL = ['land', 'hill', 'ledge']
export const LAID = ['path', 'patch', 'line', 'stream', 'pool', 'closed', 'pier']
export const LINKS = ['stairs', 'bridge', 'dock']
export const THINGS = [
  'house', 'tower', 'roof', 'model', 'tree', 'bush', 'flowers', 'hedge', 'rock', 'lamp', 'lights', 'bunting', 'floodlight', 'fire', 'flag',
  'banner', 'screen', 'board', 'table', 'bench', 'chair', 'crate', 'barrel', 'stall', 'fountain', 'fence',
]
export const KINDS = [...FLOORS, 'beach', ...LAID, ...LINKS, ...THINGS]

export const isFloor = (b: Block) => FLOORS.includes(b.kind)
export const isLaid = (b: Block) => LAID.includes(b.kind)
export const isLink = (b: Block) => LINKS.includes(b.kind)
export const isThing = (b: Block) => THINGS.includes(b.kind)

export const spotAt = (s: Spot): Pt => (Array.isArray(s) ? s : s.at)

/** what every block is called, also the ones nobody gave a name */
export function namesOf(blocks: Block[]) {
  const seen = new Map<string, number>()
  return blocks.map((b) => {
    if (b.name) return b.name
    const n = (seen.get(b.kind) ?? 0) + 1
    seen.set(b.kind, n)
    return n > 1 ? `${b.kind} ${n}` : b.kind
  })
}
