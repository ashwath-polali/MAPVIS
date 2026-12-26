import { useEffect, useMemo, useState } from 'react'
import { mapvis, Nope, type Card, type Home, type Person } from '../../server/client.ts'
import { Field, Over, useDo, Wrong } from '../ui/Say.tsx'
import { Little, MoveMap, type At } from './FolderMenu.tsx'
import { usePlace } from './place.ts'
import { tidy } from './tidy.ts'
import { go } from './way.tsx'

/** what somebody can do with a whole map. it opens from the corner of its tile, and on the page of a map with everything else he can do there */
export function MapMenu({ map, home, done, close, at, rename, old, list }: { map: Card; home: Home; done: (gone?: boolean) => void | Promise<void>; close: () => void; at?: At; /** an open map changes its own name */ rename?: (title: string) => Promise<void>; old?: () => void; /** it's one of many in a list */ list?: boolean }) {
  const [what, setWhat] = useState<'list' | 'name' | 'move' | 'bin' | 'people'>('list'), [title, setTitle] = useState(map.title), { busy, wrong, run } = useDo()
  const may = (w: string) => map.may.includes(w), { place, load } = usePlace(home, map.group?.id ?? null, async () => { await done() }), does = place && tidy(place, load)
  const end = async (gone = false) => { await (gone ? done(true) : load()); close() }

  if (what === 'name') return (
    <Over title="Name" close={close} onSubmit={async () => {
      const r = await run(async () => { await (rename ? rename(title.trim()) : mapvis.changeMap(map.id, { title: title.trim() })); return true })
      if (r) await (rename ? close() : end())
    }}>
      <Field value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} autoFocus onFocus={(e) => e.target.select()} />
      <Wrong say={wrong} />
      <button className="button go" disabled={busy || !title.trim()}>Keep it</button>
    </Over>
  )
  if (what === 'move' && does) return <MoveMap map={map} home={home} tidy={does} close={close} again={async () => { await done() }} />
  if (what === 'people') return <Builders map={map} done={done} close={close} />
  if (what === 'bin') return (
    <Over title={`Delete ${map.title}?`} close={close} onSubmit={async () => (await run(() => mapvis.deleteMap(map.id))) && end(true)}>
      <p>You can bring it back from Deleted maps for 30 days.</p>
      <Wrong say={wrong} />
      <div className="many"><button className="button go" disabled={busy}>Delete it</button><button type="button" className="button" onClick={close}>Keep it</button></div>
    </Over>
  )
  return (
    <Little at={at} close={close}>
      {list && <button role="menuitem" onClick={() => { close(); go(`/map/${map.slug}`) }}>Open</button>}
      {may('build') && <button role="menuitem" onClick={() => setWhat('name')}>Rename</button>}
      {!list && may('build') && <button role="menuitem" onClick={old ?? (() => go(`/map/${map.slug}?history`))}>History</button>}
      {!list && may('people') && <button role="menuitem" onClick={() => setWhat('people')}>Who makes it</button>}
      {place?.edits && may('build') && <button role="menuitem" onClick={() => setWhat('move')}>Move to</button>}
      {may('copy') && <button role="menuitem" disabled={!does} onClick={() => { close(); void does!.copyMap(map) }}>Copy</button>}
      {!list && may('zip') && <button role="menuitem" disabled={busy} onClick={async () => (await run(() => take(map))) && close()}>Download it as a zip</button>}
      {may('delete') && <button role="menuitem" disabled={!does} onClick={() => { if (!list) return setWhat('bin'); close(); void does!.dropMap(map) }}><span className="alarm">Delete</span></button>}
      {!list && !map.may.some((w) => w !== 'look') && <p>You can only look at this one.</p>}
      <Wrong say={wrong} />
    </Little>
  )
}

/** one that isn't finished has no zip yet, and then the server says what's missing */
async function take(map: Card) {
  const r = await fetch(mapvis.zip(map.id)).catch(() => null)
  if (!r?.ok) throw new Nope(r?.status ?? 0, 'zip', ((await r?.json().catch(() => null)) as { say?: string } | null)?.say ?? "MAPVIS can't be reached right now. Check the internet.")
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await r.blob()), download: `${map.slug}.zip` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 20_000)
  return true
}

/** everybody in the group, and who of them builds this island. those are on top when the window opens, and nobody jumps away while somebody clicks */
export function Builders({ map, done, close }: { map: Card; done: () => void | Promise<void>; close: () => void }) {
  const [group, setGroup] = useState<Person[]>(), [build, setBuild] = useState(map.people), { busy, wrong, run } = useDo()
  useEffect(() => void (map.group && run(() => mapvis.group(map.group!.id)).then((r) => r && setGroup(r.group.people))), [])
  const first = useMemo(() => new Set(map.people.map((p) => p.id)), []), all = [...group ?? build].sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)) || a.nick.localeCompare(b.nick))
  const turn = async (p: Person) => {
    const r = await run(() => (build.some((q) => q.id === p.id) ? mapvis.dropBuilder(map.id, p.id) : mapvis.addBuilder(map.id, p.id)))
    if (r) { setBuild(r.people); await done() }
  }
  return (
    <Over title="Who makes it" close={close}>
      <p>Their names are on it. Everybody else who can edit can still help.</p>
      <ul className="people">{all.map((p) => { const on = build.some((q) => q.id === p.id); return <li key={p.id} className="ask"><b className={on ? 'n' : 'n dim'}>{p.nick}</b><button type="button" className="button" disabled={busy} onClick={() => turn(p)}>{on ? 'Take out' : 'Add'}</button></li> })}</ul>
      <Wrong say={wrong} />
    </Over>
  )
}
