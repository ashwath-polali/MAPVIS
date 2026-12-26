import type { Scene } from '../finish/code/files.ts'
import type { Kept } from '../finish/game/kept.ts'
import { nameFor } from '../finish/names.ts'
import { needs, type Needs } from './ofgame.ts'
import { YEARLY, type Part, type Words } from './words.ts'
import { inYear, LATER } from './years.ts'

// the cards on the left of the Paint page, for all school years. year 1 has the ones that were always there, and a later year gets a place when it has one of its own
// and things when there are new ones in it. nothing in here knows a page

export interface Card { part: Part; name: string; year?: number }
export interface More { year: number; part: Part }

/** what a card is called inside of the page, so two years never get mixed up: GAME, and GAME-2 for the place of year 2 */
export const keyOf = (x: { part: Part; year?: number }): string => inYear(x.part, x.year)

/** something for every year that only gets made when somebody asks for that year */
export function perYear<T>(make: (year?: number) => T): (year?: number) => T {
  const had = new Map<number | undefined, T>()
  return (year) => { if (!had.has(year)) had.set(year, make(year)); return had.get(year)! }
}

/** what lies in the game of a year and has no picture yet. all years show the same picture of a thing, so it only stands on the list of the first one that has it */
export function lacksIn(scenes: Scene[], year: number | undefined, now: Kept | null | undefined, art: string[], words: Words): Needs[] {
  if (!now) return []
  const before = new Set([...(words.others ?? []).map((t) => t.name), ...scenes.filter((s) => s.year < (year ?? 1)).flatMap((s) => needs(s.kept, art).map((n) => nameFor(n.name)))])
  return needs(now, art).filter((n) => !n.name || !before.has(nameFor(n.name)))
}

/** the cards the later years need. the one that's open stays, also when somebody just took its last word out */
export function more(scenes: Scene[], art: string[], words: (year?: number) => Words, open = ''): More[] {
  return scenes.filter((s) => LATER.includes(s.year)).flatMap(({ year, kept }) => {
    const has: Partial<Record<Part, boolean>> = { GAME: kept.stage === year && !kept.scene, THINGS: words(year).things.length > 0 || lacksIn(scenes, year, kept, art, words(year)).length > 0 }
    return YEARLY.filter((part) => has[part] || keyOf({ part, year }) === open).map((part) => ({ year, part }))
  })
}

/** all cards, one year behind the other. as long as there's only one year they stay the way they are */
export function withYears<T extends Card>(all: T[], more: More[]): T[] {
  const yearly = all.filter((x) => YEARLY.includes(x.part)), at = all.indexOf(yearly[0])
  if (!more.length || !yearly.length) return all
  return [...all.slice(0, at), ...yearly.map((x) => ({ ...x, name: `${x.name}, Year 1` })), ...LATER.flatMap((year) => yearly.filter((x) => more.some((m) => m.year === year && m.part === x.part)).map((x) => ({ ...x, name: `${x.name}, Year ${year}`, year }))), ...all.slice(at + yearly.length)]
}

/** the line over the first card of every year. with only one year there's none */
export function headOver(all: Card[], i: number): string {
  const of = (x?: Card) => (!x || x.part === 'ISLAND' ? '' : YEARLY.includes(x.part) ? `Year ${x.year ?? 1}` : 'All years'), now = of(all[i])
  return all.some((x) => x.year) && now !== of(all[i - 1]) ? now : ''
}

/** a painting takes the place of what somebody drew himself, in every year that shows it */
export function undrawn(scenes: Scene[], painted: string[]): Scene[] {
  return scenes.flatMap(({ year, kept }) => {
    const { drawn, ...other } = kept, rest = (drawn ?? []).filter((n) => !painted.includes(n))
    return rest.length === (drawn ?? []).length ? [] : [{ year, kept: { ...other, ...(rest.length && { drawn: rest }) } }]
  })
}

/** the files a painting gets kept in. the place is the only one with a name for every year */
export const inFiles = <T>(files: Record<string, T>, year?: number): Record<string, T> => Object.fromEntries(Object.entries(files).map(([n, f]) => [n === 'art/stage.png' ? inYear(n, year) : n, f]))
