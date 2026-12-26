import { nameFor } from '../finish/names.ts'
import type { Kind } from './orders.ts'
import type { Notes, Slot } from './where.ts'
import { body, put } from './words.ts'
// more people of his own next to the host. everything on this page knows how to paint one person, so each of them looks like the host to it: his words
// stand under HOST, and his files have the names the ones of the host have. nothing in here knows a browser or a server

/** who they are, one line for each: captain: A tall girl with red braids. While waiting, she bounces a ball. it stays in MAPVIS like every draft */
export const PEOPLE = 'drafts/people.txt'
/** with more than three next to the host nobody who's new finds him */
export const MOST = 3
/** what gets painted of a person */
export const PERSON: readonly Kind[] = ['host', 'breathing', 'busy', 'face']

export interface Somebody { /** what his files are called: team-captain */ id: string; /** what python calls him: team_captain */ code: string; name: string; said: string }
const somebody = (name: string, said = ''): Somebody => ({ id: nameFor(name).replaceAll('_', '-'), code: nameFor(name), name: name.replaceAll(':', ' ').replace(/\s+/g, ' ').trim(), said })
export const peopleIn = (text: string | null | undefined): Somebody[] => (text ?? '').split(/\r?\n/).flatMap((l) => { const [, name, said] = /^\s*([^:]{1,40}?)\s*:\s*(.*?)\s*$/.exec(l) ?? []; return name ? [somebody(name, said)] : [] }).filter((p, i, all) => p.id !== 'host' && all.findIndex((o) => o.id === p.id) === i).slice(0, MOST)
export const written = (all: Somebody[]): string => all.map((p) => `${p.name}: ${p.said}\n`).join('')

/** what's wrong with a name for somebody new, or nothing. taken is what the island has already */
export function noName(name: string, all: Somebody[], taken: string[]): string {
  const { id, code } = somebody(name)
  if (!/[a-z]/i.test(name)) return 'Give them a short name.'
  if (['host', 'thor', 'game'].includes(code)) return `There is a ${code} already.`
  return all.some((p) => p.id === id) || taken.some((t) => nameFor(t) === code) ? `There is a ${name.trim()} already.` : ''
}
export const more = (text: string, name: string): string => written([...peopleIn(text), somebody(name)])
export const less = (text: string, id: string): string => written(peopleIn(text).filter((p) => p.id !== id))

/** paint.txt the way it would be if this one was the host */
export const asHost = (file: string, people: string | null | undefined, id: string): string => put(file, 'HOST', peopleIn(people).find((p) => p.id === id)?.said ?? '')
/** and his line with the words that stand there now */
export const fromHost = (file: string, people: string, id: string): string => written(peopleIn(people).map((p) => (p.id === id ? { ...p, said: body(file, 'HOST').replace(/\s+/g, ' ').trim() } : p)))

/** the file of somebody that is what this one is for the host */
export const named = (file: string, id: string): string => file.replace(/^(drafts|map\/assets)\/host\//, `$1/${id}/`).replace(/^pictures\/face\.png$/, `pictures/face-${id}.png`)
const HIS = /^(drafts\/host\/|map\/assets\/host\/|pictures\/face\.png$|tool\/standin\.json$)/
/** the files of an island the way they'd be if he was the host */
export function filesAs<T>(files: Record<string, T>, id: string): Record<string, T> {
  const back = (n: string) => n.replace(new RegExp(`^(drafts|map/assets)/${id}/`), '$1/host/').replace(new RegExp(`^pictures/face-${id}\\.png$`), 'pictures/face.png')
  return Object.fromEntries(Object.entries(files).flatMap(([n, f]) => (HIS.test(n) ? [] : [[back(n), f]])))
}
/** everything that's his */
export const filesOf = (files: Record<string, unknown>, id: string): string[] => Object.keys(files).filter((n) => n.startsWith(`drafts/${id}/`) || n.startsWith(`map/assets/${id}/`) || n === `pictures/face-${id}.png`)

/** the people next to the host who are painted and have a spot on the island */
export const standing = <S extends { placement?: string }>({ files, spots }: { files: Record<string, unknown>; spots: S[] }): S[] => spots.filter((q) => q.placement && q.placement !== 'host' && files[`drafts/${q.placement}/south.png`])
/** what the map has to be made again for: another one of them, or other pictures. where they stand doesn't count, because that moves by itself */
export const standsNow = ({ files, spots }: { files: Record<string, { sha: string }>; spots: { placement?: string }[] }): string => standing({ files, spots }).map(({ placement: id }) => [id, files[`drafts/${id}/south.png`]?.sha, files[`drafts/${id}/breathing/south-0.png`]?.sha ?? ''].join(' ')).sort().join(' ')

/** what somebody picked for him, under the names it has for the host */
export function notesAs(n: Notes, id: string): Notes {
  const of = <T>(all: Partial<Record<Slot, T>> = {}): Partial<Record<Slot, T>> => ({ ...Object.fromEntries(Object.entries(all).filter(([k]) => !PERSON.includes(k as Kind) && !k.endsWith(` ${id}`))), ...Object.fromEntries(PERSON.flatMap((k) => { const v = all[`${k} ${id}` as Slot]; return v === undefined ? [] : [[k, v]] })) })
  return { ...n, kept: of(n.kept), wish: of(n.wish) }
}
/** and back again, next to what's there for the host */
export function noted(was: Notes, now: Notes, id: string): Notes {
  const back = <T>(old: Partial<Record<Slot, T>> = {}, all: Partial<Record<Slot, T>>): Partial<Record<Slot, T>> => ({ ...old, ...Object.fromEntries(Object.entries(all).map(([k, v]) => [PERSON.includes(k as Kind) ? `${k} ${id}` : k, v])) })
  return { ...was, ...now, ...(now.kept && { kept: back(was.kept, now.kept) }), ...(now.wish && { wish: back(was.wish, now.wish) }) }
}
