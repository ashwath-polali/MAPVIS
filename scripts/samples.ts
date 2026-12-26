import type { Block, Plan } from '../src/blocks/plan.ts'

const floor: Block = { kind: 'plaza', box: [-9, -9, 9, 9], h: 1.5 }
const plan = (id: string, blocks: Block[], more: Partial<Plan> = {}): Plan => ({ id, name: id, blocks, ...more })
/** the same kind of thing in many ways, in rows on one floor */
const rows = (id: string, kind: string, ways: Partial<Block>[], gap = 5, more: Partial<Plan> = {}): Plan => {
  const n = Math.ceil(Math.sqrt(ways.length)), r = ((n - 1) * gap) / 2, b = r + gap * 0.7
  return plan(id, [{ kind: 'plaza', box: [-b, -b, b, b], h: 1.5 }, ...ways.map((w, i): Block => ({ kind, at: [(i % n) * gap - r, Math.floor(i / n) * gap - r], ...w }))], more)
}

const LAND: [number, number][] = [[-9, -7], [-2, -10], [7, -8], [10, 1], [6, 8], [-3, 10], [-10, 4]]
const TOPS = ['grass', 'moss', 'sand', 'dirt', 'rock', 'snow', 'stone', 'wood']
const LEAVES = ['leaf', 'teal', 'gold', 'pink', 'red', 'white']

export const SAMPLES: Plan[] = [
  ...TOPS.map((top, i) => plan(`land ${top}`, [{ kind: i % 2 ? 'ledge' : 'land', shape: LAND, h: 2 + i, top, rock: i % 3 ? 'rock' : 'slate' }])),
  plan('land made in four ways', [
    { kind: 'land', box: [-14, -6, -8, 0], h: 3 }, { kind: 'hill', round: [0, -4, 5, 3], h: 5, rough: 0 }, { kind: 'land', along: [[-10, 8], [0, 5], [9, 9]], wide: 4, h: 2, walk: false },
    { kind: 'ledge', shape: [[8, -8], [14, -8], [14, 2], [8, 2]], soft: false, rough: 0.6, h: 4 }, { kind: 'land', box: [2, 10, 8, 14], h: 1.5, rough: true },
  ]),
  plan('floors', [
    { kind: 'plaza', box: [-12, -10, -3, 0], h: 3, top: 'terracotta', slab: 2, wall: 'brick', rim: 0.3 }, { kind: 'quay', round: [5, -4, 6], h: 1.2, top: 'stone' },
    { kind: 'plaza', shape: [[-8, 4], [2, 3], [6, 9], [-6, 12]], h: 2, top: '#88aacc', walk: false }, { kind: 'plaza', along: [[8, 6], [13, 12]], wide: 3, h: 4, soft: false },
  ]),
  plan('a wide beach', [{ kind: 'land', shape: LAND, h: 3 }, { kind: 'beach', wide: 4, walk: true }]),
  plan('no beach and no rocks', [{ kind: 'land', shape: LAND, h: 3 }], { beach: false, rocks: false }),
  plan('no beach', [{ kind: 'quay', box: [-6, -5, 6, 5], h: 1.5 }], { beach: false }),
  plan('paths', [
    { kind: 'land', box: [-13, -13, 13, 13], h: 2 }, { kind: 'path', along: [[-11, -10], [-4, -6], [-6, 0], [2, 4]], wide: 1.6 }, { kind: 'path', box: [2, -11, 8, -7], color: 'grey' },
    { kind: 'path', round: [8, 0, 3], walk: false, color: 'sand' }, { kind: 'path', shape: [[-10, 5], [-5, 4], [-6, 11], [-11, 10]], color: '#cc8866' }, { kind: 'path', along: [[0, 8], [5, 11], [11, 7]], soft: false },
  ]),
  plan('patches and lines', [
    { kind: 'plaza', box: [-13, -13, 13, 13], h: 1.5 }, { kind: 'patch', box: [-11, -11, -5, -6], color: 'grey' }, { kind: 'patch', round: [0, -8, 3, 2], walk: false }, { kind: 'patch', shape: [[5, -11], [11, -10], [9, -5]], color: 'teal', soft: true },
    { kind: 'patch', along: [[-11, 0], [-6, 3], [-9, 9]], wide: 2, color: 'rose' }, { kind: 'line', along: [[-3, -3], [3, -2], [3, 4], [-3, 3]], closed: true }, { kind: 'line', along: [[5, -2], [9, 1], [6, 6]], soft: true, wide: 0.5, color: 'navy' },
    { kind: 'line', round: [-2, 8, 3], color: 'red', wide: 0.3 }, { kind: 'line', box: [5, 8, 11, 11], color: 'black', wide: 0.1 }, { kind: 'closed', box: [-12, -5, -4, 1] },
  ]),
  plan('water', [
    { kind: 'land', shape: [[-12, -12], [12, -12], [12, 12], [-12, 12]], h: 3 }, { kind: 'hill', shape: [[-12, -12], [0, -13], [1, -5], [-10, -4]], h: 9 }, { kind: 'stream', along: [[-6, -10], [-4, -3], [2, 4], [6, 13]], wide: 2 },
    { kind: 'pool', round: [7, -5, 3] }, { kind: 'pool', box: [-10, 4, -5, 9], of: 'lava' }, { kind: 'pool', shape: [[3, 7], [7, 5], [10, 9], [6, 10]] }, { kind: 'bridge', from: [-1.6, 1.6], to: [2.8, 1.6], wide: 2 },
  ]),
  plan('stairs, a bridge and a dock', [
    { kind: 'land', box: [-14, -10, -2, 6], h: 6, rough: true }, { kind: 'plaza', box: [4, -10, 12, 0], h: 4 }, { kind: 'quay', box: [-4, 6, 12, 12], h: 1.5 }, { kind: 'bridge', from: [-2, -6], to: [4, -6], wide: 2.4, arch: 1.6, color: 'wood' },
    { kind: 'stairs', from: [8, 0], to: [8, 6], wide: 3, color: 'grey' }, { kind: 'stairs', from: [-6, 4], to: [-1, 8.5], wide: 2 }, { kind: 'dock', from: [12, 9], to: [19, 9], wide: 3 }, { kind: 'dock', from: [0, 12], to: [0.5, 17] },
  ]),
  rows('roofs', 'house', ['gable', 'hip', 'flat', 'dome', 'cone'].flatMap((roof) => [{ roof, size: [4, 5], ribs: 'gold' }, { roof, ridge: 'x', door: 'y', size: [5, 4], tiles: 'teal', color: 'stone' }]) as Partial<Block>[], 7.5),
  rows('houses', 'house', [{}, { door: null }, { gate: 3.4, h: 6 }, { arch: true, gate: 2 }, { windows: false }, { chimney: true }, { h: 8, rise: 4 }, { size: [3, 3], z: 4 }, { on: 1, size: [4, 4] }], 8),
  rows('towers', 'tower', [{}, { size: [4, 4], h: 9, roof: 'flat', windows: true }, { roof: 'cone', tiles: 'navy' }, { door: 'x', h: 7, roof: 'dome' }], 7),
  rows('roofs on posts', 'roof', [{ round: 4 }, { round: 4, roof: 'cone', posts: 6, lamps: 6, rise: 5 }, { size: [6, 5], roof: 'gable', lamps: 5 }, { size: [5, 6], roof: 'flat', posts: 8, color: 'white', post: 'iron' }, { round: 3.5, ribs: 'brass', tiles: 'plum', h: 5 }, { round: 3, roof: 'flat' }, { size: [4, 4], roof: 'gable', ridge: 'x' }], 10.5),
  plan('a model with every part', [floor, {
    kind: 'model', at: [0, 0], color: 'brass', parts: [
      { box: [-6, -6, 0, -3, -3, 3], cap: 'red' }, { cylinder: [0, -5, 0, 4, 1.5], color: 'blue' }, { cylinder: [4, -5, 0, 3, 2, 1], cap: 'white' }, { cone: [-5, 0, 0, 4, 2], color: 'green' }, { dome: [0, 0, 0, 2.5], ribs: 'gold', color: 'plum' }, { dome: [5, 0, 1, 1.6, 3] },
      { ball: [-5, 5, 3, 1.5], color: 'orange' }, { beam: [[0, 4, 0], [0, 6, 5], [3, 6, 5]], wide: 0.6, color: 'wood' }, { ring: [5, 5, 3, 1.6], wide: 0.4 }, { panel: [[2, 3, 1], [4, 3, 1], [4, 3, 3], [2, 3, 3]], color: 'screen', lit: true }, { panel: [[6, 2, 0], [6, 4, 0], [7, 3, 3]] },
      { bulb: [0, 0, 5] }, { bulb: [3, 0, 4], wide: 1 }, { smoke: [0, 0, 6] }, { beam: [[-2, -2, 6], [-2, -2, 3]], hangs: true, wide: 0.2 }, { box: [-1, 6, 0, 1, 7, 1], solid: false },
    ],
  }]),
  rows('trees', 'tree', ['round', 'cypress', 'palm', 'pine', 'willow', 'fir', 'potted'].flatMap((of, i) => [{ of }, { of, h: 7, wide: 5, lean: -2, color: LEAVES[i % 6] }]), 7),
  rows('leaves', 'tree', LEAVES.flatMap((color) => [{ color }, { color, of: 'fir', h: 4 }]), 4),
  rows('bushes', 'bush', [{}, { wide: 4 }, ...LEAVES.map((color) => ({ color }))], 4),
  plan('flowers and hedges', [
    floor, { kind: 'flowers', at: [-5, -5] }, { kind: 'flowers', at: [2, -5], wide: 5, color: 'gold' }, { kind: 'flowers', along: [[-7, 0], [-1, 2], [6, 0]], wide: 1.2, color: 'red' }, { kind: 'hedge', along: [[-7, 4], [0, 4], [3, 7]] },
    { kind: 'hedge', along: [[5, 3], [5, 8]], h: 2, wide: 1.4, color: 'rose' },
  ]),
  rows('rocks', 'rock', [{}, { wide: 4 }, { wide: 3, h: 4, color: 'slate' }, { color: 'snow' }], 5),
  rows('lamps', 'lamp', [{}, { h: 5 }, { heads: 2 }, { heads: 2, h: 8 }], 4),
  plan('strings', [
    floor, { kind: 'lights', from: [-8, -7], to: [7, -7] }, { kind: 'lights', from: [-8, -3], to: [6, -2], h: 5, h2: 8, sag: 0.5, post: false }, { kind: 'bunting', from: [-8, 2], to: [8, 2] },
    { kind: 'bunting', from: [-8, 5], to: [8, 5], of: 'photos', post: true, h: 4 }, { kind: 'bunting', from: [-8, 8], to: [8, 8], colors: ['navy', 'gold'], sag: 3 },
  ]),
  rows('lights and cloth', 'floodlight', [{}, { h: 8, wide: 4 }, { kind: 'fire' }, { kind: 'fire', h: 1.5 }, { kind: 'flag' }, { kind: 'flag', to: 'right', color: 'teal', h: 9, wide: 3 }, { kind: 'banner' }, { kind: 'banner', faces: 'y', h: 8, wide: 4, long: 5, color: 'navy' }, { kind: 'screen' }, { kind: 'screen', faces: 'y', h: 3, wide: 6, up: 3, color: 'gold' }], 7),
  rows('boards and tables', 'board', [{}, { faces: 'y', wide: 5, h: 6, color: 'navy' }, { kind: 'table' }, { kind: 'table', size: [4, 3], cloth: 'red', h: 2, color: 'white' }, { kind: 'bench' }, { kind: 'bench', faces: 'y', back: true, wide: 4 }, { kind: 'bench', back: true, color: 'teal' }], 6),
  rows('chairs and crates', 'chair', [{ faces: 'x' }, { faces: 'y' }, { faces: 'back' }, { faces: 'left', color: 'red' }, { kind: 'crate' }, { kind: 'crate', wide: 2, h: 1, color: 'teal' }, { kind: 'barrel' }, { kind: 'barrel', wide: 2, h: 3, color: 'blue' }, { kind: 'chair', z: 3, solid: false }], 3.5),
  rows('stalls and fountains', 'stall', [{}, { faces: 'y', size: [3, 5], h: 5, color: 'teal', color2: 'gold', goods: 'red' }, { kind: 'fountain' }, { kind: 'fountain', wide: 7 }], 8),
  plan('fences', [floor, { kind: 'fence', along: [[-7, -7], [5, -7], [5, 3]] }, { kind: 'fence', along: [[-7, 5], [7, 6]], h: 2.5, gap: 3, color: 'white' }]),
  plan('a small one', [{ kind: 'land', shape: LAND, h: 3 }, { kind: 'house', at: [0, 0] }], { size: 'small' }),
]
