import { useSyncExternalStore } from 'react'
import type { Card, Folder, Home } from '../../server/client.ts'
import { useGroup } from './group.ts'

/** where maps and folders lie: a group, or somebody's own maps. both look the same and work the same */
export interface Place {
  /** null is his own maps */
  id: string | null
  name: string
  to: string
  maps: Card[]
  folders: Folder[]
  /** he can make maps and folders in it */
  edits: boolean
  /** its maps lie on an ocean and go into a game */
  ocean: boolean
}

export const byName = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' })
export const placeTo = (id: string | null) => (id ? `/group/${id}` : '/maps')
export const folderTo = (id: string | null, folder: string | null) => placeTo(id) + (folder ? `?folder=${folder}` : '')

// a folder looks changed right away, and the server hears about it in the meantime
const guess = new Map<string, Folder[]>(), told = new Set<() => void>()
const tell = () => told.forEach((f) => f())
export async function whileSaving(place: Place, folders: Folder[], save: () => Promise<unknown>) {
  const key = place.id ?? ''
  guess.set(key, folders)
  tell()
  try { await save() } finally {
    if (guess.get(key) === folders) guess.delete(key)
    tell()
  }
}

/** a group or his own maps, and all of it stays fresh. load asks again right away */
export function usePlace(home: Home, id: string | null, again: () => Promise<void>) {
  const { group, no, load } = useGroup(id), soon = useSyncExternalStore((f) => (told.add(f), () => void told.delete(f)), () => guess.get(id ?? '')), known = home.groups.find((g) => g.id === id)
  const place: Place | undefined = !id
    ? { id: null, name: 'My maps', to: '/maps', maps: home.maps.filter((m) => !m.group), folders: soon ?? home.folders, edits: true, ocean: home.own.kit === 'ocean' }
    : group && { id, name: group.name, to: placeTo(id), maps: group.maps, folders: soon ?? group.folders, edits: group.may.includes('start'), ocean: group.kit === 'ocean' }
  return { place, no, name: place?.name ?? known?.name ?? 'Group', load: async () => { await Promise.all([load(), again()]) } }
}

// ---- folders in folders ----

/** the way down to a folder, from the top, and the folder itself last */
export function wayTo(folders: Folder[], id: string | null): Folder[] {
  const way: Folder[] = []
  for (let f = folders.find((q) => q.id === id); f && !way.includes(f); f = folders.find((q) => q.id === f!.parent)) way.unshift(f)
  return way
}
/** the folders right in this one, by name. one whose folder is gone lies on the top */
export const foldersIn = (folders: Folder[], id: string | null) => folders.filter((f) => (folders.some((q) => q.id === f.parent) ? f.parent : null) === id).sort((a, b) => byName(a.name, b.name))
/** all of them the way the list at the left shows them, with how deep each one lies */
export const tree = (folders: Folder[], id: string | null = null, deep = 0): { folder: Folder; deep: number }[] => foldersIn(folders, id).flatMap((folder) => [{ folder, deep }, ...tree(folders, folder.id, deep + 1)])
/** a folder and everything that lies in it */
export const under = (folders: Folder[], id: string): Folder[] => [...folders.filter((f) => f.id === id), ...tree(folders, id).map((t) => t.folder)]
/** how many maps are in it, and in the folders in it */
export const howMany = (folders: Folder[], id: string) => under(folders, id).reduce((n, f) => n + f.maps.length, 0)
/** the folder a map lies in, and undefined on the top */
export const folderOf = (place: Pick<Place, 'folders'>, map: string) => place.folders.find((f) => f.maps.includes(map))
/** the maps right in this folder. null is the ones that are in none */
export const mapsIn = (place: Place, id: string | null) => { const has = place.folders.find((f) => f.id === id); return place.maps.filter((m) => (has ? has.maps.includes(m.id) : !folderOf(place, m.id))) }
