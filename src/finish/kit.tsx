import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { IslandPage } from '../app/island.ts'
import { Btn, Frame } from '../ui/pro.tsx'
import { plain } from '../ui/Say.tsx'
import type { AliveJson } from './engine/play.js'
import css from './finish.css?inline'
import { read, write } from '../blocks/file.ts'
import type { Plan } from '../blocks/plan.ts'
import { repaired } from '../paint/spots.ts'
import { standsNow } from '../paint/people.ts'
import { askEarly, type Early } from './early.ts'
import { Finish, nowPic, plane } from './finish.ts'
import { isGray, painted, rawOf } from './gray.ts'
import { Stage } from './stage.ts'

// what the Spots, Game and Ocean pages have in common: the island on the sea the way the game shows it

export type Info = { w: number; h: number; spawn: [number, number]; paths?: Way[]; meta?: Record<string, unknown>; occluders?: { baseline: number }[]; hand?: boolean } & Record<string, unknown>
export type Own = { extras?: Record<string, any> } & Record<string, any>
/** a line somebody walks, the way the engine reads it */
export type Way = { name: string; kind: 'walk' | 'sail' | 'camera'; points: [number, number][]; closed: boolean; twoWay: boolean; meta?: { who?: string; all_day?: boolean } & Record<string, unknown> }

/** the tools and the list on the left, the choices on top, the line at the bottom. it's the same on both halves of Floor and people, so the island never moves */
export const covered = (right = 12): [number, number, number, number] => [292, 92, right, 40]
export const json = async <T,>(b: Blob | null): Promise<T | null> => (b ? (JSON.parse(await b.text()) as T) : null)
export const saved = (v: unknown) => `${JSON.stringify(v)}\n`

/** opens the island, its drawing as long as there's no painting. none is true when nothing is drawn yet. python may still be at it, and then what it finds shows up here by itself */
/** the dock and the walks don't wait for python either: what somebody drew by hand stays, and a new island gets the rest out of the drawing */
async function before(file: IslandPage['file'], e: Early, { w, h }: { w: number; h: number }, origin: [number, number]): Promise<Info | null> {
  const [had, kept] = await Promise.all([json<Info>(await file('map/map.json')), json<{ origin?: [number, number] }>(await file('tool/finish.json'))])
  // his lines still lie where the island was before. finish.ts pulls them along, and then it's ready
  if (had && kept?.origin && (kept.origin[0] !== origin[0] || kept.origin[1] !== origin[1])) return null
  const spawn = had?.hand ? had.spawn : e.start ?? had?.spawn
  return spawn ? { ...had, w, h, spawn } : null
}

export function useIsland(props: IslandPage, right = () => 12, cover = covered) {
  const page = useRef(props), shown = useRef<(Blob | null)[]>([]), last = useRef<string>(undefined), stage = useRef<Stage>(undefined), job = useRef<Finish>(undefined), late = useRef<(() => Promise<void>) | null>(null)
  page.current = props
  job.current?.hears(props)
  const view = useRef<HTMLDivElement>(null), sea = useRef<HTMLDivElement>(null), [it, setIt] = useState<{ stage: Stage; info: Info | null; /** as far as it's known before python is done */ soon?: Info; ship?: [number, number] | null; own: Own; /** no painting can hold it */ big?: boolean }>(), [none, setNone] = useState(false), [wrong, setWrong] = useState('')
  useEffect(() => {
    let gone = false, s: Stage | undefined
    const open = async () => {
      const { file } = page.current
      if (!(await file('map/scene.png')) && !(await rawOf(page.current))) return gone || setNone(true)
      if (gone) return
      s = await Stage.open(view.current!, sea.current!)
      if (gone) return s.close()
      s.covered = cover(right())
      await fill(s)
      if (gone) return
      stage.current = s
      if (import.meta.env.DEV) Object.assign(window, { stage: s })
      // nobody has to go through Finish first. a drawing gets its floor from here too
      if (!painted(page.current.map.files) || standsNow(page.current.map)) void Finish.quietly(page.current).then((j) => { if (!gone) { job.current = j; j.hears(page.current) } })
    }
    open().catch((e) => gone || setWrong(plain(e)))
    const size = () => { if (s) { s.covered = cover(right()); s.fit() } }
    addEventListener('resize', size)
    return () => { gone = true; removeEventListener('resize', size); s?.close(); job.current = undefined; shown.current = []; stage.current = undefined; setIt(undefined); setNone(false) }
    // it stays as long as this island is open
  }, [props.map.id])
  const fill = async (s: Stage) => {
    const { file, map } = page.current, [scene, levels, sheet] = await Promise.all(['map/scene.png', 'map/levels.png', 'map/alive.webp'].map(file)), was = shown.current, first = !was.length, drew = isGray(map.files) ? map.files['plan.json']?.sha : ''
    // a file that only got saved is still the same one
    if (!first && scene === was[0] && levels === was[1] && sheet === was[2] && drew === last.current) return
    shown.current = [scene, levels, sheet]
    late.current = null
    // somebody drew something new in the meantime, so he sees that right away, and its floor is the one of the drawing until python is done
    const now = first || scene !== was[0] || drew !== last.current ? await nowPic(page.current) : null
    last.current = drew
    // a drawing is always in the day, and a painting has its own light already
    if (now) s.when = drew ? now.plan?.time : undefined
    if (now?.old && now.pic) {
      await s.paint(now.pic, true)
      if (now.big) s.outside()
      else s.bare()
      const own = (await json<Own>(await file('island.json'))) ?? {}
      setIt({ stage: s, info: null, own, ...(now.big && { big: true }) })
      const e = !now.big && now.plan && now.origin ? await askEarly({ plan: now.plan as Plan, w: s.w, h: s.h, origin: now.origin }) : null, at = map.spots.find((q) => q.kind === 'spawn')
      if (shown.current[0] !== scene || last.current !== drew) return
      if (e) { s.floor(e.levels, at ?? (e.start ? { x: e.start[0], y: e.start[1] } : undefined), false); s.glows(e.shines, e.light) }
      const give = async () => {
        const soon = e && (await before(page.current.file, e, s, now.origin!)), mine = (await json<Own>(await page.current.file('island.json'))) ?? {}
        if (shown.current[0] !== scene || last.current !== drew) return
        late.current = soon ? null : give
        if (soon) setIt({ stage: s, info: null, soon, ship: e.ship, own: mine })
      }
      return give()
    }
    if (now?.pic) await s.paint(now.pic, !scene)
    const [hides, info, own, alive, assets] = await Promise.all([file('map/occluders.png'), json<Info>(await file('map/map.json')), json<Own>(await file('island.json')), json<AliveJson>(await file('map/alive.json')), json<{ assets: any[] }>(await file('map/assets.json'))])
    if (alive && sheet) await s.life(alive, sheet)
    const folk = (assets?.assets ?? []).filter((a) => a.group === 'people' && a.src)
    await s.people((await Promise.all(folk.map(async (a) => ({ id: a.id as string, pic: await file(`map/${a.src}`), x: a.x, y: a.y, scale: a.scale })))).filter((a): a is { id: string; pic: Blob; x: number; y: number; scale: number } => !!a.pic))
    if (hides && info?.occluders?.length) await s.hides(await plane(hides), info.occluders.map((o) => o.baseline))
    if (levels && info) s.floor(await plane(levels), { x: info.spawn[0], y: info.spawn[1] }, !first && !was[1])
    if (shown.current[0] === scene && shown.current[1] === levels) setIt({ stage: s, info: levels ? info : null, own: own ?? {} })
    // the lamps of a dark island shine here too
    if (s.when && now?.plan && now.origin) void askEarly({ plan: now.plan, w: s.w, h: s.h, origin: now.origin }).then((e) => { if (e && shown.current[0] === scene) s.glows(e.shines, e.light) })
  }
  const gray = isGray(props.map.files) ? props.map.files['plan.json']?.sha : '', sums = ['map/scene.png', 'map/levels.png', 'map/alive.webp'].map((n) => props.map.files[n]?.sha).join()
  useEffect(() => { if (stage.current) void fill(stage.current).catch(console.error) }, [sums, gray])
  // the island lies somewhere else on its paper now, and everything somebody put there by hand went along
  const moved = props.map.files['tool/finish.json']?.sha
  useEffect(() => { void late.current?.().catch(console.error) }, [moved])
  // another drawing needs another floor
  const was = useRef(gray)
  useEffect(() => { if (was.current !== gray && stage.current) void Finish.quietly(page.current).then((j) => { job.current = j; j.hears(page.current) }); was.current = gray }, [gray])
  // somebody next to the host got his place, or he's gone, and the map has to have him too
  const folk = standsNow(props.map), had = useRef(folk)
  useEffect(() => { if (had.current !== folk && stage.current) void Finish.quietly(page.current).then((j) => { job.current = j; j.hears(page.current) }); had.current = folk }, [folk])
  return { view, sea, it, none, wrong }
}

/** the frame every editor has, and the sea with the island under it. the canvas is as big as the window, so what somebody points at is easy to find */
export const Desk = ({ view, sea, strip, list, side, children }: { view: RefObject<HTMLDivElement | null>; sea: RefObject<HTMLDivElement | null>; strip?: boolean; list?: boolean; side?: boolean; children?: ReactNode }) => (
  <div className="isle-page">
    <style>{css}</style>
    <div className="water" ref={sea}><i /><i /></div>
    <div className="view" ref={view} tabIndex={-1} />
    <Frame className="on-sea" strip={strip} list={!!list} side={!!side}>{children}</Frame>
  </div>
)
/** no painting can hold it. what sticks out is red on the island, and the button makes all of it a bit smaller */
export function TooBig({ file, change, may, done }: Pick<IslandPage, 'file' | 'change' | 'may'> & { done?: () => void }) {
  const [works, setWorks] = useState(false)
  const fit = async () => {
    setWorks(true)
    const text = await (await file('plan.json'))?.text(), now = text && (await repaired(read(text), 'big'))
    setWorks(false)
    if (now) change({ 'plan.json': write(now) })
    done?.()
  }
  return <div className="p-note"><span role="status">Too big for one painting</span>{may.includes('build') && <Btn gold off={works} go={() => void fit()}>Make it fit</Btn>}</div>
}
/** there's no drawing yet, and that's the only thing these pages can't do without */
export const NotDrawn = ({ go }: { go: IslandPage['go'] }) => <div className="p-view on-sea-empty"><Btn gold go={() => go('build')}>Draw the map first</Btn></div>

/** only the sea and the island, for a page with its own things around it */
export const Sea = ({ view, sea, children }: { view: RefObject<HTMLDivElement | null>; sea: RefObject<HTMLDivElement | null>; children?: ReactNode }) => (
  <div className="isle-page">
    <style>{css}</style>
    <div className="water" ref={sea}><i /><i /></div>
    <div className="view" ref={view} tabIndex={-1} />
    {children}
  </div>
)
/** nothing to see yet, and the one thing to do about it */
export const Empty = ({ say, button, go }: { say: string; button?: string; go?: () => void }) => (
  <Frame className="on-sea" rail={false} list={false} side={false}><div className="p-view on-sea-empty"><p>{say}</p>{button && go && <Btn gold go={go}>{button}</Btn>}</div></Frame>
)

export const Tag = ({ at, say, lit, bad, dim }: { at: [number, number]; say: string; lit?: boolean; bad?: boolean; dim?: boolean }) => <span className={`spot ${lit ? 'lit' : ''} ${bad ? 'bad' : ''} ${dim ? 'dim' : ''}`} style={{ left: at[0], top: at[1] }}>{say}</span>
/** a lot of signs at once. where there's no room for the words it's only a point, and the words come up under the mouse */
export function Tags({ all, to, bad, go }: { all: { x: number; y: number; says: string }[]; to: (x: number, y: number) => [number, number]; bad?: boolean; /** it's a button then */ go?: (m: { x: number; y: number; says: string }) => void }) {
  const had: number[][] = []
  return all.map((m) => {
    const at = to(m.x, m.y), w = m.says.length * 8 + 26, box = [at[0] - w / 2, at[1] - 40, at[0] + w / 2, at[1]], free = !had.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])
    if (free) had.push(box)
    if (go) return <button key={`${m.x} ${m.y}`} type="button" className={free ? `spot ${bad ? 'bad' : ''}` : 'point'} aria-label={m.says} data-tip={free ? undefined : m.says} style={{ left: at[0], top: at[1] }} onClick={() => go(m)}>{free && m.says}</button>
    return free ? <Tag key={`${m.x} ${m.y}`} bad={bad} at={at} say={m.says} /> : <i key={`${m.x} ${m.y}`} className="point" data-tip={m.says} style={{ left: at[0], top: at[1] }} />
  })
}

/** two lines of Python with the name marked in them, and a button that copies them */
export function Code({ lines, mark }: { lines: string[]; mark?: string }) {
  const [done, setDone] = useState(false), text = lines.join('\n')
  useEffect(() => setDone(false), [text])
  return <div className="lines"><pre>{lines.map((l, i) => <div key={i}>{colored(l, mark)}</div>)}</pre><Btn go={() => void navigator.clipboard.writeText(text).then(() => setDone(true), () => {})}>{done ? 'Copied' : 'Copy'}</Btn></div>
}
const colored = (l: string, mark?: string) => l.split(/("[^"]*"|\b(?:walk_to|say|route|on_talk|guide_to|actor_move|place|game)\b|#.*$)/).map((p, i) => (p === `"${mark}"` ? <i key={i}>{p}</i> : p.startsWith('"') ? <u key={i}>{p}</u> : p.startsWith('#') ? <em key={i}>{p}</em> : i % 2 ? <s key={i}>{p}</s> : p))

/** where every name goes, so no two of them lie on top of each other: over its spot, under it, or one row higher. over somebody it hangs above his hair, and up says how far that is */
export function places(all: { name: string; at: [number, number]; big?: boolean; up?: number }[]): Map<string, string> {
  const out = new Map<string, string>(), had: [number, number, number, number][] = []
  for (const q of [...all].sort((a, b) => Number(!!b.big) - Number(!!a.big) || a.at[1] - b.at[1])) {
    const w = q.name.length * 8 + 18, h = 26, [x, y] = q.at, over = y - (q.up ?? 0) - 14 - h
    const rows: [string, number][] = [['', over], ['low', y + 16], ['high', over - 44], ['deep', y + 60]]
    const box = (top: number): [number, number, number, number] => [x - w / 2, top, x + w / 2, top + h]
    const free = (b: [number, number, number, number]) => !had.some((c) => b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1])
    const [how, top] = rows.find(([, t]) => free(box(t))) ?? rows[0]
    if (how) out.set(q.name, how)
    had.push(box(top))
  }
  return out
}

/** what just got deleted, with Undo right next to it, until he does something else or a few seconds are over */
export function useGone(undo: () => void): [tell: (what: string) => void, note: ReactNode] {
  const [gone, tell] = useState('')
  useEffect(() => { if (!gone) return; const t = setTimeout(() => tell(''), 7000); return () => clearTimeout(t) }, [gone])
  return [tell, gone ? <div className="p-note good"><span role="status">{gone}</span><Btn go={() => { undo(); tell('') }}>Undo</Btn></div> : null]
}
