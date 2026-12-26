/** what an island is for. it lies next to the map's other files as idea.json */
export interface Idea {
  about: string
  /** the giant thing you see from far away */
  big: string
  /** the game in one sentence */
  game: string
  true: { what: string; who: string }[]
  /** yes means it's fine to put this one into the game: he said so, or somebody made him up */
  host: { name: string; looks: string; yes: boolean; made?: boolean }
}

export const FILE = 'idea.json'
export const MOST_TRUE = 6
export const EMPTY: Idea = { about: '', big: '', game: '', true: [], host: { name: '', looks: '', yes: false } }

/** the five questions in their order. 'all' is the last screen, where the whole idea gets read back */
export const ASKS = ['about', 'big', 'game', 'true', 'host'] as const
export type Ask = (typeof ASKS)[number]
/** nobody can say yes or no without these three */
export const MAIN: Ask[] = ['about', 'big', 'game']

const text = (v: unknown, most = 300) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').slice(0, most) : '')
const trim = (s: string) => s.replace(/\s+/g, ' ').trim()

/** reads what's in the file. a broken one is an empty idea, because nobody should be locked out of his own page */
export function read(file: string | null | undefined): Idea {
  let v: Record<string, unknown> = {}
  try {
    v = Object(JSON.parse(file ?? '{}'))
  } catch { /* an empty one then */ }
  const host = Object(v.host) as Record<string, unknown>, list = Array.isArray(v.true) ? v.true : []
  return {
    about: text(v.about, 60), big: text(v.big), game: text(v.game),
    true: list.map((t) => ({ what: text(Object(t).what), who: text(Object(t).who, 80) })).filter((t) => t.what.trim() || t.who.trim()).slice(0, MOST_TRUE),
    host: { name: text(host.name, 60), looks: text(host.looks), yes: host.yes === true, ...(host.made === true && { made: true }) },
  }
}

/** without the spaces at the ends and without lines that have nothing in them */
export const tidy = (i: Idea): Idea => ({
  about: trim(i.about), big: trim(i.big), game: trim(i.game),
  true: i.true.map((t) => ({ what: trim(t.what), who: trim(t.who) })).filter((t) => t.what || t.who),
  host: { ...i.host, name: trim(i.host.name), looks: trim(i.host.looks) },
})
export const write = (i: Idea) => `${JSON.stringify(tidy(i), null, 2)}\n`

/** did somebody write anything at this question */
export const answered = (i: Idea, ask: Ask): boolean =>
  ask === 'true' ? i.true.some((t) => t.what.trim()) : ask === 'host' ? !!i.host.name.trim() : !!i[ask].trim()

// ---- how the answers get read back ----

/** "it's a giant pot." turns into "a giant pot", so it fits behind "From far away you see" */
export const asThing = (s: string) => trim(s).replace(/^(?:(?:the|our|my) (?:giant|big) thing is|it['’]?s|it is|its|there['’]?s|there is|there are|we have|you see|you can see)\s+/i, '').replace(/[.!,;\s]+$/, '').replace(/^(?:An?|The|One|Two|Three|Some|Our|Lots)(?= )/, (w) => w.toLowerCase())
/** the way a sentence starts and ends */
export const asSentence = (s: string) => trim(s).replace(/^./, (c) => c.toUpperCase()).replace(/([^.!?])$/, '$1.')
