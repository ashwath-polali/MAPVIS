import type { Plan } from '../blocks/plan.ts'
import { natureOf } from '../blocks/nature.ts'
import { isHole } from '../blocks/holes.ts'
import { wholes } from '../blocks/whole.ts'
// what gets asked for to get each painting. these are the requests of npm run paint in the engine (scripts/paint/recipes.mjs and
// scripts/island-factory/alive/ask.py), letter by letter, so a painting from here fits the ones the game has. tests/paint holds them next to each other.
// nothing in here knows a browser or a server
import { moveOrder, type Move } from './moves.ts'
import { bigOnes, little, papers, saidOf, SCENES, sizesIn, TRIES, type Sizes } from './big.ts'
import { front, plain as bareName } from './first.ts'
import { besides, groundOf, squareSaid, type On } from './richly.ts'
import { shrinks } from './shrink.ts'
import { heard, lies, PEOPLE, type Thing, type Words } from './words.ts'

export const KINDS = ['island', 'giant', 'game', 'things', 'moves', 'host', 'breathing', 'busy', 'face', 'cover', 'trophy'] as const
export type Kind = (typeof KINDS)[number]
export const WAYS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'] as const
/** the side that looks the same the other way round. somebody seen from the front or from behind has none */
export const OTHER: Partial<Record<string, (typeof WAYS)[number]>> = { 'south-east': 'south-west', east: 'west', 'north-east': 'north-west', 'south-west': 'south-east', west: 'east', 'north-west': 'north-east' }
/** what one request of a kind costs */
export const PRICE: Record<Kind, number> = { island: 25, giant: 1, game: 25, things: 15, moves: 1, host: 10, breathing: 1, busy: 1, face: 1, cover: 1, trophy: 10 }
/** what a whole round of it costs, and that's what somebody pays */
export const ROUND: Record<Kind, number> = { island: 25, giant: 1, game: 25, things: 15, moves: 1, host: 10, breathing: 8, busy: 1, face: 2, cover: 2, trophy: 10 }
/** somebody has to be as tall as everybody else in the game, so a team comes 64 pixels tall and 16 on a sheet. everything smaller comes at 42, and 64 on a sheet */
const tall = (things: Thing[]) => things.some((t) => PEOPLE.test(t.look))
/** what a whole round costs with these words. a sheet with people on it is a smaller one, and what's too big for it costs 2 */
export function costs(kind: Kind, things: Thing[], sizes: Sizes = {}): number {
  if (kind !== 'things') return ROUND[kind]
  const rest = little(things, sizes)
  return (things.length - rest.length) * TRIES + (rest.length || !things.length ? (tall(rest) ? 10 : ROUND.things) : 0)
}
/** the files of the map a kind is painted from, next to paint.txt */
export const FROM: Record<Kind, string[]> = {
  island: ['guide.png'], giant: [], game: ['drafts/stage-guide.png'], things: [], moves: [], host: [], breathing: WAYS.map((w) => `drafts/host/${w}.png`), busy: ['drafts/host/south.png'], face: [], cover: [], trophy: [],
}

/** the pictures of the game that show the painter how everything has to look. they don't lie in this repo, because everybody can read it */
export const OURS: Record<Kind | 'style' | 'exact', string[]> = {
  island: ['skillsusa', 'game-design'], exact: ['island', 'evening', 'sea'], giant: [], game: ['place', 'evening'], things: [], moves: [], host: [], breathing: [], busy: [], cover: [],
  face: ['spanish-teacher', 'track-coach', 'boy-sweater', 'track-captain', 'orchestra-director', 'geography-teacher'].map((f) => `face-${f}`),
  trophy: ['apple', 'stamp', 'torch', 'crest'].map((k) => `keepsake-${k}`), style: WAYS.map((w) => `person-${w}`),
}

type Bytes = Uint8Array
export type Piece = { kind: string; name?: string; of?: string; top?: unknown; says?: boolean; parts?: unknown[]; art?: unknown; pattern?: string }
export type Ask = {
  words: Words
  /** the drawing of the island in blocks, for the names of what's on it and what its ground is */
  plan?: { blocks: Piece[]; edges?: string; nature?: string; time?: 'evening' | 'night'; /** the painting has to lie on the drawing exactly, for a court or a floor with squares */ exact?: boolean }
  /** what should be different this time */
  wish?: string
  /** the giant thing, the way somebody typed it */
  giant?: string
  /** the things that get painted, when it isn't all of them */
  only?: string[]
  /** 2 when it's painted for the second time, so the quick painter doesn't give back the same one */
  round?: number
  /** a picture of this map */
  file(name: string): Bytes | null
  /** one of OURS */
  ours(name: string): Bytes
  /** the number our person got at PixelLab, who shows the painter what everybody else has to look like */
  person?: string
  /** one line of MOVES, and the still picture of whoever does it with room around it */
  move?: Move
  still?: Bytes
  /** a picture on a bigger empty one, as a png */
  onto(png: Bytes, side: number, x: number, y: number): Bytes
  /** a drawing made rough, see rough.ts */
  rough(png: Bytes): Bytes
}
export type Order = { part: string; route: string; body: Record<string, unknown>; price: number; /** it's a picture from edge to edge, and how big it gets when it was painted at half its size */ whole?: true; to?: [number, number] }

/** it can't be asked for like that, and the sentence says why */
export class Cant extends Error {}

const BIG = { width: 688, height: 384 }
/** the quick painter can't go up to 384, so the missing four rows get added when a try is put in place */
const QUICK = { width: 688, height: 380 }

const size = (b: Bytes) => { const v = new DataView(b.buffer, b.byteOffset, b.byteLength); return { width: v.getUint32(16), height: v.getUint32(20) } }
function code(b: Bytes) {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}
const base64 = (b: Bytes) => ({ type: 'base64', base64: code(b), format: 'png' })
const along = (b: Bytes, usage_description: string) => ({ image: base64(b), size: size(b), usage_description })

// a wish

const TURNED: Record<string, string> = { small: 'bigger', little: 'bigger', tiny: 'bigger', big: 'smaller', large: 'smaller', huge: 'smaller', dark: 'brighter', bright: 'darker', light: 'darker', empty: 'fuller', full: 'emptier', busy: 'calmer', crowded: 'emptier', messy: 'tidier', high: 'lower', low: 'higher', far: 'closer', close: 'farther away', near: 'farther away', thin: 'thicker', thick: 'thinner', tall: 'shorter', short: 'longer', long: 'shorter', wide: 'narrower', narrow: 'wider', new: 'older', old: 'newer', young: 'older', dirty: 'cleaner', clean: 'more worn', plain: 'richer and more detailed', pale: 'stronger in color', colorful: 'calmer in its colors', round: 'less round', many: 'fewer', much: 'less' }
/** a complaint turned into what to paint, or null when it can't be. a painter who only reads "the pot is too small" paints a small pot */
function turned(said: string): string | null {
  const now = said
    .replace(/\b(?:(?:way|much|far|still|a bit|a little) )*too (\w+)( away)?\b/gi, (all, word: string) => TURNED[word.toLowerCase()] ? `${/^(many|much)$/i.test(word) ? 'far' : 'much'} ${TURNED[word.toLowerCase()]}` : all)
    .replace(/^there(?:'s| is| are|'re) no (.+)$/i, '$1 was missing, so paint it this time').replace(/^(.+?) (?:is|are) missing$/i, '$1 was missing, so paint it this time')
  return now !== said || /^(make|paint|give|put|move|add|take|remove|leave|let|turn|keep|show|use)\b/i.test(said) ? now : null
}
const bare = (wish: string) => wish.trim().replace(/[.!\s]+$/, '')
/** the way the painter hears a wish */
export function wanted(wish: string): string {
  const now = turned(bare(wish))
  return now ? `Very important: ${now}.` : `Very important, because an earlier try got this wrong: ${bare(wish)}. Paint it right this time.`
}
const wished = (a: Ask) => a.wish ? ` ${wanted(a.wish)}` : ''

/** what a painter takes at most, minus what the recipe says itself */
function fits(text: string, most: number): string {
  if (text.length > most) throw new Cant(`That's ${text.length - most} letters too long for the painter.`)
  return text
}

// the place of the game

/** the things that move in the game stay out of the painting of the place, except when the place is described with one of them in it */
function left(w: Words, lies = ''): string[] {
  const names = [...w.things, ...(w.others ?? [])].map((t) => t.name.replace(/_\d+$/, '').replaceAll('_', ' ')), text = w.text.GAME.toLowerCase()
  return [...new Set(names)].filter((n) => n !== lies && !names.some((m) => m !== n && n.startsWith(`${m} `)) && !text.includes(n)).slice(0, 14)
}
/** what lies on the floor in the game: its squares, and a picture side by side. the painter counts them wrong when nobody says it */
function floorIn(file: Bytes | null): { says: string; of: string } {
  try {
    const { grid: g, ground } = JSON.parse(new TextDecoder().decode(file ?? new Uint8Array())) as { grid?: { across: number; down: number; colors?: string[] }; ground?: { look?: string } }, of = String(ground?.look ?? '').replace(/_\d+$/, '').replaceAll('_', ' ')
    return { of, says: `${of ? ` The whole floor is laid with ${of}, one next to the other like in the guide.` : ''}${g?.colors && g.across > 0 && g.down > 0 ? ` On the floor lies a board of exactly ${Math.round(g.across)} by ${Math.round(g.down)} squares in two colors. Every square stays where it is and as big as it is.` : ''}` }
  } catch { return { says: '', of: '' } }
}
/** an animal on a wall painting stays, and only the ones that walk about have to go */
const beasts = (text: string) => /\bmural\b/i.test(text) ? 'no live animals' : 'no animals'
/** where the light in a place comes from. somebody who writes that there's no sun shouldn't get one */
const EVENING = { is: 'The low sun comes from the upper right, so shadows are long and fall to the lower left, in teal and navy.', colors: 'warm', like: 'the light in the same game. Match its low warm sun, its peach and cream sky, its teal water and its clean pixel art. Do not copy the buildings.' }
const NIGHT = { is: 'It is night, with soft pale moonlight from the upper right, and only the lamps are warm.', colors: 'dark blue', like: '' }
const LAMPS = { is: 'All the light comes from the lamps, and the shade is teal and navy.', colors: 'warm', like: 'the colors in the same game. Match its peach and cream sky, its teal and navy shade and its clean pixel art. Do not copy the sun or the buildings.' }
const light = (text: string) => (/\bno sun\b/i.test(text) ? LAMPS : /\b(at|by) night\b/i.test(text) ? NIGHT : EVENING)
const short = (text: string) => text.replace(/\s+/g, ' ').replace(/[.\s]+$/, '')

// the person

/** how the host stands and is talked about, out of the words for how they look */
function person(look: string) {
  const she = /\b(woman|girl|lady|she|her)\b/i.test(look), he = !she && /\b(man|boy|guy|he|his)\b/i.test(look)
  return { her: she ? 'her' : he ? 'his' : 'their', young: /\b(young|teenage|girl|boy|student)\b/i.test(look), she, he }
}
/** somebody who holds something can't have their arms at their sides */
const holds = (look: string) => /\b(hold(s|ing)?|carr(ies|ying)|in (one|each|her|his|their) hands?)\b/i.test(look)
/** "turn her into a young woman", whether somebody wrote "A young woman", "She is a young woman" or "young woman" */
function somebody(look: string): string {
  const said = look.replace(/^(she|he|they|this)(?:'s|'re| is| are)\s+(?=(an?|the)\s)/i, '')
  const low = `${said[0].toLowerCase()}${said.slice(1)}`
  return /^(an?|the)\s/i.test(said) ? low : /^(she|he|they|with|has)\b/i.test(said) ? `this person: ${low}` : `${/^[aeiou]/i.test(said) ? 'an' : 'a'} ${low}`
}
/** what somebody wears below the belt isn't on a portrait. when it was in the words, the whole person got painted, very small */
const bust = (look: string) => look.replace(/(?:,\s*and|,|\s+and)\s+(?:(?!,|\band\b)[^.])*?\b(?:pants|trousers|jeans|shorts|skirt|leggings|tights|shoes|sneakers|boots|sandals|cleats|socks|waist|hips?|belt|knees?|ankles?)\b/gi, '')
/** two portraits that are close enough to turn into this one */
function portraits(look: string): string[] {
  const { she, he, young } = person(look)
  return she ? ['spanish-teacher', 'track-coach'] : !he ? ['spanish-teacher', 'boy-sweater'] : young ? ['boy-sweater', 'track-captain'] : ['orchestra-director', 'geography-teacher']
}

// the island

const MOST = 2000
const SUN = 'The sun is very low in the upper right, just outside the picture. Rock, walls, roofs, leaves and steps that face right glow in honey, peach and cream with a thin bright edge. What faces left lies in cool shade of navy, plum and deep teal, with long soft shadows. All windows and lanterns are lit.'
/** an island that's played in the evening or at night gets its light from its own lamps */
const DARK: Record<'evening' | 'night', string> = {
  evening: 'The sun is down and the last light is violet and deep blue. Every lamp, lantern, window and fire is on, and each of them throws a warm spot two steps wide on the ground and the walls around it. Everything else lies in navy, plum and teal, and every shape stays easy to see.',
  night: 'All the light comes from the lamps, the windows, the fires and whatever glows, and each of them throws a warm spot two steps wide on the ground and the walls around it. The rest lies in deep navy and plum, and every shape stays easy to see. There is no moon.',
}
// one giant thing out of somebody's words, see big.ts for the ones of a game

/** what gets asked for besides the words. every try costs one generation */
const GIANT = { image_size: { width: 256, height: 256 }, view: 'low top-down', detail: 'highly detailed', no_background: true }
const GIANT_SUN = 'Low warm golden hour sun from the upper right, cool teal and navy shade on the lower left.'
/** what somebody typed, without what the sentence says anyway */
const giantOf = (typed: string) => short(typed).replace(/^(?:an?|the)\s+/i, '').replace(/^giant\s+/i, '').replace(/,?\s+as (?:big|large|tall|high) as (?:an?|the) house$/i, '')
/** the words for it. these are tried on the real painter, so whoever changes them tries them there again */
export const giantSaid = (typed: string, time?: 'evening' | 'night'): string =>
  `One single giant ${giantOf(typed)}, as big as a house. It stands alone and upright, and all of it is in the picture with a little space around it. Seen from the front and a little from above, three quarter view. ${time ? DARK[time] : GIANT_SUN} Painterly dark fantasy pixel art, hard pixels, dark outlines, rich shading, a lot of small worn detail. Nothing around it, no ground, no people, no words.`

const CARE = 'Every surface is painted with care, the way a very good painter finishes a rough sketch.'
const SLABS = 'The floors he walks on stay calm: big slabs in one flat color each, two or three close light colors, thin unbroken joints, no cracks, dots, weeds or loose stones, with a dark line under the curb.'
/** what an island has at its edges by itself. somebody who turned that off doesn't get the words either */
const GROWN = 'The cliffs are broken into ledges with roots and grass hanging over their edges.'
const HOW = 'Painterly pixel art with hard square pixels, rich color and soft plum and teal edges instead of black outlines. Round the island there is only one plain flat bright blue with no water, waves or shadow on it. No people, no words, no letters, no numbers.'
const BLOCKS: Record<string, string> = {
  tower: 'towers', house: 'houses', tree: 'trees', lamp: 'lamp posts', lights: 'strings of lamps', flag: 'flags', banner: 'banner', board: 'notice board', bush: 'bushes', flowers: 'flower beds',
  pier: 'pier', hedge: 'hedges', rock: 'rocks', bench: 'benches', chair: 'chairs', table: 'tables', crate: 'crates', barrel: 'barrels', stall: 'market stall', fountain: 'fountain', fence: 'fences', fire: 'fire',
  floodlight: 'floodlights', screen: 'screen', stairs: 'stairs', dock: 'dock', bridge: 'bridge', stream: 'stream', pool: 'pool', path: 'paths', plaza: 'square', quay: 'landing', hill: 'hills',
}
/** what somebody can stand on */
const FLOORS = ['land', 'hill', 'ledge', 'plaza', 'quay'], LAID = ['plaza', 'patch', 'quay']
/** ground that isn't in the words comes back as flat as it was drawn. a giant wave stood on a beach like that, on sand with stone slabs in its words */
const GROUND: Record<string, [plain: string, said: string]> = {
  'lava ground': ['ground', 'the ground is dark cracked lava rock with ash in its hollows'], stone: ['paving', 'the paving is old and worn, with a little moss in its joints'], 'own ground': ['ground', 'the ground keeps its own color and gets small stones, cracks and soft worn spots'],
  sand: ['sand', 'the sand is real sand with soft ripples, shells and tufts of beach grass'], grass: ['lawns', 'the grass is thick and soft with little flowers in it'],
  moss: ['moss', 'the moss is deep and soft with ferns in it'], dirt: ['earth', 'the earth is trodden, with small stones and weeds along its edges'],
  snow: ['snow', 'the snow lies soft and deep with blue shade in its hollows'], rock: ['rock', 'the bare rock has ledges, cracks and moss in its joints'],
}
const LOW = 'The sun is very low in the upper right, just outside the picture. What faces right glows in honey, peach and cream with a thin bright edge. What faces left lies in cool navy, plum and teal shade with long soft shadows. All windows and lanterns are lit.'
const cap = (s: string) => `${s.slice(0, 1).toUpperCase()}${s.slice(1)}`, listed = (all: string[]) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0] ?? '')
/** one box with a name on it. the painter leaves it a box and paints what's meant somewhere next to it */
const boxed = (b: Piece) => b.kind === 'model' && !!b.name && (!!b.says || (b.parts?.length === 1 && (b.parts[0] as { shape?: string; box?: unknown }).box !== undefined) || (b.parts?.length === 1 && (b.parts[0] as { shape?: string }).shape === 'box'))
/** the color somebody gave it, when that's a word */
const plain = (b: Piece) => { const c = (b as { color?: unknown }).color ?? (b.parts?.[0] as { color?: unknown } | undefined)?.color; return typeof c === 'string' && /^[a-z]+$/.test(c) ? `${c} ` : '' }

/** PixelLab says no to more than 500 letters about one picture. a drawing with a lot on it names too many things, so the last ones go */
function shorter(use: string, most = 500): string {
  const cut = use.indexOf('edge to edge. '), start = use.slice(0, cut), mark = 'edge to edge. ', rest = use.slice(cut + mark.length), stay = ' stay in the same place', at = rest.indexOf(stay)
  if (cut < 0 || at < 0) return use
  const names = rest.slice(0, at).split(', '), end = rest.slice(at + stay.length)
  while (use.length > most && names.length > 3) {
    names.pop()
    use = `${start}${mark}${names.join(', ')} and everything else${stay}${end}`
  }
  return use
}

/** the words that worked on the real painter. a drawing it has to line up with gets colored in, and a rough sketch gets painted. whoever changes them tries them there again */
const SKETCH = {
  guide: 'a quick rough sketch by somebody who cannot draw. Take from it only roughly where things are. Its shapes, its colors, its flat surfaces and its proportions are all wrong. Paint everything new, in your own better shapes, bigger, richer and with real volume.',
  like: 'a finished island in the same game by the same painter. The new picture has the same quality: the same brush strokes, pixel size, camera angle, warm light, strong colors, big things full of detail, worn stone and thick plants. Do not copy its houses or its layout.',
  is: (when: string) => `A finished hand painted island for a dark fantasy adventure game ${when}, seen from high above at an angle, the same camera angle as the other islands.`,
  floors: 'Every floor is flat and wide and easy to walk on, and ways and wide stairs connect them. A person is as tall as a door, about 24 pixels.',
  sun: 'The sun is very low in the upper right. What faces it glows in honey, peach and cream with a thin bright edge, what faces left lies in cool navy, plum and teal shade with long soft shadows.',
  full: 'Every surface is full of small worn detail, nothing is plain or empty.',
  how: 'Painterly pixel art with hard square pixels, rich color, soft plum and teal edges. Round the island only plain flat bright blue, no water, no waves. No people, no words.',
}
const whenOf = (time?: 'evening' | 'night') => (time === 'night' ? 'at night' : time === 'evening' ? 'late in the evening' : 'at golden hour')
/** the drawing is only a sketch, and it goes there rough, because a clean one gets traced. what counts are the words. when there's room left it fills up with what stands on the drawing and what that's made of */
function sketched(a: Ask, guide: Bytes): Order['body'] {
  const plan = a.plan!, over = (text: string) => [...text].length - MOST, light_ = `${plan.time ? DARK[plan.time] : SKETCH.sun} ${SKETCH.full}`
  const all = (look: string, floors: string) => [`${SKETCH.is(whenOf(plan.time))} ${look}`, floors, light_, SKETCH.how].filter(Boolean).join('\n\n')
  const boxes = wholes(plan as unknown as Plan).filter((o) => !isHole(o.block) && o.who.length === 1 && boxed(o.block as unknown as Piece)).map((o) => o.name!), named = [...new Set(boxes)].slice(0, 3)
  const more = [...(named.length ? [`The plain box${named.length > 1 ? 'es' : ''} in the sketch ${named.length > 1 ? 'are' : 'is'} the ${listed(named)}.`] : [])]
  let text: string | undefined, long = 0
  for (const words of shrinks(short(a.words.text.ISLAND))) {
    let look = `${short(words)}.${wished(a)}`.trim()
    // the short sentence about the floors goes before anything somebody wrote himself
    const floors = [SKETCH.floors, 'Every floor is flat and wide and easy to walk on.'].find((f) => over(all(look, f)) <= 0)
    long ||= over(all(look, ''))
    if (!floors) continue
    for (const m of more) if (over(all(`${look} ${m}`, floors)) <= 0) look = `${look} ${m}`
    const rest: string[] = [], said = () => (rest.length ? `${look} ${cap(rest.join(', '))}.` : look)
    for (const x of besides(plan as unknown as Plan, look)) { rest.push(x); if (over(all(said(), floors)) > 0) rest.pop() }
    text = all(said(), floors)
    break
  }
  if (!text) throw new Cant(`That's ${Math.max(long, 1)} letters too long for the painter.`)
  return { description: text, image_size: size(guide), no_background: false, reference_images: [along(a.rough(guide), SKETCH.guide), ...OURS.island.map((n) => along(a.ours(n), SKETCH.like))] }
}

/** one square of a painting that's there already, painted again from close up. it hears by name what stands in it and what that's made of */
export function closeOrder(part: string, png: Bytes, on: On, { time, wish, round = 1, n = 0 }: { time?: 'evening' | 'night'; wish?: string; round?: number; n?: number } = {}): Order {
  const from = `Paint this piece of an island as finished, very detailed pixel art, as rich as the best hand painted game, seen from above at an angle ${whenOf(time)}:`
  const to = `${time ? 'Only the lamps, windows and fires are warm, the rest lies in navy, plum and teal, and every shape stays easy to see. ' : ''}Everything gets painted new with many shades of every color and thin dark plum edges, nothing stays flat. Keep every shape, size and place, add nothing big, and keep the plain flat blue the way it is. No people, no words.`
  const said = wish?.trim() ? ` ${wanted(wish)}` : ''
  return { part, route: 'edit-image-pixen', price: 1, body: { image: base64(png), description: fits(`${from} ${squareSaid(on, 1000 - from.length - to.length - said.length - 2)}${said} ${to}`, 1000), no_background: false, seed: 41 + n + (round - 1) * 100 } }
}

function island(a: Ask): Order['body'] {
  const guide = a.file('guide.png'), blocks = a.plan?.blocks ?? []
  if (!guide || !blocks.length) throw new Cant('There is no drawing of this island yet.')
  if (!a.plan?.exact) return sketched(a, guide)
  // on a beach or a lawn nobody laid a floor of stone
  const open = blocks.some((b) => ['land', 'hill', 'ledge'].includes(b.kind)) && !blocks.some((b) => LAID.includes(b.kind))
  const tops = open ? [...new Set(blocks.filter((b) => FLOORS.includes(b.kind)).map((b) => groundOf(b.top, a.plan?.nature)))].map((t) => GROUND[t]).filter(Boolean) : []
  const ground = tops.length ? `${cap(tops.slice(0, 2).map(([, said]) => said).join(', and '))}.` : '', paths = blocks.some((b) => b.kind === 'path') ? 'The paths are worn smooth, with small stones along their edges.' : ''
  // whole things and none of their parts: a keyboard, and not 24 keys
  const whole = wholes(a.plan as unknown as Plan).filter((o) => !isHole(o.block))
  const boxes = open ? [...new Set(whole.filter((o) => o.who.length === 1 && boxed(o.block as unknown as Piece)).map((o) => o.name!))].slice(0, 3) : [], grey = boxes.length === 1 ? plain(blocks.find((b) => b.name === boxes[0])!) : '', meant = boxes.length ? `The plain ${grey}box${boxes.length > 1 ? 'es are' : ' is'} the ${listed(boxes)}.` : ''
  const time = a.plan?.time, when = whenOf(time)
  // a floor with a drawing or squares on it is the drawing, and old cracked stone stays cracked. neither of them is calm
  const drawn = blocks.some((b) => LAID.includes(b.kind) && (b.art || b.pattern)), broken = /\b(crack\w*|moss\w*|ruin\w*|broken|weed\w*|overgrown|crumbl\w*|rubble)\b/i.test(a.words.text.ISLAND)
  const slabs = [broken || drawn ? '' : SLABS, drawn ? 'Every square, line and drawing on a floor stays where it is, with the same number of squares.' : ''].filter(Boolean).join(' ')
  const all = (look: string, sun: string, ...care: string[]) => [`A finished hand painted picture of the island in the layout guide, ${when}, seen from high above at an angle. ${look}`, time ? DARK[time] : sun, care.filter(Boolean).join(' '), HOW].join('\n\n')
  // a letter is a letter, also the ones that take up two places in here
  const over = (text: string) => [...text].length - MOST
  // the rock is what the island is made of, and what hangs over its edges too
  const nature = natureOf((a.plan ?? { blocks: [] }) as unknown as Plan), care = `${CARE} ${nature.cliffs}`, hangs = nature.edge === 'lawn' ? GROWN : ''
  const grown = (look: string) => (a.plan?.edges === 'bare' ? [] : [all(look, SUN, care, hangs, ground, paths, meant), all(look, LOW, care, hangs, ground, paths, meant)])
  const ways = (look: string) => (open ? [...grown(look), all(look, SUN, care, ground, paths, meant), all(look, LOW, care, ground, paths, meant), all(look, LOW, care, ground, meant), all(look, LOW, care, ground), all(look, LOW, care)] : [all(look, SUN, care, slabs), all(look, LOW, care, slabs), all(look, LOW, care)])
  // whoever answered every question said more than the painter reads, so the words get shorter by themselves
  let text: string | undefined, long = 0
  for (const words of shrinks(short(a.words.text.ISLAND))) {
    const all_ = ways(`${short(words)}.${wished(a)}`.trim())
    long ||= over(all_.at(-1)!)
    if ((text = all_.find((w) => over(w) <= 0))) break
  }
  if (!text) throw new Cant(`That's ${Math.max(long, 1)} letters too long for the painter.`)
  const names = [...new Set((open ? whole.map((o) => (o.name ? front(bareName(o.name)) : o.block.name ? '' : BLOCKS[o.block.kind])) : blocks.map((b) => (b.name ? b.name : BLOCKS[b.kind]))).filter(Boolean))], keep = names.join(', ')
  const small = blocks.filter((b) => !b.name && !FLOORS.includes(b.kind)).map((b) => (b.of === 'palm' ? 'palm trees' : BLOCKS[b.kind])).filter(Boolean), often = [...new Set(small)].sort((a, b) => small.filter((s) => s === b).length - small.filter((s) => s === a).length)
  const floors = open ? listed([...tops.map(([plain]) => plain), 'cliffs', ...often.slice(0, 7), ...(boxes.length ? ['boxes'] : []), 'walls']) : blocks.some((b) => FLOORS.includes(b.kind)) ? 'cliffs, lawns and walls' : 'surfaces'
  return {
    description: text, image_size: size(guide), no_background: false,
    reference_images: [
      along(guide, `layout guide, a rough plan of the same place in plain blocks of color. The finished painting has to line up with it exactly, edge to edge. ${keep.slice(0, 1).toUpperCase()}${keep.slice(1)} stay in the same place, in the same shape and at the same size, with the light and the shadows where they are. Its plain ${floors} are only placeholders, so paint every one of them in full detail.`),
      along(a.ours('island'), 'another island in the same game by the same painter. Match its brush strokes, its pixel size, its soft edges, its warm light and its richness. Do not copy its houses or its layout.'),
      ...(time ? [] : [along(a.ours('evening'), 'the light in the same game. Take the warm peach and honey sun and the teal and navy shadows from here. Do not copy anything else in it.')]),
      along(a.ours('sea'), 'the painted sea that lies around this place in the game. Match its brush strokes, its rich texture and its navy, teal and peach colors, so both look like one painting. Do not paint any sea in the new picture.'),
    ].map((r) => ({ ...r, usage_description: shorter(r.usage_description) })),
  }
}

/** how big everything is in the game this map has */
export const sizesOf = (file: Ask['file']): Sizes => sizesIn(SCENES.map((n) => { const b = file(n); return b && new TextDecoder().decode(b) }))
/** the things that go on a sheet. the second time it's only the ones somebody wasn't happy with, and the others stay the way they are */
export const some = (things: Thing[], only?: string[]) => (only?.length ? things.filter((t) => only.includes(t.name)) : things)
/** what the rest of a round costs, when some of it never came back */
export function restOf(job: { only?: string[]; pictures: { part: string }[] }, things: Thing[], sizes: Sizes): number {
  const want = some(things, job.only), many = (n: string) => job.pictures.filter((p) => p.part === n).length, rest = little(want, sizes)
  return (rest.some((t) => !many(t.name)) ? costs('things', rest) : 0) + bigOnes(want, sizes).reduce((n, b) => n + Math.max(0, TRIES - many(b.name)), 0)
}
/** every place on the sheet gets used, so most things come in a few versions. these are their names in the order they come back */
export function sheet(things: Thing[]): string[] {
  const at = (name: string) => things.findIndex((t) => t.name === name)
  return Array.from({ length: tall(things) ? 16 : 64 }, (_, i) => things[i % things.length].name).sort((a, b) => at(a) - at(b))
}

/** the requests for one round of a kind */
export function orders(kind: Kind, a: Ask): Order[] {
  const { text, things } = a.words, wish = wished(a), later = ((a.round ?? 1) - 1) * 100
  const one = (route: string, body: Order['body'], part = '1', price = PRICE[kind]): Order => ({ part, route, body, price })
  const need = (name: string, say: string) => { const b = a.file(name); if (!b) throw new Cant(say); return b }
  switch (kind) {
    case 'island': return [one('generate-image-v2', island(a))]
    case 'giant': {
      if (!giantOf(a.giant ?? '')) throw new Cant('Nobody said yet what it is.')
      return [one('create-image-pixen', { description: fits(giantSaid(a.giant!, a.plan?.time), 2000), ...GIANT, seed: 21 + later }, 'giant/1')]
    }
    case 'game': {
      const guide = need('drafts/stage-guide.png', 'There is no drawing of this place yet.'), sky = light(text.GAME), lies = floorIn(a.file('tool/stage.json'))
      const words = (no: string[]) => `${text.GAME}${wish}${lies.says}\n\n${sky.is} The floor and everything somebody walks past are calm, so small characters in front of them are easy to see. Painterly pixel art with hard pixels, dark outlines, a limited ${sky.colors} palette, rich shading and a lot of small detail. No people, ${beasts(text.GAME)}, ${no.map((n) => `no ${n}, `).join('')}no words, no letters, no numbers.`
      const no = left(a.words, lies.of)
      while (no.length && words(no).length > 2000) no.pop()
      return [one('generate-image-v2', {
        description: fits(words(no), 2000), image_size: BIG, no_background: false,
        reference_images: [
          along(guide, 'layout guide. Keep every part exactly where it is and the same size, and keep all the straight edges straight and level. It is only flat blocks of color, so repaint all of it in full detail.'),
          along(a.ours('place'), 'another place in the same game. Match its pixel size, outlines, shading and amount of detail. Do not copy anything in it.'),
          ...(sky.like ? [along(a.ours('evening'), sky.like)] : []),
        ],
      })]
    }
    case 'things': {
      const want = some(things, a.only), sizes = sizesOf(a.file), those = little(want, sizes), big = bigOnes(want, sizes), say = (side: RegExp) => those.filter((t) => side.test(t.look)).length * 2
      if (!want.length) throw new Cant('There is nothing to paint yet.')
      // a place is mostly seen a little from above, and then its things are too. but on a beginner's sheet every line said "from the side", the two fought about it and his board came back slanted
      const above = /\bfrom above\b/i.test(text.GAME) ? say(/\bfrom (?:the|its|their|his|her|one|a) side\b/i) <= those.length : say(/\bfrom (?:high |right |straight )?above\b/i) > those.length
      // a team on a field is people, and then the painter can't be told to leave them out
      const from = above ? 'from the front and a little from above' : 'straight from the side', team = tall(those), flat = those.some((t) => ['flat', 'points'].includes(lies(t) ?? ''))
      const own = big.flatMap((b) => papers(b).map(({ w, h, to }, n): Order => ({ ...one('create-image-pixen', {
        description: fits(saidOf(b, `${heard(b.name, b.look)}${['flat', 'points'].includes(lies(b) ?? '') ? ', lying flat and level' : ''}`, from, light(text.GAME).is, wish, PEOPLE.test(b.look)), 2000),
        image_size: { width: w, height: h }, detail: 'highly detailed', no_background: !b.whole, seed: 5 + n + later,
      }, `${b.name}/${n + 1}`, 1), ...(b.whole && { whole: true as const }), ...(to && { to }) })))
      return [...(those.length ? [one('create-1-direction-object', {
        description: `Things for a game at sunset, each one alone and whole, seen ${from}, filling its space.${flat ? ' Long things that lie there are level from the left edge to the right edge and never slanted, even when that leaves half of their space empty.' : ''}${wish} The low golden sun is at the upper right: everything facing right has a bright peach and cream edge, the left side falls into teal and navy shade. Clean pixel art with crisp dark outlines, rich warm colors, careful shading and a lot of small detail. No ground, no shadow around it, no background, no words, no letters, no numbers${team ? '' : ', no people'}.`,
        size: team ? 64 : 42, view: from === 'straight from the side' ? 'sidescroller' : 'top-down',
        item_descriptions: sheet(those).map((n) => those.find((t) => t.name === n)!).map((t) => `${heard(t.name, t.look)}${lies(t) === 'points' ? ', lying flat and level' : ''}`),
      }, '1', costs(kind, those))] : []), ...own]
    }
    case 'moves': {
      if (!a.move || !a.still) throw new Cant('Nobody wrote down yet what it does.')
      return [moveOrder(a.move, base64(a.still), size(a.still).width, { cast: [], above: /\bfrom above\b/i.test(text.GAME), round: a.round, wish })]
    }
    case 'host': {
      const look = short(text.HOST), { her } = person(look)
      return [one('create-character-pro', { description: `${somebody(look).replace(/^(an?|the) /, '')}${holds(look) ? '' : `, standing relaxed with arms at ${her} sides`}${a.wish ? `.${wish}` : ''}`, method: 'create_with_style', image_size: { width: 80, height: 80 }, view: 'high top-down', template_id: 'mannequin', style_character_id: a.person ?? '(our style, which gets sent first)', no_background: true })]
    }
    case 'breathing': return WAYS.map((way) => {
      const look = short(text.HOST), still = base64(need(`drafts/host/${way}.png`, 'There is nobody to breathe yet.'))
      // from behind, what's on the front of the clothes ended up on their back when the words named it
      const who = way.startsWith('north') ? 'seen from behind, so only the hair and the plain back of the clothes show' : somebody(look)
      return one('animate-pixminimax', { first_frame: still, last_frame: still, description: `stands in one spot and waits: the chest slowly rises and falls with breathing, the eyes blink once, both feet stay planted the whole time and the body does not travel.${wish}`, frame_count: 8, direction: way, view: 'high top-down', no_background: true, subject_description: `a small cartoon person, ${who}`, initial_pose: `standing upright with both feet on the ground${holds(look) ? '' : ' and the arms at the sides'}` }, way)
    })
    case 'busy': {
      const look = short(text.HOST), still = base64(a.onto(need('drafts/host/south.png', 'There is nobody to wait yet.'), 132, 26, 52)), does = short(text.WAITING).replace(/^(she|he|they)\s+/i, '')
      return [one('animate-pixminimax', { first_frame: still, last_frame: still, description: `${does}, then puts everything away and stands still again exactly like at the start. it stays in the same spot and keeps facing the viewer.${wish}`, frame_count: 24, direction: 'south', view: 'low top-down', no_background: true, subject_description: `a small cartoon person, ${somebody(look)}`, initial_pose: `standing upright facing the viewer${holds(look) ? '' : ' with the arms at the sides'}` })]
    }
    case 'face': return [1, 2].map((n) => {
      const look = short(text.HOST), base = portraits(look)[n - 1], now = person(look), was = /^(spanish|track-coach)/.test(base) ? 'her' : 'him'
      return one('edit-image-pixen', { image: base64(a.ours(`face-${base}`)), description: fits(`Turn ${was} into ${somebody(bust(look))}. ${now.she ? 'She holds' : now.he ? 'He holds' : 'They hold'} nothing. Only the head and the shoulders are in the picture, as big as they are now.${wish} Keep the same size, the same place, the same dark outline and the same light.`, 1000), seed: 10 + n + later, no_background: true }, String(n))
    })
    case 'cover': return [1, 2].map((n) => {
      const words = `${short(text.COVER)}.${wish} It fills the whole picture evenly from edge to edge, with the same brightness over the whole picture. Detailed pixel art, warm low sun from the right, deep teal shadows on the left sides, crisp square pixels, rich natural colors. No sky, no horizon, no people, no hands, no words, no letters, no numbers.`
      return one('create-image-pixen', { description: fits(words, 2000), image_size: QUICK, detail: 'highly detailed', no_background: false, seed: 4 + n + later }, String(n))
    })
    case 'trophy': {
      const it = short(text.TROPHY).replace(/^a trophy of /i, '')
      return [one('create-1-direction-object', {
        description: `small keepsakes from a game about a high school on an island coast, each one alone, seen straight from the front, the whole thing visible with a little empty space around it.${wish} Pixel art with a clean dark outline, rich shading and warm evening light from the upper right. No words, no letters, no numbers.`,
        item_descriptions: Array(16).fill(`a trophy of ${it[0].toLowerCase()}${it.slice(1)}, on a low round dark wooden base`),
        view: 'sidescroller',
        style_images: ['apple', 'stamp', 'torch', 'crest'].map((n) => base64(a.ours(`keepsake-${n}`))),
      })]
    }
  }
}

/** the pictures of one of our hosts, sent once and for almost nothing, so everybody who comes later is painted the same way */
export const STYLE_PRICE = 0.25
export const styleOrder = (ours: Ask['ours']): Order => ({
  part: 'style', route: 'create-character-v3', price: STYLE_PRICE,
  body: {
    description: 'older man in a white polo shirt and khaki trousers, the style for everybody else in this game', name: 'the style of the hosts', view: 'high top-down', template_id: 'mannequin', no_background: true,
    reference_image: base64(ours('person-south')),
    direction_images: Object.fromEntries(WAYS.slice(1).map((w) => [w, base64(ours(`person-${w}`))])),
  },
})

/** the way the painter hears what's wrong with one thing */
export function fixed(why: string): string {
  const now = turned(bare(why))
  return now ? `${now[0].toUpperCase()}${now.slice(1)}.` : `This is wrong: ${bare(why)}. Fix that.`
}
/** a small change to one picture, which costs one generation instead of a whole new round. alone is a thing with nothing behind it, and not a piece of a painting */
export function editOrder(png: Bytes, why: string, alone = true): Order {
  return { part: '1', route: 'edit-image-pixen', price: 1, body: { image: base64(png), description: `${fixed(why)} Keep everything else the way it is, with the same size, the same place, the same dark outline, the same colors and the same light.`, no_background: alone } }
}
