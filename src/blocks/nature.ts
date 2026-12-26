import type { Hangs } from './draw/ground.ts'
import type { Block, Color, Plan } from './plan.ts'

/** what lies round the foot of an island */
export type ShoreKind = 'sand' | 'rocks' | 'ice' | 'none'

/** what an island is made of. somebody picks one, and rock, ground, shore, trees and what flows come out of it. a color somebody picked himself stays */
export interface Nature {
  name: string
  /** the ground and the rock. nothing is the usual lawn on the usual rock */
  top?: Color
  rock?: Color
  shore: ShoreKind
  sand?: Color
  /** which trees grow on it and in which leaves */
  tree: string
  leaves?: string
  bush: Color
  /** what runs in a river when nobody says it */
  flows: string
  path?: Color
  /** the cap of a mountain and how far down it goes. nothing is the usual snow */
  peak?: [Color, number]
  /** what hangs over the edge of a cliff */
  edge: Hangs
  /** what the painter reads about its rock */
  cliffs: string
}

export const NATURES: Record<string, Nature> = {
  lawn: { name: 'Lawn', shore: 'sand', tree: 'round', bush: 'leaf', flows: 'water', edge: 'lawn', cliffs: 'The cliffs are real rock with big ledges, cracks, roots and hanging plants. Dark wet rocks and driftwood lie along the water.' },
  snow: { name: 'Snow', top: 'snow', rock: '#a6a4c2', shore: 'ice', sand: '#cfe3ec', tree: 'fir', leaves: 'white', bush: 'white', flows: 'ice', path: '#d8c8c4', peak: ['snow', 0.8], edge: 'ice', cliffs: 'The cliffs are cold blue grey rock in a few big faces, with thick snow on every ledge and icicles under the edges. Ice floes lie along the water.' },
  lava: { name: 'Lava rock', top: '#51465c', rock: '#57465a', shore: 'sand', sand: '#4b4250', tree: 'bare', leaves: 'ash', bush: '#7a4a52', flows: 'lava', path: '#8a7484', peak: ['#ff9a4c', 0.17], edge: 'glow', cliffs: 'The cliffs are black rock in a few big faces with thin glowing cracks. Nothing green grows here. Sharp black stones lie along the water.' },
  sand: { name: 'Sand', top: 'sand', rock: '#d98f5e', shore: 'sand', tree: 'palm', bush: '#b9a45a', flows: 'water', path: '#c98f62', peak: ['#f6cf98', 0.34], edge: 'layers', cliffs: 'The cliffs are warm red sandstone in a few big faces with smooth ledges. Dry grass and a few stones lie at their feet.' },
  stone: { name: 'Stone town', top: 'stone', rock: '#a3948f', shore: 'rocks', tree: 'cypress', bush: 'leaf', flows: 'water', path: '#cdb49c', edge: 'ivy', cliffs: 'The cliffs are pale grey rock in a few big faces with old stone ledges. Dark wet rocks lie along the water.' },
  jungle: { name: 'Jungle', top: 'moss', rock: '#8d7762', shore: 'sand', tree: 'palm', leaves: 'teal', bush: 'teal', flows: 'water', edge: 'lawn', cliffs: 'The cliffs are dark mossy rock in a few big faces, with vines and big leaves hanging down over them.' },
}
export const natureOf = (plan: { nature?: string }): Nature => NATURES[plan.nature ?? 'lawn'] ?? NATURES.lawn

const made = new WeakMap<Block, Map<Nature, Block>>()
/** a block with the colors that its island gives it. only what nobody picked gets one */
export function inNature(b: Block, plan: { nature?: string }): Block {
  const n = natureOf(plan)
  if (n === NATURES.lawn) return b
  let all = made.get(b)
  if (!all) made.set(b, (all = new Map()))
  let out = all.get(n)
  if (!out) all.set(n, (out = filled(b, n)))
  return out
}
function filled(b: Block, n: Nature): Block {
  const more: Partial<Block> = {}
  if (['land', 'hill', 'ledge'].includes(b.kind)) {
    if (b.top === undefined && n.top) more.top = n.top
    if (b.rock === undefined && n.rock) more.rock = n.rock
    if (b.side === 'peak' && b.cap === undefined && n.peak) more.cap = n.peak[0], more.snow = b.snow ?? n.peak[1]
  } else if (b.kind === 'tree' && b.color === undefined && n.leaves) more.color = n.leaves
  else if (b.kind === 'bush' && b.color === undefined) more.color = n.bush
  else if (b.kind === 'rock' && b.color === undefined && n.rock) more.color = n.rock
  else if ((b.kind === 'stream' || b.kind === 'pool') && b.of === undefined && n.flows !== 'water') more.of = n.flows
  else if (b.kind === 'path' && b.color === undefined && n.path) more.color = n.path
  return Object.keys(more).length ? { ...b, ...more } : b
}

/** the shore the way it is on this island: what it's made of, its color and how wide it is */
export function shoreOf(plan: Plan, b?: Block): { of: ShoreKind; color: Color; wide: number } {
  const n = natureOf(plan), of = (b?.of as ShoreKind | undefined) ?? (plan.beach === false ? 'none' : n.shore)
  return { of, color: b?.color ?? (of === 'sand' ? n.sand ?? 'sand' : of === 'ice' ? '#cfe3ec' : n.rock ?? 'rock'), wide: b?.wide ?? (of === 'sand' ? 2.2 : of === 'ice' ? 1.7 : 1.2) }
}

/** what can lie in a pond or run in a river: light, usual and dark, the edge round it, and if it shines */
export const LIQUIDS: Record<string, { name: string; colors: [string, string, string]; rim?: string; shines?: boolean; still?: boolean }> = {
  water: { name: 'Water', colors: ['#cEECE0', '#74B8B0', '#42808C'] },
  lava: { name: 'Lava', colors: ['#FFD060', '#F47630', '#C44230'], rim: '#5C3E4A', shines: true },
  ice: { name: 'Ice', colors: ['#EEF8F8', '#BBDDE8', '#84B4CC'], rim: '#E4EEF2', still: true },
  goo: { name: 'Slime', colors: ['#E2F08A', '#9CC44C', '#5C8C44'], rim: '#56604A' },
  soup: { name: 'Soup', colors: ['#FFE0A0', '#E8AC58', '#B87838'], rim: '#8C5C40' },
  sweet: { name: 'Pink', colors: ['#FFD8E4', '#F49CBC', '#C8648C'], rim: '#9C5C78' },
}

const WORDS: [string, RegExp][] = [
  ['snow', /\b(snow\w*|ski\w*|ice|icy|frozen|winter|hockey|penguins?|avalanche|sled\w*)\b/i], ['lava', /\b(lava|volcano\w*|dragons?|dungeons?|magma|hell|forge|blacksmith)\b/i], ['jungle', /\b(jungle|rainforest|explorers?|ruins?|temple|safari|monkeys?)\b/i],
  ['sand', /\b(beach|surf\w*|desert|swim\w*|pirates?|volleyball|summer|palms?)\b/i], ['stone', /\b(castle|market|town|city|court|debate|restaurant|theat(er|re)|stage|museum|knights?)\b/i],
]
/** what an island could be made of, from the words somebody wrote about it. the word that comes most often wins */
export function guessed(text: string): string | null {
  const all = WORDS.map(([name, is]) => ({ name, many: (text.match(new RegExp(is, 'gi')) ?? []).length })).sort((a, b) => b.many - a.many)
  return all[0].many ? all[0].name : null
}
