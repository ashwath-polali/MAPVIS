import { No, missing } from './no.ts'

// who may do what. it's decided here and nowhere else, and the pages only get the list of words

/** the four kinds of people in a group. a helper is an admin on the pages, a member can edit everything in it, and a viewer can only look */
export type Role = 'owner' | 'helper' | 'member' | 'viewer' | null

/** how somebody stands to a map */
export interface Seat {
  /** he made it alone, outside of any group */
  mine: boolean
  /** what he is in the group it belongs to */
  role: Role
  /** he's one of the people who build it */
  builds: boolean
  made: boolean
  /** he's the one who asked for this yes */
  asked?: boolean
  /** nobody else builds it */
  alone: boolean
  live: boolean
}

// a helper never says yes to his own work, also not after he took himself off the map
const checks = (s: Seat) => s.role === 'owner' || (s.role === 'helper' && !s.builds && !s.made && !s.asked)
/** everybody in a group can change all of its islands but a viewer. what's in the game stays the way it is until somebody says yes */
const edits = (r: Role) => !!r && r !== 'viewer'
const builds = (s: Seat) => s.mine || edits(s.role)
const ONLY_LOOK = 'You can only look at this one. The owner of the group can change that.'

const MAP: Record<string, [(s: Seat) => boolean, string]> = {
  look: [(s) => s.mine || !!s.role, ''],
  build: [builds, ONLY_LOOK],
  people: [(s) => edits(s.role), ONLY_LOOK],
  ask: [(s) => edits(s.role), ONLY_LOOK],
  answer: [checks, 'You can\'t say yes to this one. The owner or an admin who doesn\'t build it has to look at it.'],
  paint: [builds, ONLY_LOOK],
  zip: [builds, ONLY_LOOK],
  copy: [builds, ONLY_LOOK],
  move: [(s) => s.mine, 'Only somebody\'s own map can go into a group.'],
  delete: [(s) => s.mine || s.role === 'owner' || (edits(s.role) && s.builds && s.made && s.alone && !s.live), 'Only the owner of the group can delete this one.'],
  // in a group somebody else says yes first, and nobody has to ask himself about his own
  'go live': [(s) => s.mine, 'Ask for a yes first. The owner of the group or an admin gives it.'],
  'take down': [(s) => (s.mine || s.role === 'owner') && s.live, 'Only the owner of the group can take it out of the game.'],
}

const GROUP: Record<string, [(r: Role) => boolean, string]> = {
  see: [(r) => !!r, ''],
  start: [edits, 'You can only look here. The owner of the group can change that.'],
  answer: [(r) => r === 'owner' || r === 'helper', 'Only the owner and the admins can do that.'],
  leave: [(r) => !!r && r !== 'owner', 'You own this group, so hand it to somebody else first.'],
  people: [(r) => r === 'owner', 'Only the owner of the group can do that.'],
  link: [(r) => r === 'owner', 'Only the owner of the group can do that.'],
  money: [(r) => r === 'owner', 'Only the owner of the group can do that.'],
  places: [(r) => r === 'owner', 'Only the owner of the group can do that.'],
  name: [(r) => r === 'owner', 'Only the owner of the group can do that.'],
  'hand over': [(r) => r === 'owner', 'Only the owner of the group can hand it over.'],
  delete: [(r) => r === 'owner', 'Only the owner of the group can delete it.'],
}

export interface ThingSeat { mine: boolean; role: Role; made: boolean }

const keeps = (s: ThingSeat) => s.role === 'owner' || s.role === 'helper' || (s.role === 'member' && s.made)
const THING: Record<string, [(s: ThingSeat) => boolean, string]> = {
  use: [(s) => s.mine || !!s.role, ''],
  change: [(s) => s.mine || keeps(s), 'Only the one who made it and the admins can change it.'],
  delete: [(s) => s.mine || keeps(s), 'Only the one who made it and the admins can delete it.'],
  'in the game': [(s) => s.role === 'owner' || s.role === 'helper', 'Only the owner and the admins can do that.'],
}

const words = <S>(list: Record<string, [(s: S) => boolean, string]>, s: S) => Object.keys(list).filter((w) => list[w][0](s))
function need<S>(list: Record<string, [(s: S) => boolean, string]>, first: string, what: string, s: S, word: string) {
  // whoever may not even look doesn't learn that it exists
  if (!list[first][0](s)) throw missing(what)
  if (!list[word][0](s)) throw new No(403, 'not yours', list[word][1])
}

export const mayMap = (s: Seat) => words(MAP, s)
export const needMap = (s: Seat, word: keyof typeof MAP & string) => need(MAP, 'look', 'That island', s, word)
export const mayGroup = (r: Role) => words(GROUP, r)
export const needGroup = (r: Role, word: keyof typeof GROUP & string) => need(GROUP, 'see', 'That group', r, word)
export const mayThing = (s: ThingSeat) => words(THING, s)
export const needThing = (s: ThingSeat, word: keyof typeof THING & string) => need(THING, 'use', 'That thing', s, word)
