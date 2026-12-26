import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { mapvis, type Nope, type Card, type FileInfo, type Group, type Home, type Lighthouse, type Place } from '../../server/client.ts'
import { Ocean, type Lies, type Sight } from '../ui/Ocean.tsx'
import { picture } from '../ui/sea.ts'
import { knowsHow, useHint } from '../ui/hint.ts'
import { Top } from '../ui/Page.tsx'
import { Btn } from '../ui/pro.tsx'
import { Over, useDo, Wrong } from '../ui/Say.tsx'
import { Sorry } from './Island.tsx'
import { rounds } from '../idea/words.ts'
import { close } from './near.ts'
import { pictureOf } from './pictures.ts'
import { A, go, useBack } from './way.tsx'

const GRAY = [1, 2, 3, 4].map((n) => `/look/gray-${n}.webp`), WIDE = 470
/** an island somebody just started is only a line in the water */
export const LINE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 320 210"><path d="M12 108 C14 52 80 26 150 16 C222 6 288 32 296 88 C302 144 256 156 232 180 C204 208 146 206 102 196 C48 184 10 158 12 108 Z" fill="none" stroke="#fff0cd" stroke-width="5" stroke-dasharray="2 13" stroke-linecap="round"/></svg>')}`
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

/** the picture of an island without a sea behind it. the ones from the game have a sea on their card, so their painting gets used */
export function cutOut(m: Card, files?: Record<string, FileInfo>): Promise<string | null> {
  const key = `${m.id} ${m.changed.at}`, had = cuts.get(key) ?? cut(m, files)
  cuts.set(key, had)
  had.then((pic) => pic || cuts.delete(key), () => cuts.delete(key))
  return had
}
/** as long as nobody changes a map it looks the same, also when somebody comes back to the page */
const cuts = new Map<string, Promise<string | null>>()
async function cut(m: Card, files?: Record<string, FileInfo>): Promise<string | null> {
  const own = await pictureOf(m)
  if (!own || own !== m.picture) return own
  const p = await picture(own).catch(() => null)
  if (!p) return null
  const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }), ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(p, 0, 0, 2, 2, 0, 0, 1, 1)
  if (ctx.getImageData(0, 0, 1, 1).data[3] < 128) return m.picture
  return (files ?? (await mapvis.map(m.id)).map.files)['map/scene.png']?.url ?? null
}

/** the ocean of a group: everybody's island, and the gray ones nobody has built yet */
export function GroupPage({ id, home, again, see }: { id: string; home: Home; again: () => Promise<void>; /** the island he comes from */ see: string | null }) {
  const [group, setGroup] = useState<Group>(), [sea, setSea] = useState<{ first?: 'lighthouse'; lighthouse?: Lighthouse | null; waters: { id: string; name: string; x: number; y: number }[]; places: Place[] }>(), [wrong, setWrong] = useState<Nope>(), [pics, setPics] = useState<Record<string, string | null>>({}), [picked, setPicked] = useState<string | null>(null), [open, setOpen] = useState<'mine' | 'find' | null>(null), act = useDo()
  const load = useCallback(async () => {
    try {
      const [g, p] = await Promise.all([mapvis.group(id), mapvis.places(id)])
      setGroup(g.group)
      setSea(p)
      const lies = new Map(p.places.map((q) => [q.map?.id, q.map?.files]))
      for (const m of g.group.maps) void cutOut(m, lies.get(m.id)).then((pic) => setPics((all) => (m.id in all && all[m.id] === pic ? all : { ...all, [m.id]: pic })), () => setPics((all) => ({ ...all, [m.id]: null })))
    } catch (e) {
      setWrong(e as Nope)
    }
  }, [id])
  useEffect(() => void load(), [load])
  useBack(load)

  const own = group?.role === 'owner', me = home.me!.id, free = (p: Place | null) => !!p?.free || (own && !!p && !p.map)
  // he just brought this one along, and it doesn't lie anywhere yet
  const lost = sea?.places.some(free) ? group?.maps.find((m) => m.id === see && !m.spot && m.may.includes('build')) : undefined
  const lies = useMemo(() => {
    if (!group || !sea) return []
    const loose = group.maps.filter((m) => m !== lost && !sea.places.some((p) => p.id === m.spot))
    // a place that isn't free and has no island yet isn't here, or people wonder what it is
    const all = close(sea.places.map((p) => ({ place: p as Place | null, map: group.maps.find((m) => m.spot === p.id) ?? null, x: p.x, y: p.y, id: p.id, name: p.name })).filter((l) => l.map || free(l.place))).map((l) => ({ ...l, name: l.map?.title ?? l.name }))
    // islands that don't have a place yet lie in a row under all the others
    const low = Math.max(-600, ...all.map((l) => l.y)) + 640
    return [...all, ...loose.map((m, i) => ({ place: null, map: m, x: (i - (loose.length - 1) / 2) * 860, y: low, id: m.id, name: m.title }))]
  }, [group, sea, lost])
  const isles: Lies[] = useMemo(() => lies.map((l) => {
    const map = l.map ?? (l.id === picked ? lost : undefined), pic = map && pics[map.id], n = hash(l.id) % 4
    // one that's still on its way isn't there yet, and one that nobody has drawn yet is a line
    return { id: l.id, x: l.x, y: l.y, pic: pic ?? (!map ? GRAY[n] : map.id in pics ? LINE : null), wide: pic ? WIDE : WIDE * (map ? 0.75 : [0.8, 0.62, 0.78, 0.72][n]) }
  }), [lies, pics, lost, picked])

  const letters = useRef<(word: string) => void>(() => {}), enter = useRef<() => void>(() => {})
  useEffect(() => {
    let word = '', at = 0
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.over')) return
      if (e.timeStamp - at > 1500) word = ''
      if (e.key === 'Escape') setPicked(null)
      // what he picked goes with Enter, but a button that he walked to with Tab is still that button
      if (e.key === 'Enter' && !(e.target as Element).closest?.('button:not(.lit), a')) { e.preventDefault(); enter.current() }
      if (!/^[\p{L}\d]$/u.test(e.key) && !(e.key === ' ' && word)) return
      e.preventDefault()
      // a window he closed gives its button the focus back, and Enter would open it again instead of the island
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      word += e.key.toLowerCase()
      at = e.timeStamp
      letters.current(word)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  const tip = useHint(group && sea && !own && !lies.some((l) => l.map?.people.some((p) => p.id === me)) ? 'pick a place' : '', 'Click a gray one.', !!picked)

  if (wrong) return <Sorry say={wrong.message} />
  if (!group || !sea) return <div className="sea"><img src="/look/sea.webp" alt="" className="calm" /></div>

  // it opens at the island he comes from or where his own one is, and somebody without one starts where the most gray ones are
  const zoom = innerHeight <= 760 ? 0.36 : 0.46, has = lies.some((l) => l.map?.people.some((p) => p.id === me)), [wide, high] = [innerWidth / zoom / 2 - 250, innerHeight / zoom / 2 - 200]
  const seen = (c: { x: number; y: number }) => lies.filter((l) => Math.abs(l.x - c.x) < wide && Math.abs(l.y - c.y) < high)
  const worth = (c: { x: number; y: number }) => seen(c).reduce((n, l) => n + (!l.map ? (lost ? 9 : own || has ? 1 : 3) : l.map.people.some((p) => p.id === me) && !l.map.live ? 40 : own ? 6 : 1), 0)
  let best = { x: 0, y: 0 }
  for (const l of lies) for (const [dx, dy] of [[0, 0], [430, 300], [-430, 300], [430, -300], [-430, -300]]) { const c = { x: l.x + dx, y: l.y + dy }; if (worth(c) > worth(best)) best = c }
  const from = lies.find((l) => l.map && l.map.id === see), start: Sight = { ...(from ?? best), zoom }
  const xs = lies.map((l) => l.x), ys = lies.map((l) => l.y), bounds: [number, number, number, number] = lies.length ? [Math.min(...xs) - 900, Math.min(...ys) - 700, Math.max(...xs) + 900, Math.max(...ys) + 700] : [-2000, -1000, 2000, 1000]
  const now = lies.find((l) => l.id === picked)
  const press = (which: string | null) => {
    const l = lies.find((q) => q.id === which)
    if (l?.map) return go(`/map/${l.map.slug}`)
    setPicked(l ? l.id : null)
  }
  const build = async () => {
    if (lost) {
      const done = await act.run(() => mapvis.changeMap(lost.id, { spot: now!.id }))
      await load()
      return done && setPicked(null)
    }
    const got = await act.run(() => mapvis.makeMap({ title: now!.name, group: id, spot: now!.id }))
    if (!got) return void load()
    go(`/map/${got.map.slug}/${knowsHow('first') ? 'idea' : 'build'}`)
    void again()
  }
  // whoever started an island before he was in here can bring it along, and doesn't have to start over
  const mine = home.maps.filter((m) => !m.group && m.may.includes('move')), bring = async (m: Card) => {
    const done = await act.run(() => mapvis.moveMap(m.id, id, now!.id))
    setOpen(null)
    await Promise.all([load(), again()])
    if (done) setPicked(null)
  }
  enter.current = () => (now && free(now.place) ? void build() : now?.map && !lost ? press(now.id) : undefined)
  const fly = (l: (typeof lies)[number]) => {
    document.querySelector('.ocean')?.dispatchEvent(new CustomEvent('look', { detail: { x: l.x, y: l.y, zoom } }))
    setPicked(l.id)
  }
  // somebody who knows what he wants types the first letters of its name
  letters.current = (word) => {
    const names = (q: (typeof lies)[number]) => [q.name, q.place?.name ?? ''].map((n) => n.toLowerCase())
    const l = lies.find((q) => names(q).some((n) => n.startsWith(word))) ?? lies.find((q) => names(q).some((n) => n.split(/\W+/).some((w) => w.startsWith(word))))
    if (!l) return
    fly(l)
  }
  // he can start it and draw anyway
  const unlit = !own && !!sea.first && !(sea.lighthouse && sea.lighthouse.done >= sea.lighthouse.of)
  const say = act.wrong || (now && free(now.place) ? (unlit ? 'Finish your lighthouse first.' : '') : lost && !now ? `Where does ${lost.title} lie?` : tip)

  return (
    <>
      <Ocean isles={isles} start={start} bounds={bounds} pressed={press} ready={group.maps.every((m) => m.id in pics)} hold={picked} boxes=".p-bar, .gray">
        {sea.waters.map((w) => ({ w, in: lies.filter((l) => l.place?.water === w.id) })).filter((q) => q.in.length).map(({ w, in: all }) => <b key={w.id} className="water-name n" data-at={`water ${w.id}`} data-spot={`${all.reduce((n, l) => n + l.x, 0) / all.length} ${all.reduce((n, l) => n + l.y, 0) / all.length}`}>{w.name}</b>)}
        {lies.map((l) => (
          <span key={l.id} className="under" data-at={l.id}>
            {l.map
              ? <A className="plate isle" to={`/map/${l.map.slug}`}><b className="n">{l.name}</b>{l.map.people.slice(0, 2).map((p) => <span key={p.id} className="dim n">{p.nick}</span>)}</A>
              : <button className={`none n${l.id === picked ? ' lit' : ''}`} onClick={() => setPicked(l.id === picked ? null : l.id)}>{l.name}{l.id === picked && !!l.place?.years && <span className="dim"> {rounds(l.place.years)}</span>}</button>}
          </span>
        ))}
      </Ocean>
      <Top back={`/group/${id}`} tip={`Back to ${group.name}`} name="The ocean" say={<nav className="p-tabs">
        <button type="button" onClick={() => setOpen('find')}>Find an island</button>
      </nav>}>
        {now && free(now.place)
          ? <>
              {!lost && mine.length > 0 && <Btn off={act.busy} go={() => (mine.length > 1 ? setOpen('mine') : void bring(mine[0]))}>{mine.length > 1 || mine[0].title.length > 18 ? 'Put mine here' : `Put ${mine[0].title} here`}</Btn>}
              <Btn gold off={act.busy} go={() => void build()}>{lost ? 'Put it here' : `Build ${now.name}`}</Btn>
            </>
          : null}
      </Top>
      {say && <p className={`plate say gray${act.wrong ? ' wrong' : ''}`}>{say}</p>}
      {open === 'mine' && now && <Over title={now.name} close={() => setOpen(null)}><div className="many">{mine.map((m) => <button type="button" key={m.id} className="button n" disabled={act.busy} onClick={() => void bring(m)}>{m.title}</button>)}</div><Wrong say={act.wrong} /></Over>}
      {open === 'find' && <Find lies={lies} close={() => setOpen(null)} take={(id) => { const l = lies.find((q) => q.id === id); setOpen(null); if (l) fly(l) }} />}
    </>
  )
}

/** every island by its name, for somebody who knows what he wants and doesn't see it */
function Find({ lies, close, take }: { lies: { id: string; name: string; map: Card | null }[]; close: () => void; take: (id: string) => void }) {
  const [word, setWord] = useState(''), w = word.trim().toLowerCase()
  const starts = (l: { name: string }) => l.name.toLowerCase().split(/\W+/).some((q) => q.startsWith(w)) || l.name.toLowerCase().startsWith(w)
  const some = lies.filter(starts), fits = (some.length ? some : lies.filter((l) => l.name.toLowerCase().includes(w))).sort((a, b) => a.name.localeCompare(b.name))
  const free = fits.filter((l) => !l.map), there = fits.filter((l) => l.map), first = [...free, ...there][0]
  return (
    <Over title="Find an island" close={close} onSubmit={() => first && take(first.id)}>
      <input className="field n" aria-label="Its name" placeholder="Its name" value={word} onChange={(e) => setWord(e.target.value)} />
      <div className="names">
        {free.length > 0 && <><p>Free</p><div className="many">{free.map((l) => <button type="button" key={l.id} className={`none n${w && l === first ? ' lit' : ''}`} onClick={() => take(l.id)}>{l.name}</button>)}</div></>}
        {there.length > 0 && <><p>Taken</p><div className="many">{there.map((l) => <button type="button" key={l.id} className={`button n${w && l === first ? ' lit' : ''}`} onClick={() => take(l.id)}>{l.name}</button>)}</div></>}
        {!first && <p>Nothing like that.</p>}
      </div>
    </Over>
  )
}
