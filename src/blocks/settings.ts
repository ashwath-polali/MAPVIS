import { isHole } from './holes.ts'
import { LIQUIDS } from './nature.ts'
import { COLORS } from './draw/colors.ts'
import { PATTERNS, squaresOf } from './draw/pattern.ts'
import type { Block } from './plan.ts'
import { isThing } from './plan.ts'

/** something about a block that isn't its place or its size */
export interface Setting {
  key: keyof Block
  name: string
  /** a color, one of a few words, a number, or yes and no */
  as: 'color' | 'words' | 'number' | 'yes'
  words?: (string | null)[]
  /** what it is when the block doesn't say */
  usual?: string | number | boolean | null
}

const color = (key: keyof Block, name: string, usual: string): Setting => ({ key, name, as: 'color', usual })
const words = (key: keyof Block, name: string, list: (string | null)[], usual: string | null = list[0]): Setting => ({ key, name, as: 'words', words: list, usual })
const number = (key: keyof Block, name: string, usual: number): Setting => ({ key, name, as: 'number', usual })
const yes = (key: keyof Block, name: string, usual: boolean): Setting => ({ key, name, as: 'yes', usual })

export const SHORES = ['sand', 'rocks', 'ice', 'none']
export const COLOR_NAMES = Object.keys(COLORS)
const leaves = color('color', 'Leaves', 'leaf'), blooms = color('color', 'Color', 'rose')
const rock = [color('top', 'Ground', 'grass'), color('rock', 'Rock', 'rock')], pattern = [words('pattern', 'Pattern', [null, ...PATTERNS]), color('color2', 'Second color', 'dark')], floor = [color('top', 'Stones', 'cream'), ...pattern, color('wall', 'Walls', 'stone'), number('slab', 'Size of the stones', 3), number('rim', 'Rim', 0.6)]
const walls = [color('color', 'Walls', 'cream'), color('tiles', 'Roof color', 'roof'), words('roof', 'Roof', ['gable', 'hip', 'flat', 'dome', 'cone'])]

const OF: Record<string, Setting[]> = {
  land: [...rock, yes('walk', 'Thor can walk on it', true)], ledge: [...rock, yes('walk', 'Thor can walk on it', true)], hill: [...rock, yes('walk', 'Thor can walk on it', false)],
  plaza: [...floor, yes('walk', 'Thor can walk on it', true)], quay: [...floor, yes('walk', 'Thor can walk on it', true)], beach: [words('of', 'Shore', SHORES), color('color', 'Color', 'sand'), number('wide', 'Width', 2.2), yes('walk', 'Thor can walk on it', true)],
  path: [color('color', 'Color', 'sand'), yes('walk', 'Thor can walk on it', true)], patch: [color('color', 'Color', 'terracotta'), words('pattern', 'Pattern', [null, ...PATTERNS]), color('color2', 'Second color', 'white'), number('slab', 'Size', 3)], line: [color('color', 'Color', 'white'), yes('closed', 'Closed', false)], pool: [words('of', 'What is in it', Object.keys(LIQUIDS)), color('color', 'Color', '#74b8b0')], stream: [words('of', 'What is in it', Object.keys(LIQUIDS)), color('color', 'Color', '#74b8b0')],
  pier: [color('color', 'Color', 'wood'), number('wide', 'Width', 2.5)], stairs: [color('color', 'Color', 'stone')], bridge: [color('color', 'Color', 'stone'), number('arch', 'How round it is', 0.9)],
  house: [...walls, words('door', 'Door', ['x', 'y', null]), number('gate', 'Width of the door', 1.5), yes('arch', 'Round door', false), yes('windows', 'Windows', true), yes('chimney', 'Chimney', false), number('rise', 'Height of the roof', 2)],
  tower: [color('color', 'Walls', 'cream'), color('tiles', 'Roof color', 'roof'), words('roof', 'Roof', ['hip', 'gable', 'flat', 'dome', 'cone']), yes('windows', 'Windows', false), number('rise', 'Height of the roof', 1.2)],
  roof: [color('tiles', 'Roof color', 'roof'), color('color', 'Edge', 'wood'), words('roof', 'Roof', ['dome', 'cone', 'hip', 'gable', 'flat']), color('ribs', 'Stripes', 'gold'), number('posts', 'Posts', 8), number('lamps', 'Lamps', 0), number('rise', 'Height of the roof', 4)],
  tree: [words('of', 'Kind', ['round', 'cypress', 'palm', 'pine', 'willow', 'fir', 'potted']), leaves, number('lean', 'Leaning', 0)], bush: [leaves], flowers: [blooms], hedge: [blooms], rock: [color('color', 'Color', 'rock')],
  lamp: [number('heads', 'Lights', 1)], lights: [color('color', 'Lights', '#ffe6aa'), number('sag', 'How low it hangs', 1.5), yes('post', 'Posts', true)], bunting: [color('color', 'Color', 'red'), number('sag', 'How low it hangs', 1.5), yes('post', 'Posts', false), words('of', 'What hangs on it', ['flags', 'photos', 'nothing'])],
  flag: [color('color', 'Color', 'red'), words('to', 'Blows to', ['left', 'right'])], banner: [color('color', 'Color', 'red'), number('long', 'Length', 3.6)], screen: [color('color', 'Color', 'screen'), number('up', 'Off the ground', 1.4)], board: [color('color', 'Color', 'red')],
  table: [color('color', 'Color', 'wood'), color('cloth', 'Cloth', 'cream')], bench: [color('color', 'Color', 'wood'), yes('back', 'With a back', false)], chair: [color('color', 'Color', 'wood')], crate: [color('color', 'Color', 'wood')], barrel: [color('color', 'Color', 'wood')],
  stall: [color('color', 'Stripes', 'red'), color('color2', 'Other stripes', 'cream'), color('goods', 'What it sells', 'orange')], fence: [color('color', 'Color', 'wood'), number('gap', 'Between the posts', 2)], model: [color('color', 'Color', 'cream')],
}

/** a chess board has eight of them both ways */
function squares(b: Block): Setting[] {
  const n = b.pattern === 'checkers' ? squaresOf({ ...b, across: undefined, down: undefined }) ?? [8, 8] : null
  return n ? [number('across', 'Squares to the right', n[0]), number('down', 'Squares to the left', n[1])] : []
}

/** what only a floor with a pattern has */
const only = (b: Block) => (s: Setting) => !!b.pattern || (s.key !== 'color2' && !(s.key === 'slab' && b.kind === 'patch'))

export const settingsOf = (b: Block): Setting[] => [...(OF[b.kind] ?? []).filter((s) => b.kind === 'stall' || only(b)(s)), ...squares(b), ...(isHole(b) ? [yes('hole', "It's a hole", false)] : isThing(b) ? [yes('solid', 'Thor bumps into it', true), ...(b.kind === 'model' ? [...(b.parts?.some((p) => ['tube', 'cone', 'dome', 'ball'].includes(p.shape ?? '')) ? [number('corners', 'Corners', 24)] : []), yes('walk', 'Thor can walk on it', false), yes('hole', "It's a hole", false)] : [])] : [])]
