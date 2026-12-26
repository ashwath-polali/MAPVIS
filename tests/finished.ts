import type { Block, Plan } from '../src/blocks/plan.ts'

const trees = (of: string, h: number, ...at: [number, number][]): Block[] => at.map((p, i) => ({ kind: 'tree', of, at: p, h: h + (i % 3) * 0.8 }))

/** four islands that were painted before there were plans, built again in blocks by looking at their paintings */
export const PAINTED: Plan[] = [
  {
    id: 'human-geography', name: 'AP Human Geography', blocks: [
      { kind: 'land', name: 'grass', shape: [[-15, 13], [-21, 5], [-19, -8], [-9, -19], [6, -20], [16, -12], [18, -3], [15, 9], [6, 15], [-6, 17]], h: 6 },
      { kind: 'hill', name: 'terraces', shape: [[-21, 6], [-22, -6], [-14, -17], [-7, -20], [-6, -13], [-12, -9], [-14, 4]], h: 11 },
      { kind: 'hill', name: 'mountain', shape: [[-9, -17], [-5, -24], [4, -24], [8, -17], [2, -13], [-5, -13]], h: 20, top: 'rock' },
      { kind: 'hill', name: 'mountain top', shape: [[-6, -18], [-3, -22], [2, -21], [2, -17], [-3, -15]], h: 29, top: 'snow' },
      { kind: 'plaza', name: 'square', box: [-11, -8, 8, 9], h: 10, top: 'terracotta' },
      { kind: 'quay', name: 'quay', box: [16, -4, 22, 8], h: 1.5 },
      { kind: 'beach', wide: 4 },
      { kind: 'patch', round: [-1, 3, 5], color: 'cream' },
      { kind: 'path', along: [[11, 0], [14, 0], [16, 2]], wide: 3 },
      { kind: 'stream', along: [[-3, -18], [-2, -14], [0, -11]], wide: 1.4 },
      { kind: 'stairs', from: [7.5, 0], to: [12, 0], wide: 4 },
      { kind: 'stairs', from: [14.5, 2], to: [19, 2], wide: 3 },
      { kind: 'dock', from: [22, 2], to: [29, 2] },
      { kind: 'model', name: 'globe', at: [-6, -4], parts: [{ cylinder: [0, 0, 0, 2, 2, 1], color: 'brass' }, { ball: [0, 0, 7.4, 5], color: 'blue' }] },
      { kind: 'table', at: [3, -4], size: [5, 3] },
      { kind: 'tower', at: [11, -14], h: 13, size: [3, 3] },
      { kind: 'house', at: [13, -9], size: [5, 5], h: 5, color: 'stone' },
      { kind: 'house', at: [7, -13.6], size: [4, 4], h: 6, ridge: 'x' },
      { kind: 'model', name: 'train bridge', at: [12, -4.6], color: 'stone', parts: [{ box: [-4, -0.6, 0, 4, 0.6, 3.4] }, { box: [-3, -0.5, 3.4, 3, 0.5, 4.6], color: 'brass' }] },
      { kind: 'board', at: [13.6, 4], faces: 'x' }, { kind: 'crate', at: [-9, 4], wide: 1.8 }, { kind: 'crate', at: [-8, 6.6] }, { kind: 'crate', at: [18, 6], wide: 1.6 }, { kind: 'crate', at: [20, 5] },
      { kind: 'house', at: [-14, 10.6], size: [3, 3], h: 2.4, roof: 'flat', color: 'clay' }, { kind: 'house', at: [-9.6, 12.6], size: [3, 3], h: 2.4, roof: 'flat', color: 'clay' },
      ...trees('round', 3, [-20, 4], [-20, 0], [-19, -4], [-17, -8], [-14, -12], [-11, -15], [-8, -18], [14, 8]), ...trees('palm', 5, [0, 17.6], [3, 17], [-18, 8]),
      { kind: 'bush', at: [2, 13] }, { kind: 'bush', at: [8, 12] }, { kind: 'bush', at: [-3, 14.6] }, { kind: 'rock', at: [-6, 14.6], wide: 2 }, { kind: 'lamp', at: [21, -3] }, { kind: 'lamp', at: [28.4, 2.8], z: 1.5 }, { kind: 'flag', at: [2, -7] },
    ], spots: { host: [2, 2], game: [-1, 4] },
  },
  {
    id: 'track', name: 'Track', blocks: [
      { kind: 'land', name: 'field', shape: [[-16, 14], [-20, 4], [-17, -8], [-8, -17], [6, -20], [17, -13], [20, -3], [16, 9], [7, 15], [-6, 18]], h: 9 },
      { kind: 'hill', name: 'back hill', shape: [[-20, 2], [-19, -8], [-10, -20], [2, -25], [6, -20], [-6, -14], [-14, -6], [-17, 4]], h: 14 },
      { kind: 'hill', name: 'cliff', shape: [[2, -25], [12, -22], [20, -12], [21, -5], [17, -6], [12, -14], [4, -19]], h: 27 },
      { kind: 'quay', name: 'quay', box: [17, -1, 23, 9], h: 1.5 },
      { kind: 'beach', wide: 4 },
      { kind: 'patch', round: [1, -1, 11, 9], color: 'brick' }, { kind: 'patch', round: [1, -1, 7, 5.4], color: 'green' }, { kind: 'line', round: [1, -1, 9.6, 7.8], color: 'white', wide: 0.2 },
      { kind: 'stairs', from: [15, 5], to: [21, 5], wide: 3.4 }, { kind: 'dock', from: [23, 4], to: [30, 4] },
      ...[0, 1, 2, 3].map((i): Block => ({ kind: 'plaza', name: `row ${i + 1}`, box: [-12.6 - i * 1.5, -8, -11 - i * 1.5, 3], h: 10.4 + i * 1.5, top: i % 2 ? 'red' : 'cream', rim: 0.1, walk: false })),
      { kind: 'screen', at: [-4, -13], faces: 'y', wide: 5, up: 3 }, { kind: 'house', at: [19.4, 1], size: [4, 4], h: 3, tiles: 'brick' }, { kind: 'house', at: [-15, 10], size: [3, 3], h: 2.4 }, { kind: 'board', at: [13, 7], faces: 'y' },
      { kind: 'floodlight', at: [-18, 0], h: 13 }, { kind: 'floodlight', at: [-14, 12], h: 12 }, { kind: 'floodlight', at: [2, -20], h: 13 }, { kind: 'floodlight', at: [16, -9], h: 12 }, { kind: 'flag', at: [8, -22] },
      ...trees('pine', 5, [-19, 4], [-18, -6], [-14, -12], [-9, -17], [6, -23], [13, -19], [18, -12], [-2, -21], [18, -8]), { kind: 'hedge', along: [[-14, 15], [-6, 16.4], [2, 15.4], [8, 13]], wide: 1, h: 1 },
      { kind: 'fence', along: [[14, 9], [17, -2]] }, { kind: 'crate', at: [22, 7] }, { kind: 'barrel', at: [21, 8] }, { kind: 'barrel', at: [19, 8] }, { kind: 'bench', at: [2, 11], faces: 'y' }, { kind: 'lamp', at: [22, 0] }, { kind: 'lamp', at: [18, 8] }, { kind: 'table', at: [-9, 11], size: [3, 2], cloth: 'teal' },
    ], spots: { host: [8, 8.6], game: [0, 7] },
  },
  {
    id: 'robotics', name: 'Robotics', blocks: [
      { kind: 'land', name: 'yard', shape: [[-14, 12], [-17, 3], [-14, -8], [-5, -16], [6, -16], [14, -9], [15, 3], [11, 12], [2, 16], [-7, 16]], h: 7 },
      { kind: 'hill', name: 'cliff', shape: [[-8, -14], [-2, -21], [8, -19], [16, -9], [16, 1], [12, -3], [8, -11], [0, -13]], h: 18 }, { kind: 'hill', name: 'top of the cliff', shape: [[-4, -16], [0, -20], [7, -18], [10, -13], [5, -13]], h: 25 },
      { kind: 'beach', wide: 4, walk: true },
      { kind: 'patch', box: [-6, -4, 7, 8], color: 'grey' }, { kind: 'line', box: [-5, -3, 6, 7], color: 'white', wide: 0.25 },
      { kind: 'stairs', from: [-3, 14], to: [-3, 17.5], wide: 4 }, { kind: 'dock', from: [-3, 18.5], to: [-3, 25.5] },
      { kind: 'model', name: 'old robot', at: [-3, -9], parts: [{ box: [-3, -3, 0, 3, 3, 10], color: 'brick' }, { box: [-2, -2, 10.6, 2, 2, 15], color: 'teal' }, { bulb: [2.1, 0.8, 13] }, { bulb: [2.1, -0.8, 13] }, { beam: [[3, 3, 9], [5, 5, 4], [6, 6, 0]], wide: 1.4 }] },
      { kind: 'house', name: 'workshop', at: [-10, 0], size: [7, 8], h: 5.6, gate: 3.4, tiles: 'orange', color: 'teal', chimney: true }, { kind: 'board', at: [5, -8], faces: 'y' }, { kind: 'model', name: 'small robot', at: [0, 2], parts: [{ box: [-0.8, -0.8, 0, 0.8, 0.8, 1.4], color: 'white' }] },
      { kind: 'barrel', at: [-14, 6], color: 'dark' }, { kind: 'barrel', at: [-13, 8], color: 'dark' }, { kind: 'crate', at: [-14, 3] }, { kind: 'table', at: [-9, 6.4] }, { kind: 'crate', at: [2, 18] },
      ...trees('round', 2.6, [2, -18], [8, -16], [13, -8], [15, -1]), { kind: 'bush', at: [12, 6] }, { kind: 'bush', at: [9, 11] }, { kind: 'bush', at: [-9, 14] }, { kind: 'bush', at: [4, 14] }, { kind: 'rock', at: [13, 3], wide: 2 }, { kind: 'rock', at: [-13, 11], wide: 1.6 }, { kind: 'flowers', at: [10, 9] }, { kind: 'lamp', at: [2, -8] },
    ], spots: { host: [2, 9.4], game: [3, 3] },
  },
  {
    id: 'cs-club', name: 'CS Club', blocks: [
      { kind: 'land', name: 'ice', round: [-4, -4, 11], h: 18, top: 'snow', rock: 'slate' },
      { kind: 'hill', name: 'ledges', shape: [[-19, 2], [-18, -10], [-10, -19], [2, -19], [10, -10], [12, 2], [6, 10], [-6, 12]], h: 9, top: 'rock', rock: 'slate' }, { kind: 'ledge', name: 'landing', shape: [[6, 0], [12, -2], [14, 6], [9, 9], [5, 6]], h: 10, rock: 'slate' },
      { kind: 'quay', name: 'snow floor', shape: [[2, 13], [12, 9], [15, 15], [7, 19]], h: 1.5, top: 'white' },
      { kind: 'stairs', from: [6, 0], to: [11, 2.6], wide: 3 }, { kind: 'stairs', from: [10, 7], to: [10, 13.6], wide: 3 }, { kind: 'dock', from: [6, 17], to: [2, 23] },
      ...[-3, 0, 3].flatMap((x): Block[] => [{ kind: 'model', name: `desk ${x}`, at: [x - 5, -7], parts: [{ box: [-0.8, -0.6, 0, 0.8, 0.6, 1.2], color: 'wood' }, { box: [-0.4, -0.4, 1.2, 0.4, 0.4, 2.2], color: 'cream' }] }, { kind: 'model', name: `desk ${x + 10}`, at: [x - 5, -4], parts: [{ box: [-0.8, -0.6, 0, 0.8, 0.6, 1.2], color: 'wood' }, { box: [-0.4, -0.4, 1.2, 0.4, 0.4, 2.2], color: 'cream' }] }]),
      { kind: 'board', at: [2, -10], faces: 'y' }, { kind: 'fence', along: Array.from({ length: 21 }, (_, i): [number, number] => [-4 + 10 * Math.cos(1 + i * 0.27), -4 + 10 * Math.sin(1 + i * 0.27)]), h: 1.6, color: 'cream' },
      ...trees('fir', 7, [-17, 0], [-15, -10], [9, -9], [11, -3], [-2, 11], [-10, 9]), { kind: 'rock', at: [-16, 5], wide: 3, z: 0.3 }, { kind: 'rock', at: [13, 10], wide: 2.4 }, { kind: 'rock', at: [4, 12], wide: 2, z: 0.3 }, { kind: 'bush', at: [-6, 10], color: 'gold' }, { kind: 'bush', at: [8, 4], color: 'gold' }, { kind: 'bush', at: [0, 9], color: 'gold' }, { kind: 'bush', at: [-14, 3], color: 'gold' },
      { kind: 'stream', along: [[-8, 5], [-8.6, 8], [-9, 13]], wide: 1.2 }, { kind: 'lamp', at: [12, 4] }, { kind: 'lamp', at: [6.6, 16] },
    ], spots: { host: [-4, 0], game: [0.4, -4] },
  },
]
