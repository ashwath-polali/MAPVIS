import type { Pt } from '../blocks/draw/lines.ts'
import type { Block, Plan } from '../blocks/plan.ts'
import { isLaid } from '../blocks/plan.ts'
import { middleOf } from '../blocks/turn.ts'
import { pathOf } from '../blocks/groups.ts'
import { asSentence, asThing, read } from '../idea/idea.ts'
import { meant } from './find.ts'

/** an answer from the idea that waits on the ocean until somebody drew it */
export interface Ring {
  id: string
  kind: 'big' | 'game' | 'dock' | 'true'
  /** the whole answer. it becomes the name of the thing */
  says: string
  /** what fits on the ring */
  short: string
  at: Pt
  /** how far it goes round its middle, in steps */
  wide: number
}

/** words that don't say what something is */
const FILL = 'that which where when with from over under into onto between behind every each its their there here made hanging standing lying sitting built painted and are has have had was were who one two three all out off like than then'.split(' ')
/** the words that count in an answer */
export const wordsIn = (s: string) => {
  const all = meant(s), some = all.filter((w) => !FILL.includes(w))
  return some.length ? some : all
}

/** words where an answer goes on about something else */
const GOES_ON = 'with on in at to from under over behind between through around as like built made covered and floating hanging holding running standing leaning pointing growing winding going falling that that\'s'.split(' ')

/** the first part of an answer, as much of it as fits and never half of something */
export function shortOf(s: string, most = 26): string {
  const [head] = s.split(/[,;.(]| (?:which|where|because|when|so|while) /), parts: string[][] = [[]]
  for (const w of (head || s).trim().split(/\s+/)) {
    const now = parts[parts.length - 1]
    if (GOES_ON.includes(w.toLowerCase()) && now.length > 1 && !(w === 'as' && now[0] === 'as')) parts.push([])
    parts[parts.length - 1].push(w)
  }
  const fit = (all: string[]) => all.reduce((out, w, i) => (i === 0 ? w : out.length < all.slice(0, i).join(' ').length || `${out} ${w}`.length > most ? out : `${out} ${w}`), '')
  const out = fit(parts.map((p) => p.join(' ')))
  return out.length <= most ? out : fit(out.split(' ')).replace(/(?: (?:a|an|the|of|with|and|in|on|at|to|for|from|by|as|over|under|made|is|are))+$/, '')
}

/** words that make a sentence out of an answer, and words that only do after somebody who does it */
const DOES = 'is are was were has have had does did will go goes get gets take takes make makes spend spends give gives bring brings come comes keep keeps learn learns happen happens raise raises sell sells wear wears eat eats sing sings write writes build builds perform performs compete competes travel travels'.split(' ')
const MAYBE = 'can do play run dance work start visit host win use meet read practice paint hold'.split(' '), WHO = 'we they you i it he she everybody everyone'.split(' ')
/** can an answer stand on an island, or is it a whole sentence? */
export function canStand(s: string): boolean {
  const words = s.split(/[,;.(]| (?:that|who|which|where|because|when|so|while) /)[0].toLowerCase().split(/\s+/)
  return !words.some((w, i) => i > 0 && (DOES.includes(w) || (MAYBE.includes(w) && (WHO.includes(words[i - 1]) || /[^s]s$/.test(words[i - 1])))))
}
/** the answers that nobody can build. they are only read out */
export const factsOf = (file: string | null | undefined): string[] => read(file).true.map((t) => asSentence(t.what)).filter((s) => s && !canStand(asThing(s)))

/** to the right and down on the screen, in steps. no two islands start the same way */
const PLACES: Record<'big' | 'game' | 'dock', Pt>[] = [
  { big: [-2.5, -6.5], game: [2.5, 4], dock: [4, 15.5] },
  { big: [-3, -5.5], game: [3.5, 5], dock: [-4, 16] },
  { big: [1.5, -7], game: [-2.5, 3.5], dock: [3.5, 16] },
]
const AROUND: Pt[] = [[-11, -12], [11, -12], [-14, 0], [14, 0], [-11, 12], [11, 12]]
const WIDE = { big: 7, game: 6, dock: 2.5, true: 2.2 }

/** every answer as a ring. `moved` says where somebody pulled them */
export function ringsOf(file: string | null | undefined, id: string, moved: Record<string, Pt> = {}): Ring[] {
  const idea = read(file), seed = [...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7), here = PLACES[seed % PLACES.length], side = seed % 2 ? 1 : -1, out: Ring[] = []
  const add = (kind: Ring['kind'], name: string, says: string, short: string, [right, down]: Pt) => {
    const r = right * side
    out.push({ id: name, kind, says, short, at: moved[name] ?? [Math.round((down + r) * 2) / 2, Math.round((down - r) * 2) / 2], wide: WIDE[kind] })
  }
  const big = asThing(idea.big), all = idea.true.map((t) => asThing(t.what)).filter((s) => s && canStand(s))
  if (!big && !idea.game.trim() && !all.length) return []
  if (big) add('big', 'big', big, shortOf(big, 34), here.big)
  if (idea.game.trim()) add('game', 'game', idea.game.trim(), 'The game starts here', here.game)
  add('dock', 'dock', 'the dock', 'Dock', here.dock)
  all.forEach((s, i) => add('true', `true ${s}`, s, shortOf(s), AROUND[i % AROUND.length]))
  return out
}

/** does a name say what an answer is about: its first few words, so 'a trout that yanks him along' is any trout, and 'giant chess pieces' isn't just any chess knight */
function meansIt(r: Ring, name: string | undefined, least = 2): boolean {
  if (!name) return false
  const has = wordsIn(name), need = wordsIn(shortOf(r.says, 60).split(/ (?:with|on|in|at|from|over|under|behind|between|around|made|covered) /)[0])
  return need.length > 0 && need.filter((w) => has.includes(w)).length >= Math.min(least, need.length)
}

/** everything on the island that is an answer already, as blocks of the plan. a group counts like one thing */
export function doneBy(r: Ring, plan: Plan): number[] {
  if (r.kind === 'dock') return plan.blocks.flatMap((b, i) => (b.kind === 'dock' ? [i] : []))
  const said = plan.blocks.flatMap((b, i) => (b.answers === r.says || pathOf(plan, i).some((g) => plan.groups![g].answers === r.says) ? [i] : []))
  if (said.length) return said
  // something giant made from words is what somebody typed, whatever it's called
  const typed = (b: Block) => b.parts?.find((p) => typeof p.painted === 'string')?.painted as string | undefined
  const meant = plan.blocks.flatMap((b, i) => (meansIt(r, b.name) || meansIt(r, typed(b), r.kind === 'big' ? 1 : undefined) || pathOf(plan, i).some((g) => meansIt(r, plan.groups![g].name)) ? [i] : []))
  // right in the ring one of its words is enough
  return meant.length ? meant : plan.blocks.flatMap((b, i) => (b.name && !isLaid(b) && Math.hypot(middleOf(b)[0] - r.at[0], middleOf(b)[1] - r.at[1]) < r.wide && meansIt(r, b.name, 1) ? [i] : []))
}
export const isDone = (r: Ring, plan: Plan): boolean => (r.kind === 'game' ? !!plan.spots?.game : doneBy(r, plan).length > 0)

const PLAIN = ['tree', 'bush', 'flowers', 'hedge', 'rock', 'lamp', 'lights', 'bunting', 'floodlight', 'fence', 'closed', 'beach', 'land', 'dock', 'stairs', 'bridge']
/** the answers that a thing without a name could be, the closest ones first */
export function offers(b: Block, rings: Ring[]): Ring[] {
  if (b.name || PLAIN.includes(b.kind) || isLaid(b)) return []
  const far = (r: Ring) => Math.hypot(middleOf(b)[0] - r.at[0], middleOf(b)[1] - r.at[1])
  return rings.filter((r) => r.kind === 'big' || r.kind === 'true').sort((a, z) => far(a) - far(z)).slice(0, 3)
}

const KEPT = 'mapvis.rings'
/** where somebody pulled the rings of an island. it only matters for drawing, so it stays in this browser */
export function movedRings(id: string): Record<string, Pt> {
  try {
    return JSON.parse(localStorage.getItem(KEPT) ?? '{}')[id] ?? {}
  } catch {
    return {}
  }
}
export function keepRing(id: string, r: Ring) {
  try {
    const all = JSON.parse(localStorage.getItem(KEPT) ?? '{}')
    localStorage.setItem(KEPT, JSON.stringify({ ...all, [id]: { ...all[id], [r.id]: r.at } }))
  } catch {
    // then it waits at its first place again next time
  }
}
