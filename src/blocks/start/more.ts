import type { Block, Part, Spot3 } from '../plan.ts'

// what people looked for and didn't find. all of it is made of shapes and blocks, so it can be pulled apart and changed

const part = (shape: string, at: Spot3, size: Spot3, color: string, more: Partial<Part> = {}): Part => ({ shape, at, size, color, ...more }) as Part
const thing = (name: string, parts: Part[]): Block => ({ kind: 'model', name, at: [0, 0], parts })
const at = (b: Block, x: number, y: number): Block => ({ ...b, at: [x, y] })

const torch = thing('torch', [part('tube', [0, 0, 0], [0.42, 0.42, 2.7], '#7a5238'), part('cone', [0, 0, 2.5], [0.95, 0.95, 0.7], '#4a4252', { top: 1.5 }), part('cone', [0, 0, 3], [0.8, 0.8, 1.5], '#ff9a34', { lit: true }), part('cone', [0, 0, 3], [0.45, 0.45, 0.95], '#ffe08a', { lit: true })])
const lantern = thing('paper lantern', [part('ball', [0, 0, 0], [1.7, 1.7, 1.55], '#f4583c', { lit: true, ribs: '#ffb060' }), part('tube', [0, 0, 1.42], [0.75, 0.75, 0.22], '#2c2430'), part('tube', [0, 0, -0.1], [0.75, 0.75, 0.22], '#2c2430'), part('tube', [0, 0, -0.75], [0.16, 0.16, 0.7], '#f0bd5c')])
const chest = thing('chest', [part('box', [0, 0, 0], [2.6, 1.7, 1.15], '#8a5a34'), part('tube', [0, 0, 0.3], [1.7, 1.7, 2.6], '#a06a3c', { tilt: 90 }), part('box', [0.95, 0, 0], [0.24, 1.8, 1.3], '#f0bd5c'), part('box', [-0.95, 0, 0], [0.24, 1.8, 1.3], '#f0bd5c'), part('box', [0, 0.86, 0.8], [0.5, 0.16, 0.6], '#ffd98a')])
const crystals = thing('crystals', [part('cone', [0, 0, 0], [1.3, 1.3, 3.8], '#8fe0f0', { lit: true, top: 0.3, tilt: 6 }), part('cone', [1.05, 0.3, 0], [0.95, 0.95, 2.3], '#a8b4f8', { lit: true, top: 0.25, tilt: 22 }), part('cone', [-0.95, 0.5, 0], [0.85, 0.85, 1.9], '#6cc4e0', { lit: true, top: 0.25, tilt: -24 }), part('cone', [0.2, 1.1, 0], [0.7, 0.7, 1.3], '#c4f0f8', { lit: true, top: 0.25, turn: 90, tilt: 18 })])
const bones = thing('bones', [part('ball', [0, 0, 0], [1.7, 1.5, 1.4], '#efe6d2'), part('box', [0, 0.55, 0], [0.95, 0.6, 0.5], '#e2d6bc'), part('ball', [0.34, 0.62, 0.6], [0.44, 0.34, 0.44], '#2a2430'), part('ball', [-0.34, 0.62, 0.6], [0.44, 0.34, 0.44], '#2a2430'), part('tube', [1.9, 0.6, 0], [0.32, 0.32, 2.2], '#efe6d2', { tilt: 90, turn: 25 }), part('tube', [1.7, -0.5, 0], [0.32, 0.32, 1.9], '#e2d6bc', { tilt: 90, turn: -35 })])
const chair = thing('lift chair', [part('box', [0, 0, 0.25], [2.4, 1, 0.22], '#c03a3a'), part('box', [0, -0.45, 0.45], [2.4, 0.2, 1.1], '#d04a44'), part('tube', [0, -0.45, 1.5], [0.18, 0.18, 1.9], '#4a4252')])
// logs over each other, with their ends out at the corners
const logs = (): Part[] => {
  const out: Part[] = []
  for (let i = 0; i < 6; i++) {
    const z = i * 0.62
    for (const s of [-1, 1]) {
      out.push(part('tube', [0, s * 2.2, z + 0.31], [0.66, 0.66, 6.4], i % 2 ? '#a8703e' : '#96622f', { tilt: 90 }))
      out.push(part('tube', [s * 2.7, 0, z], [0.66, 0.66, 5.4], i % 2 ? '#96622f' : '#a8703e', { tilt: 90, turn: 90 }))
    }
  }
  out.push(part('box', [0, 2.55, 0], [1.5, 0.3, 2.7], '#5a3a28'), part('box', [2.95, 0, 1.3], [0.3, 1.4, 1.2], '#ffd98a', { lit: true }), part('box', [-1.9, -0.6, 3.6], [0.9, 0.9, 3.2], '#8a7f8c'))
  out.push(part('box', [0, 1.55, 3.75], [7.4, 4.1, 0.42], '#5c4a52', { roll: -34 }), part('box', [0, -1.55, 3.75], [7.4, 4.1, 0.42], '#6c5860', { roll: 34 }))
  return out
}
const cabin = thing('log cabin', logs())
const stone = '#b9aeb6', dark = '#8f8492', round = (x: number, y: number, h: number, name: string): Block => at(thing(name, [part('tube', [0, 0, 0], [3.4, 3.4, h], stone), part('tube', [0, 0, h], [3.9, 3.9, 0.7], dark), part('cone', [0, 0, h + 0.7], [3.9, 3.9, 3.6], '#c04a4a'), part('box', [0.9, 1.3, h * 0.55], [0.5, 0.5, 1.2], '#ffd98a', { lit: true })]), x, y)
const wall = (x: number, y: number, long: number, along: boolean, h = 4.6): Block => at(thing('castle wall', [part('box', [0, 0, 0], along ? [long, 1.4, h] : [1.4, long, h], stone), ...Array.from({ length: Math.max(2, Math.round(long / 1.7)) }, (_, i) => part('box', along ? [-long / 2 + 0.6 + i * 1.7, 0, h] : [0, -long / 2 + 0.6 + i * 1.7, h], [0.9, 0.9, 0.8], dark))]), x, y)
const castle: Block[] = [round(-5, -5, 9, 'tower'), round(5, -5, 7, 'tower'), round(-5, 5, 7, 'tower'), round(5, 5, 6, 'tower'), wall(0, -5, 8, true), wall(-5, 0, 8, false), wall(5, 0, 8, false), at(thing('gate', [part('box', [-2.7, 0, 0], [2.6, 1.6, 4.6], stone), part('box', [2.7, 0, 0], [2.6, 1.6, 4.6], stone), part('box', [0, 0, 3.4], [8, 1.6, 2], dark), part('box', [0, 0.1, 0], [2.8, 0.7, 3.4], '#6a4630')]), 0, 5), at(thing('keep', [part('box', [0, 0, 0], [4.4, 4.4, 8], stone), part('box', [0, 0, 8], [5, 5, 0.8], dark), part('cone', [0, 0, 8.8], [4.6, 4.6, 3.4], '#c04a4a'), part('box', [2.2, 0, 4.6], [0.3, 0.9, 1.6], '#ffd98a', { lit: true }), part('box', [0, 2.2, 4.6], [0.9, 0.3, 1.6], '#ffd98a', { lit: true })]), -1, -1.4)]
const ridge: [number, number][] = [[-7, -2], [-3.5, -5.5], [2, -5], [7, -3.2], [6.4, 1.4], [2.6, 4.4], [-3, 4.6], [-6.6, 2.4]]

export interface More { id: string; name: string; about: string; blocks: Block[]; where: 'Lights' | 'Rest' | 'Houses' | 'Plants' }
export const MORE: More[] = [
  { id: 'Torch', name: 'Torch', about: 'A burning torch', blocks: [torch], where: 'Lights' }, { id: 'Paper lantern', name: 'Paper lantern', about: 'A round lantern of paper that shines', blocks: [lantern], where: 'Lights' },
  { id: 'Hole', name: 'Hole', about: 'A window, a door or a cave, in whatever you put it on', blocks: [{ kind: 'model', name: 'hole', hole: true, at: [0, 0], parts: [part('box', [0, 0, 0], [2, 3, 3], 'dark')] } as Block], where: 'Rest' },
  { id: 'Rope', name: 'Rope', about: 'Drag it from one thing to another, and hang something on it', blocks: [{ kind: 'bunting', name: 'rope', of: 'nothing', from: [-4, 0], to: [4, 0], h: 5, post: true } as Block], where: 'Rest' }, { id: 'Lift chair', name: 'Lift chair', about: 'Hang it on a rope', blocks: [chair], where: 'Rest' },
  { id: 'Chest', name: 'Chest', about: 'A treasure chest', blocks: [chest], where: 'Rest' }, { id: 'Big crystals', name: 'Big crystals', about: 'Crystals that shine', blocks: [crystals], where: 'Rest' }, { id: 'Bones', name: 'Bones', about: 'A skull and bones', blocks: [bones], where: 'Rest' },
  { id: 'Log cabin', name: 'Log cabin', about: 'A house of logs', blocks: [cabin], where: 'Houses' }, { id: 'Castle', name: 'Castle', about: 'Four towers, walls, a gate and a keep', blocks: castle, where: 'Houses' },
  { id: 'Mountain', name: 'Mountain', about: 'A mountain with a sharp top', blocks: [{ kind: 'hill', name: 'mountain', shape: ridge, h: 10, side: 'peak' }], where: 'Plants' }, { id: 'Jagged rock', name: 'Jagged rock', about: 'A sharp rock', blocks: [{ kind: 'rock', of: 'crag', at: [0, 0], wide: 2.4, h: 3.4 } as Block], where: 'Plants' },
]
