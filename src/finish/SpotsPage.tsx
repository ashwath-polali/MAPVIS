import { useEffect, useReducer, useRef, useState } from 'react'
import type { Spot } from '../../server/client.ts'
import type { IslandPage } from '../app/island.ts'
import { codeFor, drawAreas, floorIn, isArea, opens, useAreas, type Rect } from './Areas.tsx'
import { bend, fewer, grab } from './brush.ts'
import { CROWD, cutOf, hereOf, linesFor, mineOf, Who } from './Here.tsx'
import { canStand, floorNear } from './engine/play.js'
import { Code, Desk, json, NotDrawn, places, saved, TooBig, useGone, useIsland, type Info, type Own, type Way } from './kit.tsx'
import { onSpots } from '../page/shortcuts.ts'
import { backOrOn, Btn, InBar, Line, Panel, Part, Rail, Undos, useKeys, Zoom } from '../ui/pro.tsx'
import { across, first, OnIsland, toolFor, TOOL_KEYS, Tools } from './Both.tsx'
import { nameFor, shown } from './names.ts'
import { PEOPLE, peopleIn, standing, type Somebody } from '../paint/people.ts'
import { movesOf } from './game/pictures.ts'
import { asNow, filmOf, stripOf, type Film } from './plays.ts'
import { byLine, follow, put, REACH } from './put.ts'
import type { Pt } from './stage.ts'
import { Wrong } from '../ui/Say.tsx'
import { floorOf, sendTo, useErrand, type Floor } from './wrong.ts'
import { knows } from '../ui/hint.ts'
import { Notes, useLast } from './yes.tsx'

type Tool = 'spots' | 'dock' | 'walks' | 'areas'
type Pick = { kind: 'spot' | 'walk'; name: string } | null
/** what the list sent him here for, and the next click puts it down */
const CALLS: Record<string, string> = { host: 'Click where your host stands.', game: 'Click where the game starts.' }
const SAYS: Record<Tool, string> = { spots: 'Click somebody to see more, and drag to move.', dock: 'Drag the ship to your dock.', walks: 'Draw where somebody walks.', areas: 'Pull over the ground.' }
/** the panel on the right only shows up when something is chosen, but the island never moves for it */
const side = () => 272
const KEYS = onSpots(TOOL_KEYS)

export default function SpotsPage(props: IslandPage) {
  const [keys, keysBox] = useKeys(KEYS), [adds, setAdds] = useState(false), [setGone, goneNote] = useGone(() => back.current('undo'))
  const { view, sea, it, none, wrong } = useIsland(props, side), [tool, setTool] = useState<Tool>('spots'), [pick, setPick] = useState<Pick>(null), [, again] = useReducer((n: number) => n + 1, 0)
  const s = it?.stage, builds = props.may.includes('build'), { spots } = props.map
  const [walks, setWalks] = useState<Way[]>([]), [dock, setDock] = useState<{ ship: Pt; thor: Pt } | null>(null), [info, setInfo] = useState<Info | null>(null), own = useRef<Own>({}), early = useRef(false), saves = useRef(Promise.resolve()), { last } = useLast(props)
  const now = useRef({ tool, pick, spots, walks, dock, builds, info, adds }), line = useRef<Pt[] | null>(null), page = useRef(props), far = useRef<{ lvl: Uint8Array; at: [number, number]; floor: Floor } | null>(null)
  now.current = { tool, pick, spots, walks, dock, builds, info, adds }
  page.current = props

  useEffect(() => {
    if (!it) return
    const { own: mine } = it, info = it.info ?? it.soon ?? null, d = mine.extras?.dock as number[] | undefined, pier = (info?.meta?.pier ?? info?.meta?.berth) as [number, number] | undefined
    own.current = mine
    setInfo(info)
    setWalks(info?.paths ?? [])
    if (info) { const [x, y] = d ?? pier ?? it.ship ?? [info.spawn[0] + 36, info.spawn[1] + 20]; setDock({ ship: { x, y }, thor: { x: info.spawn[0], y: info.spawn[1] } }) }
    it.stage.moved = again
    again()
    // somebody put spots here before there was a floor, so now Thor gets his place next to them
    if (early.current && it.info && builds) {
      const list = now.current.spots.map((q) => (q.r === REACH && !q.stand && !q.placement && q.kind === 'post' ? { ...q, ...placed(q, q) } : q))
      if (list.some((q) => q.stand)) saveSpots(list)
    }
    early.current = !it.info
  }, [it])

  // somebody clicked something in the list, so he gets the tool for it and sees where it is
  const errand = useErrand('spots'), hand = useRef<string | null>(null)
  hand.current = CALLS[errand?.tool ?? ''] ? errand!.tool! : null
  useEffect(() => {
    if (!errand?.tool || !it) return
    const calls = CALLS[errand.tool] && errand.tool, is = calls ? now.current.spots.find((q) => q.name === calls)?.name : errand.pick
    setTool(calls ? 'spots' : (errand.tool as Tool))
    setPick(is ? { kind: 'spot', name: is } : null)
    it.stage.fit()
  }, [errand, it?.stage])

  // ---- saving ----
  const saveSpots = (list: Spot[]) => page.current.change({}, list)
  const saveInfo = (more: Partial<Info>) => {
    setInfo({ ...now.current.info!, ...more })
    // python may have written a newer one in the meantime
    saves.current = saves.current.then(async () => {
      const newest = (await json<Info>(await page.current.file('map/map.json'))) ?? now.current.info!
      page.current.change({ 'map/map.json': saved({ ...newest, ...more, ...(more.meta && { meta: { ...newest.meta, ...more.meta } }) }) })
    }).catch(console.error)
  }
  const saveWalks = (list: Way[]) => { setWalks(list); saveInfo({ paths: list }) }
  const saveDock = (d: { ship: Pt; thor: Pt }) => {
    setDock(d)
    const round = (p: Pt): [number, number] => [Math.round(p.x), Math.round(p.y)], ship = round(d.ship)
    own.current = { ...own.current, extras: { ...own.current.extras, dock: ship } }
    page.current.change({ 'island.json': saved(own.current) })
    saveInfo({ spawn: round(d.thor), hand: true, meta: { ...now.current.info?.meta, pier: ship } })
  }

  // ---- back again ----
  type AsIs = { spots: Spot[]; walks: Way[]; dock: typeof dock }
  const undos = useRef<AsIs[]>([]), redos = useRef<AsIs[]>([]), asIs = (): AsIs => { const { spots, walks, dock } = now.current; return { spots, walks, dock } }
  /** how everything is right now, before something changes */
  const mark = () => { knows(`spots ${now.current.tool}`); undos.current.push(asIs()); redos.current = []; if (undos.current.length > 60) undos.current.shift() }
  const jump = (way: 'undo' | 'redo') => {
    const is = now.current, [from, to] = way === 'undo' ? [undos, redos] : [redos, undos], was = is.builds && from.current.pop()
    if (!was) return
    to.current.push(asIs())
    if (was.spots !== is.spots) {
      for (const q of was.spots) if (q.placement) s?.move(q.placement, q.x, q.y)
      saveSpots(was.spots)
      settle()
    }
    if (was.walks !== is.walks) saveWalks(was.walks)
    if (was.dock && was.dock !== is.dock) saveDock(was.dock)
    setPick((p) => (p && (p.kind === 'spot' ? was.spots : was.walks).some((q) => q.name === p.name) ? p : null))
    again()
  }

  const stands = (p: Pt) => { const doc = s?.doc(); return !!doc && !!s && canStand(doc, s.cfg, p.x, p.y) }
  const floor = (p: Pt, within = 120): Pt | null => floorNear(p, (x, y) => stands({ x, y }), 0.72, within)

  /** in the sea or behind a wall, and nothing close enough that he gets to */
  const off = (q: Spot) => isArea(q) ? !!s?.doc() && !opens(q.rect, gets) : q.kind !== 'spawn' && !!s?.doc() && !(q.stand ? gets(...q.stand) : floorNear(q, gets, 0.72, Math.min(q.r || 14, 200)))

  // ---- one spot ----
  const chosen = pick?.kind === 'spot' ? spots.find((q) => q.name === pick.name) : undefined, walk = pick?.kind === 'walk' ? walks.find((q) => q.name === pick.name) : undefined
  const set = (name: string, more: Partial<Spot>) => { mark(); saveSpots(now.current.spots.map((q) => (q.name === name ? { ...q, ...more } : q))); if (more.name) setPick({ kind: 'spot', name: more.name }) }
  /** the floor he gets to from the dock. a strip behind a house is floor too, and nobody ever stands there */
  const gets = (x: number, y: number) => {
    const doc = s?.doc(), from = now.current.dock?.thor
    if (!doc || !from || !stands(from)) return stands({ x, y })
    const at: [number, number] = [Math.round(from.x), Math.round(from.y)], had = far.current
    if (had?.lvl !== doc.lvl || had.at[0] !== at[0] || had.at[1] !== at[1]) far.current = { lvl: doc.lvl, at, floor: floorOf(doc.lvl, doc.W, doc.H, at, s!.cfg.hip) }
    return far.current!.floor.gets(Math.round(x), Math.round(y))
  }
  const placed = (p: Pt, q: Partial<Spot>) => put(q, p, gets)
  /** somebody who stands at a spot goes along with it, and the game reads that from another file */
  const settle = () => {
    saves.current = saves.current.then(async () => {
      const all = await json<Parameters<typeof follow>[0]>(await page.current.file('map/assets.json'))
      if (all && follow(all, now.current.spots)) page.current.change({ 'map/assets.json': byLine(all) })
    }).catch(console.error)
  }
  /** Thor goes to a spot. when somebody or something is there already he stops next to it, or nobody would see what it does */
  const visits = (q: Spot) => s?.walk((hereOf(q) && [[20, 2], [-20, 2], [0, 14]].flatMap(([a, b]) => floor({ x: q.x + a, y: q.y + b }, 3) ?? [])[0]) || (q.stand ? { x: q.stand[0], y: q.stand[1] } : q))
  /** the host or the game, right where he clicked. they're only there once */
  const puts = (name: string, p: Pt) => {
    const all = now.current.spots, old = all.find((q) => q.name === name) ?? ({ name, kind: 'post', ...(name === 'host' && { placement: 'host' }) } as Spot), q = { ...old, ...placed(p, old) }
    mark()
    saveSpots(all.includes(old) ? all.map((o) => (o === old ? q : o)) : [...all, q])
    setPick({ kind: 'spot', name })
    settle()
    s?.walk(floor(p) ?? p)
  }
  const add = (p: Pt) => {
    const name = nameFor('spot', now.current.spots.map((q) => q.name)), q = { name, kind: 'post', ...placed(p, {}) } as Spot
    mark()
    saveSpots([...now.current.spots, q])
    setPick({ kind: 'spot', name })
    s?.walk(floor(p) ?? p)
  }
  /** a new area, or one that somebody pulled somewhere else */
  const keepArea = (rect: Rect, name?: string) => {
    const all = now.current.spots, old = all.find((q) => q.name === name), at = floorIn(rect, gets) ?? { x: (rect[0] + rect[2]) / 2, y: (rect[1] + rect[3]) / 2 }, q: Spot = { ...(old ?? { name: nameFor('area', all.map((o) => o.name)), kind: 'region' }), x: Math.round(at.x), y: Math.round(at.y), rect }
    mark()
    saveSpots(old ? all.map((o) => (o === old ? q : o)) : [...all, q])
    setPick({ kind: 'spot', name: q.name })
  }
  const area = useAreas(s, view, { on: tool === 'areas' && builds, all: spots, chosen, keep: keepArea, pick: (name) => setPick(name ? { kind: 'spot', name } : null) })
  const people = [...new Set(spots.filter((q) => q.placement).map((q) => q.name))]
  /** the people somebody painted next to the host. one who has no place yet can get one, and all of them can go away again */
  const [folk, setFolk] = useState<Somebody[]>([]), folkSha = props.map.files[PEOPLE]?.sha
  useEffect(() => { if (folkSha) void page.current.file(PEOPLE).then((b) => b?.text()).then((s) => setFolk(peopleIn(s))).catch(() => {}); else setFolk([]) }, [folkSha])
  const waiting = folk.flatMap((p) => { const url = props.map.files[`drafts/${p.id}/south.png`]?.url; return url && !spots.some((q) => q.placement === p.id) ? [{ ...p, url }] : [] })
  const stays = (q?: Spot) => !!q?.placement && !standing({ files: page.current.map.files, spots: [q] }).length
  const drop = () => {
    const { pick, spots, walks } = now.current
    // the host has to be somewhere, so he can only stand somewhere else
    if (!pick || !now.current.builds || (pick.kind === 'spot' && stays(spots.find((q) => q.name === pick.name)))) return
    mark()
    const it = pick.kind === 'spot' ? spots.find((q) => q.name === pick.name) : null
    setGone(`${it ? shown(it.name, it.label) : shown(pick.name)} is gone.`)
    if (pick.kind === 'spot') saveSpots(spots.filter((q) => q.name !== pick.name))
    else saveWalks(walks.filter((q) => q.name !== pick.name))
    setPick(null)
  }
  const setWalk = (name: string, more: Partial<Way>) => { mark(); saveWalks(now.current.walks.map((q) => (q.name === name ? { ...q, ...more, meta: { ...q.meta, ...more.meta } } : q))); if (more.name) setPick({ kind: 'walk', name: more.name }) }

  const back = useRef(jump)
  back.current = jump

  // ---- the mouse ----
  useEffect(() => {
    const el = view.current
    if (!s || !el) return
    let space = false
    let from: { sx: number; sy: number; x: number; y: number; pan: boolean; holds: 'ship' | 'thor' | string | null; moved: boolean } | null = null, pulls: { name: string; closed: boolean; held: NonNullable<ReturnType<typeof grab>>; list: Way[] } | null = null
    const at = (e: PointerEvent) => s.toPaper(e.clientX, e.clientY), near = (a: Pt, b: Pt, r: number) => Math.hypot(a.x - b.x, a.y - b.y) < r
    const spotAt = (p: Pt) => now.current.spots.filter((q) => q.kind !== 'region').map((q) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) })).filter((v) => v.d < Math.max(7, 20 / s.zoom)).sort((a, b) => a.d - b.d)[0]?.q
    /** the chosen line can be pulled anywhere */
    const held = (p: Pt) => { const { pick, walks, tool, builds } = now.current, w = tool === 'walks' && builds && pick?.kind === 'walk' ? walks.find((q) => q.name === pick.name) : undefined, is = w && grab(w.points, w.closed, p, Math.max(6, 14 / s.zoom)); return is ? { name: w!.name, closed: w!.closed, held: is, list: walks } : null }
    let lag: Pt = { x: 0, y: 0 }
    const down = (e: PointerEvent) => {
      // its name is a handle too, because that's what everybody grabs first
      const label = (e.target as HTMLElement).closest?.<HTMLElement>('[data-spot]')?.dataset.spot
      if (e.target !== s.canvas && e.target !== el && !label) return
      ;(document.activeElement as HTMLElement | null)?.blur?.()
      el.setPointerCapture(e.pointerId)
      const p = at(e), { tool, dock, builds } = now.current
      let holds: string | null = null
      if (e.button === 0 && !space && builds) {
        if (tool === 'dock' && dock) holds = label ?? (near(p, { x: dock.ship.x + 14, y: dock.ship.y + 8 }, 34) && !near(p, dock.thor, 12) ? 'ship' : near(p, { x: dock.thor.x, y: dock.thor.y - 8 }, 14) ? 'thor' : null)
        if (tool === 'spots') holds = label ?? spotAt(p)?.name ?? null
        const own = holds === 'ship' ? dock?.ship : holds === 'thor' ? dock?.thor : now.current.spots.find((q) => q.name === holds)
        lag = own ? { x: own.x - p.x, y: own.y - p.y } : { x: 0, y: 0 }
        if (tool === 'walks' && (pulls = held(p))) holds = 'line'
        else if (tool === 'walks') line.current = [p]
      }
      from = { sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, pan: space || e.button !== 0, holds, moved: false }
    }
    const move = (e: PointerEvent) => {
      if (!from) { el.style.cursor = held(at(e)) ? 'grab' : ''; return }
      const p = at(e), f = from
      if (!f.moved && Math.hypot(e.clientX - f.sx, e.clientY - f.sy) < 5) return
      if (!f.moved && f.holds && !f.pan) mark()
      f.moved = true
      if (f.holds && !f.pan && !pulls) { p.x += lag.x; p.y += lag.y }
      if (line.current && !f.pan) { const l = line.current[line.current.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > 3) line.current.push(p); return }
      if (pulls && !f.pan) {
        const { name, closed, held: at, list } = pulls, points = bend(at, closed, p).map(([x, y]): [number, number] => { const g = floor({ x, y }, 40); return g ? [Math.round(g.x), Math.round(g.y)] : [x, y] })
        el.style.cursor = 'grabbing'
        return setWalks((pulls.list = list.map((w) => (w.name === name ? { ...w, points } : w))))
      }
      if (f.holds && !f.pan) {
        const { dock, spots } = now.current
        if (f.holds === 'ship' && now.current.tool === 'dock') setDock({ ...dock!, ship: p })
        else if (f.holds === 'thor' && now.current.tool === 'dock') { const g = floor(p, 60); if (g) setDock({ ...dock!, thor: g }) }
        else {
          const old = spots.find((q) => q.name === f.holds)!, q = { ...old, ...placed(p, old) }
          if (q.placement) s.move(q.placement, q.x, q.y)
          page.current.change({}, spots.map((o) => (o === old ? q : o)))
          setPick({ kind: 'spot', name: f.holds })
        }
        return
      }
      s.pan(e.clientX - f.x, e.clientY - f.y)
      f.x = e.clientX
      f.y = e.clientY
    }
    const up = (e: PointerEvent) => {
      const f = from, p = at(e), { tool, dock, builds } = now.current
      from = null
      if (!f) return
      if (pulls) {
        const { name, list } = pulls
        pulls = null
        el.style.cursor = 'grab'
        return f.moved ? saveWalks(list.map((w) => (w.name === name ? { ...w, points: fewer(w.points, 1) } : w))) : undefined
      }
      if (line.current) {
        const l = line.current
        line.current = null
        if (f.moved && l.length > 3) return newWalk(l)
        const w = now.current.walks.find((q) => q.points.some(([x, y]) => near(p, { x, y }, 9)))
        return setPick(w ? { kind: 'walk', name: w.name } : null)
      }
      const calls = builds ? hand.current : null
      if (builds && !f.pan) sendTo(null)
      if (tool === 'dock' && f.holds) return f.moved && dock ? saveDock(dock) : undefined
      if (f.moved && f.holds) return settle()
      if (f.moved || f.pan) return
      if (!builds) return void s.walk(p)
      if (calls && s.solid(p)) return puts(calls, p)
      if (tool === 'dock' && dock) {
        // on the water it's the ship, and on the ground it's him
        const g = s.solid(p) ? floor(p) : null
        if (s.solid(p) && !g) return
        mark()
        return saveDock(g ? { ...dock, thor: g } : { ...dock, ship: floor(p, 200) ?? p })
      }
      if (f.holds) { const q = now.current.spots.find((q) => q.name === f.holds)!; setPick({ kind: 'spot', name: q.name }); visits(q) }
      else if (now.current.pick) setPick(null)
      // only after he said so. or a click next to somebody puts a new one there
      else if (s.solid(p) && now.current.adds) { setAdds(false); add(p) }
    }
    const newWalk = (l: Pt[]) => {
      const pts = fewer(l.map((p) => { const g = floor(p, 40) ?? p; return [Math.round(g.x), Math.round(g.y)] as [number, number] }), 1.5), a = pts[0], b = pts[pts.length - 1], closed = pts.length > 4 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 14
      const name = nameFor(closed ? 'the round' : 'the walk', now.current.walks.map((q) => q.name)), who = people[0]
      mark()
      saveWalks([...now.current.walks, { name, kind: 'walk', points: closed ? pts.slice(0, -1) : pts, closed, twoWay: false, ...(who && { meta: { who } }) }])
      setPick({ kind: 'walk', name })
    }
    const wheel = (e: WheelEvent) => s.wheel(e)
    const menu = (e: Event) => e.preventDefault()
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, [role=dialog]')) { if (e.key === 'Escape' || e.key === 'Enter') (e.target as HTMLElement).blur(); return }
      const way = backOrOn(e)
      if (way) { e.preventDefault(); return back.current(way) }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      // one press lets go of everything, so nothing hangs on the mouse any more
      if (e.key === 'Escape') { setAdds(false); setPick(null); return setTool('spots') }
      if (e.key === 'Delete' || e.key === 'Backspace') return drop()
      const t = toolFor(e.key)
      if (t && t[3] === 'finish') return across(props.go, t[0])
      if (t && now.current.builds && (t[0] === 'spots' || t[0] === 'areas' || now.current.info)) { sendTo(null); setTool(t[0] as Tool); setPick(null) }
      if (e.key === ' ') { e.preventDefault(); space = true; el.style.cursor = 'grab' }
      if (e.key === '0') s.fit()
      if (e.key === '+' || e.key === '=' || e.key === '-') s.zoomAt(innerWidth / 2, innerHeight / 2, e.key !== '-')
    }
    const free = (e: KeyboardEvent | FocusEvent) => { if (!('key' in e) || e.key === ' ') { space = false; el.style.cursor = '' } }
    // the names lie next to the view and not in it
    const board = el.closest<HTMLElement>('.isle-page') ?? el.parentElement ?? el
    board.addEventListener('pointerdown', down)
    const all: [string, EventListener][] = [['pointermove', move as EventListener], ['pointerup', up as EventListener], ['pointercancel', up as EventListener], ['contextmenu', menu]]
    for (const [n, f] of all) el.addEventListener(n, f)
    el.addEventListener('wheel', wheel, { passive: false })
    addEventListener('keydown', key)
    addEventListener('keyup', free)
    addEventListener('blur', free)
    return () => { board.removeEventListener('pointerdown', down); for (const [n, f] of all) el.removeEventListener(n, f); el.removeEventListener('wheel', wheel); removeEventListener('keydown', key); removeEventListener('keyup', free); removeEventListener('blur', free) }
  }, [s])

  // whoever python brings stands there already, so he sees what it's going to look like
  const pics = useRef(new Map<string, Awaited<ReturnType<typeof cutOf>>>()), films = useRef(new Map<string, Film | null>()), { files } = props.map
  const brings = JSON.stringify([spots.map((q) => [q.name, q.x, q.y, hereOf(q), stripOf(files, hereOf(q))]), walks.map((q) => [q.name, q.points[0], hereOf(q)])])
  useEffect(() => {
    if (!s) return
    let gone = false
    // whoever walks along a line waits where it starts
    const at = [...now.current.spots.map((q) => ({ id: q.name, x: q.x, y: q.y, here: hereOf(q) })), ...now.current.walks.map((q) => ({ id: `walk ${q.name}`, x: q.points[0][0], y: q.points[0][1], here: hereOf(q) }))]
    const all = at.flatMap(({ here, ...q }) => (here ? [{ ...q, here, key: here.who ?? `thing ${here.thing}` }] : []))
    const film = (h: typeof all[0]['here']) => { const is = stripOf(files, h); return is ? `${is.file} ${is.sha} ${h.fps} ${h.rests}` : '' }
    void Promise.all(all.map(async ({ here, key }) => {
      const moves = film(here)
      if (moves && !films.current.has(moves)) films.current.set(moves, await filmOf(files, here, props.file))
      if (!pics.current.get(key)) pics.current.set(key, await cutOf(here, props.file))
    })).then(() => {
      if (gone) return
      s.guests(all.flatMap(({ id, x, y, here, key }) => { const p = pics.current.get(key); return p ? [{ id, ...p, x, y, does: here.does, film: films.current.get(film(here)) }] : [] }))
      again()
    }, () => {})
    return () => { gone = true }
  }, [s, brings])

  // the ship, the lines and somebody who walks along the chosen one
  const gone = useRef(0)
  useEffect(() => {
    if (!s) return
    gone.current = 0
    s.each = (dt) => {
      const { walks, pick, tool, spots } = now.current, l = line.current
      gone.current += dt * 40
      s.draw((g) => {
        for (const w of walks) {
          const lit = pick?.kind === 'walk' && pick.name === w.name
          if (tool !== 'walks' && !lit) continue
          const p = w.closed ? [...w.points, w.points[0]] : w.points
          dots(p, 6, (x, y) => { g.ellipse(x, y, lit ? 2 : 1.4, lit ? 1.6 : 1.1).fill({ color: lit ? 0x8fdcc6 : 0xf7ead0, alpha: lit ? 1 : 0.85 }).stroke({ width: 0.7, color: 0x0b1a22, alpha: 0.8 }) })
          if (lit && tool === 'walks') for (const [x, y] of w.closed ? [p[0]] : [p[0], p[p.length - 1]]) g.circle(x, y, 3.4).fill({ color: 0xf7ead0 }).stroke({ width: 1, color: 0x0b1a22 })
          if (lit) { const [x, y] = along(p, w.twoWay && !w.closed, gone.current); g.ellipse(x, y, 5, 3.4).fill({ color: 0xf0bd5c }).stroke({ width: 1, color: 0x0b1a22 }) }
        }
        if (l && l.length > 1) dots(l.map((p) => [p.x, p.y]), 5, (x, y) => { g.circle(x, y, 1.8).fill({ color: 0x8fdcc6 }) })
        if (tool === 'spots') for (const q of spots) {
          const lit = pick?.kind === 'spot' && pick.name === q.name
          if (q.stand && lit) g.ellipse(q.stand[0], q.stand[1], 5, 3).fill({ color: 0x8fdcc6, alpha: 0.75 }).stroke({ width: 1, color: 0x0b1a22 })
          if (q.kind === 'region' && q.rect) g.rect(q.rect[0], q.rect[1], q.rect[2] - q.rect[0], q.rect[3] - q.rect[1]).stroke({ width: 1, color: 0x8fdcc6 })
        }
        if (tool === 'areas') drawAreas(g, spots, pick?.name, area.current, s.toPaper(1, 0).x - s.toPaper(0, 0).x)
      })
    }
  }, [s])

  if (none) return <Desk view={view} sea={sea}><Rail>{null}</Rail><NotDrawn go={props.go} /></Desk>
  const px = (p: { x: number; y: number }) => s!.toScreen(p.x, p.y), z = s ? s.zoom / s.dots : 2, open = walk ?? chosen, says = wrong || (!builds ? 'Only looking' : !s ? '' : !info && !early.current && tool !== 'spots' ? 'Finding the floor' : SAYS[tool])
  // at the bottom of the window the words are in the way, so there the ship's sign goes next to her
  const left = !!dock && !!s && dock.ship.x < s.w / 2, deep = !!dock && !!s && px(dock.ship)[1] + 42 * z + 58 > innerHeight - 40
  // somebody who walks all day does that by himself
  // the ones python brings, in the order they're on the map, so the same one twice gets a number
  const brought = [...spots, ...walks].flatMap((q) => { const here = hereOf(q); return here ? [{ q, here }] : [] }), here = asNow(files, hereOf(open)), before = brought.slice(0, brought.findIndex((b) => b.q === open)).map((b) => b.here)
  const tells = builds && hand.current ? CALLS[hand.current] : errand?.todo && errand.tool === tool ? errand.todo : here?.who && brought.filter((b) => b.here.who).length > CROWD ? 'Too many people. Nobody finds your host.' : open ? (walk?.meta?.all_day || (here?.plays && !here.hidden) ? 'No code needed.' : '') : says
  const lines = here ? linesFor(here, walk ? { line: walk.name } : { spot: chosen!.name }, before) : walk?.meta?.all_day ? [] : walk ? [`yield route("${walk.name}"${walk.meta?.who ? `, who="${walk.meta.who}"` : ''})`, ...(walk.twoWay && !walk.closed ? [`yield route("${walk.name}"${walk.meta?.who ? `, who="${walk.meta.who}"` : ''}, backwards=True)`] : [`yield say("Here I am!"${walk.meta?.who ? `, who="${walk.meta.who}"` : ''})`])]
    : chosen ? (isArea(chosen) ? codeFor(chosen.name) : chosen.placement && !stays(chosen) ? [`@on_talk("${chosen.name}")`, `def ${chosen.name}():`, `    yield say("Go Panthers!", who="${chosen.name}")`] : chosen.placement ? [`yield walk_to("${chosen.name}")`, `yield say("Hi, Thor!", who="${chosen.name}")`] : [`yield walk_to("${chosen.name}")`, `yield say("Here we are.")`]) : []

  const up = (q: Spot) => (s?.tall(q.placement ?? q.name) ?? 0) * z, low = s && tool === 'spots' ? places(spots.filter((q) => !isArea(q)).map((q) => ({ name: q.name, at: px(q), big: q === chosen, up: up(q) }))) : new Map<string, string>()
  /** a name over somebody hangs above his hair */
  const sign = (q: Spot) => { const how = low.get(q.name) ?? '', [x, y] = px(q); return { how, style: { left: x, top: y - (how === 'low' || how === 'deep' ? 0 : up(q)) } } }

  // players read the name over the key. Python's name goes along as long as it's made out of this one. host and the others keep theirs, because code uses them already
  const rename = (q: Spot, said: string) => {
    const own = !q.label || nameFor(q.label) === q.name.replace(/_\d+$/, '')
    set(q.name, { ...(own && !q.placement && { name: nameFor(said, spots.filter((o) => o !== q).map((o) => o.name)) }), label: said })
  }
  const renameWalk = (q: Way, said: string) => setWalk(q.name, { name: nameFor(said, walks.filter((o) => o !== q).map((o) => o.name)) })
  const pickTool = (id: Tool) => { sendTo(null); setAdds(false); setTool(id); setPick(null) }, go = (id: Tool, to: Pick) => { sendTo(null); setTool(id); setPick(to) }
  const seg = <T,>(all: readonly (readonly [string, T])[], is: T, to: (v: T) => void) => <div className={all.length > 2 ? 'p-three' : 'p-two'}>{all.map(([say, v]) => <Btn key={say} on={v === is} go={() => to(v)}>{say}</Btn>)}</div>

  return (
    <Desk view={view} sea={sea} list side={!!open}>
      <InBar>
        {builds && <Undos undo={!!undos.current.length && (() => jump('undo'))} redo={!!redos.current.length && (() => jump('redo'))} />}
      </InBar>
      <Tools kit={props.map.kit} half="spots" now={tool} pick={(id) => pickTool(id as Tool)} off={(id) => !s || !builds || (id !== 'spots' && id !== 'areas' && !info)} builds={builds} go={props.go} />
      <OnIsland spots={spots} walks={walks} dock={!!dock} is={chosen ? chosen.name : walk ? `walk ${walk.name}` : tool === 'dock' ? 'dock' : undefined} open={(id, name) => go(id, name ? { kind: id === 'walks' ? 'walk' : 'spot', name } : null)} add={builds && s ? () => { sendTo(null); setTool('spots'); setPick(null); setAdds(!adds) } : undefined} rename={builds ? rename : undefined} renameWalk={builds ? renameWalk : undefined} />
      {s && dock && (tool === 'dock' || !spots.length) && <Ship at={px(dock.ship)} z={z} left={left} />}
      {it?.big && <TooBig {...props} />}
      {goneNote}
      {adds && !goneNote && <div className="p-note good"><span role="status">Click where it stands.</span><Btn keys="Esc" go={() => setAdds(false)}>Never mind</Btn></div>}
      {s && tool === 'areas' && spots.filter(isArea).map((q) => { const [left, top] = s.toScreen((q.rect[0] + q.rect[2]) / 2, q.rect[1]); return <button key={q.name} className={`spot ${off(q) ? 'bad' : q === chosen ? 'lit' : ''}`} style={{ left, top }} onClick={() => setPick({ kind: 'spot', name: q.name })}>{shown(q.name, q.label)}</button> })}
      {s && tool === 'spots' && spots.map((q) => q.name !== pick?.name && !isArea(q) && <button key={q.name} data-spot={builds ? q.name : undefined} className={`spot ${off(q) ? 'bad' : ''} ${sign(q).how}`} style={sign(q).style} onClick={() => { setPick({ kind: 'spot', name: q.name }); visits(q) }}>{shown(q.name, q.label)}</button>)}
      {s && tool === 'spots' && chosen && <span data-spot={builds ? chosen.name : undefined} className={`spot ${off(chosen) ? 'bad' : 'lit'} ${sign(chosen).how}`} style={sign(chosen).style}>{shown(chosen.name, chosen.label)}</span>}
      {s && tool === 'walks' && walks.map((q) => <button key={q.name} className={`spot ${q.name === walk?.name ? 'lit' : ''}`} style={{ left: s.toScreen(...q.points[0])[0], top: s.toScreen(...q.points[0])[1] - s.tall(`walk ${q.name}`) * z }} onClick={() => setPick({ kind: 'walk', name: q.name })}>{shown(q.name)}</button>)}
      {s && dock && tool === 'dock' && <><span data-spot={builds ? 'ship' : undefined} className={`spot ${deep ? `sideways ${left ? '' : 'on-right'}` : 'low'}`} style={{ left: px(dock.ship)[0] + (left ? -1 : 1) * (deep ? 52 : 14) * z, top: px(dock.ship)[1] + (deep ? 14 : 42) * z }}>The ship stops here</span><span data-spot={builds ? 'thor' : undefined} className="spot lit" style={{ left: px(dock.thor)[0], top: px(dock.thor)[1] - 12 * z }}>Thor gets off here</span></>}
      {s && open && (
        <Panel right title={walk ? 'A walk' : first(chosen!) ? shown(chosen!.name) : chosen!.placement || here?.who ? 'Somebody' : here ? 'Something' : isArea(chosen!) ? 'An area' : 'A spot'} key={`${pick!.kind}`}>
          {chosen && off(chosen) && <Part><Wrong say="Thor can't get here." /></Part>}
          <Part name="Name">
            {builds ? <Named key={open === walk ? 'walk' : 'spot'} spot={{ ...open, ...(first(open) && { label: shown(open.name) }) }} rename={(said) => (walk ? renameWalk(walk, said) : rename(chosen!, said))} /> : <span>{shown(open.name)}</span>}
          </Part>
          {walk && builds && <>
            <Part name="Who walks here">
              <Who line here={here} set={(h) => setWalk(walk.name, { meta: { here: h, ...(h && { who: undefined, all_day: undefined }) } })}>
                {['thor', ...people].map((w) => { const on = !here && (walk.meta?.who ?? 'thor') === w; return <button key={w} className={`plate choice ${on ? 'on' : ''}`} onClick={() => setWalk(walk.name, { meta: { here: undefined, ...(w === 'thor' ? { who: undefined, all_day: undefined } : { who: w }) } })}><b>{w === 'thor' ? 'Thor' : w}</b></button> })}
              </Who>
              {people.length > 0 && !here && seg([['Once', false], ['All day', true]] as const, !!walk.meta?.all_day, (v) => setWalk(walk.name, { meta: v ? { all_day: true, who: walk.meta?.who ?? people[0] } : { all_day: undefined } }))}
            </Part>
            <Part name="Which way">{seg([['One way', 'one'], ['Back too', 'two'], ['Round', 'round']] as const, walk.closed ? 'round' : walk.twoWay ? 'two' : 'one', (v) => setWalk(walk.name, { twoWay: v === 'two', closed: v === 'round' }))}</Part>
          </>}
          {chosen && builds && !chosen.placement && (chosen.kind === 'post' || chosen.kind === 'point') && <Part name="Who's here"><Who here={here} mine={mineOf(files)} own={waiting} be={(id) => { const p = folk.find((o) => o.id === id)!, { here: _, ...rest } = chosen.meta ?? {}, q = { ...chosen, meta: rest, placement: id }; set(chosen.name, { ...q, ...placed(chosen, q), name: nameFor(p.name, spots.filter((o) => o !== chosen).map((o) => o.name)), label: p.name }) }} moves={movesOf(files, here?.thing ?? null)} paint={props.may.includes('paint') ? () => { sendTo({ say: '', there: false, page: 'paint', tool: 'MOVES' }); props.go('paint') } : undefined} set={(h) => { const { here: _, ...rest } = chosen.meta ?? {}; const meta = h ? { ...rest, here: h } : rest; set(chosen.name, { meta }); if (h && !here) visits({ ...chosen, meta }) }} /></Part>}
          {lines.length > 0 && <Part name="In island.py"><Code lines={lines} mark={open.name} /></Part>}
          {builds && !stays(chosen ?? undefined) && <Part><Btn keys="Del" go={drop}>Delete</Btn></Part>}
        </Panel>
      )}
      {keysBox}
      <Line left={<span role="status">{(tells || SAYS[tool]).replace(/\.$/, '')}</span>} right={s && <Zoom now={s.zoom / s.dots} by={(w) => s.zoomAt(innerWidth / 2, innerHeight / 2, w > 0)} all={() => s.fit()} name="Whole map" time={s.when} />} help={keys} />
      {s && <Notes last={last} may={props.may} at={(x, y) => s.toScreen(x, y)} />}
    </Desk>
  )
}

/** the name of a spot, the way a person writes it. Python's name for it is on the island */
function Named({ spot, rename }: { spot: { name: string; label?: string }; rename: (said: string) => void }) {
  const said = spot.label ?? spot.name.replaceAll('_', ' '), [v, setV] = useState(said), box = useRef<HTMLInputElement>(null), fresh = /^(spot|area|the walk|the round)( \d+)?$/.test(said)
  useEffect(() => { setV(said); if (fresh) box.current?.select() }, [spot.name])
  // players read this one over the key, so it never has Python's lines in it, whoever types them
  const done = () => { const name = v.replaceAll('_', ' ').trim(); if (name && name !== said) rename(name) }
  return <input ref={box} className="p-field" aria-label="Name" value={v} maxLength={60} spellCheck={false} autoFocus={fresh} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') { done(); e.currentTarget.blur() } }} />
}

/** his ship, tied up at the end of the dock the way she lies there in the game */
const Ship = ({ at, z, left }: { at: [number, number]; z: number; left: boolean }) => (
  <div className="ship" style={{ width: 128 * z, height: 128 * z, backgroundSize: `${256 * z}px ${512 * z}px`, backgroundPosition: `${left ? 0 : -128 * z}px 0`, left: at[0] + (left ? -14 : 14) * z - 64 * z, top: at[1] + 30 * z - 98 * z }} />
)

/** every so many pixels along a line */
function dots(p: [number, number][], every: number, at: (x: number, y: number) => void) {
  let left = 0
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1], [bx, by] = p[i], l = Math.hypot(bx - ax, by - ay)
    for (; left <= l; left += every) at(ax + ((bx - ax) * left) / (l || 1), ay + ((by - ay) * left) / (l || 1))
    left -= l
  }
}
/** where somebody is after so many pixels. he goes back when it's there and back, and starts over when not */
function along(p: [number, number][], back: boolean, gone: number): [number, number] {
  const legs = p.slice(1).map(([x, y], i) => Math.hypot(x - p[i][0], y - p[i][1])), all = legs.reduce((a, b) => a + b, 0) || 1
  let d = gone % (back ? all * 2 : all)
  if (d > all) d = all * 2 - d
  for (let i = 0; i < legs.length; i++) {
    if (d <= legs[i]) return [p[i][0] + ((p[i + 1][0] - p[i][0]) * d) / (legs[i] || 1), p[i][1] + ((p[i + 1][1] - p[i][1]) * d) / (legs[i] || 1)]
    d -= legs[i]
  }
  return p[p.length - 1]
}
