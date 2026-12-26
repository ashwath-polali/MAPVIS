// where one painting is: words, waiting for a yes, getting painted, there, kept. nothing in here knows a page, so every way through it can be tried out
import type { Saw } from './guess.ts'
import type { Job, Kind, Review } from '../../server/client.ts'
import { body, read, type Part } from './words.ts'

/** some is a painting where a few sides never came back, and had is one that came into the map without a painting here */
export type At = 'loads' | 'empty' | 'had' | 'words' | 'asked' | 'no' | 'ready' | 'painting' | 'some' | 'here' | 'kept' | 'lost'
/** what somebody asked with: the words, and which drawings lay next to them */
export interface Asked { id: string; words: string; plan?: string; stage?: string }
/** what somebody picked and what the page wrote by itself. it's a file of the map, so everybody who builds on it sees the same */
export interface Notes { /** the things of the game that went into the words already, so one that got taken out stays out */ game?: string[]; first?: Partial<Record<Part, string>>; answers?: Record<string, string>; kept?: Partial<Record<Slot, string>>; aside?: string[]; /** which try somebody took of a painting and its part, as long as it isn't the first one */ pick?: Record<string, number>; /** what should be different next time */ wish?: Partial<Record<Slot, string>>; /** the pictures of a move that somebody took out */ without?: Record<string, number[]>; /** what somebody saw in a big thing who hadn't seen the island before */ seen?: Record<string, Saw> }
/** every move of a thing is a painting of its own, like 'moves soup_pot-boil' */
export type Slot = Kind | `moves ${string}`

export interface Now {
  words: string | undefined; part: Part; kinds: Kind[]
  /** the drawings the way they are now. an island without one is empty */
  plan?: string; stage?: string; drawn: boolean
  /** nobody has to say yes to somebody's own map */
  group: boolean
  /** its picture lies in the map already, because the island was finished before it came in */
  had?: boolean
  /** somebody made it here without the painter, so an old question about its words has nothing to do with it */
  free?: boolean
  review?: Review; asked?: Asked; jobs: Job[]; notes: Notes
  /** somebody writes down what should be different */
  wishes: boolean
  /** how many more moves the yes is good for. they don't take anything away from its big paintings */
  small?: number
}

/** what a drawing looks like, whatever else is in its file. Finish writes down in there what moves and what was painted over by hand, and no painter ever sees that */
export const drawing = (plan: string | null | undefined): string | undefined => { try { return plan ? JSON.stringify(Object(JSON.parse(plan)).blocks) : undefined } catch { return undefined } }

export const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()

/** did somebody say something to exactly these words and this drawing. words that weren't ready then don't count */
export function covered(n: Now, kind: Kind, part: Part): boolean {
  const { asked, review } = n
  return !!asked && asked.id === review?.id && !read(asked.words).faults[part] && same(body(asked.words, part), body(n.words ?? '', part)) && (kind !== 'island' || asked.plan === n.plan) && (kind !== 'game' || asked.stage === n.stage)
}

/** the kind that's next in this part, its newest painting, and how many more the yes is good for. one thing on a painting that never came back
    leaves the painting the way it was, so then it's about that one again. the same for a try that came to nothing, and no is that one, because it says why */
export function next(n: Now) {
  const kind = n.kinds.find((k) => !n.notes.kept?.[k]) ?? n.kinds[0], of = n.jobs.filter((j) => j.what === kind), all = of.filter((j) => !(j.piece && (j.state === 'refused' || j.state === 'lost'))), newest = of.at(-1), last = all.at(-1), { review } = n
  const no = newest?.state === 'refused' || (newest?.piece && newest.state === 'lost') ? newest : undefined
  const job = last?.state === 'refused' ? all.filter((j) => j.state === 'done' && j.id !== n.notes.kept?.[kind] && !n.notes.aside?.includes(j.id)).at(-1) ?? last : last
  return { kind, job, no, tries: review ? review.tries - n.jobs.filter((j) => j.review === review.id && j.what === kind && !j.piece && j.state !== 'refused').length : 0 }
}

/** the picture of the thing a move was painted from */
const pictureOf = (j: Job) => Object.entries(j.from).find(([n]) => n.startsWith('art/'))?.[1]

export function where(n: Now): At {
  const { kind, job, tries } = next(n), { notes, review } = n, kept = notes.kept?.[kind], held = n.jobs.find((j) => j.id === kept)
  if (n.words === undefined) return 'loads'
  // a copy of an island has all its pictures, and none of the paintings they came from
  if (n.had && (!job || job.state === 'refused' || (n.free && notes.aside?.includes(job.id))) && !held && !n.wishes && (n.free || (!job && !covered(n, kind, n.part)))) return 'had'
  if ((kind === 'island' || kind === 'moves') && !n.drawn) return 'empty'
  if (job?.state === 'painting' || job?.state === 'lost') return job.state
  // somebody who breathes to six sides and not to the other two is no use. one cover of two is enough
  // while somebody writes down what's wrong with it, it's about the next one. when they change their mind it's still there
  if (job?.state === 'done' && kept !== job.id && !n.wishes && !notes.aside?.includes(job.id)) return kind === 'breathing' && job.there[0] < job.there[1] ? 'some' : 'here'
  // a painting somebody kept stays, also when the drawing is another one now. a button that paints over a good island scares people, and nobody dared to press it.
  // a move belongs to the picture of its thing, so with another picture it's another move
  if (kept && !n.wishes && n.kinds.every((k) => notes.kept?.[k]) && held && (kind !== 'moves' || pictureOf(held)?.sha === n.plan)) return 'kept'
  if (!n.group) return 'ready'
  // a move costs next to nothing, so any yes is good for a few of them, whatever their words are
  if (kind === 'moves') return review?.answer === 'yes' && n.small! > 0 ? 'ready' : review && !review.answer ? 'asked' : 'words'
  if (!covered(n, kind, n.part)) return 'words'
  return !review!.answer ? 'asked' : review!.answer === 'not yet' ? 'no' : tries > 0 ? 'ready' : 'words'
}
