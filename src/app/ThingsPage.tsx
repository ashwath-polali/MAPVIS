import { useEffect, useMemo, useState } from 'react'
import { b64, mapvis, type Thing } from '../../server/client.ts'
import type { Block } from '../blocks/plan.ts'
import { SHELVES } from '../blocks/start/singles.ts'
import { Thumb } from '../page/Thumb.tsx'
import { kept } from '../page/kept.ts'
import { Field, Over, useDo, Wrong } from '../ui/Say.tsx'
import { Look } from './Card.tsx'
import { inHand } from './hand.ts'
import { blocksOf } from './mine.ts'
import { Shell } from './Shell.tsx'
import type { With } from './App.tsx'
import { go } from './way.tsx'

/** one thing on a shelf. shapes come with their blocks, and pictures with an address */
interface Item { id: string; name: string; blocks?: Block[]; url?: string; thing?: Thing }

const GAME: Item[] = SHELVES.filter((s) => s.name !== 'Ground' && s.name !== 'Ways').flatMap((s) => s.singles).map((s) => ({ id: `game ${s.name}`, name: s.name, blocks: [s.block], url: `/icons/${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png` }))
const shown = (t: Thing, blocks: Record<string, Block[]>): Item => ({ id: t.id, name: t.name, thing: t, blocks: blocks[t.id], url: t.kind === 'picture' ? Object.entries(t.files).find(([n]) => /\.(png|webp)$/.test(n))?.[1].url : undefined })
const Pic = ({ item }: { item: Item }) => (item.url ? <img className="pixels" src={item.url} alt="" draggable={false} /> : item.blocks ? <Thumb blocks={item.blocks} /> : null)

/** a row that goes on at the right moves with the wheel too, and at its end the page goes on */
function sideways(row: HTMLDivElement | null) {
  if (row) row.onwheel = (e) => {
    const most = row.scrollWidth - row.clientWidth, by = e.deltaX || e.deltaY
    if (most < 2 || (by < 0 ? row.scrollLeft <= 0 : row.scrollLeft >= most - 1)) return
    e.preventDefault()
    row.scrollLeft += by
  }
}

/** everything somebody made and can use again: his own, his groups', and what the game has */
export function ThingsPage({ home, again, on }: With & { on: string | null }) {
  const [things, setThings] = useState<Thing[]>(), [blocks, setBlocks] = useState<Record<string, Block[]>>({}), [picked, setPicked] = useState<string>(), [open, setOpen] = useState<'where' | 'name' | 'share' | null>(null), [name, setName] = useState(''), { busy, wrong, run } = useDo()
  const load = async () => {
    const r = await run(() => mapvis.things())
    if (!r) return
    setThings(r.things)
    for (const t of r.things) if (t.kind === 'shapes') void blocksOf(t).then((b) => b && setBlocks((all) => ({ ...all, [t.id]: b })), () => {})
  }
  useEffect(() => void load(), [])
  const groups = home.groups.filter((g) => g.role !== 'asked')
  const shelves = useMemo(() => {
    const all = things ?? [], there = new Set(Object.values(blocks).map((b) => JSON.stringify(b)))
    // what somebody kept without the internet is only in this browser so far
    const own: Item[] = [...all.filter((t) => !t.group).map((t) => shown(t, blocks)), ...kept().filter((k) => !there.has(JSON.stringify(k.blocks)))]
    return [['Yours', own] as const, ...groups.map((g) => [g.name, all.filter((t) => t.group?.id === g.id).map((t) => shown(t, blocks))] as const), ['The game', GAME] as const]
  }, [things, blocks, home])
  const every = shelves.flatMap(([, items]) => items), now = every.find((i) => i.id === picked) ?? every[0], t = now?.thing, maps = home.maps.filter((m) => m.may.includes('build'))
  const place = (slug: string, i = now) => { inHand({ id: i.id, name: i.name, blocks: i.blocks! }); go(`/map/${slug}/build`) }
  const bring = async (f?: File) => {
    if (!f) return
    const r = await run(async () => mapvis.makeThing({ name: f.name.replace(/\.\w+$/, '').slice(0, 60), what: '', kind: 'picture', files: { [f.type === 'image/webp' ? 'thing.webp' : 'thing.png']: await b64(f) } }))
    if (r) { await load(); setPicked(r.thing.id) }
  }

  return (
    <Shell home={home} again={again} here="things" title="Things you made" say="What you kept while building, and pictures of your own. Use them again on any island."
      tools={now?.blocks && <button type="button" className="a-btn gold" onClick={() => (on ? place(on) : setOpen('where'))}>Put it on {on ? 'the' : 'an'} island</button>}>
      <Wrong say={open ? '' : wrong} />
      <div className="a-things">
      {now && (
        <div className="chosen">
          <Pic key={now.id} item={now} /><b className="big n">{now.name}</b>
          {t && <div className="many">
            {t.may.includes('change') && <button className="button" onClick={() => (setName(t.name), setOpen('name'))}>New name</button>}
            {!t.group && groups.length > 0 && <button className="button" onClick={() => setOpen('share')}>For a group</button>}
            {t.may.includes('delete') && <button className="button" disabled={busy} onClick={async () => { if (await run(() => mapvis.dropThing(t.id))) await load() }}>Delete</button>}
          </div>}
        </div>
      )}
      <div className="shelves">
        {shelves.map(([title, items]) => (
          <div className="panel shelf" key={title}>
            <b className="n">{title}</b>
            <div className="row" ref={sideways}>
              {items.map((i) => <button key={i.id} data-tip={i.name} aria-label={i.name} className={i === now ? 'pick' : ''} onClick={() => setPicked(i.id)} onDoubleClick={() => { setPicked(i.id); if (i.blocks) on ? place(on, i) : setOpen('where') }}><Pic item={i} /></button>)}
              {title === 'Yours' && things && <label className="bring" data-tip="A png of your own"><i /><span>Bring a picture</span><input type="file" accept="image/png,image/webp" hidden onChange={(e) => void bring(e.target.files?.[0])} /></label>}
              {!items.length && things && <p className="dim">{title === 'Yours' ? 'Nothing yet. Choose something on an island and press Keep it, or bring a picture.' : 'Nothing yet. Somebody can give one of his things to the group.'}</p>}
            </div>
          </div>
        ))}
      </div>
      </div>
      {open === 'where' && <Over title={now.name} close={() => setOpen(null)}>{maps.length ? <div className="where">{maps.map((m, i) => <button type="button" className="map" key={m.id} onClick={() => place(m.slug)}><Look url={m.picture} i={i} /><b className="n">{m.title}</b></button>)}</div> : <><p>No island yet.</p><button type="button" className="button go" onClick={() => go('/maps?new')}>Start an island</button></>}</Over>}
      {open === 'name' && t && <Over title="Name" close={() => setOpen(null)} onSubmit={async () => { if (await run(() => mapvis.changeThing(t.id, { name: name.trim() }))) { await load(); setOpen(null) } }}><Field value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} /><Wrong say={wrong} /><button className="button go" disabled={busy}>Keep it</button></Over>}
      {open === 'share' && t && <Over title="For which group?" close={() => setOpen(null)}><div className="many">{groups.map((g) => <button type="button" key={g.id} className="button n" disabled={busy} onClick={async () => { if (await run(() => mapvis.copyThing(t.id, g.id))) { await load(); setOpen(null) } }}>{g.name}</button>)}</div><Wrong say={wrong} /></Over>}
    </Shell>
  )
}
