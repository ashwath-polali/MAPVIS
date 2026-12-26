/** three islands somebody is still drawing, each one with something giant on it. the seed puts them in the demo group */
type P = Record<string, any>
const tree = (x: number, y: number, h: number, of?: string): P => ({ kind: 'tree', ...(of && { of }), at: [x, y], h })
/** a photo in a white frame that stands on its own feet */
const photo = (x: number, y: number, color: string): P => ({ kind: 'model', name: 'photo', at: [x, y], parts: [{ shape: 'box', at: [0, 0, 0.2], size: [0.3, 2.6, 3.2], color: 'white' }, { shape: 'box', at: [0.12, 0, 1.1], size: [0.24, 2.1, 1.9], color }] })

export const CAMERA: P = {
  id: 'yearbook', name: 'Yearbook',
  blocks: [
    { kind: 'land', name: 'grass', shape: [[-17, 9], [-19, 0], [-15, -11], [-5, -18], [8, -17], [15, -10], [17, 1], [14, 10], [5, 15], [-7, 15]], h: 4.6 },
    { kind: 'beach', wide: 4 },
    { kind: 'hill', name: 'camera hill', shape: [[-17, 1], [-14.5, -10], [-5, -17], [7, -16], [9, -9], [1, -6], [-7, -5], [-11, 2]], h: 9.4 },
    { kind: 'plaza', name: 'square', box: [-6, -4.4, 9, 7.6], h: 5.4, top: 'cream', slab: 1.6 },
    { kind: 'stairs', name: 'way up', from: [-3, -8.2], to: [-3, -2.6], wide: 3 },
    { kind: 'path', along: [[-3, -7], [-8, -7.6], [-12, -4]], wide: 1.8 },
    { kind: 'quay', name: 'landing', box: [14.6, -3, 19, 5.4], h: 1.6 },
    { kind: 'stairs', from: [8.4, 1.2], to: [15.4, 1.2], wide: 3.4 },
    { kind: 'dock', from: [19, 1.2], to: [25, 1.2] },
    { kind: 'model', name: 'giant camera', at: [1.4, -11.4], parts: [
      { shape: 'box', at: [0, 0, 0], size: [4.6, 12, 7.6], color: '#2f6f73' },
      { shape: 'box', at: [0, 0, 5.9], size: [4.7, 12.1, 1.8], color: 'cream' },
      { shape: 'box', at: [0, 0, 7.6], size: [3.2, 4.4, 1.7], color: 'cream' },
      { shape: 'tube', at: [0, 4.4, 7.6], size: [1.8, 1.8, 0.8], color: 'red' },
      { shape: 'tube', at: [0, -4.2, 7.6], size: [2.2, 2.2, 0.6], color: 'slate' },
      { shape: 'tube', at: [2.2, 0, 3.4], size: [6.6, 6.6, 1.6], tilt: 90, color: 'slate' },
      { shape: 'tube', at: [3.6, 0, 3.4], size: [5.6, 5.6, 1.6], tilt: 90, color: 'dark' },
      { shape: 'tube', at: [5.1, 0, 3.4], size: [4.2, 4.2, 0.4], tilt: 90, color: 'glass' },
      { shape: 'box', at: [2.4, 4.4, 5.9], size: [0.4, 1.8, 1.2], color: 'gold' },
    ] },
    photo(8, -3.4, 'orange'), photo(8, 6.2, 'leaf'), photo(-5, 5.6, 'purple'),
    { kind: 'lights', name: 'photos on a string', from: [-5.4, -3.6], to: [8.4, -3.8], h: 6.4, h2: 6, sag: 1 },
    { kind: 'bunting', name: 'small photos', from: [-5.6, 7], to: [8.6, 7], h: 4.6, colors: ['white', 'cream', 'gold'] },
    { kind: 'board', at: [15.6, -2.2], faces: 'y', wide: 2.6, h: 3.4 },
    { kind: 'lamp', at: [18.4, -2.4] }, { kind: 'lamp', at: [18.4, 4.8] },
    { kind: 'bench', at: [1.5, 6.6], faces: 'y', back: true }, { kind: 'bench', at: [5.4, 6.6], faces: 'y', back: true },
    tree(-13, -8, 9, 'fir'), tree(-15, -3, 8, 'fir'), tree(-9, -14, 10, 'fir'), tree(-4.6, -16, 8, 'fir'), tree(12, -9.6, 7, 'fir'), tree(-15, 5, 7, 'fir'), tree(13, 8, 6, 'fir'),
    { kind: 'tree', at: [-10, 10], h: 5 }, { kind: 'tree', at: [9, 12], h: 4 },
    { kind: 'flowers', at: [-9, 5], wide: 3, color: 'gold' }, { kind: 'flowers', at: [2, 12], wide: 3 }, { kind: 'bush', at: [-2, 12.6] }, { kind: 'rock', at: [11, 10.4] },
  ],
  spots: { host: [3, 1], game: [1, -4] },
}

const HIGH = 12.4, WIDE = 2.7
/** one steel ball on two ropes. out is how far somebody pulled it to the side */
const ball = (y: number, out = 0): P[] => {
  const a = (out * Math.PI) / 180, long = 7.6, by = y + long * Math.sin(a), z = HIGH - long * Math.cos(a)
  return [{ beam: [[-2.6, y, HIGH], [0, by, z]], wide: 0.14, color: 'grey' }, { beam: [[2.6, y, HIGH], [0, by, z]], wide: 0.14, color: 'grey' }, { shape: 'ball', at: [0, by, z - WIDE / 2], size: [WIDE, WIDE, WIDE], color: 'grey' }]
}
export const CRADLE: P = {
  id: 'physics', name: 'Physics',
  blocks: [
    { kind: 'land', name: 'grass', shape: [[-16, 11], [-19, 2], [-16, -10], [-7, -17], [5, -18], [14, -12], [17, -1], [14, 9], [6, 15], [-6, 16]], h: 5 },
    { kind: 'beach', wide: 4 },
    { kind: 'hill', name: 'back hill', shape: [[-19, 1], [-16, -10], [-7, -17], [3, -18], [2, -13], [-7, -12], [-12, -5], [-13, 2]], h: 12 },
    { kind: 'stream', name: 'waterfall', along: [[-14, -9], [-9, -6], [-8.4, 2], [-10, 9], [-11, 17]], wide: 1.8 },
    { kind: 'plaza', name: 'square', round: [2, -1, 8.6], h: 5.8, top: 'stone', slab: 1.8 },
    { kind: 'model', name: "giant Newton's cradle", at: [1, -4], parts: [
      { shape: 'box', at: [0, 0, 0], size: [8, 17, 1], color: 'wood' },
      { beam: [[-3.4, -7.6, 1], [-2.6, -7.6, HIGH]], wide: 0.7, color: 'gold' }, { beam: [[3.4, -7.6, 1], [2.6, -7.6, HIGH]], wide: 0.7, color: 'gold' },
      { beam: [[-3.4, 7.6, 1], [-2.6, 7.6, HIGH]], wide: 0.7, color: 'gold' }, { beam: [[3.4, 7.6, 1], [2.6, 7.6, HIGH]], wide: 0.7, color: 'gold' },
      ...ball(-5.4), ...ball(-2.7), ...ball(0), ...ball(2.7), ...ball(5.4, 42),
      { beam: [[-2.6, -7.8, HIGH], [-2.6, 7.8, HIGH]], wide: 0.6, color: 'gold' }, { beam: [[2.6, -7.8, HIGH], [2.6, 7.8, HIGH]], wide: 0.6, color: 'gold' },
    ] },
    { kind: 'path', along: [[9, -1], [15, 0]], wide: 2.6 },
    { kind: 'quay', name: 'landing', box: [15.4, -3.6, 20, 4], h: 1.6 },
    { kind: 'stairs', from: [13.4, 0.2], to: [16.6, 0.2], wide: 3.2 },
    { kind: 'dock', from: [20, 0.2], to: [26, 0.2] },
    { kind: 'bridge', name: 'small bridge', from: [-5.8, 5], to: [-12.6, 5], wide: 2, arch: 0.8 },
    { kind: 'model', name: 'ramp', at: [5.6, 11.4], parts: [{ shape: 'wedge', at: [0, 0, 0], size: [7, 2.6, 3], color: 'cream' }, { shape: 'ball', at: [-2, 0, 2.4], size: [1.8, 1.8, 1.8], color: 'red' }] },
    tree(-14.6, 8.4, 6), { kind: 'model', name: 'apple', at: [-13, 11.4], parts: [{ shape: 'ball', at: [0, 0, 0], size: [1.7, 1.7, 1.6], color: 'red' }, { shape: 'tube', at: [0, 0, 1.5], size: [0.2, 0.2, 0.7], color: 'dark' }] },
    { kind: 'bench', at: [-14.6, 5], faces: 'x', back: true },
    { kind: 'board', at: [16.4, -2.8], faces: 'y', wide: 2.6, h: 3.4 }, { kind: 'lamp', at: [19.4, -3] }, { kind: 'lamp', at: [19.4, 3.4] },
    { kind: 'lamp', at: [9.6, 5] }, { kind: 'lamp', at: [9.6, -7.4] },
    tree(-15, -7, 8, 'fir'), tree(-10, -14, 9, 'fir'), tree(-3, -16, 8, 'fir'), tree(8, -14, 7, 'fir'), tree(12.6, -9.4, 6, 'fir'), tree(-1.6, 13.4, 4), tree(12, 9.6, 4),
    { kind: 'flowers', at: [-4, 10], wide: 3, color: 'gold' }, { kind: 'flowers', at: [12.4, 5.4], wide: 2.4 }, { kind: 'rock', at: [6, -15.6] }, { kind: 'bush', at: [9.6, 12] },
  ],
  spots: { host: [8, 2], game: [4, 4] },
}

const fret = (x: number): P => ({ kind: 'line', along: [[x, -1.7], [x, 1.7]], wide: 0.16, color: 'gold' }), string = (y: number): P => ({ kind: 'line', along: [[-12, y * 1.5], [21, y]], wide: 0.1, color: 'white' })
export const GUITAR: P = {
  id: 'guitar', name: 'Guitar',
  blocks: [
    { kind: 'land', name: 'grass', shape: [[-20, 6], [-20, -6], [-13, -13], [-3, -13], [4, -9], [5, 0], [4, 9], [-3, 13], [-13, 13]], h: 4 },
    { kind: 'land', name: 'little island', shape: [[14, -5], [19, -7], [24, -4], [25, 2], [21, 6], [15, 5]], h: 4 },
    { kind: 'beach', wide: 3 },
    { kind: 'plaza', name: 'guitar', round: [-11, 0, 8.2], h: 5.4, top: '#c98a4b', wall: '#7a4326', slab: 30, rim: 0.3 },
    { kind: 'plaza', name: 'guitar', round: [-1.6, 0, 6.4], h: 5.4, top: '#c98a4b', wall: '#7a4326', slab: 30, rim: 0.3 },
    { kind: 'pool', name: 'sound hole', round: [-3.2, 0, 2.5] },
    { kind: 'quay', name: 'neck', box: [4, -1.8, 19, 1.8], h: 5.6, top: '#5a3324', wall: '#3d2219' },
    { kind: 'plaza', name: 'head', box: [18.6, -2.8, 24, 2.8], h: 5.6, top: '#c98a4b', wall: '#7a4326', slab: 30 },
    ...[6, 8.4, 10.6, 12.6, 14.4, 16, 17.4].map(fret), ...[-1.2, -0.72, -0.24, 0.24, 0.72, 1.2].map(string),
    { kind: 'model', name: 'bridge of the strings', at: [-13.4, 0], parts: [{ shape: 'box', at: [0, 0, 0], size: [1.4, 6, 0.8], color: 'dark' }] },
    ...[[19.8, -3.8], [21.4, -3.8], [23, -3.8], [19.8, 3.8], [21.4, 3.8], [23, 3.8]].map(([x, y]) => ({ kind: 'model', name: 'tuning peg', at: [x, y], parts: [{ shape: 'tube', at: [0, 0, 0], size: [0.5, 0.5, 2.6], color: 'grey' }, { shape: 'ball', at: [0, 0, 2.4], size: [1.2, 0.7, 1.4], color: 'cream' }] })),
    { kind: 'quay', name: 'landing', box: [-8, 12, -2, 16], h: 1.4 },
    { kind: 'stairs', from: [-5, 9.4], to: [-5, 13], wide: 3 },
    { kind: 'dock', from: [-5, 16], to: [-5, 22] },
    { kind: 'board', at: [-7.4, 12.8], faces: 'x', wide: 2.4, h: 3.2 },
    { kind: 'lamp', at: [-2.8, 15.4] }, { kind: 'lamp', at: [-7.4, 15.4] }, { kind: 'lamp', at: [4, -4] }, { kind: 'lamp', at: [4, 4] },
    tree(-17.6, -8, 7), tree(-14, -11.6, 6), tree(-18.6, 7, 6), tree(-14, 11, 5), tree(1.6, -9.4, 5), tree(2.4, 8.6, 4),
    { kind: 'flowers', at: [-9.6, 10.6], wide: 3 }, { kind: 'flowers', at: [0, 10], wide: 2.4, color: 'gold' }, { kind: 'bush', at: [-8, -11] },
  ],
  spots: { host: [-7, 5.6], game: [-3, -3.6] },
}
