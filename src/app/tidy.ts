import { mapvis, type Card, type Folder } from '../../server/client.ts'
import { plain } from '../ui/Say.tsx'
import { sayLine } from './Told.tsx'
import { folderOf, whileSaving, type Place } from './place.ts'
import { many } from './Shell.tsx'

/** everything somebody does with whole maps and folders. it shows right away, and the line at the bottom says what happened and takes it back */
export function tidy(place: Place, load: () => Promise<void>) {
  const { folders } = place, name = (id: string | null) => folders.find((f) => f.id === id)?.name ?? place.name
  const run = async (next: Folder[], save: () => Promise<unknown>) => {
    try {
      await whileSaving(place, next, async () => { await save(); await load() })
      return true
    } catch (e) {
      sayLine({ says: plain(e), wrong: true })
      return false
    }
  }
  const back = (save: () => Promise<unknown>) => async () => { await save(); await load() }
  const lies = (map: string, to: string | null) => folders.map((f) => ({ ...f, maps: f.id === to ? [...f.maps.filter((m) => m !== map), map] : f.maps.filter((m) => m !== map) }))
  /** into a folder, or out of the one it's in */
  const put = (map: string, to: string | null, from: string | null) => (to ? mapvis.changeFolder(to, { put: [map] }) : mapvis.changeFolder(from!, { out: [map] }))

  return {
    async putMap(map: Pick<Card, 'id' | 'title'>, to: string | null) {
      const from = folderOf(place, map.id)?.id ?? null
      if (from !== to && (await run(lies(map.id, to), () => put(map.id, to, from)))) sayLine({ says: `${map.title} is in ${name(to)} now.`, undo: back(() => put(map.id, from, to)), undone: `${map.title} is back in ${name(from)}.` })
    },
    async putFolder(f: Folder, to: string | null) {
      if (f.parent !== to && (await run(folders.map((q) => (q.id === f.id ? { ...q, parent: to } : q)), () => mapvis.changeFolder(f.id, { parent: to })))) sayLine({ says: `${f.name} is in ${name(to)} now.`, undo: back(() => mapvis.changeFolder(f.id, { parent: f.parent })), undone: `${f.name} is back in ${name(f.parent)}.` })
    },
    /** what's in it moves up into the one above */
    async dropFolder(f: Folder) {
      const inside = folders.filter((q) => q.parent === f.id), next = folders.filter((q) => q !== f).map((q) => ({ ...q, parent: q.parent === f.id ? f.parent : q.parent, maps: q.id === f.parent ? [...q.maps, ...f.maps] : q.maps }))
      let was: Awaited<ReturnType<typeof mapvis.dropFolder>>['was'] | undefined
      if (!(await run(next, async () => { was = (await mapvis.dropFolder(f.id)).was }))) return
      const what = [f.maps.length && many(f.maps.length, 'map'), inside.length && many(inside.length, 'folder')].filter(Boolean).join(' and ')
      sayLine({ says: `${f.name} is gone.${what && ` Its ${what} ${f.maps.length + inside.length === 1 ? 'is' : 'are'} in ${name(f.parent)} now.`}`, undo: back(() => mapvis.bringFolder(was!)), undone: `${f.name} is back.` })
    },
    async dropMap(map: Card) {
      const from = folderOf(place, map.id)?.id ?? null
      if (await run(folders.map((f) => (f.id === from ? { ...f, maps: f.maps.filter((m) => m !== map.id) } : f)), () => mapvis.deleteMap(map.id))) sayLine({ says: `${map.title} is in Deleted maps now.`, undo: back(() => mapvis.bringBack(map.id)), undone: `${map.title} is back.` })
    },
    /** it lies next to the first one */
    async copyMap(map: Card) {
      if (await run(folders, () => mapvis.copyMap(map.id, map.group?.id, `${map.title.slice(0, 55)} copy`))) sayLine({ says: `${map.title} copy lies next to ${map.title}.` })
    },
  }
}
export type Tidy = ReturnType<typeof tidy>
