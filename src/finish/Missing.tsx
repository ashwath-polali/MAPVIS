import { useEffect, useReducer, useRef, useState } from 'react'
import { openGame } from '../app/computer.ts'
import type { IslandPage, PageName } from '../app/island.ts'
import { kitOf, nextOne, stepOf } from '../app/steps.ts'
import { Btn } from '../ui/pro.tsx'
import { sceneOf, useCodeFiles, type Code } from './code/files.ts'
import { plane } from './finish.ts'
import { apart, sayMissing } from './game/asks.ts'
import { read } from './game/kept.ts'
import { hostThere, painted as isPainted } from './gray.ts'
import { jobs, useBusy } from './going.tsx'
import { hasCode, useInTheGame } from './NowWrite.tsx'
import { PAGES } from '../app/island.ts'
import { FLOORS, type Plan } from '../blocks/plan.ts'
import './missing.css'
import { floorOf, fromServer, sendTo, wrongs, type Fine, type Floor, type Row, type Stairs, type Walk } from './wrong.ts'

// what every island needs before it can go into the game, with a tick for what's there. the same list is in play.py and in "hand in"

const SOUNDS = 'Sound of the ground', NAMES = Object.fromEntries(PAGES)
type Kept = { laid?: Record<string, [number, number]>; names?: { name: string }[]; off?: string[]; found?: { say: string[]; walk?: Walk; stairs?: Stairs }; fine?: Fine[] }
type Idea = { about?: string; [more: string]: unknown }
type Info = { w: number; h: number; spawn?: [number, number]; meta?: Record<string, unknown>; character?: { hip?: number }; encoding?: { stepTolerance?: number } }

const json = async <T,>(b: Blob | null): Promise<T | null> => (b ? (JSON.parse(await b.text()) as T) : null)

/** the floor of the island that is open, so nobody walks through all of it every time a spot moves */
let walked: { key: string; floor: Floor } | null = null
async function floor({ map, file }: IslandPage, info: Info | null): Promise<Floor | null> {
  const levels = map.files['map/levels.png'], own = map.spots.find((s) => s.kind === 'spawn'), start = own ? ([own.x, own.y] as const) : info?.spawn
  if (!levels || !info || !start) return null
  const key = `${map.id} ${levels.sha} ${start}`
  if (walked?.key !== key) walked = { key, floor: floorOf(await plane((await file('map/levels.png'))!), info.w, info.h, start, info.character?.hip, info.encoding?.stepTolerance) }
  return walked.floor
}

/** islands without a mistake the last time somebody looked. the tick stays while it looks again */
const clean = new Set<string>()
/** what was there already, so whatever is new can say so */
const ticked = new Map<string, Set<string>>()

const FOR_A_GAME: PageName[] = ['ocean', 'game', 'code']
export async function whatIsThere(props: IslandPage, busy = false, works = busy, py?: Code | null): Promise<Row[]> {
  const { map, file } = props, has = (n: string) => !!map.files[n], [idea, own, kept, alive, info] = await Promise.all([json<Idea>(await file('idea.json')), json<{ extras?: Record<string, unknown> }>(await file('island.json')), json<Kept>(await file('tool/finish.json')), json<Record<string, unknown[]>>(await file('map/alive.json')), json<Info>(await file('map/map.json'))]), code = await hasCode(map), plan = await json<Partial<Plan>>(await file('plan.json')).catch(() => null)
  const stage = await json<{ things?: { kind?: string }[]; spots?: unknown[] }>(await file('tool/stage.json')).catch(() => null), asked = map.reviews.find((r) => r.what === 'idea')
  // what's set in Build and in Game counts, long before anything is painted
  // when nobody says where the host stands, python puts him at the end of the dock. that isn't an answer yet, so the list goes on asking
  const blocks = plan?.blocks ?? [], painted = isPainted(map.files) || has('drafts/island.png'), stands = (n: string) => !!plan?.spots?.[n] || map.spots.some((s) => s.name === n && (n !== 'host' || (!!s.placement && !(blocks.length && kept?.laid?.host?.[0] === s.x && kept.laid.host[1] === s.y))))
  const extras = own?.extras ?? {}, moves = kept?.names?.length ? kept.names.length - (kept.off?.length ?? 0) : ['sways', 'flows', 'lights', 'vents', 'fountains'].reduce((n, k) => n + (alive?.[k]?.length ?? 0), 0)
  // the names in the code have to be the names on the Scene
  const scenes = py && !py.done ? await Promise.all([1, 2, 3, 4].map(sceneOf).filter(has).map(async (n) => read((await (await file(n))?.text()) ?? null))) : [], odd = scenes.length ? apart(py!.files, scenes, {}).missing : []
  // as long as python is at it, nobody knows yet what's wrong
  const wrong = busy ? [] : wrongs(kept?.found?.say ?? [], map.spots, await floor(props, info).catch(() => null), kept?.found?.walk, { fine: kept?.fine, stairs: kept?.found?.stairs }), lost = wrong.filter((r) => r.lost), more = wrong.filter((r) => !r.lost).slice(0, 3)
  if (!busy && !works) { if (wrong.length) clean.delete(map.id); else clean.add(map.id) }
  // the game took it the way it was, so after a change nobody has to add what it did without before
  const rows: Row[] = [
    { say: 'What it is about', do: 'Say what it is about', there: !!idea?.about || !!map.live, page: 'idea' },
    // nobody asks when there's nobody to ask, or when he's the one who says yes
    ...(map.group && !map.live && (!map.may.includes('answer') || asked) ? [{ say: 'A yes for the idea', do: 'Ask for a yes', there: asked?.answer === 'yes', soon: !!asked && !asked.answer, soft: true, page: 'idea' } as Row] : []),
    { say: 'Land', do: 'Draw the land', there: blocks.some((b) => FLOORS.includes(b.kind)) || has('map/scene.png'), page: 'build', tool: 'land' },
    { say: 'Dock', do: 'Put a dock on it', there: blocks.some((b) => b.kind === 'dock') || Array.isArray(extras.dock) || !!info?.meta?.pier || !!info?.meta?.berth || !!map.live, page: painted ? 'spots' : 'build', tool: 'dock' },
    { say: 'Where the host stands', do: 'Say where the host stands', there: stands('host') || !!map.live, page: painted ? 'spots' : 'build', tool: 'host' },
    { say: 'Where the game starts', do: 'Say where the game starts', there: stands('game') || !!map.live, page: painted ? 'spots' : 'build', tool: 'game' },
    { say: 'Something on the Scene', do: 'Put something on the Scene', there: !!stage?.things?.some((t) => t.kind !== 'thor') || !!stage?.spots?.length || !!map.live, page: 'game' },
    ...odd.slice(0, 4).map((a): Row => ({ say: sayMissing(a), there: false, wrong: true, soft: true, page: 'game' })),
    { say: 'The painting', do: `Paint the ${kitOf(map) === 'plain' ? 'map' : 'island'}`, there: painted, page: 'paint', tool: 'ISLAND' },
    { say: 'The host, painted', do: 'Paint the host', there: hostThere(map.files) || !!map.live, page: 'paint', tool: 'HOST' },
    { say: 'Trophy', do: 'Paint the trophy', there: has('pictures/trophy.png') || !!extras.trophy || !!map.live, page: 'paint', tool: 'TROPHY' },
    { say: 'Cover', do: 'Paint the cover', there: has('pictures/cover-left.webp') || has('pictures/cover.webp') || has('pictures/cover-right.webp') || !!map.live, page: 'paint', tool: 'COVER' },
    ...(lost.length ? lost : [{ say: kitOf(map) === 'plain' ? 'Where somebody can walk' : 'Way to the host', do: 'Look where Thor can walk', there: has('map/levels.png'), page: 'finish', before: 'code' } as Row]),
    { say: '3 things that move or glow', do: 'Let 3 things move or glow', there: moves >= 3 || !!map.live, page: 'finish', tool: 'alive', way: 'smoke', todo: 'Pick one, then click where it is.' },
    { say: SOUNDS, do: 'Say what the ground is made of', there: !!extras.ground || !!(extras.patches as unknown[] | undefined)?.length || !!map.live, page: 'finish', tool: 'ground', way: 'wood', todo: 'Paint what the ground is.' },
    ...(more.length ? more : [{ say: 'No mistakes', do: 'Look for mistakes', there: has('map/levels.png') && (!works || clean.has(map.id)), soon: works, page: 'finish' } as Row]),
    { say: 'Place on the ocean', do: 'Pick its place on the ocean', there: !!map.spot, page: 'ocean' },
    { say: map.years === 1 ? 'The code' : `The code for ${map.years ? ['', '', 'both', 'all three', 'all four'][map.years] : 'all'} years`, do: 'Write the code', there: code || has('games.json') || !!map.live, soft: true, page: 'code' },
  ]
  // a map that isn't for a game has nobody who hosts it, no dock and no trophy
  if (kitOf(map) === 'plain') { const kept = rows.filter((r) => !FOR_A_GAME.includes(r.page) && !(r.tool && r.tool !== 'land' && r.tool !== 'ISLAND') && r.say !== SOUNDS); rows.length = 0; rows.push(...kept) }
  // in the order of the pages, so the first one is the next one
  const nth = (r: Row) => PAGES.findIndex(([id]) => id === r.page)
  return rows.map((r, i) => ({ r, i })).sort((a, b) => nth(a.r) - nth(b.r) || a.i - b.i).map(({ r }) => r)
}

/** the Ocean page asks for the yes, so it has the list in its own hands: how much is missing, if it's open, what the server found on top of it, and the place somebody just picked */
type Asks = { tell: (left: number) => void; open: boolean; setOpen: (open: boolean) => void; found: string[]; spot: string | null }
let asking: Asks | null = null
const ears = new Set<() => void>()
export function useAsks(a: Asks) {
  useEffect(() => { asking = a; for (const f of [...ears]) f() }, [a.open, a.found, a.spot])
  useEffect(() => () => { asking = null; for (const f of [...ears]) f() }, [])
}

export interface List { rows: Row[]; /** undefined as long as nobody knows */ inGame: boolean | undefined; busy: boolean; asks: Asks | null }
/** everything an island needs, always the way it is right now. the bar on top is on every page, so it's the one who asks */
export function useList(props: IslandPage): List {
  const [rows, setRows] = useState<Row[]>([]), [, again] = useReducer((n: number) => n + 1, 0), asks = asking, spot = asks ? asks.spot : props.map.spot, { files, spots, reviews } = props.map, busy = !!useBusy(props), works = !!jobs.get(props.map.id)?.works, inGame = useInTheGame(props.map)
  const py = useCodeFiles(props)
  useEffect(() => { ears.add(again); return () => void ears.delete(again) }, [])
  const sums = ['plan.json', ...[1, 2, 3, 4].map(sceneOf), 'drafts/stage.json', 'idea.json', 'island.json', 'tool/finish.json', 'map/map.json', 'map/alive.json', 'map/levels.png'].map((n) => files[n]?.sha).join(), names = Object.keys(files).join(), said = reviews.map((r) => `${r.what} ${r.answer}`).join()
  useEffect(() => {
    if (inGame !== false) return
    let gone = false
    void whatIsThere({ ...props, map: { ...props.map, spot } }, busy, works, py).then((r) => gone || setRows(r)).catch(console.error)
    return () => { gone = true }
  }, [sums, names, spots, spot, said, busy, works, inGame, py])
  // nobody asks for the yes while it's still looking
  useEffect(() => { if (rows.length) asks?.tell(rows.filter((r) => !r.there && !r.soft).length) }, [rows, asks])
  return { rows, inGame, busy, asks }
}

/** the one line that says what's next, with a button that goes there, and the whole list behind the number */
export function WhatsNext({ list: { rows, inGame, busy, asks }, page, ...props }: IslandPage & { list: List; page: PageName }) {
  const [mine, setMine] = useState(false), open = asks?.open ?? mine, setOpen = asks?.setOpen ?? setMine, box = useRef<HTMLDivElement>(null), { map, go } = props
  useEffect(() => {
    if (!open) return
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('pointerdown', out, true)
    addEventListener('keydown', key)
    return () => { removeEventListener('pointerdown', out, true); removeEventListener('keydown', key) }
  }, [open])
  const left = rows.filter((r) => !r.there).length, all = rows.length
  // whatever got done a moment ago says so where he looks anyway
  const [news, setNews] = useState('')
  useEffect(() => {
    if (!rows.length) return
    const now = new Set(rows.flatMap((r) => (r.there ? [r.say] : []))), was = ticked.get(map.id), more = was && rows.filter((r) => r.there && !was.has(r.say) && stepOf(r.page) === stepOf(page)).map((r) => r.say)
    ticked.set(map.id, now)
    if (more?.length) setNews(more.at(-1)!)
  }, [rows])
  useEffect(() => { if (!news) return; const t = setTimeout(() => setNews(''), 2500); return () => clearTimeout(t) }, [news])
  if (inGame) return <div className="up-next"><p className="done"><i className="ok" /><span>It's in the game</span></p><Btn tip="Opens the game" go={() => openGame(map.slug, Number(new URLSearchParams(location.search).get('year')) || undefined)}>Play it</Btn></div>
  if (!rows.length || inGame === undefined) return <div className="up-next" />
  if (!map.may.includes('build')) return <div className="up-next"><p><span>Only looking</span></p></div>
  const lead = (r: Row) => { setOpen(false); sendTo(r.there ? null : r); go(r.page) }
  // the server's sentence about a spot says the same as the one that's in the list already
  const said = (asks?.found ?? []).map((s) => fromServer(s, map.spots)).filter((r) => !rows.some((q) => q.wrong && r.marks && q.marks?.[0]?.x === r.marks[0].x && q.marks[0].y === r.marks[0].y))
  const next = nextOne(rows, page), waits = map.reviews.find((r) => r.what === 'game' && !r.answer), words = next && (next.wrong && next.marks?.length ? next.marks[0].says : next.wrong ? next.say : next.do ?? next.say).replace(/\.$/, '')
  return (
    <div className="up-next" ref={box}>
      {news ? <p className="done" role="status"><i className="ok" /><span>{news}</span></p>
        : next ? <p className={next.wrong ? 'wrong' : undefined} role="status" data-tip={next.wrong ? next.say : undefined}><b>Next</b><span>{words}</span></p>
        : <p role="status">{waits ? <span>Somebody looks at it now</span> : <><b>Next</b><span>Ask if it can go into the game</span></>}</p>}
      {next ? <Btn gold={next.page !== page} go={() => { setNews(''); lead(next) }}>{next.page === page ? 'Show me' : 'Go there'}</Btn> : page !== 'ocean' && <Btn gold go={() => go('ocean')}>Go there</Btn>}
      <button type="button" className={`so-many ${open ? 'on' : ''}`} aria-expanded={open} aria-label={`${all - left} of ${all} done`} data-tip="Everything it needs" onClick={() => setOpen(!open)}><b>{all - left} of {all}</b><span className="so-far" aria-hidden="true"><i style={{ width: `${((all - left) / all) * 100}%` }} /></span></button>
      {open && <div className="panel list" role="menu">{[...said, ...rows].map((r, i, every) => (
        <button key={`${r.page} ${r.say}`} role="menuitem" className={r.there ? 'there' : r.wrong ? 'wrong' : ''} data-tip={r.engine} onClick={() => lead(r)}><u>{every[i - 1]?.page !== r.page && NAMES[r.page]}</u><i className={r.there ? 'ok' : r.wrong ? 'no' : r.soon || (busy && r.page === 'finish' && r.say !== SOUNDS) ? 'soon' : ''} />{r.say}</button>))}</div>}
    </div>
  )
}
