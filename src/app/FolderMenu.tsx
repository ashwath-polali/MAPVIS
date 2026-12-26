import { useEffect, useRef, useState, type ReactNode } from 'react'
import { mapvis, type Card, type Folder, type Home } from '../../server/client.ts'
import { Field, Over, useDo, Wrong } from '../ui/Say.tsx'
import { foldersIn, tree, under, usePlace, type Place } from './place.ts'
import { canMake } from './Shell.tsx'
import type { Tidy } from './tidy.ts'
import { go } from './way.tsx'

/** where a menu opens on the page */
export type At = { left?: number; right?: number; top: number }

/** a small menu that goes away with a click next to it or with Escape */
export function Little({ at, close, children }: { at?: At; close: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('button, a')?.focus()
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close(), key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); return close() }
      const all = [...box.current!.querySelectorAll<HTMLElement>('[role=menuitem]')], i = all.indexOf(document.activeElement as HTMLElement), to = { ArrowDown: i + 1, ArrowUp: i - 1 }[e.key]
      if (to !== undefined) { e.preventDefault(); all[(to + all.length) % all.length]?.focus() }
    }
    addEventListener('pointerdown', away, true)
    addEventListener('keydown', key, true)
    return () => (removeEventListener('pointerdown', away, true), removeEventListener('keydown', key, true))
  }, [])
  return <div className="panel menu" ref={box} role="menu" style={at}>{children}</div>
}

/** what somebody can do with a folder */
export function FolderMenu({ folder, place, at, close, tidy, again }: { folder: Folder; place: Place; at: At; close: () => void; tidy: Tidy; again: () => Promise<void> }) {
  const [what, setWhat] = useState<'list' | 'name' | 'move'>('list')
  if (what === 'name') return <Name title="Rename the folder" value={folder.name} word="Keep it" close={close} save={async (name) => { await mapvis.changeFolder(folder.id, { name }); await again() }} />
  if (what === 'move') return <MoveTo title={`Move ${folder.name} to`} place={place} now={folder.parent} not={under(place.folders, folder.id)} close={close} go={(to) => { close(); void tidy.putFolder(folder, to) }} />
  return (
    <Little at={at} close={close}>
      <button role="menuitem" onClick={() => setWhat('name')}>Rename</button>
      <button role="menuitem" onClick={() => setWhat('move')}>Move to</button>
      <button role="menuitem" onClick={() => { close(); void tidy.dropFolder(folder) }}><span className="alarm">Delete</span></button>
    </Little>
  )
}

/** a window that asks for a name and nothing else */
export function Name({ title, value = '', word, hint, close, save }: { title: string; value?: string; word: string; hint?: string; close: () => void; save: (name: string) => Promise<unknown> }) {
  const [name, setName] = useState(value), { busy, wrong, run } = useDo()
  return (
    <Over title={title} close={close} onSubmit={async () => { if (name.trim() && (await run(async () => { await save(name.trim()); return true }))) close() }}>
      <Field label="Name" value={name} maxLength={60} placeholder={hint} autoFocus spellCheck={false} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} />
      <Wrong say={wrong} />
      <button className="button go" disabled={busy || !name.trim()}>{word}</button>
    </Over>
  )
}

/** a new folder lies in the one that's open */
export function NewFolder({ place, into, again, close }: { place: Place; into: string | null; again: () => Promise<void>; close: () => void }) {
  const inside = place.folders.find((f) => f.id === into)
  return <Name title={inside ? `New folder in ${inside.name}` : 'New folder'} hint="Sports" word="Make it" close={close} save={async (name) => { await mapvis.makeFolder({ name, parent: inside?.id, ...(place.id ? { group: place.id } : {}) }); await again() }} />
}

/** where it can go: the top, and every folder the way they lie in each other. now is where it is, and not is where it can't go */
export function MoveTo({ title, place, now, not = [], close, go: put, children }: { title: string; place: Place; now: string | null; not?: Folder[]; close: () => void; go: (to: string | null) => void; children?: ReactNode }) {
  const row = (id: string | null, name: string, deep: number, off = false) => <li key={id ?? 'top'}><button type="button" className={`a-item${id === now ? ' here' : ''}`} style={{ paddingLeft: 12 + deep * 16 }} disabled={off || id === now} onClick={() => put(id)}><span className="n">{name}</span>{id === now && <i>It's here now</i>}</button></li>
  return (
    <Over title={title} close={close}>
      <ul className="a-into">{row(null, place.name, 0)}{tree(place.folders).map(({ folder: f, deep }) => row(f.id, f.name, deep + 1, not.includes(f)))}</ul>
      {!foldersIn(place.folders, null).length && <p>There's no folder here yet.</p>}
      {children}
    </Over>
  )
}

/** his own map can go into a group too, and from then on everybody in it sees it */
export function MoveMap({ map, home, tidy, close, again }: { map: Card; home: Home; tidy: Tidy; close: () => void; again: () => Promise<void> }) {
  const { place } = usePlace(home, map.group?.id ?? null, again), { busy, wrong, run } = useDo(), groups = map.may.includes('move') ? canMake(home) : []
  if (!place) return null
  const into = async (id: string, ocean: boolean) => {
    if (!(await run(() => mapvis.moveMap(map.id, id)))) return
    close()
    go(ocean ? `/group/${id}/ocean?see=${map.id}` : `/group/${id}`)
    await again()
  }
  return (
    <MoveTo title={`Move ${map.title} to`} place={place} now={place.folders.find((f) => f.maps.includes(map.id))?.id ?? null} close={close} go={(to) => { close(); void tidy.putMap(map, to) }}>
      {groups.length > 0 && <><p>Or into a group. Everybody in it sees the map then.</p><ul className="a-into">{groups.map((g) => <li key={g.id}><button type="button" className="a-item" disabled={busy} onClick={() => void into(g.id, g.kit === 'ocean')}><span className="n">{g.name}</span></button></li>)}</ul></>}
      <Wrong say={wrong} />
    </MoveTo>
  )
}
