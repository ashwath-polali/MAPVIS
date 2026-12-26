// what a thing does in the game: the lines under MOVES in paint.txt, what the painter gets asked for, and how its pictures turn into one strip.
// it's the same as scripts/paint/moves.mjs and the moves in scripts/paint/pictures.py of the engine, letter by letter and pixel by pixel.
// nothing in here knows a browser or a server. a Pix is what ImageData has: width, height and data
import { heard, type Thing } from './words.ts'

export type Pix = { width: number; height: number; data: Uint8ClampedArray }
/** the painter can't start from this picture, or nothing in what came back is any good */
export class Stuck extends Error {}
/** once goes back to the still picture, again goes round and round, and stays ends in another place */
export type How = 'once' | 'again' | 'stays'
export type Move = { key: string; who: string; move: string; how: How; does: string; jump: boolean; look?: string }

// ---- the words ----

/** the words that say it never stops, and the ones that say it ends in another place than it started */
const AGAIN = /,?\s*\b(?:again and again|over and over(?: again)?|on and on|all the time|the whole time|without (?:a break|stopping))\b/i, STAYS = /\bstays?\b/i, JUMPS = /\b(jump|leap)(s|ing)?\b/i
const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()
const howOf = (does: string): How => (AGAIN.test(does) ? 'again' : STAYS.test(does) ? 'stays' : 'once')

/** a line with another end. what somebody said about the end in their own words goes away with it */
export function ends(line: string, how: How): string {
  const [, front = '', does = line] = /^([^:]*:\s*)(.*)$/.exec(line) ?? []
  if (howOf(does) === how) return line
  const bare = does.replace(new RegExp(AGAIN.source, 'gi'), '').replace(/(?:[,;]?\s*\b(?:and|then)\b)?\s*(?:\b(?:it|they)\b\s*)?\bstays?\b[^,.;]*/gi, '').replace(/[.,;\s]+$/, '')
  return front + bare + { once: '', again: ', again and again', stays: ', and stays like that' }[how]
}
/** a name for python out of what somebody said: "boils over" is boil, and "the lid falls off" is fall. a second one gets a number */
export function called(said: string, taken: string[]): string {
  const all: string[] = said.toLowerCase().match(/[a-z]+/g) ?? []
  while (all.length > 1 && /^(it|they|he|she|is|are|then|and|to|gets?|starts?|begins?|slowly|quickly|suddenly)$/.test(all[0])) all.shift()
  if (all.length > 2 && /^(the|an?|its|their|his|her)$/.test(all[0])) all.splice(0, 2)
  const word = all[0] ?? 'move', name = /(ss|sh|ch|x|zz|o)es$/.test(word) ? word.slice(0, -2) : /[a-z]{2}ies$/.test(word) ? `${word.slice(0, -3)}y` : /[^s]s$/.test(word) && word.length > 3 ? word.slice(0, -1) : word
  for (let n = 1; ; n++) { const it = n > 1 ? `${name}_${n}` : name; if (!taken.includes(it)) return it }
}

/** what's wrong with a line. the page has to say it in its own words, and `said` is the part of the line it's about */
export type Slip = { why: 'no colon' | 'no name' | 'nobody' | 'twice' | 'too short' | 'too long'; line: string; said?: string }
/**
 * one move on each line: "girl, shoot: jumps and throws the ball up with both hands".
 * `cast` are the people every game has and Thor, `others` are the names of everything else with a picture: from the art folder and the shared things
 */
export function movesOf(text: string, things: Thing[], cast: string[], others: string[] = []): { out: Move[]; slips: Slip[] } {
  const out: Move[] = [], slips: Slip[] = [], there = [...things.map((t) => t.name), ...cast, ...others]
  for (const line of text.split('\n').map(tidy).filter(Boolean)) {
    const [, front, does] = /^([^:]{1,60}):\s*(.+)$/.exec(line) ?? [], [first, second, ...more] = (front ?? '').toLowerCase().split(',').map(tidy)
    const thing = first?.replace(/[\s-]+/g, '_'), who = there.includes(thing) ? thing : first?.replace(/ /g, '-'), move = second?.replace(/[\s-]+/g, '_')
    if (!does) slips.push({ why: 'no colon', line })
    else if (!move || more.length || !/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/.test(move)) slips.push({ why: 'no name', line, said: front })
    else if (!there.includes(who)) slips.push({ why: 'nobody', line, said: first })
    else if (out.some((m) => m.key === `${who}-${move}`)) slips.push({ why: 'twice', line, said: second })
    else if (does.split(' ').length < 3) slips.push({ why: 'too short', line, said: does })
    else if (does.length > 500) slips.push({ why: 'too long', line, said: does.slice(500) })
    else {
      const how = howOf(does)
      out.push({ key: `${who}-${move}`, who, move, how, does: does.replace(/[.\s]+$/, ''), look: things.find((t) => t.name === who)?.look, jump: how !== 'again' && JUMPS.test(does) })
    }
  }
  return { out, slips }
}

/** the line for an answer to what a thing does. "boil: puffs steam" brings its own name along */
export function lineFor(who: string, said: string, taken: string[]): string {
  const [, name, rest] = /^([a-z][a-z0-9_ ]{0,24}):\s*(.+)$/i.exec(said) ?? [], does = tidy(rest ?? said).replace(/[.!?\s]+$/, '')
  return `${who.replaceAll('_', ' ')}, ${name ? tidy(name).toLowerCase().replace(/ /g, '_') : called(does, taken)}: ${does.slice(0, 1).toLowerCase()}${does.slice(1)}`
}

/** the names of the pictures an island has, so something that somebody painted themselves can move too */
export const artOf = (files: object) => Object.keys(files).flatMap((n) => /^art\/([a-z0-9_]+)\.png$/.exec(n)?.[1] ?? []).filter((n) => n !== 'stage')
/** a finished move lies in the art folder as art/soup_pot-boil-8.png, and the number says how many pictures are in it */
export function stripIn(file: string): { key: string; who: string; many: number } | null {
  const [, who, move, many] = /^art\/([a-z0-9_-]+)-([a-z0-9_]+)-(\d+)\.png$/.exec(file) ?? []
  return who ? { key: `${who}-${move}`, who, many: Number(many) } : null
}

// ---- the request ----

/** something that goes round and round needs sixteen pictures, because the first ones are only how it gets going, and so does a jump, because it has to go up, hang there and come down */
export const long = (m: Move) => m.how === 'again' || m.jump
/**
 * the side of the empty square around the still picture, where w and h are the thing itself. there has to be room to jump and to reach out,
 * and sixteen pictures are cheaper on 132 to 176 than on anything smaller or bigger, so they go in there when it's big enough for them
 */
export function square(w: number, h: number, many: number) {
  const needs = Math.min(256, Math.max(64, Math.ceil(Math.max(2 * w, (h * 7) >> 2) / 16) * 16))
  return many <= 8 ? needs : needs <= 176 || (w <= 112 && h <= 112) ? Math.min(176, Math.max(132, needs)) : needs
}
/** what one move costs. PixelLab says it for free, without a key: https://api.pixellab.ai/animate-minimax-h3/cost?width=132&height=132&frame_count=16 */
export const price = (many: number, side: number) => (many > 8 && (side <= 128 || side > 176) ? 2 : 1)
/** somebody from our cast or Thor is painted from the side when the line says "to the right" or "to the left", and the game turns that around by itself. everything else is painted the way it is in its picture */
export const sideOf = (m: Move, cast: string[]) => (cast.includes(m.who) && /\bto the (right|left)\b/i.test(m.does) ? 'east' : 'south')

/** who the painter sees in the picture it starts from */
function subject({ who, look }: Move, cast: string[]) {
  if (look) return heard(who, look).replace(/[.\s]+$/, '')
  if (who === 'thor') return 'a small cartoon panther boy with dark gray fur, green eyes and a long tail, in a teal t-shirt'
  return cast.includes(who) ? `a small cartoon person with a big round head, a ${who.replace(/^(boy|girl)-/, '$1 with ').replaceAll('-', ' ')}` : `a ${who.replace(/[_-]+/g, ' ')}`
}

/**
 * the request for one move. `first` is the still picture from still(), as { type: 'base64', base64, format: 'png' }, and side is how big it is.
 * `above` is true when GAME in paint.txt says "from above". round is 1, and 2 when it's painted for the second time.
 * wish starts with a space, like wished() in orders.ts makes it
 */
export function moveOrder(m: Move, first: unknown, side: number, { cast, above = false, round = 1, wish = '' }: { cast: string[]; above?: boolean; round?: number; wish?: string }) {
  const way = sideOf(m, cast), right = way === 'east', person = cast.includes(m.who), many = long(m) ? 16 : 8
  const does = m.does.replace(AGAIN, '').replace(/\bto the left\b/gi, 'to the right').trim()
  // the painter does things in the order they are said, so without this somebody throws first and jumps then
  const jump = m.jump ? '. That happens in this order: the knees bend, both feet leave the ground, everything else happens high in the air at the top of the jump, then the feet land softly on the same spot' : ''
  const end = { once: jump ? `${jump} and it looks exactly like at the start again` : ', then goes back and looks exactly like at the start again', stays: jump, again: ', again and again in an even rhythm without a break, as a smooth loop on the spot' }[m.how]
  return {
    part: m.key, route: 'animate-pixminimax', price: price(many, side),
    body: {
      first_frame: first, ...(m.how === 'once' && { last_frame: first }), frame_count: many, direction: way, view: above || (person && !right) ? 'low top-down' : 'side', no_background: true, seed: 5 + round,
      description: `${does}${end}. ${m.how === 'stays' ? 'It stays in the same place, and everything happens inside of the picture.' : 'It stays in the middle of the picture the whole time, keeps its size and never leaves the picture.'}${wish}`,
      subject_description: subject(m, cast), initial_pose: person ? `standing upright, ${right ? 'facing right' : 'facing the viewer'}, arms down` : 'not moving yet, the way it is in the picture',
    },
  }
}

// ---- the pictures ----

const blank = (w: number, h: number): Pix => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
/** a piece of a picture, and what's outside of it is empty */
function piece(p: Pix, x0: number, y0: number, w: number, h: number): Pix {
  const out = blank(w, h)
  for (let y = Math.max(0, -y0); y < h && y + y0 < p.height; y++) for (let x = Math.max(0, -x0); x < w && x + x0 < p.width; x++) {
    const i = ((y + y0) * p.width + x + x0) * 4
    out.data.set(p.data.subarray(i, i + 4), (y * w + x) * 4)
  }
  return out
}
function box(p: Pix) {
  let x0 = p.width, y0 = p.height, x1 = 0, y1 = 0
  for (let y = 0, i = 3; y < p.height; y++) for (let x = 0; x < p.width; x++, i += 4) if (p.data[i]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1) }
  return { x0, y0, x1, y1 }
}
const hard = (p: Pix): Pix => {
  const data = new Uint8ClampedArray(p.data)
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] <= 127) data.fill(0, i, i + 4)
  return { width: p.width, height: p.height, data }
}

/**
 * the picture a move starts from, in the middle of an empty one with room to jump and to reach out. it goes to PixelLab, and feet has to be kept for strip().
 * whole is true for somebody from our cast or Thor, because the game puts their whole picture on the ground with the empty space round them
 */
export function still(p: Pix, m: Move, whole = false): { pix: Pix; feet: [number, number] } {
  const a = hard(p), r = box(a), small = piece(a, r.x0, r.y0, Math.max(0, r.x1 - r.x0), Math.max(0, r.y1 - r.y0))
  if (!small.width) throw new Stuck("There's nothing on this picture.")
  // the painter takes 256 x 256 at most, and there has to be room around the thing
  if (Math.max(small.width, small.height) > 200) throw new Stuck('This thing is too big to move.')
  const side = square(small.width, small.height, long(m) ? 16 : 8), it = whole ? a : small
  const x = Math.floor((side - it.width) / 2), line = side - Math.floor(side / 14)
  return { pix: piece(it, -x, it.height - line, side, side), feet: [x + it.width / 2, line] }
}
// piece() leaves what's below the line out by itself, because the picture ends there

type Small = { w: number; h: number; d: Float64Array }
/** a small version of a picture to compare with others, where one pixel more or less at the side doesn't matter */
function told(p: Pix, by: number, room = 0): Small {
  const w = Math.floor(p.width / by), h = Math.floor(p.height / by), W = w + room * 2, d = new Float64Array(W * (h + room * 2) * 4)
  for (let y = 0; y < h * by; y++) for (let x = 0; x < w * by; x++) {
    const i = (y * p.width + x) * 4, a = p.data[i + 3] / 255, j = ((Math.floor(y / by) + room) * W + Math.floor(x / by) + room) * 4, n = by * by
    for (let c = 0; c < 3; c++) d[j + c] += ((p.data[i + c] / 255) * a) / n
    d[j + 3] += a / n
  }
  return { w: W, h: h + room * 2, d }
}
/** how different two of them are, from 0 for the same picture to 1 for nothing in common. dx and dy say where in b the first pixel of a lies */
function apart(a: Small, b: Small, dx = 0, dy = 0) {
  let off = 0, all = 0
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const i = (y * a.w + x) * 4, j = ((y + dy) * b.w + x + dx) * 4
    const color = (Math.abs(a.d[i] - b.d[j]) + Math.abs(a.d[i + 1] - b.d[j + 1]) + Math.abs(a.d[i + 2] - b.d[j + 2])) / 3
    off += Math.max(Math.abs(a.d[i + 3] - b.d[j + 3]), color)
    all += Math.max(a.d[i + 3], b.d[j + 3])
  }
  return off / Math.max(1e-9, all)
}
/** how different they still are when one of them is pushed to where it fits best, and how far to the side that was */
function moved(a: Pix, b: Pix): [number, number] {
  const n = 4, A = told(a, 2), B = told(b, 2, n)
  let best: [number, number] = [Infinity, 0]
  for (let y = 0; y <= 2 * n; y++) for (let x = 0; x <= 2 * n; x++) {
    const off = apart(A, B, x, y), side = Math.abs(x - n) * 2
    if (off < best[0] || (off === best[0] && side < best[1])) best = [off, side]
  }
  return best
}
const low = (p: Pix) => box(p).y1 - 1
const area = (p: Pix) => { let n = 0; for (let i = 3; i < p.data.length; i += 4) if (p.data[i]) n++; return n }

/** hard edges, and without the single pixels the painter leaves behind */
function washed(p: Pix): Pix {
  const out = hard(p), { width: w, height: h, data: d } = out, seen = new Uint8Array(w * h)
  for (let i = 3; i < d.length; i += 4) if (d[i]) d[i] = 255
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || !d[s * 4 + 3]) continue
    const all = [s]
    seen[s] = 1
    for (let k = 0; k < all.length; k++) {
      const x = all[k] % w, y = (all[k] / w) | 0
      for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) {
        const j = b * w + a
        if (!seen[j] && d[j * 4 + 3]) { seen[j] = 1; all.push(j) }
      }
    }
    if (all.length < 3) for (const i of all) d.fill(0, i * 4, i * 4 + 4)
  }
  return out
}

/** what's wrong with a picture that isn't in the strip */
export type Why = 'jumps' | 'too big' | 'half gone' | 'left out' | 'not needed'
/** the pictures that jump: ones that look like neither the one before nor the one after them, while those two look like each other */
function broken(all: Pix[], small: Small[], how: How) {
  const size = all.map((p) => Math.max(1, area(p))), out = new Map<number, Why>()
  for (let n = 1; n < all.length; n++) {
    // something that bursts gets smaller from picture to picture, and then only one that's different from both of its neighbors is wrong. at the end there may be nearly nothing left of it
    if (how === 'stays' && n === all.length - 1 && size[n] > 8) continue
    const beside = how === 'stays' ? [size[n - 1], size[n + 1]].filter((s) => s !== undefined) : [size[0]]
    if (size[n] < 0.45 * Math.min(...beside) || size[n] > 2.6 * Math.max(...beside)) out.set(n, size[n] > size[0] ? 'too big' : 'half gone')
  }
  const good = all.map((_, n) => n).filter((n) => !out.has(n))
  for (let k = 1; k + 1 < good.length; k++) {
    const [a, n, b] = [good[k - 1], good[k], good[k + 1]], near = Math.min(apart(small[a], small[n]), apart(small[n], small[b]))
    if (near > 0.3 && apart(small[a], small[b]) < near * 0.45) {
      // somebody who bounces looks like that too, only higher up or further down
      const [off, side] = moved(all[n], all[a])
      if (off > 0.3 || side > 4) out.set(n, 'jumps')
    }
  }
  return out
}

/** all of it, without the ones at the start and at the end that are the still picture again */
function once(small: Small[], how: How): [number, number] {
  const same = (n: number, m: number) => apart(small[n], small[m]) < 0.03
  let first = 1, last = small.length - 1
  while (first < last - 1 && same(first, 0)) first++
  while (last > first + 1 && same(last, how === 'stays' ? last - 1 : 0)) last--
  return [first, last]
}
/** the part of it that fits together from its last picture to its first, because the picture after the last one looks like the first one */
function round(small: Small[], why: Map<number, Why>): [number, number] {
  let best: [number, number, number] | null = null
  for (let first = 0; first < small.length - 4; first++) for (let many = 4; many <= Math.min(16, small.length - first - 1); many++) {
    let ok = true, far = 0
    for (let n = first; n <= first + many; n++) { ok &&= !why.has(n); if (n < first + many) far = Math.max(far, apart(small[first], small[n])) }
    if (!ok) continue
    // a round with only a few pictures is often half of one, and one where nothing happens isn't one
    const score = apart(small[first], small[first + many]) + 0.02 * Math.max(0, 8 - many) + (far < 0.06 ? 0.5 : 0)
    if (!best || score < best[0] - 1e-9) best = [score, first, many]
  }
  return best ? [best[1], best[1] + best[2] - 1] : [1, small.length - 1]
}

/**
 * how often each picture comes, and which ones of the finished strip are at the top of a jump.
 * a jump goes up for six pictures, stays there for four and comes down in three. that's half a second, a third and a quarter, and anything faster is too fast to press a key in
 */
function paced(all: Pix[], used: number[], jump: boolean): { times: number[]; top: [number, number] | null } {
  const foot = low(all[0]), up = used.map((n) => foot - low(all[n])), most = Math.max(...up), r = box(all[0])
  if (!jump || most < Math.max(4, (r.y1 - r.y0) * 0.06)) return { times: up.map(() => 1), top: null }
  const high = up.flatMap((u, i) => (u >= most * 0.8 ? [i] : [])), first = high[0], last = high[high.length - 1] + 1
  const spread = (many: number, want: number) => {
    // one picture that stays for longer than a third of a second looks like the game is stuck
    const n = Math.min(Math.max(want, many), many * 4)
    return Array.from({ length: many }, (_, i) => Math.floor(n / many) + (i < n % many ? 1 : 0))
  }
  const before = spread(first, 6), there = spread(last - first, 4), after = spread(up.length - last, 3), sum = (l: number[]) => l.reduce((a, b) => a + b, 0)
  return { times: [...before, ...there, ...after], top: [sum(before) + 1, sum(before) + sum(there)] }
}

export type Strip = {
  /** all pictures next to each other. in the art folder it's called `${m.key}-${many}.png`, like girl-braids-shoot-14.png, and the game shows 12 of them in a second */
  pix: Pix
  many: number
  /** which pictures of the try it has, and what's wrong with the ones it doesn't have. 0 is the still picture, and that's never one of them */
  used: number[]
  why: Map<number, Why>
  /** the first and the last picture at the top of a jump, counted from 1, for at= in python */
  top: [number, number] | null
  /** how often each of the used ones comes, because the top of a jump stays there longer */
  times: number[]
}
/**
 * one try turned into one strip. `pics` are the pictures of the answer in their order, and the first one of them is the still picture again.
 * feet is what still() gave back. without, from and to are what somebody chose themselves, like "pick 5 without 1 and 8" or "pick 2 from 3 to 6"
 */
export function strip(pics: Pix[], m: Pick<Move, 'how' | 'jump'>, feet: [number, number], { without = [], from, to }: { without?: number[]; from?: number; to?: number } = {}): Strip {
  const all = pics.map(washed), { how } = m
  if (all.length < 3 || !area(all[0])) throw new Stuck("There's nothing on this picture.")
  const small = all.map((p) => told(p, 4)), said = from !== undefined || to !== undefined
  // whoever says which ones they want gets them, even the ones that looked wrong
  const why = said ? new Map<number, Why>() : broken(all, small, how)
  for (const n of without) why.set(n, 'left out')
  const [first, last] = said ? [from || 1, to || all.length - 1] : how === 'again' ? round(small, why) : once(small, how)
  const used = all.map((_, n) => n).filter((n) => n >= first && n <= last && !why.has(n))
  for (let n = 1; n < all.length; n++) if (!used.includes(n) && !why.has(n)) why.set(n, 'not needed')
  if (used.length < 2) throw new Stuck('Nothing moves in this one. Try it again.')
  const { times, top } = paced(all, used, m.jump && how !== 'again')

  // the same size for all of them, with the feet of the still picture in the middle at the bottom
  const foot = low(all[0]), [middle, line] = feet, downs = used.map((n) => low(all[n])), lowest = Math.max(...downs)
  const put = used.map((n, k) => {
    // everybody who runs is in the air now and then, but once in every round they stand on the ground. otherwise feet that are a little too high or too low go back on the ground, and something that falls off the bottom isn't feet
    const by = how === 'again' ? foot - lowest : downs[k] - foot >= -2 && downs[k] - foot <= 4 ? foot - downs[k] : 0, a = piece(all[n], 0, -by, all[n].width, all[n].height)
    a.data.fill(0, line * a.width * 4)
    return a
  })
  const boxes = put.map(box).filter((r) => r.x1 > r.x0), x0 = Math.min(...boxes.map((r) => r.x0)), x1 = Math.max(...boxes.map((r) => r.x1)), y0 = Math.min(...boxes.map((r) => r.y0))
  const half = Math.max(middle - x0, x1 - middle), left = Math.round(middle - half), wide = Math.round(half * 2), tall = line - y0
  const cells = put.flatMap((a, k) => Array.from({ length: times[k] }, () => piece(a, left, y0, wide, tall)))
  const pix = blank(wide * cells.length, tall)
  cells.forEach((c, n) => { for (let y = 0; y < tall; y++) pix.data.set(c.data.subarray(y * wide * 4, (y + 1) * wide * 4), (y * pix.width + n * wide) * 4) })
  return { pix, many: cells.length, used, why, top, times }
}
