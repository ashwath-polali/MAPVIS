import type { Block } from '../blocks/plan.ts'

/** something on the shelf, with everything it can be found by */
export interface Item { id: string; name: string; about?: string; blocks: Block[]; /** a picture that's there already */ picture?: string; /** it gets its picture out of its blocks */ made?: boolean; /** a place of the game and not a thing */ sign?: string; /** which island it's from */ from?: string; /** somebody made it here, so its picture has to be drawn first */ own?: boolean }

/** words that say how big or which one, and not what */
const SMALL = 'a an the of with and in on for my our some giant huge big large tall long small little tiny really very new old'.split(' ')
/** what people call things that have another name here */
const ALSO: Record<string, string> = { window: 'hole', door: 'hole', cave: 'hole', tunnel: 'hole', opening: 'hole', eye: 'hole', pit: 'hole', cable: 'rope', wire: 'rope', chairlift: 'rope chair', zipline: 'rope', swing: 'rope chair', bone: 'skull', treasure: 'chest', trophy: 'cup', car: 'van truck bus', plant: 'tree bush flower', water: 'pool fountain', light: 'lamp', boat: 'ship rowboat', building: 'house hall church gym', instrument: 'horn drum tuba', music: 'horn drum tuba bandstand', airplane: 'plane', food: 'donut corn pot', screen: 'scoreboard', picture: 'easel', statue: 'hand rock' }

const plain = (w: string) => (w.length > 3 ? w.replace(/(?<!s)s$/, '') : w)
export const wordsOf = (s: string) => (s.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).map(plain)
/** what somebody means, without the words that only say how big it is */
export const meant = (s: string) => {
  const all = wordsOf(s), some = all.filter((w) => !SMALL.includes(w))
  return some.length ? some : all
}

/** how well a word fits something. 0 when it doesn't */
function fits(w: string, i: Item): number {
  const names = wordsOf(i.name), more = wordsOf(`${i.from ?? ''} ${i.about ?? ''} ${i.blocks[0]?.kind ?? ''}`)
  if (names.includes(w)) return 6
  if (names.some((n) => n.startsWith(w))) return 5
  if (w.length > 2 && names.some((n) => n.includes(w))) return 4
  if ((ALSO[w] ?? '').split(' ').some((q) => q && names.includes(q))) return 3
  return more.some((n) => n === w || (w.length > 2 && n.startsWith(w))) ? 1 : 0
}

/** the things somebody could mean, the best ones first. all the words have to fit, or at least one of them if nothing has them all */
export function found(text: string, items: Item[]): Item[] {
  const words = meant(text)
  if (!words.length) return []
  const all = items.map((i) => ({ i, each: words.map((w) => fits(w, i)) })).filter((q) => q.each.some((n) => n > 1) || q.each.every((n) => n > 0))
  const best = all.filter((q) => q.each.every((n) => n > 0)), sum = (q: { each: number[] }) => q.each.reduce((s, n) => s + n, 0)
  return (best.length ? best : all).sort((a, b) => sum(b) - sum(a)).map((q) => q.i)
}

/** how big a block with these words is at first: a giant one is as big as a house */
export function blockOf(text: string): Block {
  const all = wordsOf(text), k = all.some((w) => ['giant', 'huge', 'enormou', 'enormous'].includes(w)) ? 9 : all.some((w) => ['big', 'large', 'tall'].includes(w)) ? 6 : all.some((w) => ['small', 'little', 'tiny'].includes(w)) ? 1.5 : 3.5
  return { kind: 'model', name: text.trim(), at: [0, 0], says: true, parts: [{ shape: 'box', at: [0, 0, 0], size: [k, k, k], color: 'grey' }] }
}
