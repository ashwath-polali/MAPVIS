import { MORE } from '../blocks/start/more.ts'
import { GROUPS } from '../blocks/start/groups.ts'
import { NATURE } from '../blocks/start/nature.ts'
import { SHELVES } from '../blocks/start/singles.ts'
import type { Item } from './find.ts'

/** a tab over the shelf. the things on it can have names over them */
export interface Tab { name: string; parts: { name?: string; items: Item[] }[] }

const single = (shelf: number, only: (kind: string) => boolean = () => true): Item[] => SHELVES[shelf].singles.filter((s) => only(s.block.kind)).map((s) => ({ id: s.name, name: s.name, about: s.about, blocks: [s.block] }))
const spot = (id: string, name: string, about: string): Item => ({ id, name, about, blocks: [], sign: id })
const tab = (name: string, items: Item[]): Tab => ({ name, parts: [{ items }] })

const more = (where: string): Item[] => MORE.filter((m) => m.where === where).map(({ id, name, about, blocks }) => ({ id, name, about, blocks, made: true }))

/** what a brush is made for, but every one of them can also stand by itself */
export const OUTSIDE: Item[] = NATURE.map(({ name, about, block }) => ({ id: name, name, about, blocks: [block], made: true }))

/** what every page has. somebody's own things and the ones from the game come on top */
export const TABS: Tab[] = [
  tab('Needed', [spot('host', 'Host', 'The person who talks to players stands here.'), spot('game', 'Game', 'The game starts here.'), ...single(5, (k) => k === 'board'), ...single(1)]),
  tab('Plants', [...single(3), ...OUTSIDE, ...more('Plants')]),
  tab('Houses', [...single(2, (k) => k !== 'model'), ...more('Houses')]),
  tab('Lights', [...more('Lights'), ...single(4)]),
  tab('Rest', [...more('Rest'), ...single(5, (k) => k !== 'board')]),
  tab('Groups', GROUPS.map((g) => ({ id: g.id, name: g.name, about: g.about, blocks: g.blocks }))),
]
