// what everything on an island is made of, in the words of somebody who paints every stone. a painter who only hears "tree" paints a green ball,
// and an empty lawn or a bare cliff is what makes an island look unpainted. nothing in here knows a browser or a server
import { cell } from '../blocks/draw/flat.ts'
import { PAPER, SIDE, STEP, TOP } from '../blocks/draw/space.ts'
import { BEACH } from '../blocks/grounds.ts'
import { natureOf, NATURES } from '../blocks/nature.ts'
import { picture } from '../blocks/picture.ts'
import type { Block, Color, Plan } from '../blocks/plan.ts'
import { colorSaid } from '../blocks/whole.ts'
import { called, front, head, isMany, says, seen, upper, type Seen } from './first.ts'
import { full } from './full.ts'
import type { Box } from './piece.ts'

/** which ground a floor has, when it takes it from what the island is made of */
const TOPS = ['lava ground', 'stone', 'own ground', 'sand', 'grass', 'moss', 'dirt', 'snow', 'rock']
export const groundOf = (top: unknown, nature = 'lawn') => {
  const of = top ?? NATURES[nature]?.top ?? 'grass'
  return nature === 'lava' && (top === undefined || of === NATURES.lava.top) ? 'lava ground' : typeof of === 'string' && TOPS.includes(of) ? of : 'own ground'
}

/** and the ground when somebody gave it a color of his own. yellow ground is sand, whatever it's called */
const lying = (top: unknown, nature: string): string => {
  const of = groundOf(top, nature)
  if (of !== 'own ground') return of
  const c = colorSaid(top as Color)
  return /yellow|orange|cream|sand|light brown/.test(c) ? 'sand' : /green/.test(c) ? 'grass' : /white/.test(c) ? 'snow' : /grey|black/.test(c) ? 'rock' : /brown/.test(c) ? 'dirt' : of
}
const NATURAL = ['land', 'hill', 'ledge'], WATER = ['stream', 'pool'], LOOSE = [...WATER, 'stairs', 'tree', 'bush', 'flowers', 'rock', 'fence', 'lights']
const wooden = (c: Color) => /brown|orange/.test(colorSaid(c))
const planks = (b: Block, or: Color) => wooden(b.color ?? or)
const an = (s: string) => `${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${s}`
const roof = (b: Block) => `${colorSaid(b.tiles ?? 'roof')} shingle roof`

/** what it's called when nobody gave it a name, one and many, and what it's made of, one and many */
type Said = [one: string, many: string, made: string, all?: string]
const KIND: Record<string, (b: Block, nature: string) => Said> = {
  house: (b) => { const w = wooden(b.color ?? 'cream') ? 'crooked old plank' : `worn ${colorSaid(b.color ?? 'cream')}`; return ['a house', 'houses', `with ${w} walls, ${an(roof(b))} and glowing windows`, `with ${w} walls, ${roof(b)}s and glowing windows`] },
  tower: (b) => ['a tower', 'towers', `with old worn ${colorSaid(b.color ?? 'stone')} walls, small glowing windows and ${an(roof(b))}`, `with old worn ${colorSaid(b.color ?? 'stone')} walls, small glowing windows and ${roof(b)}s`],
  roof: (b) => ['a roof on heavy old posts', 'roofs on heavy old posts', `with worn ${colorSaid(b.tiles ?? 'roof')} shingles`],
  bush: (_, n) => ['a bush', 'bushes', n === 'snow' ? 'with snow on the twigs' : n === 'lava' ? 'with thin dry twigs' : 'with little leaves and pink and purple flowers'],
  flowers: () => ['a flower bed', 'flower beds', 'full of leaves and blossoms in strong colors'],
  hedge: () => ['a hedge', 'hedges', 'out of hundreds of small leaves'],
  rock: (_, n) => ['a rock', 'rocks', n === 'snow' ? 'with cracks and a cap of snow' : n === 'lava' ? 'with sharp edges and thin glowing cracks' : 'with cracks, chips and moss'],
  lamp: () => ['an old lamp post', 'old lamp posts', 'with a warm glowing lantern', 'with warm glowing lanterns'],
  lights: () => ['a string of little warm lamps on wooden posts', 'strings of little warm lamps on wooden posts', ''],
  bunting: () => ['a string of little flags in many colors', 'strings of little flags in many colors', ''],
  floodlight: () => ['a tall floodlight', 'tall floodlights', 'on an iron mast with cables'],
  fire: () => ['a fire', 'fires', 'with stones, logs and glowing embers'],
  flag: (b) => [`${an(colorSaid(b.color ?? 'red'))} flag`, 'flags', 'with folds in the wind'],
  banner: (b) => [`${an(colorSaid(b.color ?? 'red'))} cloth banner`, 'cloth banners', 'with folds and seams'],
  screen: () => ['a big screen', 'big screens', 'in a dark metal frame'],
  board: () => ['an empty notice board', 'empty notice boards', 'out of old planks with a small shingle roof'],
  table: () => ['a table', 'tables', 'out of worn planks'], bench: () => ['a bench', 'benches', 'out of worn planks'], chair: () => ['a chair', 'chairs', 'out of worn wood'],
  crate: () => ['a crate', 'crates', 'out of old boards with nails and iron corners'], barrel: () => ['a barrel', 'barrels', 'with old staves and iron hoops'],
  stall: () => ['a market stall', 'market stalls', 'with a striped cloth roof and baskets of goods'],
  fountain: () => ['a stone fountain', 'stone fountains', 'with splashing water and moss on its rim'],
  fence: () => ['a fence', 'fences', 'out of uneven wooden posts'],
  stairs: (b) => (planks(b, 'stone') ? ['wide wooden stairs', 'wide wooden stairs', 'with worn, uneven planks and a bright edge on every step'] : ['broad stone stairs', 'broad stone stairs', 'with worn, chipped steps, a bright edge on each and moss in the corners']),
  bridge: (b) => (planks(b, 'stone') ? ['a bridge', 'bridges', 'of uneven old planks with nails, gaps and rope'] : ['a stone bridge', 'stone bridges', 'with worn blocks and moss in the joints']),
  dock: (b) => (planks(b, 'wood') ? ['a dock', 'docks', 'of uneven old planks with nails, gaps and rope'] : ['a dock', 'docks', 'of worn stone with moss']),
  pier: () => ['a pier', 'piers', 'of uneven old planks with nails, gaps and rope'],
  quay: () => ['a landing', 'landings', 'of worn stone blocks'],
  hill: () => ['a hill', 'hills', ''],
}
const TREE: Record<string, Said> = {
  fir: ['a dark fir', 'dark firs', 'with thousands of needles, layer over layer'], pine: ['a pine', 'pines', 'with a bent trunk and needles in soft clouds'],
  palm: ['a palm tree', 'palm trees', 'with long feathered leaves and a ringed trunk', 'with long feathered leaves and ringed trunks'], willow: ['a willow', 'willows', 'with long hanging leaves'],
  cypress: ['a slim cypress', 'slim cypresses', 'with dense dark leaves'], bare: ['a bare tree', 'bare trees', 'with dry twisted branches'],
  apple: ['an apple tree', 'apple trees', 'with a gnarled trunk and red apples between the leaves', 'with gnarled trunks and red apples between the leaves'], potted: ['a plant in a clay pot', 'plants in clay pots', ''],
}
/** water, ice, lava and whatever else runs or stands on an island */
const WET: Record<string, [runs: string, falls: string, stands: string]> = {
  water: ['a stream with ripples, foam and wet stones along its sides', 'a tall waterfall with white foam, streaks and spray over wet mossy stones', 'a clear teal pool with round wet stones'],
  ice: ['a frozen stream with cracks and snow on it', 'a frozen waterfall with long icicles', 'a frozen pond with cracks and snow on it'],
  lava: ['a stream of glowing lava with dark crust on it', 'a fall of glowing lava with sparks', 'a pool of glowing lava with dark crust on it'],
}
/** what's bone when somebody said that it is. a whale can be alive too */
const BONES = /\b(bones?|skulls?|ribs?|skeletons?|spines?|jaws?|tails?|fins?|tusks?|fossils?|whales?)\b/, BONE = 'of heavy old bone with cracks, chips and moss'
/** a thing somebody built and gave a name says what it's made of. the first one that fits */
const STUFF: [RegExp, string][] = [
  [/\b(boats?|rowboats?|canoes?|kayaks?|ships?|sail\w*|rafts?)\b/, 'of old planks with a worn rim, nails and ropes'],
  [/\b(books?|scrolls?|papers?|letters?|notebooks?|maps?)\b/, 'with worn leather, yellowed pages and ribbons'],
  [/\b(bus|buses|cars?|trucks?|vans?|trains?|wagons?|tractors?|bikes?|bicycles?)\b/, 'with dents, rust, shining windows and heavy wheels'],
  [/\b(pots?|pans?|kettles?|bells?|trumpets?|horns?|tubas?|telescopes?|gears?|clocks?|medals?|trophy|trophies|trombones?|saxophones?)\b/, 'of old shining metal with dents, rivets and dark stains'],
  [/\b(robots?|machines?|engines?|rockets?|cranes?|motors?|lifts?|elevators?|antennas?|satellites?)\b/, 'of painted metal with plates, rivets, cables and scratches'],
  [/\b(statues?|columns?|arch|arches|temples?|walls?|ruins?|obelisks?|monuments?|thrones?|gates?)\b/, 'of old weathered stone with cracks, ledges, ivy and moss'],
  [/\b(pianos?|guitars?|violins?|drums?|cellos?|harps?|desks?|shelf|shelves|bookshel\w*|chests?|doors?|stages?|podiums?|counters?)\b/, 'of dark polished wood with grain, carved edges and brass'],
  [/\b(tents?|curtains?|sails?|hammocks?|canopy|canopies|umbrellas?|parasols?|balloons?|kites?|nets?)\b/, 'of heavy cloth with folds, seams and ropes'],
  [/\b(crystals?|gems?|glass|bottles?|flasks?|beakers?|jars?|lens|lenses|bulbs?|lanterns?|prisms?)\b/, 'of thick glass with bright glints and a soft glow'],
  [/\b(dragons?|octopus|squids?|turtles?|snakes?|fish|sharks?|crabs?|birds?|owls?|cats?|panthers?|bears?|wolf|lions?|frogs?)\b/, 'with real volume, scales, fur or skin in many shades and bright eyes'],
  [/\b(trees?|oaks?|trunks?|roots?|stumps?|logs?|mushrooms?|flowers?|sunflowers?|leaf|leaves|cactus|cactuses)\b/, 'with bark, veins, moss and many shades in every leaf'],
  [/\b(shells?|corals?|starfish|pearls?)\b/, 'with deep grooves, soft shine and barnacles'],
  [/\b(crates?|box|boxes|barrels?|baskets?|racks?|tables?|benches|bench|stands?|signs?|boards?|ladders?|carts?|fences?|railings?|posts?)\b/, 'out of old boards with nails, grain and worn edges'],
  [/\b(houses?|huts?|cabins?|barns?|sheds?|shops?|stores?|library|libraries|theaters?|schools?|castles?|lighthouses?|windmills?|mills?|cottages?|stations?)\b/, 'with worn walls, beams, shingles and glowing windows'],
  [/\b(balls?|helmets?|shoes?|cleats|gloves?|nets?|goals?|hoops?|rackets?|bats?)\b/, 'with scuffs, seams and stitches'],
  [/\b(pizzas?|cakes?|pumpkins?|bread|donuts?|burgers?|fruits?|apples?|tomato\w*)\b/, 'with a crust, glaze and many warm shades'],
]
const WORN = 'with cracks, chips, seams and many small parts'
/** a name that says what it's made of */
const SAYS = /\b(wood|wooden|stone|copper|gold|golden|silver|iron|metal|brass|bronze|paper|cardboard|glass|brick|marble|clay|cloth|ice|bone|painted)\b/
const short = (s: string, most: number) => { const t = s.replace(/\s+/g, ' ').replace(/[.\s]+$/, ''); return t.length <= most ? t : `${t.slice(0, most).replace(/[,;]?\s+\S*$/, '')}` }

/** somebody said already what it's made of */
const MATTER = /\b(wood|wooden|logs?|driftwood|planks?|stones?|rocks?|metal|iron|steel|brass|bronze|gold|golden|silver|glass|paper|cloth|bricks?|ice|crystals?|clay|bones?|leather|sand)\b/i
/** what somebody typed for a picture, without how it lies there and where it looks, because the square shows that */
const told = (typed: string): string => {
  const [first, ...more] = short(typed, 400).split(/,\s+/), t = more.filter((x) => !/^(only|just|no|not|without|lying|standing|sitting|seen|alone|nothing|looking|facing|turned|on (the|a) (ground|floor))\b/i.test(x)).reduce((all, x) => (`${all}, ${x}`.length <= 130 ? `${all}, ${x}` : all), short(first, 130))
  // what got cut off in the middle of a sentence ends with a whole word that means something
  const all = t.replace(/(\s+(with|and|of|an?|the|in|on|its|his|her|like|to|from|for))+$/i, '')
  return /^(an?|the|two|three|many)\s/i.test(all) ? all : an(all)
}

/** one thing the way the painter hears it. falls is when most of its water goes straight down */
export function saidOf(s: Seen, many: number, nature: string, { falls = false, words = '' } = {}): string {
  const b = s.block, typed = s.bits.flatMap((q) => (typeof q.part.painted === 'string' ? [q.part.painted] : []))[0]
  // somebody typed it, so it keeps his words
  const bone = BONES.test(s.name.toLowerCase()) && /\b(bones?|skeletons?|fossils?)\b/i.test(`${words} ${s.name}`)
  if (typed) { const t = told(typed), dyed = s.bits.find((q) => q.part.dyed)?.part.dyed; return `${t}${bone && !MATTER.test(typed) ? ` ${BONE}` : ''}${dyed ? `, all of it ${colorSaid(dyed)}` : ''}` }
  const water = b.kind === 'stream' || b.kind === 'pool' ? WET[String(b.of ?? natureOf({ nature }).flows)] : undefined
  if (water && !s.own) return b.kind === 'pool' ? (many > 1 ? water[2].replace(/^an? /, '').replace(/\b(pool|pond)\b/, '$1s').replace(/ on it$/, ' on them') : water[2]) : water[falls ? 1 : 0]
  const tree = b.kind === 'tree' ? TREE[b.of ?? 'round'] ?? ((): Said => { const c = b.color ? `${colorSaid(b.color)} leaves` : 'leaves'; return ['a tree', 'trees', `with a gnarled trunk and ${c} in many small bunches`, `with gnarled trunks and ${c} in many small bunches`] })() : undefined
  const kind = tree ?? KIND[b.kind]?.(b, nature), lots = many > 1
  if (!s.own && kind) return `${lots ? kind[1] : kind[0]} ${lots ? kind[3] ?? kind[2] : kind[2]}`.trim()
  // lights are strings of lamps, whatever somebody called them
  if (kind && !kind[2]) return lots || isMany(s.name) ? kind[1] : kind[0]
  const name = called(s.name, lots ? many : 1), it = s.name.toLowerCase(), all = lots || isMany(s.name)
  // a name that says already what it's made of is enough
  if (name.length > 44 || (front(s.name) !== s.name && name.length > 26)) return name
  const made = b.kind === 'model' ? bone ? BONE : SAYS.test(it) ? WORN : (STUFF.find(([of]) => of.test(head(it))) ?? STUFF.find(([of]) => of.test(it)))?.[1] ?? WORN : water ? water[b.kind === 'pool' ? 2 : falls ? 1 : 0].replace(/^\S+ (?:\S+ )??(?=with|of)/, '') : b.kind === 'plaza' ? (b.pattern || b.art ? 'where every line and every square stays in its place' : 'of big worn slabs with moss in the joints') : kind ? (all ? kind[3] ?? kind[2] : kind[2]) : ''
  return `${name} ${made}`.trim()
}

/** the ground of every kind of island, never bare */
const GROUND: Record<string, string> = {
  grass: 'thick grass with ferns, clover, mossy stones and bunches of small flowers in strong red, yellow, violet and white', moss: 'deep soft moss with ferns, big leaves, little mushrooms and small bright flowers',
  dirt: 'trodden earth with small stones, roots, weeds and little flowers along its edges', sand: 'rippled golden sand with shells, pebbles, driftwood and tufts of beach grass',
  snow: 'deep soft snow with blue shade in its hollows, frozen grass and small red berries', rock: 'bare rock with ledges, cracks, moss and small bright flowers in its joints',
  stone: 'old worn paving stones with moss, ferns and small bright flowers in their joints', 'lava ground': 'dark cracked lava rock with ash in its hollows, sharp little stones and thin glowing cracks', 'own ground': 'ground in its own color with small stones, cracks, tufts and soft worn spots',
}
const CLIFF: Record<string, string> = {
  lawn: 'steep cliffs with deep ledges, cracks, hanging roots, ivy, ferns and small bushes', jungle: 'dark mossy cliffs with vines, ferns and big leaves hanging down over them', stone: 'pale grey cliffs with old stone ledges, cracks, ivy and small plants',
  snow: 'cold blue grey cliffs with thick snow on every ledge and icicles under the edges', lava: 'black cliffs with sharp ledges and thin glowing cracks', sand: 'warm red sandstone cliffs in layers, with smooth ledges and tufts of dry grass',
}
const SHORE: Record<string, string> = { sand: 'along the water sand with ripples, shells and driftwood, and wet dark rocks with barnacles and seaweed', rocks: 'along the water dark wet rocks with barnacles and seaweed', ice: 'along the water ice floes and stones with a crust of ice', none: 'along the water wet dark rocks with seaweed' }
const LAID: Record<string, (b: Block, nature: string) => string> = {
  path: (_, n) => (n === 'snow' ? 'ways trodden into the snow' : n === 'stone' ? 'ways of worn paving stones with moss in the joints' : n === 'lava' ? 'ways of grey gravel and ash' : 'ways of trodden earth with small stones along their edges'),
  plaza: (b) => (b.pattern || b.art ? 'a floor where every line and every square stays where it is' : 'a floor of big worn slabs with moss in the joints'), quay: () => 'a landing of worn stone blocks',
}

/** what an island has besides what its own words say already, the biggest first */
export function besides(plan: Plan, words: string): string[] {
  const nature = plan.nature ?? 'lawn', out: string[] = [], tops = [...new Set(plan.blocks.filter((b) => NATURAL.includes(b.kind)).map((b) => lying(b.top, nature)))]
  const said = (...of: string[]) => of.some((w) => says(words, w))
  if (!said('cliff', 'cliffs') && plan.blocks.some((b) => NATURAL.includes(b.kind) && b.side !== 'soft' && (b.h ?? 0) >= 1.5)) out.push(CLIFF[nature] ?? CLIFF.lawn)
  for (const s of seen(plan)) {
    if (s.own || !s.name || ['patch', 'plaza', 'path', 'hill'].includes(s.kind) || said(s.name)) continue
    out.push(saidOf(s, s.many, nature, { words }))
  }
  for (const t of tops.slice(0, 2)) out.push(GROUND[t])
  if (plan.blocks.some((b) => b.kind === 'path') && !said('path', 'way')) out.push(LAID.path(plan.blocks[0], nature))
  return [...new Set(out)]
}

/** what stands on one square of an island, and what lies between. of is what kind of thing it is, and the best things on an island never go when it gets long */
export interface On { things: { say: string; n: number; of: string; best?: boolean }[]; ground: { say: string; n: number }[] }

/** ground that's only called ground is said with the ground already */
const LAWN = /\b(lawn|hill|slope|ground|island|land|meadow|grass|beach|sand|cliffs?|rocks?|terrace|top|field|bay)$/
/** many of a thing without a name in one square. a stream says it on its own */
const loose = (b: Block, many: number, nature: string, falls: boolean): string => saidOf({ block: b, bits: [], own: false, name: b.kind, kind: b.kind, many } as unknown as Seen, many, nature, { falls })

/** what's in every square, out of the drawing. something with a name or a house has to be in there nearly all, or the painter puts a second one next to it. words is what somebody wrote about the island */
export function standing(plan: Plan, boxes: Box[], words = ''): On[] {
  const { d } = full(plan), { sheet } = d, names = seen(plan), nature = plan.nature ?? 'lawn', of = new Map(d.blocks.map((b, i) => [b.who, { b: b as unknown as Block, k: names.findIndex((s) => s.own && s.who.includes(i)), mine: i < plan.blocks.length }]))
  // this much is added to a spot on the big paper to get the one on the painting
  const { origin } = picture(d), at = [origin[0] - PAPER.cx, origin[1] - PAPER.cy], W = PAPER.w, H = PAPER.h
  // water, ways and floors belong to the ground they lie on in the drawing, so they get looked up on their own
  const whose = Int32Array.from(sheet.who), { ground } = d
  for (const q of d.lays) if (!q.glow) for (let y = Math.max(0, q.where.y0); y < Math.min(H, q.where.y1); y++) for (let x = Math.max(0, q.where.x0); x < Math.min(W, q.where.x1); x++) {
    const i = y * W + x, part = ground.part[i]
    if (sheet.who[i] !== ground.who[i] || (part !== TOP && !(part === SIDE && (q.falls || Number.isNaN(q.h)))) || ground.who[i] === BEACH) continue
    const down = (y + 0.5 - PAPER.cy) / STEP, over = (x + 0.5 - PAPER.cx) / STEP, k = ((ground.near[i] + down) * 2) / 3, h = ground.near[i] - k
    if (!Number.isNaN(q.h) && (part === SIDE ? h > q.h + 0.3 : Math.abs(h - q.h) >= 0.3)) continue
    if (q.on.has(cell((k + over) / 2), cell((k - over) / 2))) whose[i] = q.b.who
  }
  const each = (box: Box | null) => {
    const [x0, y0, w, h] = box ? [box[0] - at[0], box[1] - at[1], box[2], box[3]] : [0, 0, W, H], out = new Map<number, { n: number; side: number }>()
    for (let y = Math.max(0, y0); y < Math.min(H, y0 + h); y++) for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) { const i = y * W + x; if (!sheet.part[i]) continue; const m = out.get(whose[i]); if (m) { m.n++; if (sheet.part[i] === SIDE) m.side++ } else out.set(whose[i], { n: 1, side: sheet.part[i] === SIDE ? 1 : 0 }) }
    return out
  }
  const all = each(null)
  return boxes.map((box) => {
    const area = box[2] * box[3], lies = new Map<string, number>(), more = (say: string, n: number) => n > 0 && lies.set(say, (lies.get(say) ?? 0) + n), named = new Map<number, { n: number; all: number; many: number; side: number }>(), rest = new Map<string, { b: Block; n: number; many: number; falls: boolean }>()
    for (const [who, { n, side }] of each(box)) {
      const it = of.get(who)
      if (who === BEACH) more(SHORE[natureOf(plan).shore], n)
      if (!it) continue
      const { b, k, mine } = it, whole = all.get(who)!.n, most = n >= whole * 0.6, here = LOOSE.includes(b.kind) ? n >= whole * 0.34 || n >= area * 0.05 : most
      if (NATURAL.includes(b.kind)) { more(CLIFF[nature] ?? CLIFF.lawn, side); more(GROUND[lying(b.top, nature)], n - side); if (k < 0 || LAWN.test(names[k].name)) continue }
      else if (b.kind === 'beach') { more(SHORE[natureOf(plan).shore], n); continue }
      else if (k < 0 && LAID[b.kind]) { more(LAID[b.kind](b, nature), n); continue }
      if (k >= 0) { const m = named.get(k) ?? { n: 0, all: 0, many: 0, side: 0 }; named.set(k, { n: m.n + n, all: m.all + whole, many: m.many + (most ? 1 : 0), side: m.side + side }); continue }
      // what grew at the edges by itself is in the words for the ground
      if (!mine || !here || n < 30 || (b.kind !== 'tree' && !KIND[b.kind] && !WATER.includes(b.kind))) continue
      // a stream that runs over an edge is two things, and the part that falls is the one nobody may forget
      const down = b.kind === 'stream' ? side : 0, put = (n: number, falls: boolean) => { const key = `${b.kind} ${b.of ?? ''} ${falls}`, m = rest.get(key); rest.set(key, { b, n: (m?.n ?? 0) + n, many: (m?.many ?? 0) + 1, falls }) }
      if (down > 40) put(down, true)
      if (n - down > 60) put(n - down, false)
    }
    const things = [
      ...[...named].flatMap(([k, m]) => { const s = names[k], some = s.many > 1 ? Math.min(s.many, m.many) : 1; return m.n < 40 || (s.many === 1 ? m.n < 0.6 * s.who.reduce((sum, i) => sum + (all.get(d.blocks[i].who)?.n ?? 0), 0) : !m.many) ? [] : [{ say: saidOf(s, some, nature, { falls: m.side > m.n * 0.25, words }), n: m.n, of: s.kind, best: s.kind === 'stream' || s.kind === 'stairs' }] }),
      ...[...rest.values()].map(({ b, n, many, falls }) => ({ say: loose(b, many, nature, falls), n, of: b.kind, best: falls || b.kind === 'stairs' || b.kind === 'pool' })),
    ].sort((a, b) => Number(/fall/.test(b.say)) - Number(/fall/.test(a.say)) || b.n - a.n)
    return { things, ground: [...lies].filter(([, n]) => n > area * 0.006).sort((a, b) => b[1] - a[1]).map(([say, n]) => ({ say, n })) }
  })
}

/** what the painter hears about one square, not longer than that. a third thing of the same kind goes first, then the small ones, and a waterfall, stairs and the ground stay, because that's what everybody forgets to paint */
export function squareSaid({ things, ground }: On, most: number): string {
  let all = things.filter((x, i) => things.findIndex((o) => o.say === x.say) === i)
  const lies = [...new Set(ground.map((x) => x.say))].slice(0, 5)
  const text = () => [...(all.length ? [`${upper(all.map((x) => x.say).join(', '))}.`] : []), ...lies.map((g) => `${upper(g)}.`)].join(' '), long = () => text().length > most
  const drop = (which: (x: On['things'][number], i: number) => boolean) => { const i = all.findLastIndex(which); if (i < 0) return false; all = all.filter((_, k) => k !== i); return true }
  while (long() && drop((x, i) => !x.best && all.slice(0, i).filter((o) => o.of === x.of).length > 1));
  while (long() && lies.length > 4) lies.pop()
  while (long() && all.length > 3 && drop((x) => !x.best));
  while (long() && lies.length > 3) lies.pop()
  while (long() && all.length > 2 && drop(() => true));
  while (long() && lies.length > 1) lies.pop()
  while (long() && all.length > 1) all = all.slice(0, -1)
  return long() ? `${short(text(), most - 1)}.` : text()
}
