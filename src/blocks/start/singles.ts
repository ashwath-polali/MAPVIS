import type { Block } from '../plan.ts'

/** one block the way it looks when it comes out of the list */
export interface Single { name: string; about: string; block: Block }
export interface Shelf { name: string; singles: Single[] }

const s = (name: string, about: string, block: Block): Single => ({ name, about, block })

export const SHELVES: Shelf[] = [
  {
    name: 'Ground',
    singles: [
      s('Land', 'Grass on rock. Thor can walk on it.', { kind: 'land', shape: [[-6, -4], [-1, -6], [5, -5], [7, 0], [5, 5], [-1, 6], [-6, 4]], h: 3 }),
      s('Hill', 'High rock for the back. Thor can\'t go up there.', { kind: 'hill', shape: [[-6, -2], [-3, -5], [3, -5], [6, -2], [4, 2], [-1, 3], [-5, 2]], h: 6 }),
      s('Ledge', 'A step of rock that Thor can walk on.', { kind: 'ledge', shape: [[-4, -3], [1, -4], [4, -1], [3, 3], [-2, 3]], h: 2.5 }),
      s('Square', 'A paved floor with a wall round it.', { kind: 'plaza', box: [-5, -5, 5, 5], h: 2, top: 'cream' }),
      s('Round floor', 'A round paved floor.', { kind: 'plaza', round: [0, 0, 5], h: 1.5, top: 'stone' }),
      s('Quay', 'A low stone floor at the water. Docks start here.', { kind: 'quay', box: [-3, -4, 3, 4], h: 1.5, top: 'stone', rim: 0.3 }),
      s('Path', 'Thor walks on it. Bend it with the dots.', { kind: 'path', along: [[-4, 0], [0, 0.5], [4, 0]], wide: 2 }),
      s('Patch', 'Another color on a floor.', { kind: 'patch', box: [-3, -3, 3, 3], color: 'terracotta' }),
      s('Round patch', 'Another color on a floor, but round.', { kind: 'patch', round: [0, 0, 3.5], color: '#f0c696' }),
      s('Line', 'A painted line, like on a field.', { kind: 'line', along: [[-4, 0], [4, 0]], color: 'white', wide: 0.3 }),
      s('Stream', 'Water that runs down and falls over every edge.', { kind: 'stream', along: [[-5, -3], [-1, 0], [2, 4]], wide: 1.6 }),
      s('Pool', 'Still water.', { kind: 'pool', round: [0, 0, 3] }),
      s('Lava', 'Hot and bright.', { kind: 'pool', round: [0, 0, 3], of: 'lava' }),
      s('Closed ground', 'You can\'t see it. Thor just doesn\'t go there.', { kind: 'closed', box: [-2, -2, 2, 2] }),
    ],
  },
  {
    name: 'Ways',
    singles: [
      s('Stairs', 'They join themselves to the closest edge.', { kind: 'stairs', from: [-1.5, 0], to: [1.5, 0], wide: 3 }),
      s('Bridge', 'Over water, or from one rock to another.', { kind: 'bridge', from: [-3, 0], to: [3, 0], wide: 3 }),
      s('Dock', 'The ship stops at its far end. Every island needs one.', { kind: 'dock', from: [-3.5, 0], to: [3.5, 0] }),
    ],
  },
  {
    name: 'Buildings',
    singles: [
      s('House', 'Color, roof, door and chimney are up to you.', { kind: 'house', at: [0, 0], size: [5, 5], h: 4 }),
      s('Hall', 'A big building with a wide door.', { kind: 'house', at: [0, 0], size: [9, 6], h: 5.5, rise: 4, ridge: 'x', door: 'y', arch: true, gate: 2.4 }),
      s('Tower', 'Tall and narrow. You see it from far away.', { kind: 'tower', at: [0, 0], size: [3, 3], h: 11, rise: 3, windows: true }),
      s('Roof on posts', 'Thor can walk in under it.', { kind: 'roof', at: [0, 0], size: [6, 5], h: 5.5 }),
      s('Round roof', 'A bandstand with a dome and lamps.', { kind: 'roof', at: [0, 0], round: 4, h: 6, tiles: 'plum', ribs: 'gold', lamps: 6 }),
      s('Own shape', 'A landmark out of boxes, balls and cones. Change its parts in the file.', { kind: 'model', at: [0, 0], color: 'cream', parts: [{ box: [-2, -2, 0, 2, 2, 2], color: 'stone' }, { cylinder: [0, 0, 2, 7, 1.5, 1.2] }, { dome: [0, 0, 7, 1.6, 1.8], color: 'teal', ribs: 'gold' }] }),
    ],
  },
  {
    name: 'Plants and rocks',
    singles: [
      s('Tree', 'Round, for gardens and streets.', { kind: 'tree', at: [0, 0] }),
      s('Cypress', 'Slim and dark, good next to houses.', { kind: 'tree', of: 'cypress', at: [0, 0] }),
      s('Palm', 'For beaches.', { kind: 'tree', of: 'palm', at: [0, 0], h: 6 }),
      s('Pine', 'Flat clouds of needles on a thin trunk.', { kind: 'tree', of: 'pine', at: [0, 0] }),
      s('Willow', 'Big and hanging, good near water.', { kind: 'tree', of: 'willow', at: [0, 0], wide: 7 }),
      s('Fir', 'For forests and snow.', { kind: 'tree', of: 'fir', at: [0, 0] }),
      s('Tree in a pot', 'For paved floors.', { kind: 'tree', of: 'potted', at: [0, 0] }),
      s('Bush', 'Small and green.', { kind: 'bush', at: [0, 0] }),
      s('Flowers', 'A patch of them.', { kind: 'flowers', at: [0, 0] }),
      s('Flower bed', 'Flowers along a line.', { kind: 'flowers', along: [[-3, 0], [0, 0], [3, 0]], wide: 0.9 }),
      s('Hedge', 'Thor can\'t get through it, and it looks tidy.', { kind: 'hedge', along: [[-2, 0], [2, 0]], h: 1, wide: 1.1 }),
      s('Rock', 'For edges and beaches.', { kind: 'rock', at: [0, 0], wide: 2.4 }),
    ],
  },
  {
    name: 'Lights and cloth',
    singles: [
      s('Lamp', 'For docks, doors and stairs.', { kind: 'lamp', at: [0, 0] }),
      s('Tall lamp', 'Two lights on a high post.', { kind: 'lamp', at: [0, 0], heads: 2, h: 6 }),
      s('String of lamps', 'From one post to another.', { kind: 'lights', from: [-3.5, 0], to: [3.5, 0], h: 5.5 }),
      s('Little flags', 'For a feast or a race.', { kind: 'bunting', from: [-3.5, 0], to: [3.5, 0], h: 5.5, post: true }),
      s('Floodlight', 'For fields.', { kind: 'floodlight', at: [0, 0] }),
      s('Fire', 'In a bowl.', { kind: 'fire', at: [0, 0], h: 1 }),
      s('Flag', 'On a pole.', { kind: 'flag', at: [0, 0] }),
      s('Banner', 'Long cloth between two poles.', { kind: 'banner', at: [0, 0] }),
      s('Screen', 'A lit screen or a big sign.', { kind: 'screen', at: [0, 0] }),
    ],
  },
  {
    name: 'Things',
    singles: [
      s('Notice board', 'Players read it. Every island has one.', { kind: 'board', at: [0, 0] }),
      s('Table', 'With or without a cloth.', { kind: 'table', at: [0, 0] }),
      s('Bench', 'To sit on.', { kind: 'bench', at: [0, 0], back: true }),
      s('Chair', 'It can face four ways.', { kind: 'chair', at: [0, 0], faces: 'x' }),
      s('Crate', 'Put a few together.', { kind: 'crate', at: [0, 0] }),
      s('Barrel', 'Good beside crates.', { kind: 'barrel', at: [0, 0] }),
      s('Stall', 'Striped cloth over a counter.', { kind: 'stall', at: [0, 0], size: [2.8, 4] }),
      s('Fountain', 'For the middle of a square.', { kind: 'fountain', at: [0, 0] }),
      s('Fence', 'Round a garden or along a cliff.', { kind: 'fence', along: [[-3, 0], [3, 0]] }),
    ],
  },
]
