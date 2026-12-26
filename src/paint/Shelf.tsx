import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { IslandPage } from '../app/island.ts'
import { alone, cleaned, tight } from './cut.ts'
import { SHELF } from './keep.ts'
import { OTHER, WAYS, type Kind } from './orders.ts'
import { canvasOf, imageOf, pixOf, type Pix } from './pics.ts'
import { artOf } from './moves.ts'
import { DARKER, darker, skinOf, tone, type Skin } from './skin.ts'
import type { Job } from '../../server/client.ts'
import { STANDS } from '../../server/gray.ts'
import { shown } from '../ui/shown.ts'
import { useWindow } from './window.ts'
import type { Thing } from './words.ts'

type Files = IslandPage['map']['files']
interface Props { /** the island, for behind the cover */ island?: string; kind: Kind; job: Job | null | undefined; files: Files; /** which try somebody took, of a thing or of all of them */ pick: (part: string) => number; choose: (n: number, part?: string) => void; things: Thing[]; /** the thing somebody looks at with all its tries */ open: string; setOpen: (name: string) => void; /** the trophy of the game somebody took, and how they take one */ gift: string; give?: (name: string) => void }

/** counts up as long as the page is open, for everybody who moves */
function useTick(ms: number) {
  const [n, setN] = useState(0)
  useEffect(() => { const t = setInterval(() => setN((k) => k + 1), ms); return () => clearInterval(t) }, [ms])
  return n
}

/** everything that isn't an island or a place: the things, the person, the cover and the trophy */
export function Shelf({ kind, job, files, pick, choose, things, island, open, setOpen, gift, give }: Props) {
  const has = (part: string) => job?.pictures.find((p) => p.part === part)?.url
  if (kind === 'things') {
    // the painter makes a few of each. a click on one shows all of them, as big as they fit, because a broken face can't be seen at the size of the game
    const all = open && job ? job.pictures.filter((p) => p.part === open) : []
    if (all.length) return <Tries key={open} whole={!!all[0].whole} urls={all.map((p) => p.url)} now={pick(open) % all.length} take={(n) => { if (n !== null) choose(n, open); setOpen('') }} />
    const names = [...new Set([...(job?.pictures.length && job.state !== 'painting' ? job.pictures.map((p) => p.part) : things.length ? things.map((t) => t.name) : artOf(files))])], many = Math.max(names.length, 3), cols = many <= 4 ? many : many <= 12 ? Math.min(5, Math.ceil(many / 2)) : many <= 24 ? 6 : many <= 32 ? 8 : 9
    return (
      <div className={`middle things${many > 12 ? ' small' : ''}`} style={{ '--cols': cols } as CSSProperties}>
        {(names.length ? names : ['', ' ', '  ']).map((name, i) => {
          const tries = job?.pictures.filter((p) => p.part === name) ?? [], n = tries.length ? pick(name) % tries.length : 0, url = tries[n]?.url ?? (job ? undefined : files[`art/${name}.png`]?.url)
          return (
            <button key={name} className={`thing${url ? ' there' : job?.state === 'painting' ? ' soon' : ''}`} style={{ animationDelay: `${i * 70}ms` }} disabled={!tries.length} onClick={() => setOpen(name)}>
              {url ? <Cut key={url} url={url} whole={tries[n] ? !!tries[n].whole : undefined} /> : <i />}
              {tries.length > 1 && tries.length < 6 && <span className="pips">{tries.map((_, k) => <s key={k} className={k === n ? 'now' : ''} />)}</span>}
              {name.trim() && <b className="n">{name}{tries.length > 5 && <span>{n + 1}/{tries.length}</span>}</b>}
            </button>
          )
        })}
      </div>
    )
  }
  if (kind === 'trophy') return <Trophies job={job} pick={pick('')} choose={choose} kept={files['pictures/trophy.png']?.url} gift={gift} give={give} />
  if (kind === 'cover') return <Cover job={job} pick={pick('')} choose={choose} left={files['pictures/cover-left.webp']?.url} right={files['pictures/cover-right.webp']?.url} island={(files['drafts/island-small.png'] ?? files['pictures/sea-small.webp'])?.url ?? island} />
  if (kind === 'face' && job?.pictures.length) return <Faces job={job} pick={pick} choose={choose} />
  return <div className="middle row"><Person kind={kind === 'face' ? 'host' : kind} job={kind === 'face' ? null : job} files={files} has={has} pick={pick} choose={choose} /></div>
}

/** the pictures of somebody with the skin somebody chose. all sides of a person get it from the front, and every portrait has its own */
function useSkin(urls: string[], step: number, portraits: boolean): { skins: (Skin | null)[]; urls: string[] } {
  const key = urls.join(), [all, setAll] = useState<{ key: string; pics: Pix[]; skins: (Skin | null)[] }>(), now = all?.key === key ? all : undefined
  useEffect(() => {
    let gone = false
    if (key) void Promise.all(urls.map((u) => pixOf(u))).then((pics) => { if (!gone) { const front = portraits ? null : skinOf(pics[0]); setAll({ key, pics, skins: pics.map((p) => (portraits ? skinOf(p, true) : front)) }) } }).catch(() => {})
    return () => { gone = true }
  }, [key, portraits])
  return { skins: now?.skins ?? [], urls: useMemo(() => urls.map((u, i) => (step > 0 && now?.skins[i] ? canvasOf(imageOf(darker(now.pics[i], now.skins[i]!, step))).toDataURL() : u)), [now, step, key]) }
}
/** the painter makes skin lighter than the words say, and one of these squares makes it darker for nothing. they have the colors it turns into */
function Skins({ skin, now, take }: { skin?: Skin | null; now: number; take: (n: number) => void }) {
  if (!skin) return null
  return <div className="skins" role="group" aria-label="Skin">{Array.from({ length: DARKER + 1 }, (_, n) => <button key={n} className={n === now ? 'now' : ''} style={{ background: `rgb(${tone(skin, n).join()})` }} aria-label={`Skin ${n + 1}`} aria-pressed={n === now} onClick={(e) => { take(n); if (e.detail) e.currentTarget.blur() }} />)}</div>
}

function Faces({ job, pick, choose }: { job: Job; pick: Props['pick']; choose: Props['choose'] }) {
  const now = pick(''), step = pick('skin'), { skins, urls } = useSkin(job.pictures.map((p) => p.url), step, true)
  return (
    <div className="middle col">
      <div className="faces">{job.pictures.map((p, i) => <button key={p.n} className={`pickone${i === now ? ' pick' : ''}`} onClick={() => choose(i)}><img className="pixels face" src={urls[i]} alt="" /></button>)}</div>
      <Skins skin={skins[now]} now={step} take={(n) => choose(n, 'skin')} />
    </div>
  )
}

/** every try of one thing, with the same number of pixels on the screen for each painted one */
function Tries({ urls, now, take, whole }: { urls: string[]; now: number; take: (n: number | null) => void; /** it fills everything, so there's nothing to cut away around it */ whole: boolean }) {
  const [all, setAll] = useState<{ src: string; w: number; h: number }[]>(), win = useWindow(), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let gone = false
    void Promise.all(urls.map(async (u) => { const t = alone(await pixOf(u), whole); return { src: canvasOf(t).toDataURL(), w: t.width, h: t.height } })).then((a) => { if (!gone) setAll(a) }).catch(() => {})
    return () => { gone = true }
  }, [urls.join()])
  useEffect(() => { if (all) (box.current?.children[now] as HTMLElement | undefined)?.focus({ preventScroll: true }) }, [!!all])
  const w = Math.max(...(all ?? []).map((a) => a.w), 8), h = Math.max(...(all ?? []).map((a) => a.h), 8), gap = 36, room = [win.w * 0.8, win.h * 0.62]
  const cols = (k: number) => Math.max(1, Math.min(urls.length, Math.floor(room[0] / (w * k + gap)))), k = [6, 5, 4, 3, 2].find((n) => Math.ceil(urls.length / cols(n)) * (h * n + gap) <= room[1]) ?? 1
  const key = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols(k), ArrowDown: cols(k) }[e.key], at = [...(box.current?.children ?? [])].indexOf(document.activeElement!)
    if (by && at >= 0) { e.preventDefault(); (box.current!.children[Math.max(0, Math.min(urls.length - 1, at + by))] as HTMLElement).focus() }
  }
  return (
    <div ref={box} className="middle tries_" style={{ gridTemplateColumns: `repeat(${cols(k)}, ${w * k + gap}px)` }} onKeyDown={key} onClick={(e) => { if (e.target === e.currentTarget) take(null) }}>
      {all?.map((a, i) => <button key={a.src} className={`pickone${i === now ? ' pick' : ''}`} style={{ height: h * k + gap, animationDelay: `${Math.min(i, 12) * 30}ms` }} aria-label={`Try ${i + 1}`} onClick={() => take(i)}><img className="pixels" src={a.src} alt="" style={{ width: a.w * k, height: a.h * k }} /></button>)}
    </div>
  )
}

/** somebody who turns, breathes or does what they do while nobody talks to them */
function Person({ kind = 'host', job, files, has, pick, choose }: { kind?: Kind; job?: Job | null; files: Files; has?: (part: string) => string | undefined; pick: Props['pick']; choose: Props['choose'] }) {
  const n = useTick(140), way = WAYS[Math.floor(n / 6) % 8], waits = job?.state === 'painting'
  // somebody new has all eight sides at once
  const came = kind === 'host' && !waits && !!has && WAYS.every((w) => has(w)), worn = useSkin(came ? WAYS.map((w) => has!(w)!) : [], pick('skin'), false), [point, setPoint] = useState('')
  const side = (w: string) => (came ? worn.urls[WAYS.findIndex((x) => x === w)] : kind === 'host' ? has?.(w) : undefined) ?? files[`drafts/host/${w}.png`]?.url ?? (files[STANDS] ? undefined : files[`map/assets/host/${w}-${w === way ? n % 4 : 0}.png`]?.url)
  const busy = kind === 'busy' && job?.pictures.length ? job.pictures[n % job.pictures.length].url : undefined
  // a side that breathes wrong takes the pictures of the other one, the other way round, or it stands still. both are free
  const fixes = kind === 'breathing' && !waits && !!job?.pictures.length, turn = (w: string) => (fixes ? pick(w) : 0)
  const breath = (w: string) => (kind === 'breathing' && turn(w) !== 2 ? has?.(`${turn(w) === 1 ? OTHER[w] : w}/${[0, 2, 4, 6][n % 4]}`) : undefined)
  // the big one turns round, and it stays on the side somebody points at
  const now = fixes && point ? point : way, big = busy ?? breath(now) ?? side(now), flip = (w: string) => (turn(w) === 1 && !busy ? { transform: 'scaleX(-1)' } : undefined)
  return (
    <div className={`person${waits ? ' soon' : ''}`}>
      {big ? <img className="pixels big" src={big} alt="" style={flip(now)} /> : <i className="big" />}
      {!busy && <div className="ways" onPointerLeave={() => setPoint('')}>{WAYS.map((w) => {
        const url = breath(w) ?? (kind === 'breathing' && waits ? undefined : side(w)), pic = url ? <img className="pixels" src={url} alt="" style={flip(w)} /> : <i />
        return fixes ? <button key={w} className={`way${w === now ? ' now' : ''}`} aria-label={`${w.replace('-', ' ')}${['', ', flipped', ', still'][turn(w)]}`} onPointerEnter={() => setPoint(w)} onFocus={() => setPoint(w)} onClick={(e) => { choose(turn(w) === 0 && OTHER[w] && has?.(`${OTHER[w]}/0`) ? 1 : turn(w) === 2 ? 0 : 2, w); if (e.detail) e.currentTarget.blur() }}>{pic}<b>{['', 'flipped', 'still'][turn(w)]}</b></button> : <span key={w}>{pic}</span>
      })}</div>}
      {fixes && <p className="line">Click a side that looks wrong.</p>}
      {came && <Skins skin={worn.skins[0]} now={pick('skin')} take={(k) => choose(k, 'skin')} />}
    </div>
  )
}

/** the two halves come together the way they do in the game. as long as nothing is painted they open and close in front of the island, so everybody sees what a cover does */
function Cover({ job, pick, choose, left, right, island }: { job: Job | null | undefined; pick: number; choose: (n: number) => void; left?: string; right?: string; island?: string }) {
  const one = job?.pictures[pick]?.url
  return (
    <div className="middle col cover_">
      <div className={`screen${job?.state === 'painting' ? ' soon' : ''}`} key={one ?? left}>
        {island && <img className="behind" src={island} alt="" />}
        {one ? <><span className="l"><img src={one} alt="" /></span><span className="r"><img src={one} alt="" /></span></> : left && right ? <><span className="l half"><img src={left} alt="" /></span><span className="r half"><img src={right} alt="" /></span></> : <><span className="l door" /><span className="r door" /></>}
      </div>
      {(job?.pictures.length ?? 0) > 1 && <div className="tries">{job!.pictures.map((p, i) => <button key={p.n} className={`pickone${i === pick ? ' pick' : ''}`} onClick={() => choose(i)}><img src={p.url} alt="" /></button>)}</div>}
    </div>
  )
}

/** the trophies the game has already, with the names it knows them by. whoever takes one doesn't have to pay for one */
export const GIFTS: Record<string, string> = { book: 'Book', star: 'Star', cup: 'Cup', medal: 'Medal', fire: 'Fire' }
/** one of them. only the server has the pictures, and without them it's an empty frame over its name */
export function Gift({ name }: { name: string }) {
  const [pic, setPic] = useState<HTMLImageElement | null>(null)
  useEffect(() => { let gone = false; void shown(`trophy-${name}`).then((p) => { if (!gone) setPic(p) }).catch(() => {}); return () => { gone = true } }, [name])
  return pic ? <img className="pixels" src={pic.src} alt="" style={{ '--k': pic.naturalWidth } as CSSProperties} /> : <i />
}

function Trophies({ job, pick, choose, kept, gift, give }: { job: Job | null | undefined; pick: number; choose: (n: number) => void; kept?: string; gift: string; give?: (name: string) => void }) {
  if (!job?.pictures.length && (kept || job || !(gift || give))) return <div className="middle row">{kept ? <img className="pixels cup" src={kept} alt="" /> : <i className={`cup${job ? ' soon' : ''}`} />}</div>
  if (!job?.pictures.length) return (
    <div className="middle col gifts_">
      <div className="gifts">{Object.entries(GIFTS).map(([k, say]) => <button key={k} className={`thing pickone${k === gift ? ' pick' : ''}`} aria-pressed={k === gift} disabled={!give} onClick={(e) => { give!(k); if (e.detail) e.currentTarget.blur() }}><Gift name={k} /><b className="n">{say}</b></button>)}</div>
      {give && !gift && <p className="line">Free ones</p>}
    </div>
  )
  return <div className="middle sixteen">{job.pictures.map((p, i) => <button key={p.n} className={`pickone${i === pick ? ' pick' : ''}`} style={{ animationDelay: `${i * 60}ms` }} onClick={() => choose(i)}><Cut url={p.url} most={SHELF} /><span className="tiny"><Cut url={p.url} /></span></button>)}</div>
}

/** a thing without what's behind it, the way it's in the game */
function Cut({ url, most, whole }: { url: string; most?: [number, number]; whole?: boolean }) {
  const [src, setSrc] = useState<{ url: string; w: number; h: number }>()
  useEffect(() => {
    let gone = false
    void pixOf(url).then((p) => { const t = most ? tight(cleaned(p)) : alone(p, whole); if (!gone) setSrc({ url: canvasOf(t).toDataURL(), w: t.width, h: t.height }) }).catch(() => {})
    return () => { gone = true }
  }, [url])
  return src ? <img className={`pixels${most && (src.w > most[0] || src.h > most[1]) ? ' big' : ''}`} src={src.url} alt="" style={{ aspectRatio: `${src.w} / ${src.h}`, '--k': src.w } as CSSProperties} /> : <i />
}
