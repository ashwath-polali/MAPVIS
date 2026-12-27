import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { With } from './App.tsx'
import { LOCAL } from './computer.ts'
import { type IslandPage, type PageName } from './island.ts'
import type { Keeper, Trouble } from './keeper.ts'
import { into, remember, stepsOf, useKeeper } from './opened.ts'
import { saved } from './time.ts'
import { MapMenu } from './MapMenu.tsx'
import { Over, useDo, Wrong } from '../ui/Say.tsx'
import { Btn, InBar } from '../ui/pro.tsx'
import { Top } from '../ui/Page.tsx'
import { newest, usePage } from './pages.tsx'
import { playing } from './play.ts'
import { sawAnswer } from './said.ts'
import './map.css'
import { Working } from '../finish/going.tsx'
import { useList, WhatsNext, type List } from '../finish/Missing.tsx'
import { does, pointers } from './pointers.ts'
import { Tour, useTour } from '../ui/Tour.tsx'
import { howFar, kitOf, sideOf, sidesOf, stepOf, type Step } from './steps.ts'
import { useAhead } from './ahead.ts'
import { usePlays } from '../finish/usePlays.ts'
import { news } from '../finish/news.ts'
import { A, go } from './way.tsx'

/** an open island: the bar on top, and the page that belongs to the tab. without a page it opens where he was */
export function Island({ slug, page, home, again: reload }: With & { slug: string; page?: PageName }) {
  const { keeper, wrong } = useKeeper(slug, home.me!)
  const map = keeper?.map
  useEffect(() => {
    if (!map) return
    // a map that only has an address for its own page, or a step this kind of map doesn't have
    if (!page || !sidesOf(kitOf(map)).some((q) => q.steps.some((r) => r.pages.includes(page)))) return go(news(map) && kitOf(map) === 'ocean' ? `/map/${map.slug}/ocean` : into(map, sidesOf(kitOf(map))[0]), true)
    remember(map.id, page)
    sawAnswer(map.reviews)
    document.title = `${map.title} · MAPVIS`
  }, [map?.id, map?.title, page])

  // whoever goes to another page gets the newest one, so nobody has to close anything when MAPVIS got better in the meantime
  useEffect(() => { if (keeper && page) void newest(keeper.save) }, [keeper, page])

  // Ctrl and S for the people who are used to it, Alt with a number for the steps, and Alt M for the other side
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const alt = e.altKey && !e.ctrlKey && map && page, n = alt ? stepsOf(map, sidesOf(kitOf(map)).find((q) => q.id === sideOf(page).id) ?? sideOf(page), stepOf(page))[Number(e.code.replace('Digit', '')) - 1] : undefined
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') void keeper?.now()
      else if (n && map) go(`/map/${map.slug}/${n.pages[0]}`)
      else if (alt && e.code === 'KeyM') { const to = sidesOf(kitOf(map)).find((q) => q.id !== sideOf(page).id); if (to) go(into(map, to)) }
      else return
      e.preventDefault()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [keeper, map?.slug, page])

  if (wrong) return <Sorry say={wrong} />
  if (!keeper || !map || !page) return <div className="sea"><img src="/look/sea.webp" alt="" /></div>
  return <Whole key={map.id} keeper={keeper} page={page} home={home} again={reload} />
}

/** the page that's open and the bar over it. both know the same: what's there, what's missing, and if somebody plays right now */
function Whole({ keeper, page, home, again }: With & { keeper: Keeper; page: PageName }) {
  const { map } = keeper, [game, setGame] = useState<string | null>(null), [lost, setLost] = useState(false), visit = useRef(0)
  // two rows up there, on every page of an island
  useLayoutEffect(() => { const { classList } = document.documentElement; classList.add('in-island'); return () => classList.remove('in-island') }, [])
  useEffect(() => { visit.current++; setGame(null); setLost(false) }, [page])
  const play = () => { const at = visit.current; void playing(map).catch(() => null).then((to) => { if (visit.current !== at) return; setGame(to); setLost(!to) }) }
  const more = useMemo<IslandPage>(() => ({ map, file: keeper.file, change: keeper.change, save: keeper.save, look: () => keeper.look(), may: map.may, go: (to) => go(`/map/${map.slug}/${to}`), play }), [map, keeper])
  const list = useList(more)
  usePlays(more, home.me!.nick)
  return (
    <>
      <Open key={keeper.turn} more={more} page={page} nick={home.me!.nick} game={game} stop={() => setGame(null)} />
      <Bar keeper={keeper} page={page} home={home} again={again} more={more} list={list} />
      {lost && <NoGame close={() => setLost(false)} />}
    </>
  )
}

function Open({ more, page, nick, game, stop }: { more: IslandPage; page: PageName; nick: string; game: string | null; stop: () => void }) {
  const Page = usePage(page)
  useAhead(more, page, nick)
  // the page underneath is gone in the meantime, so the laptop only has the game to do
  if (game) return (
    <>
      <iframe className="plays" src={game} title={more.map.title} allow="autoplay" referrerPolicy="origin" onLoad={(e) => e.currentTarget.contentWindow?.focus()} />
      {/* the keys still belong to the game after a click up here */}
      <div onMouseDown={(e) => e.preventDefault()}><InBar><Btn on keys="Esc" go={stop}>Stop</Btn></InBar></div>
    </>
  )
  if (Page) return <Page {...more} />
  return <><div className="sea"><img src="/look/sea.webp" alt="" /></div>{Page === null && <p className="plate say" style={{ left: 'var(--edge)' }}>This page isn't here yet.</p>}</>
}

const SAYS = { done: 'Done', doing: 'Started', new: 'Not started yet' }

/** on top the name, the two sides, if everything is saved, and whatever the page puts in there with InBar. under it the steps of the open side, and the one thing that comes next */
function Bar({ keeper, page, home, again, more, list }: With & { keeper: Keeper; page: PageName; more: IslandPage; list: List }) {
  const { map, trouble } = keeper, [menu, setMenu] = useState<{ left: number; top: number } | null>(null), other = map.hand && !map.hand.mine && !trouble ? map.hand.nick : ''
  /** he closed the question without an answer. it's behind the words in the bar then */
  const [later, setLater] = useState<Trouble['kind']>(), asks = trouble && trouble.kind !== later ? trouble : null, close = () => setLater(trouble!.kind)
  useEffect(() => { if (!trouble) setLater(undefined) }, [trouble])
  const list_ = map.group ? `/group/${map.group.id}?see=${map.id}` : '/maps', back = `/map/${map.slug}`, kit = kitOf(map), sides = sidesOf(kit), side = sides.find((q) => q.id === sideOf(page).id) ?? sideOf(page), here = stepOf(page), known = list.inGame || list.rows.length > 0, none = list.inGame && !map.files['games.json']
  const [tour, setTour] = useTour(page, map.may.includes('build') && !trouble && !news(map))
  const far = (q: Step) => {
    const f = howFar(q, list.rows, list.inGame)
    // it only lies on the ocean of the game once somebody said yes, and a map without a minigame has nothing to be done with
    if (q.id === 'ocean' && f.how === 'done' && !list.inGame && !map.reviews.some((r) => r.what === 'game' && r.answer === 'yes')) return { ...f, how: 'doing' as const }
    return sideOf(q.pages[0]).id === 'minigame' && none ? { ...f, how: 'new' as const } : f
  }
  return (
    <>
      <header className="p-bar bar-of">
        <div className="p-top">
          <div className="p-home">
            <A className="p-back" to={back} aria-label="Back" data-tip="Back to its own page">{null}</A>
            <button className={`p-name dots-of${map.title.length > 13 ? ' long' : ''}`} aria-label={`More about ${map.title}`} data-tip={map.title.length > 34 ? map.title : undefined} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu(menu ? null : { left: r.left, top: r.bottom + 4 }) }}><span className="n">{map.title}</span></button>
          </div>
          <nav className="p-sides" aria-label="Sides">{sides.length > 1 && sides.map((s) => { const all = stepsOf(map, s, s === side ? here : undefined), done = all.filter((q) => far(q).how === 'done').length
            return <A key={s.id} to={s === side ? `/map/${map.slug}/${page}` : s.id === 'minigame' && none ? `/map/${map.slug}/code` : into(map, s)} className={s === side ? 'here' : ''} aria-current={s === side ? 'true' : undefined} data-tip={s.says} data-keys="Alt M"><b>{s.name}</b><i>{s.id === 'minigame' && none ? 'none' : known ? `${done} of ${all.length} done` : ''}</i></A> })}</nav>
          <Draft keeper={keeper} other={other} alarm={!!trouble && !asks} open={() => setLater(undefined)} />
          <div className="p-slot" id="in-bar" />
        </div>
        <div className="p-way">
          <nav className="p-steps" aria-label={`Steps of the ${side.name.toLowerCase()}`}>{(side.id === 'minigame' && none ? [] : stepsOf(map, side, here)).map((q, i) => { const { how, done, all } = far(q)
            return <A key={q.id} to={`/map/${map.slug}/${q === here ? page : q.pages[0]}`} className={`${known ? how : 'new'}${q === here ? ' here' : ''}`} aria-current={q === here ? 'step' : undefined} aria-label={`${q.name}, ${SAYS[how].toLowerCase()}`} data-tip={how === 'doing' && all > 1 && done < all ? `${SAYS.doing}, ${done} of ${all}` : SAYS[how]} data-keys={`Alt ${i + 1}`}><u>{how === 'done' && known ? '' : i + 1}</u>{q.name}{q.id === 'floor' && <Working of={keeper} />}</A> })}</nav>
          <WhatsNext {...more} list={list} page={page} />
        </div>
        <div className="p-does"><span>{does(page, kit, !!keeper.looks || !map.may.includes('build'))}</span><button type="button" aria-label="How this page works" data-tip="How this page works" onClick={() => setTour(!tour)}>?</button></div>
      </header>
      {tour && <Tour name={page} points={pointers(page, kit)} close={() => setTour(false)} />}
      {menu && <MapMenu map={{ ...map, may: keeper.may }} home={home} at={menu} close={() => setMenu(null)} rename={async (title) => { await keeper.rename(title); void again() }} old={() => { void keeper.now().then(() => go(`/map/${map.slug}?history`)) }} done={async (gone) => { await again(); if (gone) go(list_); else await keeper.look() }} />}
      {asks?.kind === 'newer' && (
        <Over comes title={asks.nick ? `${asks.nick} changed it too` : 'You changed it somewhere else'} close={close}>
          <p>The other one stays in the old versions.</p>
          <div className="many"><button type="button" className="button" onClick={keeper.theirs}>Take the new one</button><button type="button" className="button" onClick={keeper.mine}>Keep mine</button></div>
        </Over>
      )}
      {asks?.kind === 'hand' && (
        <Over comes title={`${asks.nick} is building`} close={close}>
          <div className="many"><button type="button" className="button" onClick={keeper.theirs}>Only look</button><button type="button" className="button" onClick={keeper.mine}>Take over</button></div>
        </Over>
      )}
      {(asks?.kind === 'offline' || asks?.kind === 'no') && (
        <div className="trouble quiet panel">
          <p>{asks.say}</p>
          <div><button className="button" onClick={keeper.mine}>Try again</button><button className="shut" aria-label="Close" onClick={close} /></div>
        </div>
      )}
    </>
  )
}

/** if somebody only looks or if it's a draft, when it was saved, and the ways back: everything it ever was, and what's live */
function Draft({ keeper, other, alarm, open }: { keeper: Keeper; other: string; alarm: boolean; open: () => void }) {
  const { map, trouble } = keeper, [sure, setSure] = useState(false), { busy, wrong, run } = useDo(), builds = keeper.may.includes('build'), history = () => { void keeper.now().then(() => go(`/map/${map.slug}?history`)) }
  if (alarm) return <button className="p-saved saved" onClick={open}><span className="alarm">Not saved</span></button>
  if (keeper.looks) return <><span className="p-saved saved" role="status">You're looking at version {map.live}. Nothing changes here.</span><span className="p-draft">{builds && <Btn gold go={keeper.begin}>Make changes</Btn>}<Btn quiet tip="Everything it was before" go={history}>History</Btn></span></>
  const says = trouble ? 'Not saved' : other ? <><span className="n">{other}</span> is building</> : !builds ? 'You can only look at this one' : keeper.saving ? 'Draft, saving' : keeper.waiting ? 'Draft, not saved yet' : keeper.backs && !map.works ? 'Draft, nothing changed yet' : `Draft, saved ${saved(map.changed.at)}`
  return (
    <>
      <span className="p-saved saved" role="status">{says}</span>
      <span className="p-draft"><Btn quiet tip="Everything it was before" go={history}>History</Btn>{builds && keeper.backs && <Btn quiet tip={`Back to version ${map.live}`} go={() => (map.works || keeper.waiting ? setSure(true) : void keeper.throwAway())}>Throw&nbsp;<span className="wide">the&nbsp;draft&nbsp;</span>away</Btn>}</span>
      {sure && (
        <Over title="Throw the draft away?" close={() => setSure(false)} onSubmit={async () => { if (await run(async () => { await keeper.throwAway(); return true })) setSure(false) }}>
          <p>Then it's version {map.live} again. The draft stays in the history.</p>
          <Wrong say={wrong} />
          <div className="many"><button className="button go" disabled={busy}>Throw it away</button><button type="button" className="button" onClick={() => setSure(false)}>Keep it</button></div>
        </Over>
      )}
    </>
  )
}

/** why there's nothing to play. on a laptop the game isn't there, and on the internet it's the public one, and that takes a new island with its next version */
export const NoGame = ({ close }: { close: () => void }) => (
  <Over title={LOCAL ? "The game can't be reached" : "It isn't in the game yet"} close={close}><p>{LOCAL ? 'Is the internet there?' : 'It got its yes, and the next version of the game has it.'}</p></Over>
)

export const Sorry = ({ say, again }: { say: string; again?: () => void }) => (
  <>
    <div className="sea"><img src="/look/sea.webp" alt="" className="calm" /></div>
    <Top back="/maps" tip="Your islands" name="Your islands">{again && <Btn gold go={again}>Try again</Btn>}</Top>
    <p className="plate say" style={{ left: 'var(--edge)' }}>{say}</p>
  </>
)
