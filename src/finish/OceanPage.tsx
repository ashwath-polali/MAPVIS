import { useEffect, useMemo, useRef, useState } from 'react'
import { mapvis, Nope, type FileInfo, type Place } from '../../server/client.ts'
import { LINE } from '../app/GroupPage.tsx'
import type { IslandPage } from '../app/island.ts'
import { close } from '../app/near.ts'
import { pictureIn } from '../app/pictures.ts'
import { everyNow } from '../app/awake.ts'
import { LOCAL } from '../app/computer.ts'
import { agreed } from '../app/play.ts'
import { go } from '../app/way.tsx'
import { Ocean, type Lies, type Sight } from '../ui/Ocean.tsx'
import { useDo } from '../ui/Say.tsx'
import { Alone } from './Alone.tsx'
import { ComesUp, sightAt } from './ComesUp.tsx'
import css from './finish.css?inline'
import { backOrOn, Btn, Frame, InBar, Line, Panel, Row, typing, Undos, useKeys, Zoom } from '../ui/pro.tsx'
import { ON_OCEAN } from '../page/shortcuts.ts'
import { Empty } from './kit.tsx'
import { useAsks } from './Missing.tsx'
import { news as fresh, saw } from './news.ts'
import { NowWrite, useCode, useInTheGame } from './NowWrite.tsx'
import { paper } from './stage.ts'
import { useLast } from './yes.tsx'

const GRAY = [['1', 376], ['2', 300], ['3', 366], ['4', 338]] as const
const and = (names: string[]) => names.join(', ').replace(/, ([^,]*)$/, ' and $1')
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
type Sea = { waters: { id: string; name: string; x: number; y: number }[]; places: Place[] }

/** where the island lies. everything is as big as in the game, so he sees who his neighbors are. it's the last page, so it asks for the yes too */
export default function OceanPage(props: IslandPage) {
  const { map, may } = props, has = useCode(map), group = map.group?.id, [sea, setSea] = useState<Sea>(), [pics, setPics] = useState<Record<string, Tight>>({}), [own, setOwn] = useState<Tight | null>(null), [spot, setSpot] = useState<string | null>(map.spot), [seen, setSeen] = useState<string | null>(map.spot), act = useDo(), box = useRef<HTMLDivElement>(null), builds = may.includes('build')
  const { last, setLast, look: news } = useLast(props), [left, setLeft] = useState(1), [list, setList] = useState(false), [found, setFound] = useState<string[]>([]), [who, setWho] = useState<string[]>([]), since = useRef(0)
  useAsks({ tell: setLeft, open: list, setOpen: setList, found, spot })
  const waits = !!last && !last.answer, boss = may.includes('answer'), yes = last?.answer === 'yes' ? last : null, inGame = useInTheGame(map)
  // the day it gets into the game: it's under water, it's up, and then its name is under it. round starts the ocean from the front for that
  const [day, setDay] = useState<'deep' | 'up' | 'named' | null>(null), [round, setRound] = useState(0)
  // the address of the real game with this island in it. null when nobody handed in the code yet
  const [game, setGame] = useState<string | null>(), [plays, setPlays] = useState(false), [card, setCard] = useState(false)
  // where it lay before, and where it lay before somebody took that back
  const [was, setWas] = useState<(string | null)[]>([]), [then, setThen] = useState<(string | null)[]>([]), [closeBy, setCloseBy] = useState(1), [keys, keysBox] = useKeys(ON_OCEAN), step = useRef<(way: 'undo' | 'redo') => void>(() => {})
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const way = typing(e) ? null : backOrOn(e); if (way) { e.preventDefault(); step.current(way) } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  const mine = ['map/scene.png', 'small.webp', 'plan.json'].map((n) => map.files[n]?.sha).find(Boolean)
  useEffect(() => { let gone = false; void onTheSea(map.files).then((q) => gone || setOwn(q)); return () => { gone = true } }, [mine])

  // in the game they lie far apart, because people sail there. in here they're as close together as on the ocean of the group, and they stay where they are while the page is open
  const laid = useRef<{ of: string; at: Map<string, Place> }>(undefined)
  const near = (got: Sea): Sea => {
    // a place that somebody else has, and nobody has built anything on it yet, only makes people wonder
    const there = got.places.filter((p) => p.free || p.map), of = there.map((p) => p.id).sort().join()
    // whatever lies there already never moves while the page is open
    if (laid.current?.of !== of) laid.current = { of, at: new Map([...close(there).map((p) => [p.id, p] as const), ...(laid.current?.at ?? [])]) }
    const places = there.map((p) => { const { x, y } = laid.current!.at.get(p.id)!; return { ...p, x, y } })
    return { places, waters: got.waters.flatMap((w) => { const all = places.filter((p) => p.water === w.id), middle = (k: 'x' | 'y') => all.reduce((n, p) => n + p[k], 0) / all.length; return all.length ? [{ ...w, x: middle('x'), y: middle('y') }] : [] }) }
  }
  const load = async () => {
    if (!group) return
    const got = await act.run(() => mapvis.places(group))
    if (!got) return
    setSea(near(got))
    for (const p of got.places) if (p.map && p.map.id !== map.id) void onTheSea(p.map.files).then((q) => setPics((all) => ({ ...all, [p.id]: q })))
  }
  useEffect(() => void load(), [group])
  // whoever waits for a yes wants to know from whom
  useEffect(() => {
    if (group && waits) void mapvis.group(group).then(({ group: g }) => setWho(g.people.filter((p) => p.role === 'owner' || (p.role === 'helper' && !map.people.some((b) => b.id === p.id))).map((p) => p.nick)), () => {})
  }, [group, waits])

  // whoever waits with this page open sees it with the next move of his mouse after somebody said yes
  useEffect(() => { if (waits) return everyNow(() => void news().catch(() => {}), 15_000) }, [waits, news])
  useEffect(() => {
    setGame(undefined)
    if (!yes) return
    void agreed(map, yes.id).then(setGame, () => {})
    if (!fresh({ id: map.id, may, spot: map.spot, reviews: [yes] })) return
    setDay('deep')
    setRound((n) => n + 1)
  }, [yes?.id])
  useEffect(() => {
    if (day !== 'named') return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setDay(null) }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [day])

  const free = (p: Place) => p.free || p.map?.id === map.id, [moves_, setMoves] = useState(false)
  const home = sea?.places.find((p) => p.id === spot), isle = day && home && own?.pic ? { id: home.id, x: home.x + own.dx, y: home.y + own.dy, pic: own.pic, wide: own.wide } : null
  const isles: Lies[] = useMemo(() => (sea?.places ?? []).flatMap((p): Lies[] => {
    if (day === 'deep' && p.id === spot) return []
    const his = p.id === (seen ?? spot), q = his ? own : pics[p.id]
    if (q?.pic) return [{ id: p.id, x: p.x + q.dx, y: p.y + q.dy, pic: q.pic, wide: q.wide }]
    // the same as on the ocean of the group: one that nobody has drawn yet is a line, and one that's still on its way isn't there yet
    if (his || (p.map && p.map.id !== map.id)) return q ? [{ id: p.id, x: p.x, y: p.y, pic: LINE, wide: 360 }] : []
    const [n, wide] = GRAY[hash(p.id) % 4]
    return [{ id: p.id, x: p.x, y: p.y, pic: `/look/gray-${n}.webp`, wide }]
  }), [sea, pics, seen, spot, own, day])

  // on the day it comes up nothing else lies where its name and the button are going to be
  const its = !!day, clear = useMemo(() => {
    const p = its && sea?.places.find((q) => q.id === spot)
    if (!p || !own?.pic) return isles
    const all = isles.filter((l) => l.id !== spot), { x, y, zoom } = sightAt(99, { x: p.x + own.dx, y: p.y + own.dy, w: own.wide, h: own.tall }, all), k = innerHeight <= 760 ? 0.67 : 1
    const words = [[map.title.length * 27, 10, 90], [Math.max(90, (8 + and(map.people.map((q) => q.nick)).length) * 8), 104, 275]].map((w) => w.map((n) => n * k))
    return isles.filter((l) => { const wide = (l.wide ?? 0) * zoom; return l.id === spot || !words.some(([half, top, low]) => Math.abs(l.x - x) * zoom < half + wide / 2 && Math.abs((l.y - y) * zoom - (top + low) / 2) < (low - top) / 2 + wide * 0.35) })
  }, [isles, its, sea, spot, own, map])


  if (!group) return <div className="isle-page"><style>{css}</style><div className="sea"><img src="/look/sea.webp" alt="" /></div><Alone map={map.id} to={props.go} /></div>
  if (!sea) return <div className="isle-page"><style>{css}</style><div className="sea"><img src="/look/sea.webp" alt="" className="calm" /></div>{act.wrong && <Empty say={act.wrong} button="Try again" go={() => void load()} />}</div>
  // its own picture comes first, because without it there's nothing that could come up
  if (day && !own) return <div className="isle-page" data-day="deep"><style>{css}</style><div className="sea"><img src="/look/sea.webp" alt="" className="calm" /></div></div>
  if (plays && game) return (
    <div className="isle-page">
      <style>{css}</style>
      <iframe className="plays" src={game} title={map.title} allow="autoplay" referrerPolicy="origin" onLoad={(e) => e.currentTarget.contentWindow?.focus()} />
      {/* the keys still belong to the game after a click up here */}
      <div onMouseDown={(e) => e.preventDefault()}><InBar><Btn on keys="Esc" go={() => setPlays(false)}>Stop</Btn></InBar></div>
    </div>
  )
  if (!sea.places.length) return <div className="isle-page"><style>{css}</style><div className="sea"><img src="/look/sea.webp" alt="" /></div><Empty say="No places on this ocean yet." /></div>

  const here = sea.places.find((p) => p.id === seen), first = here ?? closest(sea.places.filter(free), sea.places.filter((p) => p.map)), xs = sea.places.map((p) => p.x), ys = sea.places.map((p) => p.y)
  const start: Sight = isle ? sightAt(0, { ...isle, w: own!.wide, h: own!.tall }) : { x: first?.x ?? 0, y: (first?.y ?? 0) + 30, zoom: innerHeight <= 760 ? 0.5 : 0.66 }, bounds: [number, number, number, number] = [Math.min(...xs) - 900, Math.min(...ys) - 700, Math.max(...xs) + 900, Math.max(...ys) + 700]
  const sail = (to: Partial<Sight>) => box.current?.querySelector('.ocean')?.dispatchEvent(new CustomEvent('look', { detail: to }))
  // as long as it has no place his island hangs on the mouse, and it comes down on the free water closest to a click. nobody else's island can be opened with it
  const hangs = !!builds && !isle && !(inGame && !yes) && (!spot || moves_), nearest = ([x, y]: [number, number]) => sea.places.filter(free).reduce<Place | null>((best, p) => (!best || Math.hypot(p.x - x, p.y - y) < Math.hypot(best.x - x, best.y - y) ? p : best), null)
  const hang = hangs ? (at: [number, number]) => { const to = nearest(at)?.id ?? null; if (to !== seen) setSeen(to) } : undefined
  const pick = (id: string | null, at?: [number, number]) => {
    if (isle) return day === 'named' ? setDay(null) : undefined
    if (hangs && at) {
      const to = nearest(at)?.id
      if (!to || act.busy) return
      setSeen(to)
      setMoves(false)
      if (to !== spot) void lay(to).then((ok) => { if (ok) { setWas([...was, spot]); setThen([]) } })
      return
    }
    if (at) return
    const p = sea.places.find((q) => q.id === id)
    act.setWrong('')
    // the ones that came out of the game lie where they are in there
    if (!p || !builds || (inGame && !yes) || !free(p)) return setSeen(spot)
    setSeen(p.id)
    sail({ x: p.x, y: p.y + 30 })
  }
  const lay = async (to: string | null) => {
    const got = await act.run(() => mapvis.changeMap(map.id, { spot: to }))
    void load()
    if (!got) return false
    since.current = performance.now()
    setSpot(to)
    setMoves(false)
    setSeen(to)
    void props.look()
    return true
  }
  const put = async () => { const old = spot; if (await lay(seen)) { setWas([...was, old]); setThen([]) } }
  /** the island goes back to where it lay before, or forward again */
  const lie = async (from: (string | null)[], setFrom: (all: (string | null)[]) => void, setTo: (more: (all: (string | null)[]) => (string | null)[]) => void) => { const old = spot; if (await lay(from.at(-1)!)) { setFrom(from.slice(0, -1)); setTo((all) => [...all, old]) } }
  step.current = (way) => { if (!builds || act.busy) return; if (way === 'undo' && was.length) void lie(was, setWas, setThen); if (way === 'redo' && then.length) void lie(then, setThen, setWas) }
  const ask = async () => {
    // the button that puts it here was in the same place a moment ago
    if (performance.now() - since.current < 1000) return
    if (left) return setList(true)
    setFound([])
    const got = await act.run(async () => {
      // when this doesn't work, the bar on top says why already
      if (!(await props.save().then(() => true, () => false))) return
      if (waits) await mapvis.takeBack(last!.id)
      try {
        return (await mapvis.ask(map.id, 'game', '')).review
      } catch (e) {
        void news().catch(() => {})
        if (!(e instanceof Nope) || !Array.isArray(e.more.problems)) throw e
        setFound(e.more.problems as string[])
        setList(true)
      }
    })
    if (got) setLast(got)
  }
  const play = async () => {
    const to = game ?? await act.run(() => agreed(map, yes!.id))
    if (to === null) return setCard(true)
    setDay(null)
    if (!to) return
    setGame(to)
    setPlays(true)
  }
  const moves = !!here && here.id !== spot, no = last?.answer === 'not yet' && !!spot && !moves, notes = no && last.notes.some((n) => n.on === 'painting' && !n.done)
  // on the internet it's the public game, and that one gets a new island with its next version
  const coming = !LOCAL && game === null && has
  const says = act.wrong || (hangs ? 'Click where it lies.' : moves ? '' : !spot ? 'Only looking'
    : waits ? (boss ? '' : `Waiting for ${who.length && who.length < 4 ? who.join(' or ') : 'a yes'}.`)
    // without code there's an island, but nothing to play on it yet
    : yes ? (yes.still ? (game === undefined ? `${yes.answeredBy} said yes.` : game === null ? (coming ? 'The next version of the game has it.' : 'Now it needs its game.') : "It's in the game.") : 'It changed since the yes.')
    : inGame ? "It's in the game." : '')
  // without the code there's nothing to play yet, and only whoever builds it can write it
  const real: [string, () => void] | null = moves ? null : !yes ? null : game !== null ? ['Play it', () => void play()] : builds && !coming ? ['Write your game', () => setCard(true)] : null
  const gold: [string, () => void] | null = (yes?.still || inGame) && !moves ? real : !builds || hangs ? null : moves ? ['Put it here', () => void put()] : !spot || !may.includes('ask') ? null
    : waits && last.still ? (boss ? ['Look at it', () => go(`/waiting/${last.id}`)] : null) : [last ? 'Ask again' : 'Ask for a yes', () => void ask()]


  return (
    <div className="isle-page big-sea" data-day={isle ? day : undefined} ref={box}>
      <style>{css}</style>
      <Ocean key={round} zoomed={setCloseBy} isles={clear} start={start} bounds={bounds} pressed={pick} hovers={hang} ready={!!isle || sea.places.every((p) => !p.map || p.map.id === map.id || p.id in pics)} boxes=".p-bar, .p-panel, .p-line, .sent-back, .made > *">
        {isle && <ComesUp isle={isle} size={{ w: own!.wide, h: own!.tall }} others={isles.filter((l) => l.id !== isle.id)} up={() => { saw(map.id, yes!); setDay('up') }} there={() => setDay('named')} />}
        {sea.waters.map((w) => <b key={w.id} className="water-name n" data-at={`water ${w.id}`} data-spot={`${w.x} ${w.y}`}>{w.name}</b>)}
        {day !== 'deep' && sea.places.filter((p) => (free(p) || p.map) && p.id !== isle?.id && (!isle || clear.some((l) => l.id === p.id))).map((p) => (
          <span key={p.id} className="under" data-at={p.id}><button className={`none n${p.id === seen ? ' lit' : ''}`} onClick={() => pick(p.id)}>{p.id === seen ? map.title : p.map && p.map.id !== map.id ? p.map.title : ''}</button></span>
        ))}
      </Ocean>
      {isle && day === 'named' && (
        <div className="made">
          <h1 className="n">{map.title}</h1>
          {map.people.length > 0 && <p className="n">made by {and(map.people.map((p) => p.nick))}</p>}
          {real && <button className="button go" disabled={act.busy} onClick={real[1]}>{real[0]}</button>}
        </div>
      )}
      <Frame className="on-sea" rail={false} side={false}>
        <InBar>
          {builds && <Undos undo={!!was.length && !act.busy && (() => step.current('undo'))} redo={!!then.length && !act.busy && (() => step.current('redo'))} />}
          {notes && <Btn go={() => props.go('spots')}>See the notes</Btn>}
          {waits && !moves && builds && <Btn off={act.busy} go={() => void act.run(async () => { await mapvis.takeBack(last.id); await news() })}>Take it back</Btn>}
          {real && real !== gold && !isle && <Btn off={act.busy} go={real[1]}>{real[0]}</Btn>}
          {gold && <Btn gold off={act.busy} go={gold[1]}>{gold[0]}</Btn>}
        </InBar>
        <Panel title="The ocean">
          {sea.waters.map((w) => <div key={w.id} className="of-water"><h4>{w.name}</h4>
            {sea.places.filter((p) => p.water === w.id && (free(p) || p.map)).map((p) => {
              const his = p.id === seen, other = p.map && p.map.id !== map.id
              return <Row key={p.id} pic={<i className={`mark ${his ? 'folk' : other ? '' : 'bare'}`} />} name={his ? map.title : other ? p.map!.title : 'Free'} on={his} go={() => { pick(p.id); sail({ x: p.x, y: p.y }) }} />
            })}
          </div>)}
        </Panel>
        <Line left={<span role="status">{says}</span>} right={<>
          {builds && spot && !hangs && !isle && !waits && !(inGame && !yes) && <button type="button" onClick={() => setMoves(true)}>Move it</button>}
          {seen && <button type="button" onClick={() => { const p = sea.places.find((q) => q.id === seen); if (p) sail({ x: p.x, y: p.y, zoom: 1 }) }}>My island</button>}
          <Zoom now={closeBy} by={(way) => box.current?.querySelector('.ocean')?.dispatchEvent(new CustomEvent('closer', { detail: way > 0 ? 1.25 : 0.8 }))} all={() => sail({ zoom: 0 })} name="Whole ocean" />
        </>} help={keys} />
        {keysBox}
      </Frame>
      {no && !list && (last.words || notes) && <div className="sent-back"><b className="n">{last.answeredBy}</b><p className="n">{last.words || 'Not yet.'}</p></div>}
      {card && <NowWrite close={() => setCard(false)} go={props.go} />}
    </div>
  )
}

type Tight = { pic: string; dx: number; dy: number; wide: number; tall: number }
const cut = new Map<string, Promise<Tight>>()
/** only what's really painted, so a name hangs right under the island and not under the empty paper around it. big is how many pixels of the ocean one of the picture's is, or how wide all of it is */
function tight(url: string, big = 1): Promise<Tight> {
  const bare: Tight = { pic: url, dx: 0, dy: 0, wide: 0, tall: 0 }
  if (!url) return Promise.resolve(bare)
  if (!cut.has(url)) cut.set(url, (async () => {
    const pic = await createImageBitmap(await (await fetch(url)).blob()), { width: w, height: h } = pic, c = paper(w, h), x = c.getContext('2d', { willReadFrequently: true })!, k = big === 1 ? 1 : big / w
    Object.assign(bare, { wide: w * k, tall: h * k })
    x.drawImage(pic, 0, 0)
    const { data } = x.getImageData(0, 0, w, h)
    let x0 = w, y0 = h, x1 = 0, y1 = 0
    for (let i = 3, a = 0; i < data.length; i += 4, a++) if (data[i] > 60) { const u = a % w, v = (a - u) / w; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v }
    if (x1 <= x0 || (x0 < 6 && y0 < 6 && x1 > w - 7 && y1 > h - 7)) return bare
    const o = paper(x1 - x0 + 1, y1 - y0 + 1)
    o.getContext('2d')!.drawImage(pic, -x0, -y0)
    const small = await new Promise<Blob | null>((ok) => o.toBlob(ok, 'image/png'))
    return small ? { pic: URL.createObjectURL(small), dx: ((x0 + x1 + 1 - w) / 2) * k, dy: ((y0 + y1 + 1 - h) / 2) * k, wide: o.width * k, tall: o.height * k } : bare
  })().catch(() => ({ ...bare, pic: '' })))
  return cut.get(url)!
}

/** the painting is as big as it is in the game. until there's one it's the drawing, the same as on the ocean of the group */
const onTheSea = (files: Record<string, FileInfo>): Promise<Tight> => { const own = files['map/scene.png']; return own ? tight(own.url) : pictureIn(files).then((pic) => tight(pic ?? '', 480)) }

/** a free place with a lot of islands around it, so there's something to see */
function closest(of: Place[], by: Place[]): Place | undefined {
  const near = (p: Place) => by.map((q) => Math.hypot(q.x - p.x, q.y - p.y)).sort((a, b) => a - b).slice(0, 2).reduce((a, b) => a + b, 0)
  return [...of].sort((a, b) => near(a) - near(b))[0]
}
