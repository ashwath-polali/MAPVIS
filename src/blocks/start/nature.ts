import type { Block, Part } from '../plan.ts'

const part = (shape: string, at: [number, number, number], size: [number, number, number], color?: string, more: Partial<Part> = {}) => ({ shape, at, size, ...(color ? { color } : {}), ...more }) as unknown as Part
const thing = (name: string, about: string, parts: Part[], more: Partial<Block> = {}) => ({ name, about, block: { kind: 'model', name, at: [0, 0], parts, ...more } as Block })
const round = (n: number, r: number, of: (x: number, y: number, i: number) => Part): Part[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + 0.5, far = r * (i % 2 ? 1 : 0.55); return of(Math.round(far * Math.cos(a) * 100) / 100, Math.round(far * Math.sin(a) * 100) / 100, i) })

/** small things that belong in a brush. they're made of plain shapes, so their size and color can be anything. nobody has to walk round the ones that lie on the ground */
export const NATURE = [
  thing('Grass', 'A tuft of grass.', round(7, 0.55, (x, y, i) => part('cone', [x, y, 0], [0.34, 0.34, [1.1, 0.75, 1.3, 0.9, 1.45, 0.8, 1][i]], ['#8c9a48', '#a7b058', '#6f8447'][i % 3], { turn: i * 51, tilt: 14 })), { solid: false }),
  thing('Reeds', 'For the edge of water.', round(6, 0.6, (x, y, i) => part('cone', [x, y, 0], [0.24, 0.24, [2.9, 2.2, 3.3, 2.5, 3, 2][i]], ['#8f9a4d', '#6f8447'][i % 2], { turn: i * 60, tilt: 6 })), { solid: false }),
  thing('Mushrooms', 'Red ones, a big one and two small ones.', [part('tube', [0, 0, 0], [0.4, 0.4, 0.8], '#efe2cb'), part('dome', [0, 0, 0.7], [1.3, 1.3, 0.6]), part('tube', [0.9, 0.3, 0], [0.26, 0.26, 0.45], '#efe2cb'), part('dome', [0.9, 0.3, 0.4], [0.8, 0.8, 0.4]), part('tube', [-0.2, 0.9, 0], [0.22, 0.22, 0.3], '#efe2cb'), part('dome', [-0.2, 0.9, 0.26], [0.6, 0.6, 0.3])], { color: '#c44f3c', solid: false }),
  thing('Leaves', 'Leaves that fell down.', round(7, 1.1, (x, y, i) => part('dome', [x, y, 0], [0.62, 0.4, 0.1], ['#c8662f', '#dca044', '#a8452f'][i % 3], { turn: i * 70 })), { solid: false }),
  thing('Moss', 'Lies on stone and on the ground.', [part('dome', [0, 0, 0], [2, 1.6, 0.26]), part('dome', [0.9, 0.7, 0], [1.2, 1, 0.2]), part('dome', [-0.7, 0.8, 0], [0.9, 0.9, 0.18])], { color: '#7f8f47', solid: false }),
  thing('Snow', 'Lies on everything, also on roofs.', [part('dome', [0, 0, 0], [2.6, 2.2, 0.4]), part('dome', [1, 0.7, 0], [1.6, 1.4, 0.3]), part('dome', [-0.9, 0.8, 0], [1.3, 1.2, 0.26])], { color: '#eef0f6', solid: false }),
  thing('Pebbles', 'Small stones.', round(6, 0.9, (x, y, i) => part('dome', [x, y, 0], [[0.7, 0.45, 0.6, 0.4, 0.75, 0.5][i], [0.5, 0.4, 0.55, 0.35, 0.6, 0.4][i], [0.36, 0.24, 0.3, 0.2, 0.4, 0.26][i]], ['#a79aa0', '#8d8294', '#bcae9f'][i % 3], { turn: i * 40 })), { solid: false }),
  thing('Crystals', 'They grow out of the ground and out of cliffs.', [part('cone', [0, 0, 0], [0.95, 0.95, 3]), part('cone', [0.6, 0.2, 0], [0.7, 0.7, 2], undefined, { tilt: 24 }), part('cone', [-0.5, 0.35, 0], [0.62, 0.62, 1.7], undefined, { turn: 170, tilt: 26 }), part('cone', [0.1, 0.7, 0], [0.5, 0.5, 1.2], undefined, { turn: 90, tilt: 30 })], { color: '#86cbd6' }),
  thing('Shells', 'For the beach.', [part('dome', [0, 0, 0], [0.7, 0.56, 0.32], '#f1d5bb', { turn: 20 }), part('dome', [0.8, 0.5, 0], [0.45, 0.4, 0.2], '#e7b7a4'), part('cone', [-0.5, 0.7, 0], [0.3, 0.3, 0.6], '#f4e6cf', { tilt: 80, turn: 40 })], { solid: false }),
  thing('Coral', 'For the beach and for shallow water.', round(6, 0.5, (x, y, i) => part('cone', [x, y, 0], [0.42, 0.42, [1.9, 1.3, 1.6, 1.1, 1.8, 1.2][i]], undefined, { top: 0.6, turn: i * 60, tilt: 18 })), { color: '#e2877a' }),
  thing('Cactus', 'For sand.', [part('tube', [0, 0, 0], [0.9, 0.9, 2.6]), part('dome', [0, 0, 2.6], [0.9, 0.9, 0.4]), part('tube', [0.75, 0, 1], [0.5, 0.5, 1]), part('dome', [0.75, 0, 2], [0.5, 0.5, 0.25]), part('tube', [-0.7, 0, 0.7], [0.46, 0.46, 0.9]), part('dome', [-0.7, 0, 1.6], [0.46, 0.46, 0.22])], { color: '#6f9560' }),
  thing('Stump', 'What is left of a tree.', [part('tube', [0, 0, 0], [1.5, 1.5, 0.8], '#8a6044', { top: 0.85 }), part('tube', [0, 0, 0.78], [1.2, 1.2, 0.05], '#dcb88c')]),
  thing('Pumpkin', 'For fall.', [part('ball', [0, 0, 0], [1.5, 1.5, 1.1]), part('tube', [0, 0, 1], [0.24, 0.24, 0.4], '#6f8447')], { color: '#d9792f' }),
]
