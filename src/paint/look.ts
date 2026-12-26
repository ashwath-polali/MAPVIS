// what somebody really sees on the finished picture. the painter hears exactly that: every whole thing once, where it is, how it lies there and which colors it has
import { isHole } from '../blocks/holes.ts'
import { inNature, LIQUIDS, natureOf } from '../blocks/nature.ts'
import { NATURAL, type Block, type Color, type Plan } from '../blocks/plan.ts'
import { color } from '../blocks/draw/colors.ts'
import { around, colorSaid, groundAt, sizeOfBit, wholes, type Bit, type Whole } from '../blocks/whole.ts'
import { area, called, clean, front, head, isMany, KINDS, list, nobody, NOT, over, plain, says, seen, stem, TREES, upper, type Idea, type Seen } from './first.ts'
import type { Drawn } from './pics.ts'

/** whatever shows less of itself than this is a dot, and nobody has to hear about a dot */
export const SHOWS = 150

export interface Look extends Seen {
  /** how much of the picture is it, in pixels, and as a part of the island */
  px: number; part: number
  /** the box around it on the picture */
  box: [x0: number, y0: number, x1: number, y1: number]
  colors: string[]; lies: 'stands' | 'lies' | 'hangs' | 'runs' | 'grows'
  /** what there's a lot of on it: 14 white keys */
  holds: [name: string, many: number][]
  /** the names of its parts, because nobody has to say them again */
  has: string[]
}

const ROPE = /\b(cables?|ropes?|wires?|strings?|bunting|garlands?|chains?|vines?|lights)\b/, RUNS = /\b(pier|jetty|bridge|path|road|track|rails?|fence|wall|stairs|ramp|river|stream)$/
const GREEN = /\b(reeds?|bush(es)?|flowers?|ivy|trees?|grass|firs?|palms?)\b/
/** a lot of things stand on these, and none of them is a part of it */
const CARRIES = /\b(pier|jetty|dock|deck|stage|platform|bridge|floor|plaza|square|court|field|road|path|hill|mountain|roof)\b/
const bare = (n: string) => plain(n).replace(/\s\d+$/, '')

/** the color of a pixel is one of these, whatever the light makes of it */
type Named = { said: string; rgb: [number, number, number] }
/** in the sun, plain, and in three depths of cool shade */
const LIGHTS = [1.12, 1, 0.82, 0.64, 0.48]
const far = (p: number[], c: number[]) => Math.min(...LIGHTS.map((k) => { const cool = Math.max(0, 1 - k) * 24, [r, g, b] = [c[0] * k, c[1] * k + cool * 0.3, c[2] * k + cool]; return (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2 + (1 - Math.min(1, k)) * 160 }))
/** a warm orange that isn't loud is gold, a dull yellow is olive, and a grey with a bit of blue in it is still a grey */
function sayOf(c: Color, [r, g, b]: number[]): string {
  const top = Math.max(r, g, b), low = Math.min(r, g, b), loud = top ? (top - low) / top : 0, hue = (60 * (top === low ? 0 : top === r ? ((g - b) / (top - low) + 6) % 6 : top === g ? (b - r) / (top - low) + 2 : (r - g) / (top - low) + 4)) % 360
  if (hue > 33 && hue < 50 && top > 170 && loud > 0.42) return 'gold'
  if (hue >= 44 && hue < 82 && top < 205 && top > 60 && loud > 0.2) return top < 110 ? 'dark olive green' : 'olive green'
  if (hue >= 195 && hue < 295 && loud < 0.3 && top > 90) return top > 185 ? 'pale blue grey' : 'blue grey'
  return colorSaid(c)
}
/** the colors somebody gave a thing, the drawings on it too */
function given(plan: Plan, who: number[]): Named[] {
  const out = new Map<string, Named>(), put = (c: Color | undefined) => { if (c === undefined) return; try { const rgb = color(c as string) as [number, number, number]; out.set(rgb.join(), { said: sayOf(c, rgb), rgb }) } catch { /* no color at all */ } }
  for (const i of who) {
    const b = inNature(plan.blocks[i], plan)
    if (isHole(b)) continue
    if (b.kind === 'model') for (const p of b.parts ?? []) { if (!p.smoke) put(p.color ?? b.color ?? 'stone'); for (const a of Object.values(p.art ?? {})) a.colors.forEach((c) => put(c)) }
    for (const a of Object.values(b.art ?? {})) a.colors.forEach((c) => put(c))
  }
  return [...out.values()]
}
const said = (c: string) => c.replace(/^(dark|light|pale) /, '').replace(/^olive green$/, 'green')
/** the three colors most of it has. a bit of shade is no color */
function colorsOf(counts: Map<number, number>, own: Named[], all: number): string[] {
  const much = new Map<string, number>()
  for (const [key, n] of counts) {
    const p = [key >> 16, (key >> 8) & 255, key & 255]
    const name = own.length ? own.reduce((a, c) => (far(p, c.rgb) < far(p, a.rgb) ? c : a)).said : p[0] + p[1] + p[2] < 170 ? '' : sayOf(`#${key.toString(16).padStart(6, '0')}`, p)
    if (name) much.set(name, (much.get(name) ?? 0) + n)
  }
  // dark red and red are one color to say, the one there's more of
  const line = [...much].sort((a, b) => b[1] - a[1]), out: [string, number][] = []
  for (const [name, n] of line) { const same = out.find(([o]) => said(o) === said(name)); if (same) same[1] += n; else out.push([name, n]) }
  return out.filter(([, n]) => n > all * (own.length ? 0.07 : 0.13)).slice(0, 4).map(([name]) => name)
}

/** a fish cut out of a board and a cable have a lot of air in the box around them, so nothing sits on those */
const solid = (q: Bit) => !!q.part.shape && q.part.shape !== 'drawn' && q.part.shape !== 'rope'
const gap = (a: Whole, b: Whole) => Math.min(Infinity, ...a.bits.flatMap((p) => b.bits.filter(solid).map((q) => Math.hypot(...[0, 1, 2].map((k) => Math.max(0, p.low[k] - q.high[k], q.low[k] - p.high[k]))))))
const skin = (w: Whole) => w.bits.reduce((n, q) => { const [a, b, c] = sizeOfBit(q); return n + a * b + (a + b) * c }, 0)

const known = new WeakMap<Drawn, Look[]>()
/** everything on the picture that's worth a line, the biggest first. a part of something is in the line of the whole thing */
export function looks(plan: Plan, pic: Drawn, idea: Idea = {}): Look[] {
  const had = known.get(pic)
  if (had) return had
  const { width: w, height: h, data: d } = pic.pic, own = wholes(plan)
  const shown = pic.names.map(() => 0)
  for (const k of pic.whose) if (k) shown[k - 1]++
  // its parts first: something small that sits on one bigger thing belongs to it, and a hole always does
  const each = pic.names.map((s) => ({ s, all: own.filter((o) => s.who.includes(o.who[0]) && o.bits.length), hole: s.who.length > 0 && s.who.some((i) => isHole(plan.blocks[i])) && isHole(s.block) })), into = pic.names.map((_, i) => i), wished = (idea.true ?? []).map((t) => stem(head(plain(clean(t.what)))))
  each.forEach((a, i) => {
    if (!a.all.length || (!a.hole && wished.includes(stem(head(a.s.name))))) return
    const best = each.map((b, k) => ({ b, k })).filter(({ b, k }) => {
      if (k === i || b.hole || !b.all.some((o) => o.bits.some(solid)) || GREEN.test(head(b.s.name))) return false
      // a pad on a pad board and the post of a dish. two knights are two knights
      const kin = head(a.s.name) !== head(b.s.name) && a.s.name.split(' ').some((n) => n.length > 2 && b.s.name.split(' ').includes(n)), most = kin ? 0.6 : 0.22
      if (!a.hole && (skin(a.all[0]) > skin(b.all[0]) * most || shown[i] / a.s.many > (shown[k] / b.s.many) * most || (!kin && CARRIES.test(b.s.name)))) return false
      return a.all.every((o) => b.all.some((q) => gap(o, q) < 0.3))
    }).sort((p, q) => skin(q.b.all[0]) - skin(p.b.all[0]))[0]
    if (best) into[i] = best.k
  })
  const root = (i: number): number => { let k = i; for (let n = 0; into[k] !== k && n < 9; n++) k = into[k]; return k }
  const sum = pic.names.map(() => ({ n: 0, x: 0, box: [w, h, -1, -1] as Look['box'], colors: new Map<number, number>() }))
  let ink = 0, left = w, right = 0
  for (let i = 0; i < pic.whose.length; i++) {
    if (d[i * 4 + 3] < 128) continue
    const x = i % w, y = (i / w) | 0, k = pic.whose[i]
    ink++; if (x < left) left = x; if (x > right) right = x
    if (!k) continue
    const o = sum[root(k - 1)], key = (d[i * 4] << 16) | (d[i * 4 + 1] << 8) | d[i * 4 + 2]
    o.n++; o.x += x; o.colors.set(key, (o.colors.get(key) ?? 0) + 1)
    if (x < o.box[0]) o.box[0] = x; if (x > o.box[2]) o.box[2] = x; if (y < o.box[1]) o.box[1] = y; if (y > o.box[3]) o.box[3] = y
  }
  const out = each.flatMap(({ s, all }, i): Look[] => {
    const o = sum[i], parts = each.filter((_, k) => k !== i && root(k) === i), who = [...s.who, ...parts.flatMap((p) => p.s.who)]
    if (into[i] !== i || o.n < SHOWS || s.name === 'drawing on the ground') return []
    const e = all.length ? around(all[0].bits) : null, ropes = all.length > 0 && all[0].bits.every((q) => q.part.shape === 'rope'), wide = e ? Math.max(e.wide, e.deep) : 0, up = e ? e.low[2] - groundAt(plan, e.at) : 0
    const lies = s.kind === 'tree' || s.kind === 'flowers' || s.kind === 'hedge' || GREEN.test(front(s.name)) ? 'grows' : ropes || ROPE.test(head(s.name)) || s.kind === 'lights' ? 'hangs' : RUNS.test(front(s.name)) ? 'runs' : e && (e.tall < wide * 0.45 || /\b(fallen|lying)\b/.test(s.name)) ? 'lies' : e && up > 3 && !parts.length && s.bits.length < 4 ? 'hangs' : 'stands'
    // keys and pads count when there are a few of them
    const count = new Map<string, number>()
    if (s.many === 1) for (const k of who) { const n = plan.blocks[k].name, q = n && !isHole(plan.blocks[k]) ? bare(n) : ''; if (q && !s.name.includes(q) && q !== bare(s.name)) count.set(q, (count.get(q) ?? 0) + 1) }
    const own_ = given(plan, who), side = Math.max(-1, Math.min(1, ((o.x / o.n - left) / Math.max(1, right - left)) * 2 - 1))
    return [{ ...s, who, px: o.n, part: o.n / ink, box: o.box, side, colors: colorsOf(o.colors, own_, o.n).slice(0, [...count.values()].some((n) => n > 3) ? 4 : o.n < 1100 ? 2 : 3), lies, holds: [...count].filter(([, n]) => n > 3).sort((a, b) => b[1] - a[1]).slice(0, 2), has: parts.map((p) => p.s.name) }]
  }).sort((a, b) => b.px - a.px)
  known.set(pic, out)
  return out
}

// ---- how it's said ----

/** what the island is made of, and the ground is on top of it */
const MADE: Record<string, string> = { lawn: 'green', snow: 'snowy', lava: 'dark lava rock', sand: 'sandy', stone: 'pale stone', jungle: 'wild jungle' }
const TOPS: Record<string, string> = { grass: 'green', sand: 'sandy', snow: 'snowy', stone: 'pale stone', moss: 'mossy', dirt: 'earthy', rock: 'rocky' }
export function madeOf(plan: Plan): string {
  const land = plan.blocks.filter((b) => b.kind === 'land').sort((a, b) => area(b) - area(a))[0]
  // a top somebody picked himself says more than what all of it is made of
  return (land?.top && TOPS[String(land.top)]) || MADE[plan.nature ?? 'lawn'] || 'green'
}
const VERBS = { stands: 'stand', lies: 'lie', hangs: 'hang', runs: 'run', grows: 'grow' }
/** where somebody finds it on the picture */
export function whereOf(s: Look, w: number): string {
  if (s.box[2] - s.box[0] > w * 0.62) return s.many > 2 ? 'all around' : s.many > 1 ? 'on both sides' : 'across the whole island'
  const x = s.side < -0.24 ? 'on the left' : s.side > 0.24 ? 'on the right' : '', y = s.deep < 0.36 ? 'at the back' : s.deep > 0.68 ? 'in front' : ''
  return x && y ? `${y} ${x}` : x || y || 'in the middle'
}
const some = (n: string, many: number) => (isMany(n) ? n : called(n, many))
const things = (s: Look) => list(s.holds.map(([n, many]) => (many > 12 ? `${many} ${called(n, 2).replace(/^two /, '')}` : some(n, many))))
/** one line about one thing. words of his own stay the way he wrote them */
export function lineOf(s: Look, wide: number, own?: string): string {
  const many = s.many > 1 || isMany(s.name), name = own ?? some(s.name, s.many), doing = !!own && /\b\w+ing (out|over|into|through|up|down|across|along|around|in|on|at|from|under)\b/i.test(own), colors = s.colors.filter((c) => !name.includes(said(c)))
  const verb = doing ? (many ? 'are' : 'is') : many ? VERBS[s.lies] : s.lies, on = s.holds.length ? `with ${things(s)} on it` : ''
  const start = `${upper(whereOf(s, wide))} ${verb} ${name}`
  // his own words can end on a lake, and then the colors would be the ones of the lake
  if (own && (doing || /,| that | so | with | of /.test(own))) return `${start}.${colors.length || on ? ` It is ${[list(colors), on].filter(Boolean).join(', ')}.` : ''}`
  return `${start}${colors.length ? ` in ${list(colors)}` : ''}${on ? `, ${on}` : ''}.`
}

/** a floor with a pattern, and what somebody drew on it */
function floors(plan: Plan, wide: number, all: Look[]): string[] {
  return plan.blocks.filter((b) => b.kind === 'plaza' && b.box && !b.hidden).sort((a, b) => area(b) - area(a)).slice(0, 2).flatMap((b) => {
    const o = inNature(b, plan) as Block & { color2?: Color }, [x0, y0, x1, y1] = b.box!, s = all.find((l) => l.block === b), at = s ? upper(whereOf(s, wide)) : 'In the middle', drawn = plan.blocks.filter((p) => p.kind === 'patch' && p.art && p.box && over(b, [(p.box[0] + p.box[2]) / 2, (p.box[1] + p.box[3]) / 2])), name = b.name && !/^(floor|plaza|square)( \d+)?$/i.test(b.name) ? plain(b.name) : ''
    const many = b.slab ? [Math.round((x1 - x0) / b.slab), Math.round((y1 - y0) / b.slab)] : null, two = s?.colors.length ? s.colors.slice(0, 2) : [...new Set([o.top ?? 'stone', o.color2].filter((c) => c !== undefined).map((c) => colorSaid(c!)))]
    const what = b.pattern === 'checkers' ? (many ? `a chess board of ${many[0]} by ${many[1]} squares` : 'a floor of checkers') : b.pattern?.startsWith('stripes') ? 'a floor with stripes' : b.pattern === 'rings' ? 'a floor with rings' : name || drawn.length ? 'a smooth floor' : ''
    if (!what) return []
    return [`${at} lies ${name && !b.pattern ? called(name, 1) : what}${two.length ? ` in ${list(two)}` : ''}.${drawn.length ? ` It has ${list(drawn.map(drawnSaid))}.` : ''}`]
  })
}
/** thin dark lines on a floor are cracks and green spots are moss. everything else is a drawing in its colors */
export function drawnSaid(b: Block): string {
  if (b.name && !/^(drawing|patch|your picture)( \d+)?$/i.test(b.name)) return called(plain(b.name), 1)
  const a = Object.values(b.art ?? {})[0], named = [...new Set((a?.colors ?? []).map((c) => colorSaid(c)))], green = named.some((c) => /green/.test(c)), dark = named.some((c) => /black|dark|plum|purple/.test(c))
  return green && dark ? 'dark cracks and green moss in it' : dark && named.length < 3 ? 'dark cracks in it' : `a drawing in ${list(named.slice(0, 3))} on it`
}

/** names a hill gets when nobody thought about one */
const PLAIN = /^(hill|mountain|peak|rock|cliff)( \d+)?$/i
const LAKE: Record<string, string> = { water: 'lake', lava: 'lake of glowing lava', ice: 'frozen lake', goo: 'pool of green slime', soup: 'lake of soup', sweet: 'pink pool' }
/** mountains, lakes and rivers have no name most of the time, and they're what somebody sees first */
function land(plan: Plan, all: Look[], pic: Drawn): string[] {
  const { width: w } = pic.pic, nature = natureOf(plan), out: string[] = [], sees = (b: Block) => { const l = all.find((s) => s.block === b); return l ? whereOf(l, w) : null }
  const high = plan.blocks.filter((q) => q.kind === 'hill' && !q.hidden && ((q.h ?? 4) >= 9 || q.side === 'peak')), steps = high.filter((b) => b.side !== 'peak' && (!b.name || PLAIN.test(b.name))).sort((a, b) => (b.h ?? 4) - (a.h ?? 4))
  // the rock that comes with a new island is a few hills next to each other, and the painter hears about one of them
  if (steps.length > 1) out.push(`${upper(sees(steps[0]) ?? 'at the back')} rises high rock in ${steps.length > 2 ? 'a few' : 'two'} steps.`)
  for (const b of high) {
    if (steps.length > 1 && steps.includes(b)) continue
    const xs = (b.shape ?? (b.box ? [[b.box[0], b.box[1]], [b.box[2], b.box[3]]] : [])).map(([x, y]) => [x - y, x + y]), side = xs.reduce((n, p) => n + p[0], 0) / Math.max(1, xs.length), deep = xs.reduce((n, p) => n + p[1], 0) / Math.max(1, xs.length)
    const at = sees(b) ?? `${deep < 8 ? 'at the back' : 'in the middle'}${side < -6 ? ' on the left' : side > 6 ? ' on the right' : ''}`, top = b.side !== 'peak' ? '' : nature.edge === 'glow' ? ' with glowing lava at its top' : nature.name === 'Sand' ? ' with a pale top' : ' with snow on its top'
    out.push(`${upper(at)} rises ${b.name && !PLAIN.test(b.name) ? called(plain(b.name), 1) : `a ${b.side === 'peak' ? 'steep ' : ''}mountain`}${top}.`)
  }
  const pools = plan.blocks.filter((q) => q.kind === 'pool' && !q.hidden && area(q) > 12).sort((a, b) => area(b) - area(a)), of = (q: Block) => { const k = String(q.of ?? natureOf(plan).flows); return LIQUIDS[k] ? k : 'water' }
  const word = (q: Block) => (q.name && !/^(pool|pond|lake|water)( \d+)?$/i.test(q.name) ? plain(q.name) : area(q) < 45 && of(q) === 'water' ? 'pond' : LAKE[of(q)])
  if (pools[0]) out.push(`${upper(sees(pools[0]) ?? 'in the middle')} lies ${called(word(pools[0]), 1)}.`)
  for (const b of plan.blocks.filter((q) => q.kind === 'stream' && !q.hidden).slice(0, 2)) {
    const s = all.find((l) => l.block === b) ?? seen(plan).find((l) => l.block === b), k = of(b), name = b.name && !/^(river|stream)( \d+)?$/i.test(b.name) ? called(plain(b.name), 1) : k === 'lava' ? 'a stream of glowing lava' : k === 'ice' ? 'a frozen stream' : 'a small river'
    out.push(`${s && 'px' in s ? upper(whereOf(s as Look, w)) : 'In front'} ${name} runs ${pools[0] ? `out of the ${front(word(pools[0]))} and ` : ''}${s?.into ? `into the ${s.into}` : s?.into === '' ? 'over the ground' : 'over the edge as a waterfall'}.`)
  }
  return out
}

/** the big thing of his idea, in his own words. three things with commas between them are three things */
export function wanted(big: string): string[] {
  const it = clean(big), all = /,?\s+all (as \w+ as) (?:an? )?(\w+?)s?$/i.exec(it), parts = it.slice(0, all ? all.index : undefined).split(/,\s*(?:and\s+)?|\s+and\s+/).map((s) => s.trim()).filter(Boolean)
  return parts.length > 1 && parts.every((p) => /^(an?|the|one|two|three|four|five|my|our|his|her)\s+\S/i.test(p)) ? parts.map((p) => (all ? `${p} ${all[1]} a ${all[2]}` : p)) : [it]
}
const SMALL = new Set('a an the of and that is are so you in on out with as to at it its by for one two three giant huge big small tall long high'.split(' '))
/** which one of them the words are about. null when nobody can tell */
export function meant(words: string, all: Look[], answers = ''): Look | null {
  const tied = answers ? all.find((s) => s.answers === answers) : undefined
  if (tied) return tied
  const said_ = new Set(words.toLowerCase().split(/[^a-z']+/).filter((w) => w && !SMALL.has(w)).map(stem)), main = stem(head(plain(words.replace(/^(an?|the)\s+/i, ''))))
  const best = all.filter((s) => s.own).map((s) => { const own = [s.name, ...s.has, ...s.holds.map(([n]) => n)].flatMap((n, i) => n.split(' ').map((w) => [stem(w), i ? 0.5 : 1] as const)); return { s, n: own.reduce((n, [w, k]) => n + (said_.has(w) ? k * (w === main ? 1.6 : 1) : 0), 0) } }).filter((o) => o.n > 0).sort((a, b) => b.n - a.n || b.s.px - a.s.px)
  return best[0]?.s ?? null
}
/** what a thing on the drawing has as its answers when somebody said that it's this one. one big thing is known by the whole sentence, the way Build does it */
export const answer = (idea: Idea, words: string): string => (wanted(clean(idea.big ?? '')).length === 1 ? idea.big?.trim() ?? words : words)
/** what the idea says is big, and what of the drawing it is */
export function giants(plan: Plan, pic: Drawn, idea: Idea): { words: string; is: Look | null }[] {
  const big = clean(idea.big ?? ''), all = looks(plan, pic, idea), used = new Set<Look>(), parts = big ? wanted(big) : []
  return parts.map((words) => { const is = meant(words, all.filter((s) => !used.has(s)), answer(idea, words)); if (is) used.add(is); return { words, is } })
}

/** the letter about an island, written from its picture. most is how long it can get */
export function letter(plan: Plan, idea: Idea, pic: Drawn, most = 860): string {
  const wide = pic.pic.width, all = looks(plan, pic, idea), about = nobody(clean((idea.about ?? '').replace(NOT, ' '))), big = giants(plan, pic, idea), main = new Set(big.flatMap((g) => g.is ?? [])), high = plan.blocks.some((b) => b.kind === 'land' && (b.h ?? 0) >= 5)
  const kind = madeOf(plan), out = [`A ${high ? 'high ' : ''}${kind} island${about ? ` about ${/^[A-Z][a-z]/.test(about) ? about.toLowerCase() : about}` : ''}.`], fits = (s: string) => { if (`${out.join(' ')} ${s}`.length <= most) out.push(s) }
  for (const g of big) if (g.is) { const own = /^(an?|the|one|two|three|some)\s/i.test(g.words) ? g.words.slice(0, 1).toLowerCase() + g.words.slice(1) : called(plain(g.words), 1); out.push(lineOf(g.is, wide, own)) }
  for (const s of [...floors(plan, wide, all), ...land(plan, all, pic)]) fits(s)
  const rest = all.filter((s) => !main.has(s) && !['plaza', 'patch', 'pool', 'stream', 'hill', 'dock', 'stairs', 'quay', 'path', 'beach', ...NATURAL].includes(s.kind))
  for (const s of rest.filter((q) => q.own)) fits(lineOf(s, wide))
  // what has no name of its own shares one line for each side
  const small = new Map<string, string[]>()
  for (const s of rest.filter((q) => !q.own && (q.kind in KINDS || q.kind in TREES || q.kind === 'tree'))) { const at = whereOf(s, wide); small.set(at, [...(small.get(at) ?? []), some(s.name, s.many)]) }
  for (const [at, names] of small) fits(`${upper(at)} ${names.length > 1 || !/^an? /.test(names[0]) ? 'are' : 'is'} ${list(names)}.`)
  const dock = plan.blocks.find((b) => b.kind === 'dock' && !b.hidden), s = dock && all.find((l) => l.block === dock)
  if (dock) fits(`${plan.blocks.some((b) => b.kind === 'stairs') ? 'Steps go down to a wooden dock' : 'A wooden dock lies'} ${s ? whereOf(s, wide) : 'in front'}.`)
  return out.join(' ')
}

// ---- the questions about it ----

/** what the page knows about the picture, for the questions and for what's missing in the words */
export interface Sight { all: Look[]; big: { words: string; is: Look | null }[]; wide: number }
export const sight = (plan: Plan, pic: Drawn, idea: Idea): Sight => ({ all: looks(plan, pic, idea), big: giants(plan, pic, idea), wide: pic.pic.width })
const wordsFor = (at: Sight, s: Look): string | undefined => { const g = at.big.find((o) => o.is === s); return g && (/^(an?|the|one|two|three|some)\s/i.test(g.words) ? g.words.slice(0, 1).toLowerCase() + g.words.slice(1) : called(plain(g.words), 1)) }
/** the line the page writes about it by itself */
export const pageLine = (at: Sight, s: Look): string => lineOf(s, at.wide, wordsFor(at, s))
/** the same line with what somebody answered in it. his colors take the place of the ones from the picture */
export function answered(at: Sight, s: Look, reply: string, says: (start: string) => string): string {
  const start = lineOf({ ...s, colors: [], holds: [] }, at.wide, wordsFor(at, s)), now = reply.trim() ? says(start) : start
  return s.holds.length ? `${now} There are ${things(s)} on it.` : now
}
/** the things somebody should say more about: the big one of the idea first, then the biggest ones that still have the line of the page */
export function dull(at: Sight, text: string): Look[] {
  const big = at.big.flatMap((g) => g.is ?? []), rest = at.all.filter((s) => s.own && s.kind === 'model' && !big.includes(s)).slice(0, 2)
  return [...big.slice(0, 1), ...rest].filter((s) => text.includes(pageLine(at, s)))
}
/** what's big on the picture and not in the words. a small thing that somebody took out stays out */
export const missed = (at: Sight, text: string): Look[] => at.all.filter((s) => s.own && s.part > 0.02 && !NATURAL.includes(s.kind) && !['plaza', 'patch', 'dock', 'stairs', 'quay'].includes(s.kind) && !says(text, s.name) && !at.big.some((g) => g.is === s && says(text, plain(g.words))))
