// the questions under the words. somebody answers them one after the other, and the text writes itself out of the answers
import type { Plan } from '../blocks/plan.ts'
import { bare, gone, isMany, missing, named, question, says, seen, sentence } from './first.ts'
import { isFigure, onlyBox } from './lessons.ts'
import { answered, dull, pageLine, type Sight } from './look.ts'
import { lineFor } from './moves.ts'
import { told, unsaid, type Stage } from './stage.ts'
import { lies, PEOPLE, type Part } from './words.ts'

export interface Question {
  /** what gets asked, big */
  ask: string
  /** an answer that would work, light in the empty field */
  like: string
  /** which one it is, so somebody can go past it */
  id: string
  /** the thing on the drawing that lights up */
  name?: string
  /** the line the painter would get about it right now */
  line?: string
  /** it can stay open, there's always one more */
  loose?: boolean
  /** why it's asked, when something is missing without it */
  must?: string
  /** what the painter needs there, or gets wrong without it */
  why?: string
  /** the words with the answer in them */
  put(text: string, reply: string): string
}

const upper = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1)
const lower = (s: string) => (/^(A|An|The|It|They|He|She|Two|Three|Some|With|Made|Full|Has|Have|Is|Are|In|On|Big|Small)\b/.test(s) ? s.slice(0, 1).toLowerCase() + s.slice(1) : s)
/** what somebody typed, without the dot at the end and in small letters at the front */
export const tidied = (s: string) => lower(s.replace(/\s+/g, ' ').trim().replace(/[.!?,;:\s]+$/, ''))
const add = (text: string, more: string) => `${text.trim()}${text.trim() ? ' ' : ''}${more}`
const verb = /^(is|are|was|has|have|looks?|stands?|hangs?|lies|lie|comes?|goes|go|glows?|shines?|leans?|holds?|turns?|moves?|sits?|runs?|smells?|flies|fly)\b/

/** an answer about one thing, as the next sentence after the one it's in */
export function described(text: string, plan: Plan, name: string, reply: string): string {
  const said = tidied(reply)
  if (!said) return text
  const all = text.split(/(?<=[.!?])\s+/).filter(Boolean)
  let at = all.findIndex((x) => says(x, name))
  if (at < 0) { all.push(sentence(plan, name)); at = all.length - 1 }
  const s = seen(plan).find((x) => x.name === name), many = !!s && (s.many > 1 || isMany(name)), called = named(plan, name), alone = !/ are .*(,| and )/.test(all[at])
  // "There is only one pot." belongs to the sentence in front of it
  const after = /^There is only one /.test(all[at + 1] ?? '') ? at + 1 : at
  const last = new RegExp(`(${called.split(' ').at(-1)!.replace(/[^\p{L}\p{N}]/gu, '.')})\\.$`, 'iu')
  if (/^(with|made|of|full|on|in|under|over|from|that)\b/.test(said) && alone && last.test(all[at])) { all[at] = all[at].replace(last, `$1 ${said}.`); return all.join(' ') }
  // "a red house with a round door" takes the place of "a house"
  const own = /^(an?|the|one)\s/.test(said) && !many && says(said, name) && alone ? all[at].replace(new RegExp(`\\b(an?|the)\\s+${called}(?=\\.)`, 'i'), said) : all[at]
  if (own !== all[at]) { all[at] = own; return all.join(' ') }
  // "silver benches" is something it has, and "red and round" is how it is
  const has = !/^(an?|the)\s/.test(said) && isMany(said) && !says(said, name)
  const who = alone ? (many ? 'they' : 'it') : question(plan, name).replace(/^What do(es)? the (.*) look like\?$/, 'the $2')
  const more = /^(it|they|there|its|their|the)\b/.test(said) ? said : verb.test(said) ? `${who} ${said}` : /^(with|made|full)\b/.test(said) ? `${who} ${many ? 'are' : 'is'} ${said.replace(/^with\b/, 'there with')}` : `${who} ${has ? (many ? 'have' : 'has') : many ? 'are' : 'is'} ${said}`
  all.splice(after + 1, 0, `${upper(more)}.`)
  return all.join(' ')
}

/** an answer that works for a thing, out of what it's called. nobody makes a tuba out of dark wood */
const FITS: [RegExp, string][] = [
  [/\b(tubas?|horns?|trumpets?|trombones?|saxophones?|bells?|gongs?|cymbals?)\b/, 'shiny brass with a few dents'], [/\b(pots?|pans?|kettles?|cauldrons?)$/, 'dark copper with two handles'], [/\bdrums?\b/, 'red with a silver rim'],
  [/\b(guitars?|violins?|cellos?|ukuleles?|pianos?|organs?)\b/, 'dark red wood with gold strings'], [/book|\b(diary|dictionary)\b/, 'thick, with a red leather cover'], [/\b(robots?|machines?|engines?|cranes?|gears?|clocks?)\b/, 'rusty steel with brass screws'],
  [/\b(bus|buses|cars?|trucks?|trains?|planes?|rockets?|canoes?)\b|boats?\b|ships?\b/, 'white with a red stripe and round windows'], [/\b(tents?|curtains?|flags?|sails?|cloths?|pillows?)\b/, 'thick cloth with red and cream stripes'], [/\b(computers?|screens?|monitors?|laptops?|phones?|cameras?)\b/, 'gray, with a screen that glows green'],
  [/cake|\b(pies?|donuts?|bread|burgers?|pizzas?|cookies?|sandwich|sandwiches)\b/, 'golden brown with pink icing'], [/\b(flasks?|beakers?|bottles?|jars?|tubes?|glass|glasses|aquariums?)\b/, 'clear glass with green water in it'], [/\b(bones?|skulls?|skeletons?|tooth|teeth|shells?)\b/, 'smooth and pale with small cracks'],
  [/\b(trophy|trophies|cups?|medals?|crowns?|stars?)\b/, 'bright gold with a red stone in it'], [/\b(statues?|pillars?|arch|arches|towers?|castles?|temples?|walls?|globes?)\b/, 'old gray stone with moss on it'], [/\b(dragons?|dinosaurs?|lizards?|frogs?|turtles?)\b/, 'dark green with yellow spikes'],
  [/\b(cats?|panthers?|dogs?|bears?|horses?|birds?|eagles?|owls?|fish|whales?|sharks?)\b/, 'painted teal with thick black lines'], [/ball/, 'orange leather with black lines'], [/\b(chairs?|tables?|desks?|bench|benches|shelf|shelves|crates?|box|boxes|ladders?|cabinets?|doors?)\b/, 'dark wood with a gold edge'],
]
const LIKE: Record<string, string> = { plaza: 'big cream tiles', patch: 'short green grass', path: 'light sand with stones', tree: 'dark green with red apples', lights: 'warm lamps on a black wire', lamp: 'black iron with a warm light', stream: 'clear blue water over stones', pool: 'clear blue water', fence: 'low and made of dark wood', house: 'red brick with a gray roof', roof: 'striped in plum and gold' }
const fits = (name: string) => FITS.find(([r]) => r.test(name.toLowerCase()))?.[1] ?? 'dark red with a gold edge'

/** about the island as it's on the picture: the big thing of the idea first, and the answer goes into the line that's there */
function onIsland(text: string, plan: Plan, at: Sight): Question[] {
  return dull(at, text).map((s) => { const line = pageLine(at, s); return { id: s.name, name: s.name, ask: question(plan, s.name), like: s.colors.length ? `${s.colors.slice(0, 2).join(' and ')}, with ...` : LIKE[s.kind] ?? fits(s.name), line, put: (t, r) => t.replace(line, () => answered(at, s, r, (start) => described(start, plan, s.name, r))) } })
}
function island(text: string, plan: Plan | null): Question[] {
  if (!plan || !text.trim()) return []
  const all = seen(plan)
  const of = (name: string, must?: string): Question => {
    const s = all.find((x) => x.name === name)
    return { id: name, name, ask: question(plan, name), like: LIKE[s?.kind ?? ''] ?? fits(name), must, why: s && onlyBox(plan, s) ? "It's a box, so say more." : 'What is it made of?', put: (t, r) => (r.trim() ? described(t, plan, name, r) : must ? add(t, sentence(plan, name)) : t) }
  }
  return [...missing(plan, text).map((n) => of(n, gone(plan, n))), ...bare(plan, text).map((n) => of(n))]
}

/** one question of a list that's always the same. it's done when has finds it in the words */
const step = (id: string, ask: string, like: string, why: string, has: RegExp, put: Question['put']): Question & { has: RegExp } => ({ id, ask, like, why, has, put })
const there = (where: string) => (t: string, r: string) => { const s = tidied(r); return s ? add(t, /^(it|there|the)\b/.test(s) ? `${upper(s)}.` : `${where} ${/^(two|three|four|five|six|seven|many|some|a few|rows)\b/.test(s) || isMany(s) ? 'are' : 'is'} ${s}.`) : t }

const PLACE = [
  step('kind', 'What kind of place is it?', 'a big gym with a high ceiling', 'The painter never saw our school.', /\S/, (t, r) => (tidied(r) ? add(`${upper(tidied(r))}, seen from the front and a little from above.`, t) : t)),
  step('back', "What's at the back?", 'a long wall with three windows', 'A window lets the sun in.', /\b(back|behind)\b/i, there('At the back')),
  step('left', "What's on the left?", 'a shelf full of balls', 'What color is it?', /\bleft\b/i, there('On the left')),
  step('right', "What's on the right?", 'a door with a round window', 'Leave out what moves later.', /\bright\b/i, there('On the right')),
  // shadows that come from nothing are what went wrong on every floor
  step('floor', 'What does the floor look like?', 'light wood with white lines', 'Keep it calm, everybody walks there.', /\b(floor|ground)\b/i, (t, r) => { const s = tidied(r).replace(/^(there('s| is) )?no (floor|ground)\b[,.]?\s*(it's |there('s| is) )?(just |only |but )?/, ''); if (s && s !== tidied(r)) return add(t, `The ground is ${s}, even and empty, without dark shadows.`); return s ? add(t, /^(it|the)\b/.test(s) ? `${upper(s.replace(/^it\b/, 'the floor'))}.` : verb.test(s) ? `The floor ${s}.` : `The floor is ${s}, even and empty, without dark shadows.`) : t }),
  step('sun', 'Where does the sun come in?', 'through the windows at the back', 'At night works too.', /\b(sun|sunlight|sky|evening)\b|\b(at|by) night\b/i, (t, r) => {
    const s = tidied(r).replace(/^(it comes( in)?|it's|it is|from)\s+/, '')
    if (!s) return t
    if (/\bnight\b|\bmoon/.test(s)) return add(t, 'It is late at night, and only the lamps are on.')
    if (/^(no|none|nowhere|nope|never|not|it doesn't|there('s| is) no)\b|^(only )?(the )?lamps?\b/.test(s)) return add(t, 'There is no sun in here, only lamps.')
    return add(t, `Warm evening sun comes in ${/^(through|over|under|between|from|at|on)\b/.test(s) ? s : `through ${s}`}.`)
  }),
]
/** there's no floor on a beach */
const OUTSIDE = /\b(outside|outdoors?|beach|sea|ocean|sky|water|waves?|field|park|garden|forest|woods|street|yard|roof|lake|river|mountains?|islands?|desert|stadium|track|harbor|dock)\b/i
const WAITS = /\s*\bWhile (?:she|he|they)?(?:'s|'re| is| are)?\s*waiting\b/i
/** what the host does with nobody there always stands at the end, so everything else goes in front of it */
const before = (text: string, more: string) => { const at = text.search(WAITS); return at < 0 ? add(text, more) : `${add(text.slice(0, at), more)} ${text.slice(at).trim()}` }
/** she looks and they look, he has and they have */
const their = (text: string, does: string, do_: string) => (/\b(woman|girl|lady|she|her)\b/i.test(text) ? `She ${does}` : /\b(man|boy|guy|he|his)\b/i.test(text) ? `He ${does}` : `They ${do_}`)
const FACE = /\b(smiles?|grins?|frowns?|eyes|eyebrows|cheeks|freckles|nose|mouth|teeth|face|chin|dimples)\b/i
const PERSON = [
  step('who', 'Who is it?', 'a tall sailor with a purple hat', 'Say age, hair and skin.', /\S/, (t, r) => (tidied(r) ? add(`${upper(tidied(r))}.`, t) : t)),
  step('wears', 'What are they wearing?', 'a yellow rain coat and green boots', 'Say a color for everything.', /\b(wear\w*|jacket|shirt|t-shirt|coat|dress|pants|apron|hoodie|sweater|uniform|suit|vest|skirt|jersey|costume|overalls|\w+suit|sweatshirt)\b/i, (t, r) => {
    const s = tidied(r).replace(/^(he|she|they)\s+wears?\s+/, '').replace(/^(wearing|wears|in)\s+/, ''), all = t.split(/(?<=[.!?])\s+/)
    if (!s) return t
    all[0] = `${(all[0] || 'Somebody').replace(/[.!?]$/, '')}, wearing ${s}.`
    return all.join(' ')
  }),
  step('face', "What's their face like?", 'a big friendly smile', 'Say it if they smile.', /\b(smil\w*|grin\w*|laugh\w*|frown\w*|serious|friendly|grumpy|face|eyes|cheeks|freckles|mouth|teeth)\b/i, (t, r) => {
    const s = tidied(r).replace(/^(has|have|with|looks?|is|are)\s+/, '')
    // "friendly" is how somebody looks, and "a big smile" is something they have
    return s ? before(t, /^(he|she|they|it|their|his|her)\b/.test(s) ? `${upper(s)}.` : `${/^\w+ing\b/.test(s) ? their(t, 'is', 'are') : FACE.test(s) ? their(t, 'has', 'have') : their(t, 'looks', 'look')} ${s}.`) : t
  }),
  step('waits', 'What do they do while they wait?', 'they wind up a rope and hang it back', 'It ends the way it starts.', /\bwhile (?:she|he|they)?(?:'s|'re| is| are)?\s*waiting,?\s+(?:\S+\s+){4}\S/i, (t, r) => {
    const s = tidied(r), rest = t.replace(/\s*\bWhile (?:she|he|they)?(?:'s|'re| is| are)?\s*waiting\b[^.]*\.?\s*$/i, '')
    return s ? add(rest, `While waiting, ${/^(he|she|they)\b/.test(s) ? s : `they ${s}`}.`) : t
  }),
]
const COVER = [
  step('what', 'What fills the screen first?', 'the orange leather of a basketball', 'It opens like two doors.', /\S/, (t, r) => { const s = tidied(r); return s ? add(t, `${upper(s)}, seen from very close, so it fills the whole picture.`) : t }),
  step('around', 'What else lies on it?', 'two black lines and a silver chain', 'No sky, because it fills everything.', /\bon it\b|\ball over\b|\b(covered|filled) with\b|^(?:\S+\s+){20}\S/i, (t, r) => { const s = tidied(r); return s ? add(t, /^(it|there|the)\b/.test(s) ? `${upper(s)}.` : `On it ${/ and |,/.test(s) || /^(two|three|four|five|six|many|some|a few)\b/.test(s) || isMany(s) ? 'are' : 'is'} ${s}.`) : t }),
]
const TROPHY = [step('what', 'What do you win?', 'a small gold pot with a lid', "It's tiny on the shelf.", /\S/, (t, r) => tidied(r) || t)]

/** what somebody calls the next thing, the way it goes into the words */
const calls = (r: string) => tidied(r).replace(/^(a|an|the|some)\s+/i, '').replace(/[^\p{L}\p{N} _-]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 40)
/** there's one with that name already, and two pictures can't have the same one */
export const twice = (text: string, reply: string) => { const same = (s: string) => s.trim().toLowerCase().replace(/[\s_-]+/g, ' '), name = same(calls(reply)); return !!name && text.split('\n').some((l) => same(l.split(':')[0]) === name) }

function things(text: string): Question[] {
  const rows = text.split('\n').map((l) => l.trim()).filter(Boolean), open = rows.find((l) => /^[^:]{1,40}:?\s*$/.test(l))
  if (open) {
    const name = open.replace(/:?\s*$/, ''), who = PEOPLE.test(name.replaceAll('_', ' ')), many = isMany(name.replaceAll('_', ' '))
    return [{ id: `look ${name}`, ask: `What do${many ? '' : 'es'} the ${name.replaceAll('_', ' ')} look like?`, like: who ? 'a girl in a red shirt, seen from the side' : `${fits(name)}, ${lies({ name, look: '' }) ? 'lying flat, ' : ''}seen from the side`, why: who ? 'One person on each line.' : 'Which side do we see?', put: (t, r) => (tidied(r) ? t.split('\n').map((l) => (l.trim() === open ? `${name}: ${tidied(r)}` : l)).join('\n') : t.split('\n').filter((l) => l.trim() !== open).join('\n')) }]
  }
  // there's always one more, and somebody who has them all goes past it
  return [{ id: `more ${rows.length}`, loose: rows.length > 0, ask: rows.length ? 'What else moves?' : 'What moves in your game?', like: rows.length ? 'full soup pot' : 'soup pot', why: rows.length ? 'A full pot is another picture.' : 'Thor, gulls and splashes exist already.', put: (t, r) => { const name = calls(r); return name ? `${t.trimEnd()}${t.trim() ? '\n' : ''}${name}:` : t } }]
}

/** what a thing could do, out of what it's called */
const DOES: [RegExp, string][] = [
  [/\b(pots?|pans?|kettles?|cauldrons?|volcano)$/, 'boils over and puffs steam'], [/ball$/, 'bounces up and gets a little flat'], [/\b(bells?|gongs?|signs?|lanterns?)\b/, 'swings to the left and to the right'], [/\b(balloons?|bubbles?|pinatas?|eggs?)$/, 'bursts into small pieces and stays gone'],
  [/\b(chests?|box|boxes|crates?|doors?|books?|shells?|lids?|lockers?|safes?|windows?|gates?)$/, 'opens slowly and stays open'], [/\b(flags?|curtains?|sails?|banners?|leaves|seaweed)$/, 'waves in the wind, again and again'], [/\b(fires?|candles?|torch|torches|burners?|flames?|rockets?|engines?)$/, 'flickers and throws sparks, again and again'],
  [/\b(clocks?|wheels?|gears?|fans?|propellers?|globes?|coins?)$/, 'turns round and round, again and again'], [/\btoasters?$/, 'throws two slices of toast up'], [/\b(birds?|eagles?|owls?|dragons?|bats?|butterfly)$/, 'flaps its wings, again and again'], [/\b(fish|sharks?|whales?|cats?|dogs?|panthers?)$/, 'wags its tail, again and again'], [/\b(drums?|cymbals?|trumpets?|horns?|speakers?)$/, 'shakes and jumps up a little'],
]
/** what one thing does. it can have more than one move, so this never runs out. taken are the ones it has already */
export function doing(name: string, taken: string[]): Question {
  const said = name.replaceAll('_', ' '), many = isMany(said)
  return { id: `does ${name} ${taken.length}`, name, loose: true, ask: `What do${many ? '' : 'es'} the ${said} do?`, like: DOES.find(([r]) => r.test(said))?.[1] ?? 'shakes from side to side', why: 'What comes first?', put: (t, r) => (tidied(r) ? `${t.trimEnd()}${t.trim() ? '\n' : ''}${lineFor(name, tidied(r), taken)}` : t) }
}

/** the place: what it is, then everything on the drawing that isn't in the words, then what nobody said or drew yet */
function place(text: string, stage: Stage | null): Question[] {
  const open = PLACE.filter((q) => !q.has.test(text)).map((q) => (q.id === 'floor' && OUTSIDE.test(text) ? { ...q, ask: "What's on the ground?", like: 'flat sand with a few shells', put: (t: string, r: string) => q.put(t, /^(it|the|no|there)\b/.test(tidied(r)) ? r : `no floor, ${r}`) } : q)), drawn = stage ? unsaid(stage, text) : []
  // the painter copies a flat panther as a flat panther, so that one only gets said
  const of = drawn.map((s): Question => ({ id: `drawn ${s.name}`, name: s.name, ask: `What do${isMany(s.name!) ? '' : 'es'} the ${s.name} look like?`, like: isFigure(s.name) ? 'a mural on the wall, in teal and black' : fits(s.name!), must: `The ${s.name} ${isMany(s.name!) ? "aren't" : "isn't"} in it.`, put: (t, r) => add(t, told(stage!, s, tidied(r))) }))
  return [...open.filter((q) => q.id === 'kind'), ...of, ...open.filter((q) => q.id !== 'kind')]
}

/** what's still worth asking about these words, the most important one first */
export function questions(part: Part, text: string, plan: Plan | null, stage: Stage | null = null, at: Sight | null = null): Question[] {
  if (part === 'GAME') return place(text, stage)
  if (part === 'ISLAND') return at && plan && text.trim() ? onIsland(text, plan, at) : island(text, plan)
  if (part === 'THINGS') return things(text)
  // that one is about the thing somebody clicked on
  if (part === 'MOVES') return []
  return { HOST: PERSON, COVER, TROPHY }[part].filter((q) => !q.has.test(text))
}
