// before anybody pays, somebody who hasn't seen the island gets its big things: each one alone, as small as in the game, and four words. what nobody sees now, nobody sees when it's painted
import { isMany, front, plain } from './first.ts'
import type { Look, Sight } from './look.ts'
import type { Drawn, Pix } from './pics.ts'

/** what somebody said it is, and how big it was then. a thing that got changed is a new question */
export type Saw = { saw: string; px: number }

const SIZES = /\b(giant|huge|big|great|old|little|small|tiny|tall|long|wide|high|fallen|broken|crooked|half|whole|white|black|gold|golden|silver|red|blue|green|yellow|orange|purple|pink|brown|gray|grey|dark|bright|wooden|stone|snowy|jumping|flying|sleeping|our|my|the|an?)\b\s*/g
/** how somebody would call it: a trout, a chess king, reeds */
export function wordOf(name: string): string {
  // a bus with a garden on its roof is a school bus, and nobody has to pick "an its roof"
  const all = front(plain(name)), n = all.replace(SIZES, '').trim() || all, last = n.split(' ').slice(-2).join(' ')
  return /[^s]s$/.test(last) && isMany(last) ? last : `${/^[aeiou]/.test(last) ? 'an' : 'a'} ${last}`
}

// things with about the same outline, so the right word isn't the only one that could be it
const TALL = ['a tower', 'a tree', 'a vase', 'a candle', 'a rocket', 'a statue', 'a bottle', 'an icicle', 'a chair', 'a chimney']
const WIDE = ['a whale', 'a bridge', 'a boat', 'a snake', 'a wave', 'a table', 'a shoe', 'a crocodile', 'a bus', 'a fence']
// an animal next to a drum and a hat would be too easy
const ANIMAL = /\b(fish|trout|salmon|bass|carp|whale|shark|cat|dog|bear|bird|eagle|hawk|owl|duck|goose|chicken|snake|dragon|turtle|crocodile|horse|wolf|fox|lion|tiger|panther|frog|crab|octopus|squid|bee|butterfly|spider|rat|mouse|rabbit|deer|moose|monkey|elephant|giraffe|dinosaur|penguin|dolphin|seal|lizard)s?\b/
const ALIVE = ['a whale', 'a snake', 'a crocodile', 'a bird', 'a dragon', 'a lizard', 'a seal', 'a turtle', 'a dog', 'a horse']
const ROUND = ['a rock', 'a face', 'a drum', 'a mushroom', 'a wheel', 'a bell', 'a house', 'a turtle', 'a cake', 'a hat']

/** four words, the right one is among them. the same thing always gets the same four */
export function words(name: string, [x0, y0, x1, y1]: Look['box']): string[] {
  const right = wordOf(name), k = (x1 - x0) / Math.max(1, y1 - y0), like = ANIMAL.test(right) ? ALIVE : k > 1.5 ? WIDE : k < 0.75 ? TALL : ROUND
  let n = [...right].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
  const dice = (of: number) => { n = (Math.imul(n, 1103515245) + 12345) >>> 0; return (n >>> 16) % of }
  const left = like.filter((w) => !plain(name).includes(w.split(' ')[1])), all: string[] = []
  while (all.length < 3) all.push(...left.splice(dice(left.length), 1))
  all.splice(dice(4), 0, right)
  return all
}

/** the big things of the idea first, then the biggest ones that somebody made. nobody looks at more than three */
export function strange(at: Sight): Look[] {
  const big = at.big.flatMap((g) => g.is ?? []), rest = at.all.filter((s) => s.own && s.kind === 'model' && s.px > 700)
  // what's painted already looks like what it is
  return [...new Set([...big, ...rest])].filter((s) => !s.bits.some((q) => q.part.painted)).slice(0, 3)
}
const same = (was: Saw | undefined, s: Look) => !!was && Math.abs(was.px - s.px) <= s.px * 0.05
/** nobody else has looked at these yet */
export const unseen = (all: Look[], seen: Record<string, Saw> = {}): Look[] => all.filter((s) => !same(seen[s.name], s))
/** and here somebody saw something else */
export const wrongly = (all: Look[], seen: Record<string, Saw> = {}): Look[] => all.filter((s) => same(seen[s.name], s) && seen[s.name].saw !== wordOf(s.name))

/** it alone, with nothing around it */
export function alone(pic: Drawn, s: Look): Pix {
  const on = pic.mask(s.name), [x0, y0, x1, y1] = s.box.map(Math.round), w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), out = new ImageData(w, h), from = pic.eve
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y + y0) * from.width + x + x0; if (on[p]) out.data.set(from.data.subarray(p * 4, p * 4 + 4), (y * w + x) * 4) }
  return out
}
