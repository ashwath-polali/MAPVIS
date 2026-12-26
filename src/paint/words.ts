// paint.txt, where somebody describes the paintings of an island in plain sentences. the rules are the ones of npm run paint,
// and what's different is that a page says them in one short sentence and knows where the word is
import { movesOf, type Move, type Slip } from './moves.ts'
import { shrinks } from './shrink.ts'

export const PARTS = ['ISLAND', 'GAME', 'THINGS', 'MOVES', 'HOST', 'COVER', 'TROPHY'] as const
export type Part = (typeof PARTS)[number]
/** a later school year has words of its own for its place and its things, under a heading with its number. GAME 2 stands right behind GAME */
export const YEARLY: Part[] = ['GAME', 'THINGS']
export type Thing = { name: string; look: string }
export type Say = Record<'ISLAND' | 'GAME' | 'HOST' | 'WAITING' | 'COVER' | 'TROPHY', string>
export type Words = { text: Say; things: Thing[]; /** the ones of the other school years */ others?: Thing[]; moves?: Move[] }
/** what a painter can't use, and the word it's about */
export type Fault = { say: string; word?: string }

/** how many words a part needs at least, and how many letters a painter takes at most */
export const ROOM: Record<Part, [number, number]> = { ISLAND: [25, 950], GAME: [30, 1600], THINGS: [0, 1e5], MOVES: [0, 1e5], HOST: [12, 700], COVER: [10, 1200], TROPHY: [3, 200] }
/** there is room for this many things on one sheet, and for this many when people are among them, because they're bigger */
export const MOST_THINGS = 64, MOST_PEOPLE = 16

// "a teacher's desk" is fine, because nobody sits there
export const PEOPLE = /\b(people|persons?|students?|kids|child(ren)?|teenagers?|crowds?|customers?|guests|visitors|players|teammates?|audience|spectators|men|man|women|woman|boys?|girls?|teachers?|coach(es)?|chefs?|waiters?|waitress(es)?|judges?|singers?|dancers?|actors?)\b(?!['’])/i
const WRITING = /\b(says|reads|saying|(hand)?written|writing on|spelled|lettering|logos?)\b|\bthe (words?|letters?|numbers?) |["“][^"”]*["”]/i
const TITLES = /\b(?:Mr|Mrs|Ms|Miss|Mx|Dr|Coach|Principal|Señora?|Se[nñ]orita|Madame|Herr|Frau)\b\.? +\p{Lu}[\p{L}'’-]+/u
const SCHOOL = /\b(bonney|blhs|lake high|panther'?s? maw|sumner)\b/i
const WHERE = /\b(behind|back|left|right|middle|center|front|floor|walls?|above|below|ceiling|top|bottom|corner|side)\b/i
/** a lot of people at once. they came back with cut off arms and faces out of three blobs, every time */
const CROWD = /^(crowds?|audience|spectators|customers|guests|visitors)$/i

const count = (text: string) => text.split(/\s+/).filter(Boolean).length
const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()

/** the names of real people in island.json, which the painter never gets */
export function names(island: { run_by?: unknown; owner?: unknown }): string[] {
  return [island.run_by, island.owner].flatMap((k) => String(k ?? '').split(/[^\p{L}'’-]+/u)).filter((n) => n.length > 2 && !/^(the|and|mrs?|ms|coach)$/i.test(n))
}

/** a word the painter can't do anything with, wherever it stands */
export function cant(part: Part, text: string, known: string[] = []): Fault | null {
  const place = part === 'ISLAND' || part === 'GAME' || part === 'COVER'
  const real = TITLES.exec(text)?.[0] ?? known.find((n) => new RegExp(`(?<!\\p{L})${n.replace(/[^\p{L}]/gu, '.')}(?!\\p{L})`, 'u').test(text))
  if (real) return { say: 'No real names. Say what you see instead.', word: real }
  const school = SCHOOL.exec(text)?.[0]
  if (school) return { say: "He doesn't know our school. Say what you see.", word: school }
  // a chest can open when Thor comes along
  const thor = part === 'MOVES' ? null : /\bthor\b/i.exec(text)?.[0]
  if (thor) return { say: 'Thor comes in by himself. Leave him out.', word: thor }
  // a host may read a book while they wait
  const said = part === 'THINGS' || part === 'MOVES' ? null : WRITING.exec(part === 'HOST' ? text.replace(/\b(says|reads|saying|(hand)?written|writing on)\b/gi, '') : text)?.[0].trim()
  if (said) return { say: "The painter can't write. Leave the letters out.", word: said }
  const who = place ? PEOPLE.exec(text)?.[0] : null
  return who ? { say: CROWD.test(who) ? 'Crowds come out broken. Ask for empty seats.' : 'Leave people out. They walk in later.', word: who } : null
}

function fault(part: Part, text: string, known: string[]): Fault | null {
  const [least, most] = ROOM[part]
  if (!text) return { say: '' }
  const wrong = cant(part, text, known)
  if (wrong) return wrong
  const more = least - count(text)
  if (more > 0) return { say: more === 1 ? 'One more word.' : `${more} more words.` }
  if (text.length > most && !(part === 'ISLAND' && [...shrinks(text)].some((t) => t.length <= most))) return { say: `${text.length - most} letters too long.` }
  if (part === 'GAME' && !WHERE.test(text)) return { say: "Say what's at the back, left, right and on the floor." }
  return null
}

/** where a word stands in the words. a line of its own comes first, because "student:" is also the start of another student */
export function placeOf(text: string, word: string): number {
  let at = 0, found = -1
  for (const l of text.split('\n')) { if (tidy(l) === word) found = at + l.search(/\S/); at += l.length + 1 }
  return found < 0 ? text.indexOf(word) : found
}

/** one line of THINGS: a short name, then what it looks like. taken are the names an earlier year has, and which year that is */
function things(text: string, taken: Record<string, number> = {}) {
  const out: Thing[] = [], faults: Fault[] = []
  for (const row of text.split('\n').map(tidy).filter(Boolean)) {
    const [, name, look] = /^([^:]{1,40}):\s*(.*)$/.exec(row) ?? [], id = name?.toLowerCase().trim().replace(/[\s-]+/g, '_')
    if (!id || !/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/.test(id)) faults.push({ say: name ? 'Only letters and numbers in a name.' : 'Give it a short name and say what it looks like.', word: row })
    else if (id === 'stage') faults.push({ say: "The place is called stage already. It needs another name.", word: row })
    else if (out.some((t) => t.name === id)) faults.push({ say: `There are two called ${name}. Give one of them another name.`, word: row })
    else if (taken[id]) faults.push({ say: `Year ${taken[id]} has one called ${name} already. Give this one another name.`, word: row })
    else if (!look) faults.push({ say: `Say what the ${name.toLowerCase()} looks like.`, word: row })
    else if (count(look) < 3) faults.push({ say: "Say what it's made of, its color and its shape.", word: row })
    else out.push({ name: id, look: look.replace(/[.\s]+$/, '') })
  }
  const people = out.some((t) => PEOPLE.test(t.look)), most = people ? MOST_PEOPLE : MOST_THINGS
  if (out.length > most) faults.push({ say: `Only ${most} fit on one sheet${people ? ' when there are people on it' : ''}.` })
  return { out, faults }
}

/** a thing the way the painter hears it. somebody wrote "storm cloud: big, dark gray and heavy", the name stayed at home, and sixteen anchors came back */
const bareOf = (name: string) => name.replace(/_?\d+$/, '').replaceAll('_', ' ')
export function heard(name: string, look: string): string {
  const said = bareOf(name), noun = said.split(' ').at(-1)!.replace(/s$/, '')
  if (/^(an?|the|one|two|three|four|five|some|many)\s/i.test(look) || new RegExp(`\\b${noun}`, 'i').test(look)) return look
  return `${/[^s]s$/.test(said) ? '' : /^[aeiou]/.test(said) ? 'an ' : 'a '}${said}, ${look.slice(0, 1).toLowerCase()}${look.slice(1)}`
}

const LONG = /(surf|skate|snow|paddle|body|skim|wake)boards?$|\b(skis?|swords?|sticks?|poles?|paddles?|oars?|canoes?|kayaks?|pencils?|pens?|brush(es)?|brooms?|mops?|hammers?|wrench(es)?|screwdrivers?|saws?|knife|knives|forks?|spoons?|ladles?|spatulas?|bats?|rackets?|arrows?|spears?|javelins?|batons?|torch(es)?|flashlights?|wands?|staffs?|flutes?|trumpets?|trombones?|clarinets?|rockets?|rulers?|planks?|logs?|bones?|feathers?|bananas?|carrots?|keys?)$/i
const FLAT = /\bl(?:ies|ying)\b|\blevel\b/i
const STANDS = /\b(?:st(?:ands?|anding|icks?|icking|uck)|upright|hangs?|hanging|floats?|floating|vertical|slanted|diagonal|leans?|leaning|tilted|upside down|straight up|point(?:s|ing)? (?:up|down))\b/i
const TURNED = /\b(?:point(?:s|ing)?|look(?:s|ing)?|fac(?:es|ing)|go(?:es|ing)|swim(?:s|ming)?|fl(?:ies|ying)|driv(?:es|ing)|rid(?:es|ing)|mov(?:es|ing))\b[^,.]{0,24}\b(?:left|right)\b|\bfrom left to right\b/i
/** how a long thing lies. it fills its square best when it's slanted, and that's how it comes back when nobody says anything: a knife, a bottle in the
    sea, a surfboard sixteen times. a sword that "stands straight up" came straight. flat is what somebody said, points is where it goes without how it lies */
export const lies = ({ name, look }: Thing): 'flat' | 'points' | 'open' | null => (!LONG.test(bareOf(name)) ? null : FLAT.test(look) ? 'flat' : STANDS.test(look) ? null : TURNED.test(look) ? 'points' : 'open')

/** what's wrong with one line of MOVES */
function slip({ why, line, said = '' }: Slip): Fault {
  const say = {
    'no colon': 'Write it like this: soup pot, boil: puffs steam', 'no name': 'Give it one short name, like boil.', nobody: `There's no picture called ${said}.`, twice: `There are two moves called ${said}.`,
    'too short': 'Say a little more about what happens.', 'too long': `${said.length} letters too long.`,
  }[why]
  return { say, word: line }
}

const headOf = (part: Part, year: number) => (year > 1 ? `${part} ${year}` : part)
/** which lines of the file belong to which part. a heading is a line of its own, and "TROPHY: a cup" counts too */
function sections(file: string) {
  const lines = file.replace(/^\uFEFF/, '').split(/\r?\n/), found: { part: Part | null; year: number; at: number; to: number; rest: string }[] = [], wrong: string[] = []
  lines.forEach((line, at) => {
    const [, head, n, rest] = /^\s*#*\s*([A-Za-z]+)(?: ([2-4]))?\s*(?::\s*(.*))?$/.exec(line) ?? [], name = head?.toUpperCase() as Part, year = Number(n ?? 1)
    const known = (n ? YEARLY : PARTS as readonly Part[]).includes(name) && (head === name || rest === ''), other = !known && !n && head && head === name && head.length > 2 && rest === undefined
    if (!known && !other) return
    if (found.length) found[found.length - 1].to = at
    if (known && found.some((f) => f.part === name && f.year === year)) wrong.push(`There are two parts called ${headOf(name, year)}.`)
    if (other) wrong.push(`There is no part called ${head}.`)
    found.push({ part: known ? name : null, year, at, to: lines.length, rest: rest ?? '' })
  })
  return { lines, found, wrong }
}

/** what stands in the file under one heading, the way somebody wrote it */
export function body(file: string, part: Part, year = 1): string {
  const { lines, found } = sections(file)
  return found.filter((f) => f.part === part && f.year === year).map((f) => [...(f.rest ? [f.rest] : []), ...lines.slice(f.at + 1, f.to)].join('\n')).join('\n').replace(/^\s*\n/, '').trimEnd()
}

/** the file with new words under one heading. everything else in it stays the way it is */
export function put(file: string, part: Part, now: string, year = 1): string {
  const { lines, found } = sections(file), here = found.find((f) => f.part === part && f.year === year), said = now.replace(/\s+$/, '').split('\n'), rank = (p: Part, y: number) => PARTS.indexOf(p) * 9 + y
  // the game only knows THINGS and reads everything after it, so the things of a later year never stand there without it
  const head = [...(part === 'THINGS' && year > 1 && !here && !found.some((f) => f.part === part && f.year < year) ? [part, ''] : []), headOf(part, year)]
  // a game without moves doesn't need an empty heading for them, and a later year doesn't need one either
  if (!now.trim() && (!here || part === 'MOVES' || year > 1)) return here ? `${[...lines.slice(0, here.at), ...lines.slice(here.to)].join('\n').trimEnd()}\n` : file
  if (here) {
    const more = found.filter((f) => f.part === part && f.year === year && f !== here), out = [...lines.slice(0, here.at), ...head, ...said, '', ...lines.slice(here.to)]
    // two parts with the same name become one, which is the one somebody just wrote in
    const cut = more.reduceRight((l, f) => { const by = out.length - lines.length; l.splice(f.at + by, f.to - f.at); return l }, out)
    return `${cut.join('\n').trimEnd()}\n`
  }
  const next = found.find((f) => f.part && rank(f.part, f.year) > rank(part, year)), at = next ? next.at : lines.length
  const before = lines.slice(0, at).join('\n').trimEnd()
  return `${before ? `${before}\n\n` : ''}${[...head, ...said, '', ...lines.slice(at)].join('\n').trimEnd()}\n`
}

/** the whole file: the words for each painting, and what still has to change in each part. an empty part has one with nothing to say, and only a game
    without moves is fine. art are the names of the pictures the island has already. with a year it's the place and the things of that one */
export function read(file: string, known: string[] = [], art: string[] = [], year = 1) {
  const said = Object.fromEntries(PARTS.map((p) => [p, body(file, p, YEARLY.includes(p) ? year : 1)])) as Record<Part, string>, faults: Partial<Record<Part | 'WAITING', Fault[]>> = {}
  for (const p of PARTS) {
    const f = p === 'MOVES' && !said.MOVES.trim() ? null : fault(p, tidy(said[p]), known)
    if (f) faults[p] = [f]
  }
  // a name stands for one picture in all of the years, and a move can be of something from any of them
  const rest = [4, 3, 2, 1].filter((y) => y !== year).map((y) => ({ y, all: things(body(file, 'THINGS', y)).out })), others = rest.flatMap((r) => r.all)
  const { out, faults: rows } = things(said.THINGS, Object.fromEntries(rest.filter((r) => r.y < year).flatMap((r) => r.all.map((t) => [t.name, r.y])))), { out: moves, slips } = movesOf(said.MOVES, [...out, ...others], [], art)
  if (said.THINGS.trim() && rows.length) faults.THINGS = [...faults.THINGS ?? [], ...rows]
  if (slips.length) faults.MOVES = [...faults.MOVES ?? [], ...slips.map(slip)]
  // what the host does with nobody there is a sentence of its own
  const host = tidy(said.HOST), [, look, waiting] = /^(.*?)\s*\bWhile (?:she|he|they)?(?:'s|'re| is| are)?\s*waiting,?\s*(.*)$/i.exec(host) ?? [, host, '']
  if (!faults.HOST && count(waiting) < 5) faults.WAITING = [{ say: 'And what happens while nobody talks to them? "While waiting, she ..."' }]
  const text: Say = {
    ISLAND: tidy(said.ISLAND), GAME: said.GAME.split(/\n\s*\n/).map(tidy).filter(Boolean).join('\n\n'), HOST: look, WAITING: waiting, COVER: tidy(said.COVER), TROPHY: tidy(said.TROPHY).replace(/\.$/, ''),
  }
  return { text, things: out, others, moves, faults, wrong: sections(file).wrong }
}
