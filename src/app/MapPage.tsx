import { useEffect, useMemo, useRef, useState } from 'react'
import { mapvis, type FileInfo, type Full } from '../../server/client.ts'
import { painted } from '../../server/gray.ts'
import { useList, type List } from '../finish/Missing.tsx'
import { Top } from '../ui/Page.tsx'
import { Btn, Frame } from '../ui/pro.tsx'
import { useDo, Wrong } from '../ui/Say.tsx'
import type { With } from './App.tsx'
import { Look } from './Card.tsx'
import { gameAt, isPlace } from './computer.ts'
import type { IslandPage, PageName } from './island.ts'
import { NoGame, Sorry } from './Island.tsx'
import type { Keeper } from './keeper.ts'
import './map.css'
import { Builders } from './MapMenu.tsx'
import { into, stepsOf, useKeeper } from './opened.ts'
import { pictureIn } from './pictures.ts'
import { playing } from './play.ts'
import { howFar, kitOf, sidesOf, type Kit, type Step } from './steps.ts'
import { saved, when } from './time.ts'
import { A, go } from './way.tsx'

type Old = Awaited<ReturnType<typeof mapvis.versions>>['versions'][number]

/** the big picture of a map: the painting itself, or the drawing as long as nobody painted it */
const bigOf = (files: Record<string, FileInfo>): Promise<string | null> => (painted(files) ? Promise.resolve(files['map/scene.png'].url) : pictureIn(files))

/** what's going on with a map, in plain words, and the color of the dot in front of it */
export function stateOf(map: Full, kit: Kit, now = new Date()): [says: string, how: 'live' | 'draft' | 'waits' | ''] {
  const waits = map.reviews.find((r) => !r.answer), game = map.game?.name ?? 'the game', live = map.live !== null, still = !live ? '' : kit === 'ocean' ? ` The game still shows version ${map.live}.` : ` What's live is still version ${map.live}.`
  if (waits) return [`Waiting for a yes from ${map.group?.owner ?? 'the owner'}${waits.what === 'game' ? '' : ' before it gets painted'}.${still}`, 'waits']
  if (live && !map.works) return [kit === 'ocean' ? `Live in ${game}, version ${map.live}` : `Live, version ${map.live}`, 'live']
  if (live) return [`Draft. Saved at ${saved(map.changed.at, now)}.${still}`, 'draft']
  return [map.group ? (kit === 'ocean' ? `Not in the game yet. Saved at ${saved(map.changed.at, now)}.` : `Not live yet. Saved at ${saved(map.changed.at, now)}.`) : `Only you see it. Saved at ${saved(map.changed.at, now)}.`, '']
}

/** what an old version was */
export function nameOf(v: Pick<Old, 'why' | 'number'>, live: number | null): string {
  if (v.why === 'live') return v.number === null ? 'Live once' : `Version ${v.number}${v.number === live ? ', live now' : ''}`
  return { saved: 'Saved', aside: 'Put aside', asked: 'Asked for a yes', thrown: 'Draft, thrown away' }[v.why]
}

/** the page of a map: what it looks like, what's going on with it, and everything somebody can do from here */
export function MapPage({ slug, home, again, year }: With & { slug: string; /** the game opens right away, in this school year */ year?: number }) {
  const { keeper, wrong } = useKeeper(slug, home.me!), title = keeper?.map.title
  useEffect(() => { if (title) document.title = `${title} · MAPVIS` }, [title])
  if (wrong) return <Sorry say={wrong} />
  if (!keeper) return <div className="sea"><img src="/look/sea.webp" alt="" /></div>
  return <Whole key={keeper.map.id} keeper={keeper} home={home} again={again} year={year} />
}

function Whole({ keeper, home, again, year }: With & { keeper: Keeper; year?: number }) {
  const { map, may } = keeper, kit = kitOf(map), sides = sidesOf(kit), can = (w: string) => may.includes(w)
  const [pic, setPic] = useState<string | null>(), [old, setOld] = useState<Old[]>(), [seen, setSeen] = useState<Old>(), [was, setWas] = useState<string | null>(), [game, setGame] = useState<string | null>(null), [lost, setLost] = useState(false), [who, setWho] = useState(false), [every, setEvery] = useState(false), [news, setNews] = useState('')
  const { busy, wrong, run } = useDo(), history = useRef<HTMLElement>(null)
  const more = useMemo<IslandPage>(() => ({ map, file: keeper.file, change: () => {}, save: keeper.save, look: () => keeper.look(), may: [], go: (to: PageName) => go(`/map/${map.slug}/${to}`), play: () => {} }), [map, keeper])
  const list = useList(more)

  const key = `${map.files['map/scene.png']?.sha} ${map.files['plan.json']?.sha} ${map.files['small.webp']?.sha}`
  useEffect(() => { let gone = false; void bigOf(map.files).then((p) => gone || setPic(p)).catch(() => gone || setPic(null)); return () => { gone = true } }, [key])
  useEffect(() => { let gone = false; void mapvis.versions(map.id).then((r) => gone || setOld(r.versions)).catch(() => {}); return () => { gone = true } }, [map.id, map.rev, map.live])
  // somebody pressed History in the editor
  useEffect(() => { if (old && new URLSearchParams(location.search).has('history')) history.current?.scrollIntoView({ block: 'start' }) }, [!!old])
  useEffect(() => {
    if (!seen) return setWas(undefined)
    let gone = false
    void run(async () => bigOf((await mapvis.oldVersion(map.id, seen.id)).files)).then((p) => gone || (p !== undefined && setWas(p)))
    return () => { gone = true }
  }, [seen?.id])
  useEffect(() => {
    if (!seen && !game) return
    const out = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSeen(undefined); setGame(null) } }
    addEventListener('keydown', out)
    return () => removeEventListener('keydown', out)
  }, [!!seen, !!game])

  const back = async (v: Old) => {
    const live = v.why === 'live' && v.number === map.live
    if (!(await run(async () => { await keeper.save(); await (live ? keeper.throwAway() : mapvis.goBack(map.id, v.id, keeper.map.rev).then(keeper.reload)); return true }))) return
    setSeen(undefined)
    setNews(live ? `It's version ${map.live} again. The draft is still in here.` : map.live === null ? "That's what it is now. What it was before is still in here." : `That's the draft now. ${kit === 'ocean' ? 'The game' : 'Everybody'} still sees version ${map.live}.`)
    void again()
  }
  const asked = map.reviews.find((r) => r.what === 'game' && !r.answer), last = map.reviews.find((r) => r.what === 'game'), boss = can('answer'), own = can('go live'), wants = (own || (kit === 'plain' && !!map.group && can('ask') && !asked)) && (map.live === null || map.works)
  /** whoever says yes in the group doesn't have to ask himself first, and nobody asks about his own map */
  const ask = () => void run(async () => {
    await keeper.save()
    if (own) { await mapvis.goLive(map.id); await keeper.reload(); return again() }
    const { review } = await mapvis.ask(map.id, 'game', '')
    if (boss) await mapvis.answer(review.id, 'yes', '')
    await keeper.reload()
    await again()
  })
  const play = () => void playing(map).catch(() => null).then((to) => { setGame(to); setLost(!to) })
  const shown = game ?? (year ? gameAt(map.slug, isPlace(map.slug) ? undefined : year) : null), stop = () => { setGame(null); if (year) go(`/map/${map.slug}`, true) }
  const builds = can('build'), [says, how] = stateOf(map, kit), rows = old?.filter((v) => !(v.number !== null && v.number === map.live && !map.works)) ?? [], now = old?.find((v) => v.number !== null && v.number === map.live), few = every ? rows : rows.slice(0, 6)
  const canPlay = kit === 'ocean' && (map.live !== null || map.reviews.some((r) => r.what === 'game' && r.answer === 'yes')), walks = !canPlay && !!map.files['map/levels.png']
  const home_ = map.group ? `/group/${map.group.id}?see=${map.id}` : '/maps'
  if (shown) return <><Top back={`/map/${map.slug}`} tip="Back to the map" name={map.title}><Btn on keys="Esc" go={stop}>Stop</Btn></Top><iframe className="plays mp-plays" src={shown} title={map.title} allow="autoplay" referrerPolicy="origin" onLoad={(e) => e.currentTarget.contentWindow?.focus()} /></>
  return (
    <>
      <Top back={home_} tip={`Back to ${map.group?.name ?? 'My maps'}`} name={map.group?.name ?? 'My maps'} />
      <Frame rail={false} list={false} className="mp">
        <main className="p-view">
          <Look key={`${seen?.id} ${seen ? was : pic}`} url={seen ? was : pic} />
          {seen && <div className="mp-was"><span><b>{nameOf(seen, map.live)}</b>, {when(seen.at)}</span><Btn go={() => setSeen(undefined)} keys="Esc">Back to now</Btn>{builds && <Btn gold off={busy} go={() => void back(seen)}>Go back to this one</Btn>}</div>}
        </main>
        <aside className="mp-side">
          <section>
            <h1 className="n">{map.title}</h1>
            <p className={`mp-state ${how}`} role="status">{says}</p>
            <div className="mp-do">
              <Btn gold go={() => go(into(map, sides[0]))}>{builds ? 'Edit the map' : 'Look around'}</Btn>
              {sides[1] && <Btn go={() => go(into(map, sides[1]))}>{builds ? 'Edit the minigames' : 'The minigames'}</Btn>}
              {canPlay && <Btn go={play}>Play it</Btn>}
              {wants && <Btn off={busy} go={ask}>{own || boss ? 'Make it live' : last?.answer === 'not yet' ? 'Ask again' : 'Ask for a yes'}</Btn>}
              {kit === 'plain' && asked && (boss ? <Btn go={() => go(`/waiting/${asked.id}`)}>Look at it and say yes</Btn> : builds && <Btn off={busy} go={() => void run(async () => { await mapvis.takeBack(asked.id); await keeper.reload() })}>Take it back</Btn>)}
              {can('take down') && <Btn off={busy} go={() => void run(async () => { await mapvis.takeOutOfTheGame(map.id); await keeper.reload(); await again() })}>Take it down</Btn>}
              {walks && <Btn go={() => go(`/map/${map.slug}/finish`)}>Walk on it</Btn>}
            </div>
            {wrong && <p className="alarm mp-next"><Wrong say={wrong} /></p>}
            {last?.answer === 'not yet' && last.words && <p className="mp-next"><span className="n">{last.answeredBy}</span>: {last.words}</p>}
            {kit === 'ocean' && builds && map.works && !asked && <p className="mp-next">When it's done, ask for a yes on the step On the ocean.</p>}
          </section>
          <section>
            <h2>How far it is</h2>
            {sides.map((s) => <div key={s.id}>{sides.length > 1 && <h3>{s.name}</h3>}<nav className="mp-steps" aria-label={s.name}>{stepsOf(map, s).map((q, i) => <Far key={q.id} step={q} n={i + 1} map={map} list={list} />)}</nav></div>)}
          </section>
          {map.group && (
            <section>
              <h2>Who's on it{can('people') && <Btn go={() => setWho(true)}>Add somebody</Btn>}</h2>
              {map.people.length ? <ul className="mp-who">{map.people.map((p) => <li key={p.id} className="n">{p.nick}{p.id === home.me!.id ? ' (you)' : ''}</li>)}</ul> : <p>Nobody yet.</p>}
            </section>
          )}
          <section ref={history}>
            <h2>History</h2>
            {news && <p className="teal" role="status">{news}</p>}
            {old && <ul className="mp-old">
              <li><div><b className="big">{map.live === null ? 'Now' : map.works ? 'Draft' : `Version ${map.live}, live now`}</b><em>{when(!map.works && now ? now.at : map.changed.at)}{(!map.works && now ? now.by : map.changed.by) && <>, <span className="n">{!map.works && now ? now.by : map.changed.by}</span></>}</em></div><div>{seen && <Btn go={() => setSeen(undefined)}>Look</Btn>}</div></li>
              {few.map((v) => (
                <li key={v.id} className={seen?.id === v.id ? 'on' : ''}>
                  <div><b className={v.why === 'live' ? 'big' : ''}>{nameOf(v, map.live)}</b><em>{when(v.at)}{v.by && <>, <span className="n">{v.by}</span></>}</em></div>
                  <div><Btn on={seen?.id === v.id} go={() => setSeen(seen?.id === v.id ? undefined : v)}>Look</Btn>{builds && <Btn off={busy} go={() => void back(v)}>Go back to this one</Btn>}</div>
                </li>
              ))}
            </ul>}
            {rows.length > 6 && <div className="mp-more"><Btn go={() => setEvery(!every)}>{every ? 'Show fewer' : `Show all ${rows.length}`}</Btn></div>}
          </section>
        </aside>
      </Frame>
      {who && <Builders map={{ ...map, may }} done={async () => { await keeper.look(); await again() }} close={() => setWho(false)} />}
      {lost && <NoGame close={() => setLost(false)} />}
    </>
  )
}

/** one step, how far it is, and a click goes there */
function Far({ step, n, map, list }: { step: Step; n: number; map: Full; list: List }) {
  const f = howFar(step, list.rows, list.inGame), known = list.inGame || list.rows.length > 0, code = step.pages.includes('code') || step.pages.includes('game'), none = code && list.inGame && !map.files['games.json'], how = !known || none ? 'new' : f.how
  return <A to={`/map/${map.slug}/${step.pages[0]}`} className={how}><u>{how === 'done' ? '' : n}</u>{step.name}<span>{!known ? '' : none ? 'Not in here yet' : how === 'done' ? 'Done' : how === 'doing' ? `${f.done} of ${f.all}` : 'Not started yet'}</span></A>
}
