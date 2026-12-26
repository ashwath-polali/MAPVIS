import type { PageName } from './island.ts'

// the two sides of an island and their steps, in the order somebody does them. nothing in here knows a browser

export type SideId = 'island' | 'minigame'
/** it's done, somebody is at it, or nobody started with it yet */
export type How = 'done' | 'doing' | 'new'
export interface Step { id: string; name: string; /** the pages it has, and the first one opens */ pages: PageName[] }
export interface Side { id: SideId; name: string; says: string; steps: Step[] }

export const SIDES: Side[] = [
  { id: 'island', name: 'Island', says: 'The island Thor walks on', steps: [
    { id: 'idea', name: 'Idea', pages: ['idea'] },
    { id: 'build', name: 'Build', pages: ['build'] },
    { id: 'paint', name: 'Paint', pages: ['paint'] },
    { id: 'floor', name: 'Floor and people', pages: ['finish', 'spots'] },
    { id: 'ocean', name: 'On the ocean', pages: ['ocean'] },
  ] },
  { id: 'minigame', name: 'Minigame', says: 'The game you play on it', steps: [
    { id: 'scene', name: 'Scene', pages: ['game'] },
    { id: 'code', name: 'Code', pages: ['code'] },
  ] },
]
/** a group that makes islands on an ocean for a game has both sides. everywhere else it's a map and nothing more, so there's no ocean and no minigame */
export type Kit = 'plain' | 'ocean'
const PLAIN: Side[] = [{ ...SIDES[0], name: 'Map', says: 'Everything on this map', steps: SIDES[0].steps.filter((q) => q.id !== 'ocean') }]
export const sidesOf = (kit: Kit): Side[] => (kit === 'ocean' ? SIDES : PLAIN)
export const kitOf = (map: { kit: Kit }): Kit => map.kit
export const sideOf = (page: PageName): Side => SIDES.find((s) => s.steps.some((q) => q.pages.includes(page)))!
export const stepOf = (page: PageName): Step => sideOf(page).steps.find((q) => q.pages.includes(page))!

/** one line of the list of what an island needs, as far as the steps care */
export type Line = { page: PageName; there: boolean; /** somebody else is at it, or python is. there's nothing to do about it right now */ soon?: boolean; /** it comes right before the lines of this page, and not where its own page is */ before?: PageName }

/** how far a step is. an island that's in the game is done everywhere */
export function howFar(step: Step, lines: Line[], inGame = false): { how: How; done: number; all: number } {
  const own = lines.filter((l) => step.pages.includes(l.page)), done = own.filter((l) => l.there).length
  if (inGame) return { how: 'done', done: own.length, all: own.length }
  return { how: own.length && done === own.length ? 'done' : done || own.some((l) => l.soon) ? 'doing' : 'new', done, all: own.length }
}

/** the way from an idea into the game. the minigame comes before the painting, because it has to be fun while it's gray, and a painting costs something */
const WAY: PageName[] = ['idea', 'build', 'game', 'code', 'paint', 'finish', 'spots', 'ocean']

/** the one thing that comes next: something on the page that's open, or in its step, and then the first thing on the way that's still open */
export function nextOne<L extends Line>(lines: L[], page: PageName): L | undefined {
  const open = lines.filter((l) => !l.there && !l.soon)
  const first = (pages: PageName[]) => { for (const p of pages) { const l = open.find((o) => o.page === p); if (l) return l } }
  const at = (l: L) => (l.before ? WAY.indexOf(l.before) - 0.5 : WAY.indexOf(l.page))
  return first([page]) ?? first(stepOf(page).pages) ?? open.sort((a, b) => at(a) - at(b))[0]
}
