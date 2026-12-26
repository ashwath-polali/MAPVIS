import type { Line } from '../blocks/draw/lines.ts'
import type { Block, Plan } from '../blocks/plan.ts'

/** what a new map starts as. an empty page has no drawing at all, and the others are a few blocks that somebody pulls into his own shape */
export interface Begin { id: string; name: string; blocks: Block[]; /** what's different about the whole map */ all?: Pick<Plan, 'grows' | 'beach' | 'rocks'> }

/** no beach and no rocks around it, because there's no water next to it */
const DRY = { beach: false, rocks: false }
/** land gets a round line through its dots, so one with straight sides needs a few of them on every side and two close to each corner */
const straight = (c: Line): Line => c.flatMap(([x, y], i) => { const [a, b] = c[(i + 1) % c.length]; return [0, 0.04, 0.2, 0.4, 0.6, 0.8, 0.96].map((t): [number, number] => [Math.round((x + (a - x) * t) * 10) / 10, Math.round((y + (b - y) * t) * 10) / 10]) })
/** a wall at the back with windows in it. it goes along x or along y */
const wall = (way: 'x' | 'y', n: number, from: number, to: number, windows: number[]): Block => {
  const box = (a: number, b: number, z0: number, z1: number, thick = 0.5): number[] => (way === 'x' ? [a, -thick, z0, b, 0, z1] : [-thick, a, z0, 0, b, z1]), inside = (a: number, b: number, z0: number, z1: number): number[] => (way === 'x' ? [a, 0, z0, b, 0.12, z1] : [0, a, z0, 0.12, b, z1])
  return {
    kind: 'model', name: way === 'x' ? 'back wall' : 'side wall', at: way === 'x' ? [0, n] : [n, 0], color: 'cream',
    parts: [
      { box: box(from, to, 0, 7), color: '#d9c3a0' }, { box: inside(from, to, 0, 0.7), color: '#8a6044' },
      ...windows.flatMap((w) => [{ box: inside(w - 1.7, w + 1.7, 2.3, 5.5), color: '#8a6044' }, { box: way === 'x' ? [w - 1.35, 0.1, 2.65, w + 1.35, 0.2, 5.15] : [0.1, w - 1.35, 2.65, 0.2, w + 1.35, 5.15], color: '#9fd3e0' }]),
    ],
  }
}

export const BEGINS: Begin[] = [
  { id: 'island', name: 'An island in water', blocks: [{ kind: 'land', name: 'island', shape: [[-14, 7], [-16, -1], [-13, -9], [-7, -14], [1, -16], [9, -14], [14, -7], [15, 0], [13, 8], [6, 13], [-2, 15], [-9, 12]], h: 3 }] },
  // its four corners are the corners of the picture, because the page looks at the land from a corner
  { id: 'land', name: 'Land that fills the page', all: DRY, blocks: [{ kind: 'land', name: 'ground', shape: straight([[-35, 1], [1, -35], [35, -1], [-1, 35]]), h: 0.5, rough: 0 }] },
  { id: 'room', name: 'The inside of a building', all: { ...DRY, grows: { trees: false, plants: false, stones: false, lamps: false } }, blocks: [{ kind: 'plaza', name: 'floor', box: [-11, -10, 11, 10], h: 1, top: 'wood', wall: 'wood', rim: 0 }, wall('x', -10, -11.5, 11, [-5.5, 5.5]), wall('y', -11, -10.5, 10, [3]), { kind: 'patch', name: 'rug', box: [-4, -3, 5, 4], color: '#a8452f' }] },
  { id: 'empty', name: 'An empty page', blocks: [] },
]
