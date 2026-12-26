// what the things do: every thing with the moves it has, all of them moving, and one try of a move from close by
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Job } from '../../server/client.ts'
import type { IslandPage } from '../app/island.ts'
import { strip, stripIn, type How, type Move, type Strip } from './moves.ts'
import { canvasOf, imageOf, pixOf, type Pix } from './pics.ts'
import type { At } from './where.ts'
import { knows, useHint } from '../ui/hint.ts'
import { useWindow } from './window.ts'

type Files = IslandPage['map']['files']
/** the game shows this many pictures in a second */
const FAST = 12
/** the place of a game is this wide, and it fills the window there */
const STAGE = 688

/** goes up twelve times a second, and stands still for somebody who doesn't want anything to move */
function useBeat() {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => { if (document.visibilityState === 'visible') setN((k) => k + 1) }, 1000 / FAST)
    return () => clearInterval(t)
  }, [])
  return n
}
/** which picture of a move somebody sees at a beat, and -1 is the still one. it rests a little before it does it again */
function pictureAt(n: number, many: number, how: How): number {
  if (how === 'again') return n % many
  const hold = how === 'stays' ? 16 : 0, i = n % (many + hold + 12)
  return i < many ? i : i < many + hold ? many - 1 : -1
}

interface Film { url: string; many: number; w: number; h: number; how: How }
/** one picture out of a long one, with its feet at the bottom in the middle */
function Frame({ film, i, k }: { film: Film; i: number; k: number }) {
  return <i className="film" style={{ width: film.w * k, height: film.h * k, backgroundImage: `url(${film.url})`, backgroundSize: `${film.w * film.many * k}px ${film.h * k}px`, backgroundPosition: `${-i * film.w * k}px 0` }} />
}

/** a thing in the tray. what it can do already it does all the time, one move after the other */
function Mover({ still, films, beat, box }: { still?: string; films: Film[]; beat: number; box: [number, number] }) {
  const [size, setSize] = useState<[number, number]>(), start = useRef(0), [turn, setTurn] = useState(0), film = films[turn % Math.max(1, films.length)]
  // the next move comes when this one is over
  const long = film ? (film.how === 'again' ? Math.max(24, film.many * 3) : film.many + (film.how === 'stays' ? 16 : 0) + 12) : 1, n = beat - start.current
  useEffect(() => { if (films.length > 1 && n >= long) { start.current = beat; setTurn((t) => t + 1) } }, [beat])
  const k = size ? Math.max(1, Math.floor(Math.min(box[0] / size[0], box[1] / size[1]))) : 1, i = film ? pictureAt(n % long, film.many, film.how) : -1
  return (
    <span className="stands" style={{ height: box[1] }}>
      {still ? <img className="pixels" src={still} alt="" onLoad={(e) => setSize([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])} style={{ width: (size?.[0] ?? 0) * k, visibility: i < 0 ? 'visible' : 'hidden' }} /> : <i />}
      {film && i >= 0 && size && <Frame film={film} i={i} k={k} />}
    </span>
  )
}

/** the strips of this map that are painted already, and how big one picture in them is */
function useFilms(files: Files, moves: Move[]): Record<string, Film[]> {
  const all = Object.entries(files).flatMap(([n, f]) => { const s = stripIn(n); return s ? [{ ...s, url: f.url }] : [] }), [sizes, setSizes] = useState<Record<string, [number, number]>>({})
  useEffect(() => { for (const s of all) if (!sizes[s.url]) { const i = new Image(); i.onload = () => setSizes((x) => ({ ...x, [s.url]: [i.naturalWidth / s.many, i.naturalHeight] })); i.src = s.url } }, [all.map((s) => s.url).join()])
  const out: Record<string, Film[]> = {}
  for (const s of all) if (sizes[s.url]) (out[s.who] ??= []).push({ url: s.url, many: s.many, w: sizes[s.url][0], h: sizes[s.url][1], how: moves.find((m) => m.key === s.key)?.how ?? 'once' })
  return out
}

/** all things that have a picture. a click on one is for another move, and a click on the name of a move opens that one */
export function Movers({ who, moves, states, files, now, choose }: { who: string[]; moves: Move[]; states: Record<string, At>; files: Files; /** a thing, or the key of one of its moves */ now: string; choose: (who: string, key?: string) => void }) {
  const beat = useBeat(), films = useFilms(files, moves), win = useWindow(), small = win.h <= 760, many = Math.max(who.length, 1), cols = many <= 4 ? many : many <= 10 ? Math.ceil(many / 2) : many <= 18 ? 6 : 8
  const box: [number, number] = many <= 10 ? (small ? [138, 96] : [184, 146]) : small ? [82, 60] : [112, 84]
  return (
    <div className={`middle movers${many > 10 ? ' little' : ''}`} style={{ '--cols': cols, '--one': `${box[0]}px` } as CSSProperties}>
      {who.map((name) => (
        <div key={name} className={`mover${now === name || moves.some((m) => m.who === name && m.key === now) ? ' here' : ''}`}>
          <button className="stand" aria-label={name.replaceAll('_', ' ')} onClick={() => choose(name)}><Mover still={files[`art/${name}.png`]?.url} films={films[name] ?? []} beat={beat} box={box} /><b className="n">{name.replaceAll('_', ' ')}</b></button>
          {moves.filter((m) => m.who === name).map((m) => <button key={m.key} className={`does s-${states[m.key]}${m.key === now ? ' now' : ''}`} onClick={() => choose(name, m.key)}><i />{m.move.replaceAll('_', ' ')}</button>)}
        </div>
      ))}
    </div>
  )
}

const WHY = { jumps: 'It jumps out of line.', 'too big': 'It got much too big.', 'half gone': 'Half of it is gone.', 'left out': 'You took it out.', 'not needed': 'It looks like the one next to it.' }

/** the pictures of a try. they get loaded once */
export function usePics(job: Job | null | undefined): Pix[] | null {
  const [pics, setPics] = useState<{ id: string; all: Pix[] }>()
  useEffect(() => {
    if (!job || job.what !== 'moves' || !job.pictures.length || pics?.id === job.id) return
    let gone = false
    void Promise.all(job.pictures.map((p) => pixOf(p.url))).then((all) => { if (!gone) setPics({ id: job.id, all }) }).catch(() => {})
    return () => { gone = true }
  }, [job?.id, job?.pictures.length])
  return job && pics?.id === job.id ? pics.all : null
}
/** what a try turns into, or the sentence why it can't. nobody has to press anything to see it */
export function useStrip(job: Job | null | undefined, pics: Pix[] | null, without: number[]): { made: Strip | null; no: string } {
  return useMemo(() => {
    if (!job?.move || !pics) return { made: null, no: '' }
    try { return { made: strip(pics, job.move, job.move.feet, { without }), no: '' } } catch (e) { return { made: null, no: (e as Error).message } }
  }, [job?.id, pics, without.join()])
}

/** a try from close by, going round and round. next to it it's as big as in the game, and under it are all of its pictures */
export function Watch({ job, pics, made, no, toggle }: { job: Job; pics: Pix[] | null; made: Strip | null; no: string; toggle: (n: number) => void }) {
  const beat = useBeat(), win = useWindow(), [on, setOn] = useState(-1), { how } = job.move!
  const film = useMemo((): Film | null => (made ? { url: canvasOf(imageOf(made.pix)).toDataURL(), many: made.many, w: made.pix.width / made.many, h: made.pix.height, how } : null), [made])
  const still = useMemo(() => { if (!pics || !film) return null; const [x, y] = job.move!.feet, c = canvasOf(pics[0]), w = film.w, out = Object.assign(document.createElement('canvas'), { width: w, height: film.h }); out.getContext('2d')!.drawImage(c, Math.round(x - w / 2), y - film.h, w, film.h, 0, 0, w, film.h); return out.toDataURL() }, [pics, film])
  // one picture of a try as small as all of them need to be to stand in one row. something that never ends goes through the thing itself, so that's its first picture
  const from = made?.used.includes(0) ? 0 : 1, row = useMemo(() => (pics && film ? pics.slice(from).map((p) => { const [x, y] = job.move!.feet, w = film.w, out = Object.assign(document.createElement('canvas'), { width: w, height: film.h }); out.getContext('2d')!.drawImage(canvasOf(p), Math.round(x - w / 2), y - film.h, w, film.h, 0, 0, w, film.h); return out.toDataURL() }) : []), [pics, film?.w, film?.h, from])
  const drop = useHint('take a picture out', 'Click one to take it out.')
  if (!film || !still) return <div className="middle col"><p className="line">{no}</p></div>
  const i = pictureAt(beat, film.many, how), big = Math.max(1, Math.floor(Math.min((win.h * 0.46) / film.h, (win.w * 0.42) / film.w))), game = win.w / STAGE
  // which of its pictures somebody sees right now, and the number python has for each one
  const first = made!.times.map((_, n) => made!.times.slice(0, n).reduce((a, b) => a + b, 1)), at = made!.used.findLastIndex((_, n) => first[n] <= i + 1), k = Math.min(3, ((win.w * 0.845 - 18) / row.length - 10) / film.w)
  return (
    <div className="middle col watch">
      <div className="two_">
        <span style={{ width: film.w * big, height: film.h * big }}>{i < 0 ? <img className="pixels" src={still} alt="" style={{ width: film.w * big }} /> : <Frame film={film} i={i} k={big} />}</span>
        <figure><span style={{ width: film.w * game, height: film.h * game }}>{i < 0 ? <img className="pixels" src={still} alt="" style={{ width: film.w * game }} /> : <Frame film={film} i={i} k={game} />}</span><figcaption>in the game</figcaption></figure>
      </div>
      <div className="all_" onPointerLeave={() => setOn(-1)}>
        {row.map((src, k_) => { const n = k_ + from, u = made!.used.indexOf(n); return <button key={n} disabled={!n} className={`one${u < 0 ? ' out' : ''}${i >= 0 && u >= 0 && u === at ? ' now' : ''}`} onPointerEnter={() => setOn(n)} onFocus={() => setOn(n)} onClick={(e) => { toggle(n); knows('take a picture out'); if (e.detail) e.currentTarget.blur() }} aria-label={`Picture ${u < 0 ? n : first[u]}`}><b>{u < 0 ? '' : first[u]}</b><img className="pixels" src={src} alt="" style={{ width: film.w * k }} /></button> })}
      </div>
      <p className="line">{on >= 0 && made!.why.has(on) ? WHY[made!.why.get(on)!] : no || (made!.top ? `The top of the jump is picture ${made!.top[0]}.` : drop)}</p>
    </div>
  )
}
