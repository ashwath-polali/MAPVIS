// the first words for an island. they come from the names on the drawing, where everything stands, and the idea. somebody makes them better after that
import { isHole } from '../blocks/holes.ts'
import { squaresOf } from '../blocks/draw/pattern.ts'
import { type Nature, NATURES, natureOf } from '../blocks/nature.ts'
import type { Block, Color, Plan } from '../blocks/plan.ts'
import { NATURAL } from '../blocks/plan.ts'
import { tallOf, wideOf, sizeOf } from '../blocks/sizes.ts'
import type { Bit } from '../blocks/whole.ts'
import { around, colorSaid, shapeSaid, sizeOfBit, wholes } from '../blocks/whole.ts'
import { body, put, read, ROOM } from './words.ts'

/** idea.json, which gets written before anybody draws */
export interface Idea { about?: string; big?: string; game?: string; true?: { what: string; who?: string }[]; host?: { name?: string; looks?: string; yes?: boolean } }

/** at a school a senior is seventeen, and for the painter it's a grandpa */
const YEARS: Record<string, string> = { freshman: 'fourteen', sophomore: 'fifteen', junior: 'sixteen', senior: 'seventeen' }
/** what somebody wrote about the person on the Idea page, for the painter */
export function firstPerson(idea: Idea | null): string {
  const looks = idea?.host?.yes === false ? '' : clean(idea?.host?.looks ?? '')
  if (!looks) return ''
  const s = looks.replace(/\b(freshman|sophomore|junior|senior)\b(\s+(?:girl|boy|student|in high school))?/i, (_, year: string, who?: string) => `${YEARS[year.toLowerCase()]} year old ${who && !/school/i.test(who) ? who.trim() : 'student'}`)
  return `${upper(s)}.`
}

type Pt = [number, number]
/** everything on the drawing with the same name in the same place */
export interface Seen {
  /** the water a stream ends in, by its name. '' when it just ends on land, and nothing at all when it's the sea */
  into?: string; /** which blocks of the plan they are */ who: number[]; all: Pt[]; block: Block; name: string; many: number; side: number; deep: number; big: number; kind: string; own: boolean; at: Pt; tall: number; /** what it's built from, when somebody put it together out of shapes */ bits: Bit[]; /** the answer of the idea that this is */ answers?: string }

// ---- how words work ----

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const NO_S = /(ss|us|^(?!(sk|tax|bikin|zucchin)is$).*is|^(canv|g|atl|christm)as)$/, UNCOUNTED = /\b(grass|sand|water|ice|lettuce|squash|corn|hay|snow|moss|ivy|bunting|seaweed|lava|mud|wood|soup|garlic|wheat|music|popcorn)$/
const ODD: Record<string, string> = { man: 'men', woman: 'women', child: 'children', foot: 'feet', tooth: 'teeth', leaf: 'leaves', shelf: 'shelves', knife: 'knives', fish: 'fish', sheep: 'sheep', cactus: 'cactuses' }
/** a name without its number, without a word in front that only counts it, and without where it is, because that's on the drawing */
export const plain = (name: string) => name.toLowerCase().replace(/\s+/g, ' ').trim().replace(/[\s_-]*\d+$/, '').replaceAll('_', ' ').replace(/(\S) (?:(?:on|in|at|to) (?:the )?(?:far )?(?:left|right|back|front|middle|center)|in front)(?: (?:on|at) the \w+)?$/, '$1').replace(/^(a|an|the|some|one|my|our)\s+/, '')
/** "fence with paper signs" is a fence, "bandstand on the lawn" is a bandstand, and "red and yellow tree" is a tree */
export const front = (name: string) => name.split(/,?\s(?:with|of|on|in|at|for|from|full|under|over|as|that|made|next|behind|between|(?:standing|leaning|lying|hanging|curling|sitting|sticking)\s(?:up|upright|on|over|against|in|out|down|from|around))(?:\s|$)|(?<!^(?:.* )?(?:red|yellow|orange|gold|green|blue|teal|purple|plum|pink|white|black|gray|grey|silver|brown|cream|light|dark|big|small|old|new|high|low|long|tall|thick|thin|round|wide))\sand\s/)[0]
export const head = (name: string) => front(name).split(' ').at(-1)!
const several = (word: string) => (ODD[word] ? ODD[word] : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : /(s|x|ch|sh)$/.test(word) ? `${word}es` : `${word}s`)
export const isMany = (name: string) => { const h = head(name); return (/s$/.test(h) && !NO_S.test(h)) || Object.values(ODD).includes(h) && h !== 'fish' && h !== 'sheep' || /^(two|three|four|five|six|seven|eight|nine|ten|many|a few)\b/.test(name) }
/** "a copper pot", "two chair stacks", "tomatoes" */
export function called(name: string, many: number): string {
  if (UNCOUNTED.test(front(name))) return name
  if (many > 1) return `${NUMBERS[many] ?? 'many'} ${isMany(name) ? name : name.replace(front(name), `${front(name).split(' ').slice(0, -1).concat(several(head(name))).join(' ')}`)}`
  if (isMany(name)) return name
  return `${/^[aeiou]/.test(name) && !/^(uni|use|one)/.test(name) ? 'an' : 'a'} ${name}`
}
export const list = (all: string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`)
export const upper = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1)
/** the two ways a word can end are the same word */
export const stem = (word: string) => word.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/ies$/, 'y').replace(/(ch|sh|x|ss|us)es$/, '$1').replace(/([^su])s$/, '$1')

// ---- what's on the drawing ----

/** things without a name of their own, and what the painter calls them */
export const KINDS: Record<string, string> = {
  pier: 'wooden pier',
  tower: 'tower', house: 'house', lamp: 'lamp post', flag: 'flag', banner: 'banner', board: 'empty notice board', flowers: 'flowers', hedge: 'low hedge', bench: 'bench', chair: 'chair', table: 'table', crate: 'crate', barrel: 'barrel',
  stall: 'market stall', fountain: 'fountain', fence: 'fence', fire: 'fire', floodlight: 'floodlight', screen: 'screen', stream: 'stream', pool: 'pool', bridge: 'small bridge', hill: 'green hill', plaza: 'open square', roof: 'roof on posts', rock: 'rock',
}
export const TREES: Record<string, string> = { fir: 'dark fir', pine: 'pine', palm: 'palm', willow: 'willow', cypress: 'cypress', round: 'tree', apple: 'apple tree' }
const LIES = ['patch', 'plaza', 'path', 'pool', 'land', 'hill', 'ledge', 'quay']
/** what somebody calls the ground when it's only the ground */
const GROUND = /^(island|land|ground|base|main|floor|bottom|rock|the island)$/
/** nobody sees these, or they're only where somebody may walk */
const HIDDEN = ['closed', 'beach', 'line', 'bush']

const middle = (all: Pt[]): Pt => [all.reduce((n, p) => n + p[0], 0) / all.length, all.reduce((n, p) => n + p[1], 0) / all.length]
function where(b: Block): Pt {
  if (b.at) return b.at
  if (b.box) return [(b.box[0] + b.box[2]) / 2, (b.box[1] + b.box[3]) / 2]
  if (Array.isArray(b.round)) return [b.round[0], b.round[1]]
  if (b.from && Array.isArray(b.to)) return middle([b.from, b.to])
  return middle((b.shape ?? b.along ?? [[0, 0]]) as Pt[])
}
/** how far something built out of shapes goes on the ground, from the left back to the right front, and how high it is */
export function extent(b: Block): [x0: number, y0: number, x1: number, y1: number, top: number] | null {
  const xs: number[] = [], ys: number[] = [], zs: number[] = [], [x, y] = b.at ?? [0, 0]
  for (const p of b.parts ?? []) {
    if (p.box) { xs.push(p.box[0], p.box[3]); ys.push(p.box[1], p.box[4]); zs.push(p.box[5]) }
    const at = p.at ?? p.bulb, r = p.size ? Math.max(p.size[0], p.size[1]) / 2 : 0
    if (at) { xs.push(at[0] - r, at[0] + r); ys.push(at[1] - r, at[1] + r); zs.push(at[2] + (p.size?.[2] ?? 0)) }
    for (const q of [p.cylinder, p.cone, p.dome, p.ball, p.ring]) if (q) { xs.push(q[0] - q[3], q[0] + q[3]); ys.push(q[1] - q[3], q[1] + q[3]); zs.push(q[2] + (q[4] ?? q[3])) }
    for (const q of [...(p.beam ?? []), ...(p.panel ?? [])]) { xs.push(q[0]); ys.push(q[1]); zs.push(q[2]) }
  }
  return xs.length ? [x + Math.min(...xs), y + Math.min(...ys), x + Math.max(...xs), y + Math.max(...ys), Math.max(...zs)] : null
}
/** do they lie next to each other, a step apart at most. for steps, docks and quays */
function beside(a: Block, b: Block): boolean {
  const [p, q] = [a, b].map(({ from, to, shape, box, round }) => {
    const all = [from, to, ...(shape ?? []), ...(box ? [[box[0], box[1]], [box[2], box[3]]] : []), ...(Array.isArray(round) ? [[round[0] - round[2], round[1] - round[2]], [round[0] + round[2], round[1] + round[2]]] : [])].filter(Boolean) as Pt[]
    return [0, 1].map((k) => [Math.min(...all.map((x) => x[k])) - 1.25, Math.max(...all.map((x) => x[k])) + 1.25])
  })
  return [0, 1].every((k) => p[k][0] < q[k][1] && q[k][0] < p[k][1])
}
/** about how much of the picture it takes up */
function room(b: Block): number {
  let w = 2, d = 2, h = tallOf(b) ?? 0.2
  if (b.parts) {
    const e = extent(b)
    if (e) [w, d, h] = [e[2] - e[0], e[3] - e[1], e[4]]
  } else if (b.box) [w, d] = [b.box[2] - b.box[0], b.box[3] - b.box[1]]
  else if (Array.isArray(b.round)) [w, d] = [b.round[2] * 2, b.round[2] * 2]
  else if (b.shape) [w, d] = [Math.max(...b.shape.map((p) => p[0])) - Math.min(...b.shape.map((p) => p[0])), Math.max(...b.shape.map((p) => p[1])) - Math.min(...b.shape.map((p) => p[1]))]
  else if (b.along || b.from) { const l = (b.along ?? [b.from!, b.to as Pt]) as Pt[]; [w, d] = [l.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0), wideOf(b) ?? 1] }
  else { const s = sizeOf(b); if (s) [w, d] = s; else w = d = wideOf(b) ?? (typeof b.round === 'number' ? b.round * 2 : 2) }
  // a string of lamps is long and there's hardly anything of it
  if (b.kind === 'lights') return 3
  const flat = ['patch', 'path', 'plaza', 'stream', 'pool', 'land', 'hill', 'quay', 'ledge'].includes(b.kind)
  return flat ? (w * d) / 6 : (w + d) * 0.7 * h + (w * d) / 3
}

/** something out of shapes that nobody gave a name */
const unnamed = (bits: Bit[]) => (bits.length > 1 ? '' : `${colorSaid(bits[0].color)} ${shapeSaid(bits[0])}`)

/** what a kind of thing is called on this island: a pool of lava, a floor of 8 by 8 squares */
function kindSaid(plan: Plan, b: Block): string {
  const it = KINDS[b.kind]
  if (b.kind === 'stream' || b.kind === 'pool') { const of = String(b.of ?? natureOf(plan).flows); return of === 'water' ? it : of === 'ice' ? `frozen ${it}` : of === 'sweet' ? `pink ${it}` : `${it} of ${of === 'goo' ? 'green slime' : of}` }
  if (b.kind === 'hill') return natureOf(plan) === NATURES.lawn && (!b.top || b.top === 'grass') ? it : 'hill'
  const n = b.pattern === 'checkers' ? squaresOf(b) : null
  return n ? `chess board of ${n[0]} by ${n[1]} squares on the ground` : it
}
const PARTS = /\b(side|post|foot|feet|leg|base|frame|handle|pole|rod|part|piece|edge|rim|support|holder|stick|neck|arm)s?( \d+)?$/i
/** a leg or a side that touches something much bigger is only a part of it, and the painter hears about whole things */
function partOf(all: ReturnType<typeof wholes>, b: Block, name: string, bits: Bit[]): boolean {
  if (!PARTS.test(name.trim()) || !bits.length) return false
  const box = (q: Bit[]) => [0, 1, 2].map((k) => [Math.min(...q.map((v) => v.low[k])), Math.max(...q.map((v) => v.high[k]))]), own = box(bits), bulk = (q: number[][]) => q.reduce((n, [a, z]) => n * Math.max(0.2, z - a), 1)
  return all.some((o) => o.block !== b && o.bits.length > 0 && (() => { const far = box(o.bits); return bulk(far) > bulk(own) * 1.5 && own.every(([a, z], k) => a < far[k][1] + 0.6 && z > far[k][0] - 0.6) })())
}

/** everything on the drawing by its name, the biggest first, and where it stands: side from -1 on the left to 1 on the right, deep from 0 at the back to 1 in front */
export function seen(plan: Plan, unnamed_ = false): Seen[] {
  const land = plan.blocks.filter((b) => NATURAL.includes(b.kind) || b.kind === 'plaza').flatMap((b) => (b.shape ?? (b.box ? [[b.box[0], b.box[1]], [b.box[2], b.box[1]], [b.box[2], b.box[3]], [b.box[0], b.box[3]]] : Array.isArray(b.round) ? Array.from({ length: 12 }, (_, i) => [b.round![0 as never] + Math.cos(i / 1.91) * b.round![2 as never], b.round![1 as never] + Math.sin(i / 1.91) * b.round![2 as never]]) : [])) as Pt[])
  const across = land.map(([x, y]) => x - y), down = land.map(([x, y]) => (x + y) / 2), x0 = Math.min(...across, -10), x1 = Math.max(...across, 10), y0 = Math.min(...down, -8), y1 = Math.max(...down, 8)
  const out = new Map<string, Seen>()
  const everything = wholes(plan)
  for (const { who, name: called, answers, block: b, bits } of everything) {
    const group = who.length > 1, all = who.map((i) => plan.blocks[i])
    // a hole is nothing to paint, and the post of a dish belongs to the dish
    if (isHole(b) || all.every((q) => isHole(q)) || (!group && called && partOf(everything, b, called, bits))) continue
    if (!group && (HIDDEN.includes(b.kind) || (NATURAL.includes(b.kind) && (!called || GROUND.test(plain(called)))))) continue
    const own = !!called?.trim() && !(b.art && plain(called) === 'drawing'), name = own ? plain(called!) : b.art && b.kind === 'patch' ? 'drawing on the ground' : b.kind === 'tree' ? TREES[b.of ?? 'round'] ?? 'tree' : bits.some((q) => q.part.shape) ? unnamed(bits) : kindSaid(plan, b)
    // the painter can't do anything with something out of many shapes that has no name. on Finish it can turn like everything else
    if (!name && !(unnamed_ && bits.some((q) => q.part.shape))) continue
    // a thing out of many shapes is as big as all of them together, and stands where their middle is
    const e = bits.length && (group || bits.some((q) => q.part.shape)) ? around(bits) : null, at = e && group ? e.at : group ? middle(all.map(where)) : where(b), tall = e ? e.tall : LIES.includes(b.kind) ? 0 : Math.max(...all.map((q) => tallOf(q) ?? 0)), a = at[0] - at[1], d = (at[0] + at[1]) / 2 - (tall + (group ? 0 : (b.z ?? 0))) / 2
    const big = e ? (e.wide + e.deep) * 0.7 * e.tall + (e.wide * e.deep) / 3 : all.reduce((n, q) => n + room(q), 0), key = name || `?${who[0]}`, was = out.get(key)
    const s: Seen = { who, all: [at], block: b, bits, answers, name, many: 1, side: Math.max(-1, Math.min(1, ((a - x0) / (x1 - x0)) * 2 - 1)), deep: Math.max(0, Math.min(1, (d - y0) / (y1 - y0))), big, kind: b.kind, own, at, tall }
    if (b.kind === 'stream') { const into = endOf(plan, b); if (into !== null) s.into = into }
    // five boxes in a row are one thing to say, and they stand where their middle is
    if (was) out.set(key, { ...was, who: [...was.who, ...who], all: [...was.all, at], many: was.many + 1, side: (was.side * was.many + s.side) / (was.many + 1), deep: (was.deep * was.many + s.deep) / (was.many + 1), big: was.big + big })
    else out.set(key, s)
  }
  return [...out.values()].sort((a, b) => b.big - a.big)
}

const place = ({ side, deep }: { side: number; deep: number }): string => {
  const s = side < -0.22 ? 'on the left' : side > 0.22 ? 'on the right' : '', d = deep < 0.36 ? 'at the back' : deep > 0.68 ? 'in front' : ''
  return s && d ? `${d} ${s}` : s || d || 'in the middle'
}

const SIDES: Record<string, string> = { top: 'top', x: 'right side', y: 'left side', front: 'front', wall0: 'right side', wall2: 'left side', slope0: 'roof', slope4: 'roof' }
/** what somebody drew on a thing. the painter can't write, so it only hears the colors, and the drawing itself is on the picture it gets */
function drawnOn(s: Seen): string {
  const all = [...s.bits.map((q) => q.part.art), s.block.art].flatMap((art) => Object.entries(art ?? {}))
  if (!all.length) return ''
  const colors = [...new Set(all.flatMap(([, a]) => a.colors.map((c) => colorSaid(c))))].slice(0, 3), [side] = all.map(([id]) => SIDES[id]).filter(Boolean)
  return s.kind === 'patch' ? `drawn in ${list(colors)}` : `a drawing in ${list(colors)} on its ${all.length === 1 && side ? side : all.length === 1 ? 'side' : 'sides'}`
}
/** every color that takes up at least a tenth of it, the biggest first */
function colorsOf(bits: Bit[]): string[] {
  const many = new Map<string, number>()
  for (const q of bits) { const [w, d, h] = sizeOfBit(q), c = colorSaid(q.color); many.set(c, (many.get(c) ?? 0) + w * d + w * h + d * h) }
  const all = [...many.values()].reduce((n, v) => n + v, 0)
  return [...many].sort((a, b) => b[1] - a[1]).filter(([, v]) => v > all * 0.1).slice(0, 4).map(([c]) => c)
}
/** how something was really built: its pieces with their colors, the biggest first, and what's drawn on it. nothing when its name is all there is to say */
export function made(s: Seen): string {
  // somebody had it painted out of his words, and the painter of the island sees it in the guide
  const typed = s.bits.flatMap((q) => q.part.painted || [])[0], said = typeof typed === 'string' && typed.length > s.name.length + 4 ? `It is ${/^[aeiou]/i.test(typed) ? 'an' : 'a'} ${typed.replace(/[.\s]+$/, '')}. ` : ''
  if (typed) return `${said}It is painted already, so keep its look and its colors.`
  const it = s.many > 1 || isMany(s.name) ? 'They' : 'It', has = it === 'It' ? 'has' : 'have', drawn = drawnOn(s), byHand = s.bits.some((q) => q.part.shape), shapes = byHand ? s.bits : []
  if (s.kind === 'patch') return drawn ? `It is ${drawn}.` : ''
  if (!shapes.length) return drawn ? `${it} ${has} ${drawn}.` : ''
  if (s.many > 1 || shapes.length === 1) {
    const color = list(colorsOf(shapes)), words = [s.own && !s.name.includes(color) ? `${it === 'It' ? 'is' : 'are'} ${color}` : '', drawn ? `${has} ${drawn}` : ''].filter(Boolean)
    return words.length ? `${it} ${words.join(' and ')}.` : ''
  }
  const { low, high, at } = around(s.bits), half = Math.max(0.5, (high[0] - low[0] + high[1] - low[1]) / 2), tall = Math.max(0.1, high[2] - low[2])
  const groups = new Map<string, { q: Bit; many: number; bulk: number; up: number; over: number[]; near: number }>()
  for (const q of shapes) {
    const color = colorSaid(q.color), what = q.name ? plain(q.name) : shapeSaid(q), key = `${q.name && what.includes(color) ? '' : `${color} `}${what}`, x = (q.low[0] + q.high[0]) / 2 - at[0], y = (q.low[1] + q.high[1]) / 2 - at[1], g = groups.get(key) ?? { q, many: 0, bulk: 0, up: 0, over: [], near: 0 }
    groups.set(key, { q, many: g.many + 1, bulk: g.bulk + sizeOfBit(q).reduce((n, v) => n * v, 1), up: g.up + ((q.low[2] + q.high[2]) / 2 - low[2]) / tall, over: [...g.over, (x - y) / half], near: g.near + (x + y) / 2 / half })
  }
  const line = [...groups].sort((a, b) => b[1].bulk - a[1].bulk), [first, second] = line.map(([, g]) => g.bulk)
  const words = line.slice(0, 6).map(([key, g], i) => {
    const up = g.up / g.many, [a, b] = [Math.min(...g.over), Math.max(...g.over)], mid = (a + b) / 2, side = /\b(left|right)\b/.test(key) ? '' : g.many > 1 && a < -0.25 && b > 0.25 ? 'left and right' : g.many > 1 && b - a > 0.6 ? '' : mid < -0.4 ? 'on the left' : mid > 0.4 ? 'on the right' : ''
    const place = i === 0 && line.length > 1 && first > second * 1.5 ? '' : [up > 0.62 ? 'on top' : up < 0.22 ? 'at the bottom' : '', side || (up <= 0.62 && up >= 0.22 && g.near / g.many > 0.25 ? 'in front' : '')].filter(Boolean).join(' ')
    return `${called(`${i === 0 && first > (second ?? 0) * 2.5 ? 'big ' : ''}${key}`, g.many)}${place ? ` ${place}` : ''}`
  })
  return `${it} ${has} ${list(drawn ? [...words, drawn] : words)}.`
}
/** how tall something is, next to what everybody knows. a name that says it already is enough */
const tallSaid = (s: Seen) => (!s.bits.some((q) => q.part.shape) || s.many > 1 || LIES.includes(s.kind) || /\b(giant|huge|big|tall|taller|tiny|small|little|high|enormous|gigantic|mini)\b| as | than /.test(s.name) ? '' : s.tall >= 11 ? ' taller than a tree' : s.tall >= 6.5 ? ' as tall as a house' : s.tall < 1.3 && s.own ? ' small enough to carry' : '')

const VERB = /^(stand|lie|hang|grow|run|rise|turn|swing|slide|ring|press|drop|fall|spring|catch|climb|jump|walk|drive|lead)$/
/** if the words say that thing. the last word of a name is enough, so "the pot" stands for "copper pot" and "the sand" for "wet-sand". in "two boxes stand" there is no stand */
export function says(text: string, name: string): boolean {
  // a pot as big as a house is no house
  const all = text.toLowerCase().replace(/\bas (?:big|large|huge|tall|high|long|wide) as (?:(?:an?|the|two|three|our|my) )?[a-z]+/g, ' ').replace(/[.!?,;:]+/g, ' . ').split(/[^\p{L}\p{N}'’.]+/u).filter(Boolean), last = stem(head(name).split(/[-_]/).filter(Boolean).at(-1) ?? ''), before = front(name).split(' ').at(-2)
  if (!VERB.test(last)) return all.some((w) => stem(w) === last)
  return all.some((w, i) => stem(w) === last && (all[i - 1] === before || /^(a|an|the|its|their|one|two|three|four|five|small|big|high|tall|long|wide)$/.test(all[i - 1] ?? '') || /^([.]|with|of|for|full|made|that|where)$/.test(all[i + 1] ?? '')))
}

/** the names on the drawing that the words don't say */
/** the painter reads 2,000 letters, and on an island with stone floors that leaves 918 for what somebody says about it */
const FITS = ROOM.ISLAND[1] - 40
// whoever wrote as much as the painter reads doesn't hear about the small apple trees, because their sentence would only make it too long
export const missing = (plan: Plan, text: string): string[] => seen(plan).filter((s) => s.own && !says(text, s.name) && `${text} ${one(s)}`.length <= FITS).map((s) => s.name)

/** if a sentence only has names in it, the way this page writes them. how big something is says nothing about how it looks */
const plainly = (said: string, s: Seen, plan: Plan, x = said.replace(/ as (?:big|tall|high|long|wide) as (?:(?:an?|the|two|three|our) )?[a-z]+(?= |\.)| taller than a tree| small enough to carry/i, '')) => x === one(s) || x === `There is only one ${front(s.name)}.` || x === one(s).replace(new RegExp(`^${upper(place(s))}`), 'On it') || (/^(On it|All around|At the back|On the left|On the right|In the middle|In front)[a-z ]* are [^.]*\.$/.test(x) && x.replace(/\.$/, '').split(/ are /)[1].split(/, | and /).every((n) => seen(plan).some((t) => n.endsWith(t.name) || n === called(t.name, t.many))))
/** the big things that only have their name so far. the painter wants to know what they're made of */
export function bare(plan: Plan, text: string): string[] {
  const all = seen(plan).filter((s) => s.own && !NATURAL.includes(s.kind) && !['stairs', 'dock', 'quay', 'patch', 'path'].includes(s.kind)).slice(0, 5)
  const lines = text.split(/(?<=[.!?])\s+/)
  return all.filter((s) => {
    const near = lines.flatMap((x, i) => (says(x, s.name) ? [i] : []))
    // "It is red." right after it is about it too
    return near.length > 0 && near.every((i) => plainly(lines[i], s, plan) && !/^(It|They|Its|Their)\b/.test(lines[i + 1] ?? ''))
  }).map((s) => s.name)
}

/** what comes after "the": the fir, or the firs when there are more of them */
export const spoken = (s: Seen | undefined, name: string) => ({ name: s && s.many > 1 ? called(name, 2).replace(/^two /, '') : name, many: !!s && (s.many > 1 || isMany(name)) })
/** the short name of a thing, as long as nothing else has the same one. a "giant ocean wave made of stone, curling over the beach" is a giant ocean wave */
export const short = (all: Seen[], name: string): string => { const it = front(name).replace(/,$/, ''); return all.some((x) => x.name !== name && front(x.name) === it) ? name : it }
const about = (plan: Plan, name: string, whole = false) => { const all = seen(plan); return spoken(all.find((x) => x.name === name), whole ? name : short(all, name)) }
/** all of its name, the way it stands in a sentence */
export const named = (plan: Plan, name: string): string => about(plan, name, true).name
/** how somebody asks about it */
export const question = (plan: Plan, name: string): string => { const s = about(plan, name); return `What do${s.many ? '' : 'es'} the ${s.name} look like?` }
export const gone = (plan: Plan, name: string): string => { const s = about(plan, name); return `The ${s.name} ${s.many ? "aren't" : "isn't"} in it.` }
/** and about its painting */
export const right = (seen_: Seen, all: Seen[] = [seen_]): string => { const s = spoken(seen_, short(all, seen_.name)); return `${s.many ? 'Are' : 'Is'} the ${s.name} right?` }

/** a sentence for something that isn't in the words yet */
export function sentence(plan: Plan, name: string): string {
  const s = seen(plan).find((x) => x.name === name)
  return s ? one(s) : ''
}

/** where a stream ends: the name of the water there, '' on land, and null in the sea */
function endOf(plan: Plan, b: Block): string | null {
  const line = (b.along ?? [b.from, b.to].filter(Boolean)) as Pt[], end = line[line.length - 1]
  if (!end) return null
  const near = ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as Pt[]).map(([x, y]): Pt => [end[0] + x, end[1] + y]), pool = plan.blocks.find((q) => q.kind === 'pool' && near.some((p) => over(q, p)))
  if (pool) return plain(pool.name ?? '') || 'the pond'
  return near.every((p) => plan.blocks.some((q) => NATURAL.includes(q.kind) && over(q, p))) ? '' : null
}

/** if that point is on it */
export function over(b: Block, [x, y]: Pt): boolean {
  if (b.box) return x >= b.box[0] && x <= b.box[2] && y >= b.box[1] && y <= b.box[3]
  if (Array.isArray(b.round)) return Math.hypot(x - b.round[0], y - b.round[1]) <= b.round[2]
  let odd = false
  const line = b.shape ?? []
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) { const [ax, ay] = line[i], [bx, by] = line[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd }
  return odd
}
export const area = (b: Block) => (b.box ? (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]) : Array.isArray(b.round) ? Math.PI * b.round[2] ** 2 : Math.abs((b.shape ?? []).reduce((n, p, i, l) => { const q = l[(i + 1) % l.length]; return n + p[0] * q[1] - q[0] * p[1] }, 0)) / 2)

const GROWS = ['flowers', 'hedge', 'tree']
/** something that fell over lies there, and what's much longer than high never stood */
function down(s: Seen): boolean {
  if (/\b(fallen|lying|toppled|knocked over|sunken|open book)\b/i.test(s.name)) return true
  if (s.many > 1 || !s.bits.some((q) => q.part.shape)) return false
  const { low, high: top } = around(s.bits), long = Math.max(top[0] - low[0], top[1] - low[1]), short = Math.min(top[0] - low[0], top[1] - low[1])
  return (top[2] - low[2]) * 2.2 < long && short * 1.6 < long
}
/** nothing under it but air */
const high = (s: Seen) => s.many === 1 && s.bits.length > 0 && s.bits.every((q) => q.part.shape) && around(s.bits).low[2] > 5 && !s.block.on
function one(s: Seen, name = called(s.name, s.many)): string {
  const many = s.many > 1 || isMany(s.name), it = many ? '' : 's', at = upper(place(s))
  if (s.kind === 'stream') return /\b(frozen|ice|icy)\b/i.test(s.name) ? `${at} lies ${name}, hard and still.` : s.into ? `${at} ${name} runs into ${called(s.into, 1)}.` : s.into === '' ? `${at} ${name} runs over the ground and ends there.` : `${at} ${name} runs down to the sea.`
  if (s.kind === 'lights') return `${at} hang${it} ${name}.`
  if (GROWS.includes(s.kind)) return `${at} grow${it} ${name}.`
  if (LIES.includes(s.kind) || down(s)) return `${at} lie${it} ${name}.`
  if (/\b(hang|dangl)\w*/i.test(s.name) || high(s)) return `${at} hang${it} ${name}.`
  // whatever jumps, flies, floats or leans says so itself
  if (/\b(jump|fly|float|swim|lean|climb|curl|dive|diving|rolling|falling)\w*/i.test(`${s.name} ${name}`)) return `${at} ${many ? 'are' : 'is'} ${name}.`
  // nobody writes that stands stand there
  return `${at} ${stem(head(s.name)) === 'stand' ? (many ? 'are' : 'is') : `stand${it}`} ${name}${s.many > 2 && !['lamp', 'fence', 'roof'].includes(s.kind) ? ' in a row' : ''}.`
}

export const NOT = /\b(BLHS|Bonney Lake|Lake High|Bonney|Sumner|Panther'?s? Maw|High School|Club|AP)\b/gi
export const nobody = (s: string) => s.replace(/\b(people|persons?|students?|kids|teenagers?|crowds?|customers?|guests|visitors|players?|teammates?|audience|spectators|men|man|women|woman|boys?|girls?|teachers?|coach(es)?|chefs?|waiters?|judges?|singers?|dancers?|actors?)\b(?!['’])/gi, '').replace(/\s+/g, ' ').trim()
/** the game makes these move, and in a painting they stand still */
const calm = (s: string) => s.replace(/\b(smoking|steaming|smoky|steamy)\s+/gi, '').replace(/\s*,?\s*(and|with)\s+(smoke|steam)\b[^,.]*/gi, '')
export const clean = (s: string) => calm(s).replace(/["“”]/g, '').replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim()

/** what kind of island it is, from what it's made of and what its ground looks like */
function groundSaid(nature: Nature, top: Block['top']): string {
  if (nature === NATURES.jungle) return 'jungle'
  const word = typeof top === 'string' ? ({ sand: 'sandy', grass: 'green', moss: 'mossy', snow: 'snowy', dirt: 'bare earth', rock: 'rocky', stone: 'old stone' } as Record<string, string>)[top] : undefined
  if (nature === NATURES.lava) return 'dark lava rock'
  if (nature === NATURES.stone) return 'old stone'
  return word ?? `${colorSaid(top as Color)} rock`
}

/** the first version of ISLAND */
export function firstIsland(plan: Plan, idea: Idea = {}): string {
  const all = seen(plan), used = new Set<Seen>(), out: string[] = [], first: [Seen, string][] = [], tell = (s: Seen, words: string) => { out.push(words); first.push([s, words]) }
  const own = plan.blocks.filter((b) => b.kind === 'land').sort((a, b) => room(b) - room(a))[0], about = nobody(clean((idea.about ?? '').replace(NOT, ' ')))
  const top = own?.top ?? natureOf(plan).top ?? 'grass', nature = natureOf(plan)
  const kind = [(own?.h ?? 0) >= 5 ? 'high' : '', groundSaid(nature, top)].filter(Boolean).join(' ')
  out.push(`${/^$|^[aeiou]/.test(kind) ? 'An' : 'A'} ${kind}${kind && ' '}island${about ? ` about ${/^[A-Z][a-z]/.test(about) ? about.toLowerCase() : about}` : ''}.`)

  // the giant thing comes first and gets the words of the idea
  const big = clean(idea.big ?? ''), heads = new Set(front(plain(big)).split(' ').map(stem)), match = big ? all.find((s) => s.answers && s.answers === idea.big?.trim()) ?? all.find((s) => s.own && heads.has(stem(head(s.name)))) ?? all.find((s) => s.own && s.name.split(' ').some((w) => w.length > 3 && heads.has(stem(w)))) : all.find((s) => s.own && !LIES.includes(s.kind))
  // somebody built the big thing and gave it no name. then the words of the idea belong to it, and not to the tiny robot next to it
  const built = big ? all.find((s) => s.bits.length > 0 && !LIES.includes(s.kind)) : undefined, giant = built && !built.own && (!match || match.big < built.big * 0.3) ? built : match
  if (giant) {
    used.add(giant)
    tell(giant, one(giant, big ? (/^(an?|the|one|two|three|some)\s/i.test(big) ? big.slice(0, 1).toLowerCase() + big.slice(1) : called(plain(big), 1)) : `${called(giant.name, giant.many)}${tallSaid(giant)}`))
    if (giant.many === 1 && !isMany(giant.name)) out.push(`There is only one ${front(giant.own ? giant.name : plain(big)).replace(/ \w+er than .*$/, '')}.`)
  }

  // what somebody called the ground goes into one sentence
  const ground = all.filter((s) => s.own && NATURAL.includes(s.kind))
  if (ground.length) out.push(ground.length === 1 ? one(ground[0]) : `The ground has ${list(ground.map((s) => `${called(s.name, s.many)} ${place(s)}`))}.`)

  // the floors with what stands on them, then the big things with a sentence each, and what's small shares one with its neighbors
  const rest = all.filter((s) => !used.has(s) && s.own && !['stairs', 'dock', 'quay', ...NATURAL].includes(s.kind))
  const whole = plan.blocks.filter((b) => b.kind === 'land').reduce((n, b) => n + area(b), 0)
  const flat = (s: Seen) => ['patch', 'plaza', 'pool'].includes(s.kind)
  const large = rest.filter((s) => !flat(s)).slice(0, 4)
  const told = (s: Seen) => { const t = (idea.true ?? []).map((x) => clean(x.what)).find((x) => x && stem(head(plain(x))) === stem(head(s.name)) && x.length <= 90 && !/[.!?]\s/.test(x)); return t && s.many === 1 ? (/^(an?|the|one|two|three|some)\s/i.test(t) ? t.slice(0, 1).toLowerCase() + t.slice(1) : called(plain(t), 1)) : undefined }
  for (const f of rest.filter((s) => flat(s) && s.many === 1).sort((x, y) => area(y.block) - area(x.block)).slice(0, 5)) {
    if (used.has(f)) continue
    used.add(f)
    first.push([f, one(f)])
    const on = rest.filter((s) => !used.has(s) && s.all.every((p) => over(f.block, p)) && (flat(s) || area(f.block) < whole * 0.3))
    out.push(one(f))
    for (const s of on) used.add(s)
    const alone = on.length === 1 ? on[0] : null
    if (alone) out.push(one(alone, told(alone)).replace(new RegExp(`^${upper(place(alone))}`), 'On it'))
    else if (on.length) out.push(`On it are ${list(on.map((s) => called(s.name, s.many)))}.`)
  }
  for (const s of large) if (!used.has(s)) { used.add(s); tell(s, one(s, told(s) ?? (tallSaid(s) ? `${called(s.name, s.many)}${tallSaid(s)}` : undefined))) }
  const groups = new Map<string, Seen[]>()
  for (const s of rest) if (!used.has(s)) groups.set(place(s), [...(groups.get(place(s)) ?? []), s])
  for (const [at, g] of groups) out.push(g.length === 1 ? one(g[0]) : `${upper(at)} are ${list(g.map((s) => called(s.name, s.many)))}.`)

  // the way down to the boat is on every island. steps somewhere else go up a hill, and then the painter puts some at the boat that nobody drew
  const dock = plan.blocks.find((b) => b.kind === 'dock'), pier = plan.blocks.some((b) => b.kind === 'pier' && !b.name)
  if (pier) out.push('A wooden pier on posts stands in the water.')
  const quay = plan.blocks.find((b) => b.kind === 'quay'), stairs = plan.blocks.some((b) => b.kind === 'stairs' && [dock, quay].some((w) => w && beside(b, w)))
  const way = dock && all.find((s) => s.kind === 'dock') || all.find((s) => s.kind === 'quay')
  const names = plan.blocks.filter((b) => ['stairs', 'dock', 'quay'].includes(b.kind) && b.name).map((b) => plain(b.name!))
  if (dock || quay) {
    const side = way && way.side < -0.18 ? ' on the left' : way && way.side > 0.18 ? ' on the right' : ' in front', landing = quay && `a stone ${names.find((n) => /landing|quay|pier|harbor/.test(n)) ?? 'landing'}`
    out.push(stairs ? `Steps go down${side} to ${landing ? `${landing}${dock ? ' with a wooden dock' : ''}` : 'a wooden dock'}.` : `${upper(side.trim())} is ${landing ? `${landing}${dock ? ' with a wooden dock' : ''}` : 'a wooden dock'}.`)
  }

  // what the big things are built from, as long as there's room for it
  for (const [s, words] of first) {
    const looks = made(s), at = out.indexOf(words)
    if (looks && at >= 0 && `${out.join(' ')} ${looks}`.length <= ROOM.ISLAND[1] - 260) out.splice(at + 1, 0, looks)
  }

  // and what has no name, as long as the painter still listens
  const more: string[] = [], trees = all.filter((s) => !s.own && s.kind === 'tree')
  if (trees.length) more.push(`${upper(list(trees.map((t) => (t.many > 1 ? several(t.name) : called(t.name, 1)))))} stand${trees.length === 1 && trees[0].many === 1 ? 's' : ''} ${plan.blocks.filter((b) => b.kind === 'tree').length > 6 ? 'all around' : place(trees[0])}.`)
  const other = new Map<string, string[]>()
  for (const s of all.filter((x) => !x.own && !used.has(x) && !['tree', 'stairs', 'dock', 'quay', 'rock', 'path'].includes(x.kind) && (x.kind !== 'patch' || !!x.block.art))) { const at = s.many > 3 ? 'all around' : place(s); other.set(at, [...(other.get(at) ?? []), called(s.name, s.many)]) }
  for (const [at, names] of other) more.push(at === 'all around' ? `All around are ${list(names.map((n) => n.replace(/^\w+ /, (w) => (NUMBERS.includes(w.trim()) ? '' : w))))}.` : `${upper(at)} ${names.length > 1 || isMany(plain(names[0])) ? 'are' : 'is'} ${list(names)}.`)
  for (const m of more) if (`${out.join(' ')} ${m}`.length <= ROOM.ISLAND[1] - 60) out.push(m)

  // a name nobody could read out of these sentences gets one more
  let text = out.join(' ')
  for (const n of missing(plan, text)) { const s = all.find((x) => x.name === n)!; if (`${text} ${one(s)}`.length <= FITS) text += ` ${one(s)}` }
  return text
}

/** words for everything that can start by itself. what somebody wrote already stays */
export function firstWords(file: string, plan: Plan | null, idea: Idea | null, island?: string): string {
  const has = (p: Parameters<typeof body>[1]) => !!body(file, p).trim(), good = (p: Parameters<typeof body>[1], text: string) => { const f = read(put('', p, text)).faults[p]?.[0]; return !f || !f.word }
  if (!has('ISLAND') && plan?.blocks.length) file = put(file, 'ISLAND', island ?? firstIsland(plan, idea ?? {}))
  const big = clean(idea?.big ?? '').replace(/\s+(as|that|so) (big|tall|high|large|long|huge)\b.*$/i, '').replace(/^(a|an|the)\s+/i, '').replace(/\b(giant|huge|big|enormous|gigantic)\s+/gi, '')
  const who = firstPerson(idea)
  if (!has('HOST') && who) file = put(file, 'HOST', who)
  if (!has('COVER') && big && good('COVER', big)) file = put(file, 'COVER', `${upper(called(big.toLowerCase(), 1))} seen from very close, so it fills the whole picture.`)
  if (!has('TROPHY') && big && good('TROPHY', big)) file = put(file, 'TROPHY', `a small ${big.toLowerCase()}`)
  return file
}

/** where a name stands on the drawing, for a page that wants to point at it */
export const spotOf = (plan: Plan, name: string): Pt | null => { const s = seen(plan).find((x) => x.name === name); return s ? s.at : null }
