import type { Art } from './art.ts'
import { isArt } from './art.ts'
import type { Block, Part } from './plan.ts'
import { KINDS } from './plan.ts'

/** how far anything may go, in steps. the paper ends long before that */
const MOST = 100
type Fine = (v: unknown) => boolean
const num = (v: unknown, most = MOST) => typeof v === 'number' && Math.abs(v) <= most
const some = (least: number, most = least): Fine => (v) => Array.isArray(v) && v.length >= least && v.length <= most && v.every((n) => num(n))
/** a line through at least so many points, and every point is a list of `each` numbers */
const line = (least: number, each: number): Fine => (v) => Array.isArray(v) && v.length >= least && v.length <= 2000 && v.every(some(each))
const all = (fine: Fine, ...keys: string[]) => Object.fromEntries(keys.map((k) => [k, fine]))

const BLOCK: Record<string, Fine> = {
  ...all((v) => num(v), 'h', 'h2', 'z', 'on', 'rise', 'rim', 'sag', 'up', 'wide', 'heads', 'lamps', 'lean', 'long', 'posts', 'gap', 'gate', 'across', 'down'),
  ...all((v) => typeof v === 'boolean' || num(v), 'arch', 'rough'), ...all(some(2), 'at', 'from', 'size'), slab: (v) => num(v) && (v as number) > 0.2,
  to: (v) => typeof v === 'string' || some(2)(v), box: some(4), round: (v) => num(v) || some(3, 4)(v), shape: line(3, 2), along: line(2, 2),
  holes: (v) => Array.isArray(v) && v.every(line(3, 2)), parts: (v) => Array.isArray(v) && v.length > 0 && v.length <= 2000,
}
const PART: Record<string, Fine> = {
  ...all((v) => num(v), 'wide', 'top'), ...all((v) => num(v, 3600), 'turn', 'tilt', 'roll'), ...all(some(3), 'at', 'size', 'bulb', 'smoke'), ...all(some(4), 'ball', 'ring'),
  box: some(6), cylinder: some(5, 6), cone: some(5), dome: some(4, 5), beam: line(2, 3), panel: line(3, 3), line: line(2, 2),
}
/** without these nobody knows where a block goes or what it looks like */
const NEEDED = ['at', 'from', 'to', 'box', 'round', 'shape', 'along', 'parts']

/** without the drawings nobody can read. the thing they were on stays */
function clean<T extends Block | Part>(b: T): T {
  if (b.art === undefined) return b
  const all = b.art && typeof b.art === 'object' ? Object.entries(b.art) : [], good = all.filter(([side, a]) => side.length < 24 && isArt(a))
  if (good.length && good.length === all.length) return b
  const { art: _art, ...rest } = b
  return (good.length ? { ...rest, art: Object.fromEntries(good) as Record<string, Art> } : rest) as T
}

const wrongIn = (v: object, rules: Record<string, Fine>) => Object.entries(rules).filter(([key, fine]) => {
  const is = (v as Record<string, unknown>)[key]
  return is !== undefined && is !== null && !fine(is)
}).map(([key]) => key)

/** the block without anything that can't be drawn, or null when there's nothing left of it */
export function mended(b: Block): Block | null {
  if (!b || !KINDS.includes(b.kind)) return null
  b = clean(b)
  const parts = Array.isArray(b.parts) ? b.parts.filter((p) => p && typeof p === 'object' && !wrongIn(p, PART).length).map(clean) : b.parts, whole = parts?.length === b.parts?.length && parts?.every((p, i) => p === b.parts![i]) !== false ? b : { ...b, parts }, wrong = wrongIn(whole, BLOCK)
  if (wrong.some((key) => NEEDED.includes(key))) return null
  return wrong.length ? (Object.fromEntries(Object.entries(whole).filter(([key]) => !wrong.includes(key))) as unknown as Block) : whole
}
