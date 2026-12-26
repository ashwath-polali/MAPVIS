import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { IslandPage } from '../app/island.ts'
import { go as goTo } from '../app/way.tsx'
import { sceneOf, useCodeFiles, useRounds, useYears, yearsOf, type Round as Played } from './code/files.ts'
import { apart as whatsApart } from './game/asks.ts'
import { Names, namesOf } from './game/Names.tsx'
import { read as readPlan } from '../blocks/file.ts'
import { read as readIdea } from '../idea/idea.ts'
import { SIGNS } from '../page/icons.tsx'
import { COLORS, H, readStage, START, W } from '../paint/stage.ts'
import { inYear } from '../paint/years.ts'
import { Btn, Frame, InBar, Line, Menu, Rail, Strip, Tool as Pick, typing, Undos, useKeys, Zoom } from '../ui/pro.tsx'
import { onGame } from '../page/shortcuts.ts'
import { Board, type Tool } from './game/board.ts'
import { Can } from './game/Can.tsx'
import { Code } from './game/Code.tsx'
import { Draw } from './game/Draw.tsx'
import css from './game/game.css?inline'
import { add, addWall, area, areaOf, around, beside, change, grouped, onto, put, shift, sort, thingOf, twice, ungrouped, whatIs, without, type Now } from './game/edit.ts'
import { becomes, GAMES, type Own } from './game/ready.ts'
import { play as sound } from './sounds.ts'
import { pictured, pieces, type Piece } from './game/isle.ts'
import { floorOf, HIGH, LIGHT, lookOf, PLACES, read, squareAt, squaresOf, WIDE, wideOf, type Area, type Kept, type Thing } from './game/kept.ts'
import { Left } from './game/Left.tsx'
import { dark } from './game/Light.tsx'
import { drawn, Pictures, tinted, type Tint } from './game/pictures.ts'
import { order } from './game/order.ts'
import { Pictures_, type Choice } from './game/Pickers.tsx'
import { WhichPlace } from './game/Places.tsx'
import type { Round } from './game/playing.ts'
import { Right } from './game/Right.tsx'
import { stuck } from './game/walk.ts'
import { mineOf, PEOPLE } from './Here.tsx'
import { nameFor } from './names.ts'
import { saved, useGone } from './kit.tsx'
import { useInTheGame } from './NowWrite.tsx'
import CAST from './cast.json'
import { sendTo, useErrand } from './wrong.ts'

const TOOLS: [Tool, string, string, string, string][] = [
  ['move', 'Move', 'V', '', 'Click something, or drag a frame over a few'],
  ['box', 'Box', 'B', '/icons/crate.png', 'Drag a box. V is the arrow again'],
  ['words', 'Words', 'T', '/icons/notice-board.png', 'Click where the words go'],
  ['line', 'Line', 'L', '', 'Drag from one thing to another'],
  ['wall', 'Wall', 'W', '/icons/wall.png', "Drag a box where Thor can't go"],
  ['floor', 'Floor', 'F', '/icons/path.png', 'Drag a box where Thor can walk'],
]
const KEYS = [...onGame(TOOLS.map(([, name, key]) => [name, key])), ['Groups', [['Together', 'Ctrl G'], ['Apart', 'Ctrl Shift G'], ['Inside of one', 'Double click']]] as ReturnType<typeof onGame>[number]]
const ROPE = <svg viewBox="0 0 24 24" fill="none" stroke="#f7ead0" strokeWidth="2"><path d="M4 6c2 14 14 14 16 0" /><circle cx="4" cy="6" r="2.2" fill="#f0bd5c" stroke="none" /><circle cx="20" cy="6" r="2.2" fill="#f0bd5c" stroke="none" /></svg>
/** a drawing with nothing on it is no picture */
const seen = (c: HTMLCanvasElement) => { const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height); for (let i = 3; i < data.length; i += 4) if (data[i] > 20) return true; return false }
/** every new box is another color, so nobody mixes them up */
const DYES = ['teal', 'orange', 'plum', 'blue', 'green', 'dark red', 'gold', 'gray'].map((c) => COLORS[c])
const POCKET = 'mapvis.game.copy'

/** what lies on the ground, because the painter's picture has it too */
const lies = (k: Kept) => JSON.stringify([k.ground, k.grid?.colors && [k.grid, k.floor]])

/** every school year can have a scene of its own, and the tabs over it go from one to the other */
export default function GamePage(props: IslandPage) {
  const { map } = props, rounds = useRounds(props), years = Math.max(yearsOf(map), ...(rounds ?? []).map((r) => r.year)), asked = Number(new URLSearchParams(location.search).get('year')), year = asked >= 1 && asked <= years ? asked : 1
  return rounds && <Editor key={`${map.id} ${year}`} {...props} year={year} years={years} rounds={rounds} />
}

/** the editor for one scene: what's on the screen, where it is, how big, and what the code calls it. what happens in the game gets written in VS Code */
function Editor(props: IslandPage & { year: number; years: number; rounds: Played[] }) {
  const { map, file, change: send, year, years, rounds } = props, STAGE = sceneOf(year), round = rounds.find((r) => r.year === year), [fresh, setFresh] = useState(false), may_ = props.may.includes('build'), live = useInTheGame(map)
  const [now, setNow] = useState<Now | null>(null), may = may_ && !now?.kept.code, [picked, setPicked] = useState<string[]>([]), [tool, setTool] = useState<Tool>('move'), [plays, setPlays] = useState(false), [view, setView] = useState({ zoom: 1, whole: true })
  const [pop, setPop] = useState<{ at: DOMRect; id?: string } | null>(null), [draws, setDraws] = useState<{ id?: string; name: string; asks?: boolean; size: { w: number; h: number }; color?: string; was?: HTMLCanvasElement | null } | null>(null), [over, setOver] = useState<Round | null>(null), [isle, setIsle] = useState<Piece[]>([]), [idea, setIdea] = useState(''), /** it hangs on the mouse until it's put down */ [hangs, setHangs] = useState<Omit<Thing, 'id'> | null>(null), [mercy, setMercy] = useState(false), [ghosts, setGhosts] = useState<Now | null>(null), more = useRef(false), [menu, setMenu] = useState<{ x: number; y: number; id: string | null } | null>(null), [keys, keysBox] = useKeys(KEYS)
  const [tick, setTick] = useState(0), [naming, setNaming] = useState(0), canvas = useRef<HTMLCanvasElement>(null), board = useRef<Board>(undefined), spot = useRef<HTMLSpanElement>(null)

  // ---- what's kept ----
  const last = useRef<Now>(undefined), past = useRef<Now[]>([]), next = useRef<Now[]>([]), same = useRef({ key: '', at: 0 }), wrote = useRef({ kept: '', floor: '' }), later = useRef<Record<string, number>>({})
  /** what lies in the file of every place, the way this page knows it. a year can have a place of its own, and then it has a file of its own */
  const places = useRef<Record<string, string>>({}), text = async (n: string) => (await file(n))?.text() ?? null, own = map.files[inYear('art/stage.png', now?.kept.stage)]?.sha
  const sums = [STAGE, inYear('drafts/stage.json', now?.kept.stage)].map((n) => { const s = map.files[n]?.sha ?? ''; return s.startsWith('new') ? 'mine' : s }).join()
  useEffect(() => {
    let gone = false
    void text(STAGE).then(async (kept) => {
      const its = read(kept), name = inYear('drafts/stage.json', its.stage), place = await text(name)
      // what comes back from the server is what this page wrote itself, most of the time
      if (gone || (last.current && kept === (wrote.current.kept || null) && place === (places.current[name] || null))) return
      const n: Now = { kept: its, place: readStage(place) ?? START }
      wrote.current = { kept: kept ?? '', floor: lies(n.kept) }
      places.current[name] = place ?? ''
      last.current = n
      past.current = []
      next.current = []
      setNow(n)
    }).catch(() => {})
    return () => { gone = true }
  }, [map.id, sums])
  const write = useCallback((n: Now) => {
    const kept = saved(n.kept), place = JSON.stringify(n.place), { stage } = n.kept, name = inYear('drafts/stage.json', stage)
    if (kept !== wrote.current.kept) { wrote.current.kept = kept; send({ [STAGE]: kept }) }
    // a place of its own is there from the start, also as long as it's empty
    const floor = lies(n.kept), new_ = place !== (places.current[name] || (stage ? '' : JSON.stringify(START)))
    if (new_ || floor !== wrote.current.floor) {
      places.current[name] = place
      if (new_) send({ [name]: place })
      // the painter looks at a picture of it, and nobody needs a new one while he still pulls
      clearTimeout(later.current[name])
      wrote.current.floor = floor
      later.current[name] = window.setTimeout(() => drawn(n.place, n.kept, pics).toBlob((b) => b && send({ [inYear('drafts/stage-guide.png', stage)]: b })), 400)
    }
  }, [send])
  /** same keeps all the small steps of one pull or one word together, so ctrl+Z goes back over all of it */
  const keep = useCallback((n: Now, key = '') => {
    const was = last.current
    if (!was || n === was) return
    const t = performance.now(), one = key && key.replace(/ done$/, '') === same.current.key && t - same.current.at < 1500
    if (!one) { past.current = [...past.current.slice(-120), was]; next.current = [] }
    same.current = { key: key.replace(/ done$/, ''), at: t }
    if (/ done$/.test(key)) same.current.key = ''
    last.current = n
    setNow(n)
    write(n)
  }, [write])
  const step = (from: { current: Now[] }, to: { current: Now[] }) => {
    const n = from.current.pop()
    if (!n || !last.current) return
    to.current.push(last.current)
    last.current = n
    same.current.key = ''
    setNow(n)
    setPicked((p) => p.filter((id) => id === 'place' || !!area(n, id, () => ({ w: 1, h: 1 }))))
    write(n)
  }
  const undo = () => step(past, next), redo = () => step(next, past), [setGone, goneNote] = useGone(undo)

  // ---- what comes from the pages before ----
  const planned = map.files['plan.json']?.sha, asked = map.files['idea.json']?.sha
  useEffect(() => { void file('idea.json').then((b) => b?.text()).then((t) => setIdea(readIdea(t).game.trim()), () => {}) }, [map.id, asked])
  // everything he built is there for his game from the start, and it plays along when he looks at a kind of game
  const own_ = useRef<Own[]>([]), lent_ = useRef(new Map<string, HTMLCanvasElement>())
  useEffect(() => { void file('plan.json').then((b) => b?.text()).then((t) => setIsle(t ? pieces(readPlan(t)) : []), () => {}) }, [map.id, planned])

  // ---- the canvas ----
  const [pics] = useState(() => new Pictures(file, map.files)), bareGame = !!now && now.kept.things.every((t) => t.kind === 'thor' && !t.does), mine = useMemo(() => mineOf(map.files), [map.files]), art = mine as Record<string, unknown>
  useEffect(() => {
    if (!bareGame || !isle.length || own_.current.length) return
    let gone = false
    void (async () => {
      for (const p of isle.slice(0, 14)) {
        const c = await pictured(p).catch(() => null)
        if (gone || own_.current.length >= 3) return
        const look = nameFor(p.name)
        if (!c || c.width > 260 || own_.current.some((o) => o.look === look)) continue
        lent_.current.set(look, c)
        const q = pics.lend(look, c)
        own_.current = [...own_.current, { name: p.name, look, w: q.w, h: q.h }]
      }
    })()
    return () => { gone = true }
  }, [bareGame, isle, pics])
  const start = useRef<Now>(undefined), does = useRef({ keep, drew: (_t: Tool, _a: Area, _c: boolean) => {}, line: (_a: { x: number; y: number }, _b: { x: number; y: number }) => {} })
  does.current.keep = keep
  useEffect(() => {
    if (!canvas.current || !now) return
    const b = new Board(canvas.current, pics, {
      now: (n, done) => { if (!start.current) start.current = last.current; if (done) { const was = start.current!; start.current = undefined; last.current = was; does.current.keep(n) } else { last.current = n; setNow(n) } },
      pick: setPicked, twin: (from, to) => { far.current = { from, to } }, drew: (t, a, c) => does.current.drew(t, a, c), into: () => setTick((v) => v + 1), ended: setOver, hear: sound, line: (from, to) => does.current.line(from, to), menu: (x, y, id) => setMenu({ x, y, id }), open: (id) => { setPicked([id]); setNaming((v) => v + 1) },
      view: (zoom, whole) => setView((v) => (v.zoom === zoom && v.whole === whole ? v : { zoom, whole })),
      over: (at) => { if (spot.current) spot.current.textContent = at && at.x >= 0 && at.y >= 0 && at.x <= wideOf(last.current!.kept) && at.y <= HIGH ? `x ${Math.round(at.x)}  y ${Math.round(at.y)}` : '' },
    })
    const told = pics.told
    let late = 0
    pics.told = () => { told(); clearTimeout(late); late = window.setTimeout(() => setTick((v) => v + 1), 60) }
    board.current = b
    if (import.meta.env.DEV) Object.assign(window, { board: b })
    b.now = now
    b.fit()
    return () => { clearTimeout(late); b.close(); board.current = undefined }
  }, [!!now, pics])
  const ground = useMemo(() => now && drawn(now.place), [now?.place]), scene = now?.kept.scene, painted = !!own && !scene
  const b = board.current
  if (b && now) {
    b.now = now; b.picked = picked; b.tool = plays ? 'move' : tool; b.brings = tool === 'put' ? hangs : null; b.ghosts = plays ? null : ghosts; b.may = may && !plays; b.art = art; b.painted = painted || !!scene
    pics.now(file, map.files)
    pics.cuts = now.kept.cuts ?? {}
    b.back = (scene ? pics.lent(scene) : pics.painting(own, now.kept.stage)) ?? ground
    b.draw()
  }
  useEffect(() => { board.current?.draw() })

  // somebody clicked it on another page, so it's chosen here
  const errand = useErrand('game')
  useEffect(() => { if (!errand?.pick || !now) return; if (area(now, errand.pick, () => ({ w: 1, h: 1 }))) setPicked([errand.pick]); sendTo(null) }, [errand, !!now])

  // ---- what somebody does ----
  /** from here to there. an end on something is tied to it */
  does.current.line = (from, to) => {
    const n = last.current!, bd = board.current!, all = wideOf(n.kept), fit = (p: { x: number; y: number }) => ({ x: Math.round(Math.max(0, Math.min(all, p.x))), y: Math.round(Math.max(0, Math.min(HIGH, p.y))) }), a = fit(from), b = fit(to), on = (p: typeof a) => bd.at(p).find((id) => whatIs(id) === 'thing') ?? '', tied: [string, string] = [on(a), on(b)]
    setTool('move')
    put_({ kind: 'rope', name: 'line', x: a.x, y: a.y, w: 3, h: 3, color: '#f7ead0', to: [b.x - a.x, b.y - a.y], ...(tied.some(Boolean) && { tied }) })
  }
  does.current.drew = (t, a, clicked) => {
    const n = last.current
    if (!n) return
    if (t === 'put') {
      if (!hangs) return setTool('move')
      const at = board.current!.puts(a), m = add(n, { ...hangs, ...at })
      keep(m.now)
      setPicked([m.id])
      // shift keeps it in the hand for the next one
      return more.current && hangs.kind !== 'thor' ? undefined : setTool('move')
    }
    if (t === 'floor' || t === 'words') setTool('move')
    if (t === 'floor') { if (!clicked) keep(put(n, 'floor', a)); return setPicked(['floor']) }
    if (t === 'wall') { const w = addWall(n, clicked ? { x: a.x - 20, y: a.y - 10, w: 40, h: 20 } : a); keep(w.now); return setPicked([w.id]) }
    if (t === 'words') return put_({ kind: 'words', name: 'words', text: 'Words', x: Math.round(a.x + a.w / 2), y: Math.round(a.y + a.h), w: 40, h: 10, size: 2 })
    put_({ kind: 'box', name: 'thing', x: Math.round(a.x + a.w / 2), y: Math.round(a.y + a.h), w: clicked ? 40 : Math.max(4, Math.round(a.w)), h: clicked ? 36 : Math.max(4, Math.round(a.h)), color: dye(n) })
  }
  const put_ = (t: Omit<Thing, 'id'>) => { const n = add(last.current!, t); keep(n.now); setPicked([n.id]); if (t.kind === 'words' || t.name === 'thing') setNaming((v) => v + 1) }
  const dye = (n: Now) => DYES[n.kept.things.filter((o) => o.kind === 'box').length % DYES.length]
  // nothing else is chosen while it hangs on the mouse, so a number never goes into something somebody doesn't look at
  const hang = (t: Omit<Thing, 'id' | 'x' | 'y'>) => { setHangs({ ...t, x: 0, y: 0 }); setPicked([]); setTool('put') }
  /** in the middle of what he sees, and chosen */
  const middle = (t: Omit<Thing, 'id' | 'x' | 'y'>, h: number) => {
    const bd = board.current!, r = canvas.current!.getBoundingClientRect(), at = bd.to({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }), n = last.current!, f = floorOf(n.kept, n.place), g = n.kept.grid
    let x = Math.round(at.x), y = Math.round(Math.min(HIGH, Math.max(at.y + h / 2, f.y + 10)))
    if (g) { const { i, j } = squareAt(g, f, x, y); ({ x, y } = squaresOf(g, f)[j * g.across + i]) }
    const m = add(t.kind === 'light' && !n.kept.dark ? dark({ ...n, kept: { ...n.kept, things: [...n.kept.things] } }, 0.8) : n, { ...t, x, y })
    keep(m.now)
    setPicked([m.id])
    setTool('move')
  }
  /** a drawing lies next to the painted pictures, and it's kept that nobody painted it yet */
  const picture = async (name: string, pic: HTMLCanvasElement) => {
    const look = nameFor(name.replace(/ \d+$/, '')), blob = await new Promise<Blob | null>((r) => pic.toBlob(r)), n = last.current!
    if (!blob || !seen(pic)) return null
    send({ [`art/${look}.png`]: blob })
    if (!n.kept.drawn?.includes(look)) { last.current = { ...n, kept: { ...n.kept, drawn: [...(n.kept.drawn ?? []), look] } }; setNow(last.current); write(last.current) }
    return look
  }
  /** the drawings that aren't in the game any more */
  const spare = (now?.kept.drawn ?? []).filter((d) => !now!.kept.things.some((t) => lookOf(t, art) === d) && !now!.kept.layers?.some((l) => l.look === d) && now!.kept.ground?.look !== d)
  const toss = (look: string) => { const n = last.current!, rest = (n.kept.drawn ?? []).filter((d) => d !== look), { drawn: _, ...kept } = n.kept; send({ [`art/${look}.png`]: null }); keep({ ...n, kept: { ...kept, ...(rest.length && { drawn: rest }) } }) }
  /** another color in a picture. one that came with the game turns into a picture of his own, so everybody else keeps his coat */
  const tint = async (id: string, from: Tint, to: string) => {
    const t = thingOf(last.current!, id), look = t && lookOf(t, art), pic = look && pics.of(t.kind === 'who' ? 'who' : 'thing', look)?.pic
    if (!t || !look || !(pic instanceof HTMLCanvasElement)) return
    const mine_ = t.kind !== 'who' && !!map.files[`art/${look}.png`], next = await picture(mine_ ? look : t.name, tinted(pic, from, to))
    if (next) keep(change(last.current!, [id], { kind: 'thing', look: next, plain: undefined }))
  }
  /** a kind of game on the stage while somebody points at it */
  const show = (kind: string | null) => {
    const bd = board.current, g = GAMES.find((o) => o.id === kind), n = last.current
    if (!bd || plays || !n) return
    bd.stop()
    if (g) bd.play(0, becomes(n.kept, g, own_.current))
  }
  const begin = async (kind: string) => {
    const g = GAMES.find((o) => o.id === kind)!, n = becomes(last.current!.kept, g, own_.current)
    for (const [look, c] of lent_.current) if (n.things.some((t) => t.look === look) && !map.files[`art/${look}.png`]) await picture(look, c)
    keep({ ...last.current!, kept: { ...becomes(last.current!.kept, g, own_.current) } })
  }
  const bring = async (c: Choice, id?: string) => {
    setPop(null)
    const n = last.current!, t = id ? thingOf(n, id) : undefined
    if (c.kind === 'draw') return t ? draw(t.id) : setDraws({ name: c.name, asks: !c.name, size: { w: 96, h: 72 } })
    if (!t) {
      if (c.kind === 'words' || c.kind === 'wall' || c.kind === 'line') return setTool(c.kind)
      if (c.kind === 'bar') return middle({ kind: 'bar', name: 'bar', w: 160, h: 16, color: '#8fdcc6', does: [{ how: 'holds', start: 50, key: ' ', up: 40, down: -20 }, { how: 'when', is: 'full', then: [{ do: 'heart' }, { do: 'fill', n: -50 }] }, { how: 'when', is: 'empty', then: [{ do: 'heart' }, { do: 'fill', n: 50 }] }] }, 16)
      if (c.kind === 'light') return middle({ kind: 'light', name: 'light', w: LIGHT.dot, h: LIGHT.dot, shines: LIGHT.shines }, LIGHT.dot)
      if (c.kind === 'plain') return setTool('box')
      if (c.kind === 'thor') return hang({ kind: 'thor', name: 'Thor', w: 16, h: 36 })
      if (c.kind === 'button') return hang({ kind: 'button', name: 'button', text: 'Go', w: 40, h: 26 })
      if (c.kind === 'box') return hang({ kind: 'box', name: c.name, w: 40, h: 36, color: dye(n) })
    } else if (c.kind === 'plain' || c.kind === 'box') return keep(change(n, [t.id], { kind: 'box', look: undefined, plain: c.kind === 'plain' || undefined, scale: undefined, color: t.color ?? DYES[0], ...(c.kind === 'box' && { name: c.name }) }))
    if (c.kind !== 'piece' && c.kind !== 'who' && c.kind !== 'thing') return
    // a picture somebody painted is better than the blocks it was painted from
    const done = c.kind === 'piece' && !c.many && map.files[`art/${nameFor(c.piece.name)}.png`] && !n.kept.drawn?.includes(nameFor(c.piece.name)) ? nameFor(c.piece.name) : null
    const pic = c.kind === 'piece' && !done ? await pictured(c.piece) : null, look = done ?? (c.kind === 'piece' ? pic && (await picture(c.piece.name, pic)) : c.look), kind = c.kind === 'who' ? 'who' as const : 'thing' as const, name = c.kind === 'piece' ? c.piece.name : c.look.replaceAll(/[_-]/g, ' ')
    if (!look) return
    if (!t) return hang({ kind, look, name, w: pic?.width ?? 32, h: pic?.height ?? 32 })
    // a box somebody pulled keeps about the size it had, and a name somebody gave it stays
    const p = t.kind !== 'box' ? null : pic ? { w: pic.width, h: pic.height } : pics.of(kind, look) ?? (await new Promise((r) => setTimeout(r, 300)), pics.of(kind, look)), k = p ? Math.max(0.25, Math.round(Math.min(t.w / p.w, t.h / p.h) * 4) / 4) : 1
    const old = t.look ?? '', named = !/^thing( \d+)?$/.test(t.name) && t.name.replace(/ \d+$/, '') !== old.replaceAll(/[_-]/g, ' ')
    keep(change(last.current!, [t.id], { kind, look, plain: undefined, scale: k === 1 ? undefined : k, move: undefined, ...(!named && { name }) }))
  }
  /** the paper opens as big as the thing is */
  const draw = (id: string) => {
    const t = thingOf(last.current!, id)
    if (!t || !board.current) return
    const look = lookOf(t, art), pic = look ? pics.of(t.kind === 'who' ? 'who' : 'thing', look) : null, was = pic?.pic instanceof HTMLCanvasElement ? pic.pic : null
    setDraws({ id, name: t.name, asks: /^thing( \d+)?$/.test(t.name), size: was ? { w: was.width, h: was.height } : { w: t.w, h: t.h }, color: t.color, was })
  }
  const drew = async (name: string, pic: HTMLCanvasElement, at: { x: number; y: number; k: number }) => {
    const t = draws?.id ? thingOf(last.current!, draws.id) : undefined, a = t && areaOf(t, board.current!.size), was = !!draws?.was
    setDraws(null)
    const look = await picture(name, pic)
    if (!look) return
    if (!t || !a) return middle({ kind: 'thing', look, name, w: pic.width, h: pic.height }, pic.height)
    // it stays exactly where it was drawn, without the empty rows around it
    const k = was ? t.scale ?? 1 : at.k, w = pic.width * k, h = pic.height * k
    keep(change(last.current!, [t.id], { kind: 'thing', look, name, plain: undefined, scale: k === 1 ? undefined : k, w: Math.round(w), h: Math.round(h), x: Math.round(a.x + at.x * k + w / 2), y: Math.round(a.y + at.y * k + h) }))
  }
  const away = () => {
    if (!picked.length) return
    const was = last.current!, one = picked.length === 1 ? thingOf(was, picked[0])?.name : '', now_ = without(was, picked)
    if (now_ === was) return
    keep(now_)
    setPicked([])
    setGone(one ? `${one[0].toUpperCase()}${one.slice(1).replaceAll('_', ' ')} is gone.` : picked.length > 1 ? 'All of that is gone.' : "It's gone.")
  }
  // the next copy goes as far as somebody pulled the last one
  const far = useRef<{ from: string[]; to: string[] } | null>(null)
  const again = () => {
    const n = last.current!, ids = picked.filter((id) => thingOf(n, id)?.kind !== 'thor' && id !== 'floor' && id !== 'place')
    if (!ids.length) return
    const box = (l: string[]) => around(l.map((id) => area(n, id, board.current!.size)!)), a = box(ids), f = far.current, was = f && f.to.join() === ids.join() && f.from.every((id) => area(n, id, board.current!.size)) ? box(f.from) : null
    const [dx, dy] = was ? [Math.round(a.x - was.x), Math.round(a.y - was.y)] : beside(a), t = twice(n, ids, dx, dy)
    keep(t.now)
    setPicked(t.ids)
    far.current = { from: ids, to: t.ids }
  }
  const copy = () => { const n = last.current!, things = picked.map((id) => thingOf(n, id)).filter((t) => t && t.kind !== 'thor'), walls = n.kept.walls.filter((w) => picked.includes(w.id)); if (things.length + walls.length) try { localStorage.setItem(POCKET, JSON.stringify({ things, walls })) } catch { /* then it isn't in the pocket */ } }
  // it lands where the mouse is, and pasted once more without moving the mouse it goes next to the last one
  const pasted = useRef({ at: '', n: 0 })
  const paste = (at = board.current!.mouse) => {
    let p: { things: Thing[]; walls: Area[] }
    try { p = JSON.parse(localStorage.getItem(POCKET) ?? 'null') } catch { return }
    if (!p) return
    let n = last.current!
    const things = read(JSON.stringify({ v: 2, things: p.things })).things, walls = read(JSON.stringify({ v: 2, walls: p.walls })).walls, ids: string[] = []
    if (!things.length && !walls.length) return
    const a = around([...things.map((t) => areaOf(t, board.current!.size)), ...walls]), on = !!at && at.x > 0 && at.y > 0 && at.x < WIDE && at.y < HIGH
    // somebody who isn't on the picture gets it back at its own spot, as long as nothing like it is there
    const [x, y] = on ? onto(a, at) : [0, 0], spot = `${on ? `${x} ${y}` : ''} ${localStorage.getItem(POCKET)}`, there = !on && n.kept.things.some((t) => things.some((o) => o.x === t.x && o.y === t.y))
    pasted.current = { at: spot, n: pasted.current.at === spot ? pasted.current.n + 1 : there ? 1 : 0 }
    const [sx, sy] = beside({ ...a, x: a.x + x, y: a.y + y }), dx = x + sx * pasted.current.n, dy = y + sy * pasted.current.n
    for (const { id: _, ...t } of things) { const m = add(n, { ...t, x: t.x + dx, y: t.y + dy }); n = m.now; ids.push(m.id) }
    for (const w of walls) { const m = addWall(n, { ...w, x: w.x + dx, y: w.y + dy }); n = m.now; ids.push(m.id) }
    keep(n)
    setPicked(ids)
  }
  const depth = (d: 'air' | 'floor' | undefined) => keep(change(last.current!, picked, { depth: d }))
  const [say, setSay] = useState('')
  const play = () => {
    const bd = board.current
    if (plays) return stop()
    if (!bd) return
    let n = last.current!
    // without Thor there's nobody to play with, so he comes by himself
    if (!n.kept.things.some((t) => t.kind === 'thor')) { const f = floorOf(n.kept, n.place); n = add(n, { kind: 'thor', name: 'Thor', x: Math.round(f.x + f.w / 2), y: Math.round(f.y + f.h * 0.7), w: 16, h: 36 }).now; if (may) keep(n) }
    ;(document.activeElement as HTMLElement | null)?.blur()
    bd.now = n
    setOver(null)
    if (bd.play()) { setPlays(true); setTool('move'); setPicked([]); setSay(stuck({ floor: floorOf(n.kept, n.place), walls: n.kept.walls }, n.kept.things.find((t) => t.kind === 'thor')!)) }
  }
  const easy = () => { board.current?.easy(!mercy); setMercy(!mercy) }
  const stop = () => { board.current?.stop(); setPlays(false); setOver(null); setSay('') }
  const once = () => { setOver(null); board.current?.play() }
  // what the code calls everybody, and what only one of the two knows about
  const code = useCodeFiles(props), all_ = useYears(props), scenes = useMemo(() => all_.map((s) => s.kept), [all_]), size = board.current?.size
  const all = useMemo(() => (now ? namesOf(now, art, code?.files ?? [], size) : []), [now, art, code, tick, size])
  const odd = useMemo(() => (now && code && !code.done && !now.kept.code ? whatsApart(code.files, [now.kept, ...scenes], art, now.kept) : null), [now, code, scenes, art])
  const toCode = (file_?: string, line?: number) => goTo(`/map/${map.slug}/code?${new URLSearchParams({ ...(round ? { year: String(year) } : {}), ...(file_ && { file: file_ }), ...(line && { line: String(line) }) })}`)
  /** somebody the code asks for, right where the code puts him */
  const invite = (name: string, x = WIDE / 2, y = 200) => put_({ ...(PEOPLE.includes(name) ? { kind: 'who' as const, look: name } : CAST.things.includes(name) || map.files[`art/${name}.png`] ? { kind: 'thing' as const, look: name } : { kind: 'box' as const, color: dye(last.current!) }), name: name.replaceAll(/[_-]/g, ' '), x, y, w: 40, h: 36 })
  /** all the way up or down in the list, and in the same order as before */
  const ends = (front: boolean) => {
    const all = order(last.current!.kept.things).map((t) => t.id), ids = all.filter((id) => picked.includes(id)), rest = all.filter((id) => !picked.includes(id))
    keep((front ? ids : ids.reverse()).reduce((n, id) => sort(n, id, front ? null : rest[0] ?? null), last.current!))
  }
  /** the same game in another place. the one of another year comes out of its own file, and what's in this one stays there */
  const goesTo = async ({ scene, stage }: { scene?: string; stage?: number }) => {
    const n = last.current!, { scene: _, stage: was, ...rest } = n.kept, name = inYear('drafts/stage.json', stage)
    if (scene) return keep({ ...n, kept: { ...n.kept, floor: null, scene } })
    if (stage !== was) places.current[name] = (await text(name)) ?? ''
    keep({ kept: { ...rest, floor: null, ...(stage && { stage }) }, place: stage === was ? n.place : readStage(places.current[name]) ?? START })
  }
  const together = () => keep(grouped(last.current!, picked)), apart = () => keep(ungrouped(last.current!, picked))
  useEffect(() => { if (say && !plays) { const t = setTimeout(() => setSay(''), 3500); return () => clearTimeout(t) } }, [say, plays])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, ctrl = e.ctrlKey || e.metaKey, bd = board.current
      // while somebody plays every key is one of the game. only Escape and the button stop it
      if (plays) {
        if (ctrl || e.altKey || /^F\d+$/.test(k)) return
        e.preventDefault()
        if (k === 'Escape') return stop()
        if (over && k === 'Enter') return once()
        return bd?.key(k, true, e.repeat)
      }
      if (draws || pop) return
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k], hit = (f: () => void) => { e.preventDefault(); f() }
      // something new has its name ready to type over. as long as nobody typed a letter, every other key is for the thing itself
      const name = e.target instanceof HTMLInputElement && e.target.matches('.gp-name') ? e.target : null
      if (name && (ctrl || by || k === 'Delete') && name.value === name.defaultValue && name.selectionEnd! - name.selectionStart! === name.value.length) name.blur()
      else if (typing(e)) { if (ctrl && (k === 'd' || k === 'g') && (e.target as HTMLElement).closest('.p-num')) (e.target as HTMLElement).blur(); else return }
      if (!bd || !last.current || document.querySelector('.p-over, .over')) return
      if (k === ' ') return hit(() => bd.hand(true))
      if (k === '0' && !ctrl) return hit(() => bd.fit())
      if ((k === '+' || k === '=') && !e.altKey) return hit(() => bd.zoomBy(1.25))
      if (k === '-' && !e.altKey) return hit(() => bd.zoomBy(0.8))
      if (k === 'Escape') return tool !== 'move' ? setTool('move') : setPicked([])
      if (ctrl && k === 'c') return hit(copy)
      if (!ctrl && (k === 'p' || (k === 'Enter' && !(e.target instanceof HTMLButtonElement)))) return hit(play)
      if (!may) return
      if (ctrl && k === 'z') return hit(e.shiftKey ? redo : undo)
      if (ctrl && k === 'y') return hit(redo)
      if (ctrl && k === 'd') return hit(again)
      if (ctrl && k === 'g') return hit(e.shiftKey ? apart : together)
      if (ctrl && k === 'x') return hit(() => { copy(); away() })
      if (ctrl && k === 'v') return hit(() => paste())
      if (ctrl && k === 'a') return hit(() => setPicked([...last.current!.kept.things.filter((t) => !t.off && !t.held).map((t) => t.id), ...last.current!.kept.walls.filter((w) => !w.off && !w.held).map((w) => w.id)]))
      if (k === 'Delete' || k === 'Backspace') return hit(away)
      if (by && picked.length) { const m = e.shiftKey ? 10 : 1; return hit(() => keep(shift(last.current!, picked, by[0] * m, by[1] * m), `arrows ${picked.join()}`)) }
      if (ctrl || e.altKey) return
      const t = TOOLS.find(([, , key]) => key.toLowerCase() === k) ?? TOOLS[Number(k) - 1]
      if (t) return hit(() => setTool(t[0]))
      if (k === 'a') return hit(() => { const r = document.querySelector('.gp-plus')?.getBoundingClientRect(); if (r) setPop({ at: r }) })
    }
    const up = (e: KeyboardEvent) => { if (plays) e.preventDefault(); if (e.key === ' ') board.current?.hand(false); board.current?.key(e.key.length === 1 ? e.key.toLowerCase() : e.key, false) }, shift_ = (e: PointerEvent) => { more.current = e.shiftKey }, blur = () => board.current?.rest()
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', blur)
    addEventListener('pointerdown', shift_, true)
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); removeEventListener('pointerdown', shift_, true) }
  })

  /** the lock and the eye of everything that's chosen, the same as at the end of its line in the list */
  const isOn = (key: 'off' | 'held') => { const all = [...(now?.kept.things ?? []), ...(now?.kept.walls ?? [])].filter((o) => picked.includes(o.id)); return all.length > 0 && all.every((o) => o[key]) }
  const flag = (key: 'off' | 'held') => { const n = last.current!, on = !isOn(key), more = <T extends { id: string; off?: boolean; held?: boolean }>(all: T[]) => all.map((o) => { if (!picked.includes(o.id)) return o; const { [key]: _, ...rest } = o; return (on ? { ...o, [key]: true } : rest) as T }); keep({ ...n, kept: { ...n.kept, things: more(n.kept.things), walls: more(n.kept.walls) } }) }
  if (!now) return <Frame><style>{css}</style></Frame>
  const many = picked.filter((id) => whatIs(id) === 'thing').length, on = TOOLS.find(([id]) => id === tool)?.[4] ?? 'Click where it goes. Shift puts more'
  const hasThor = now.kept.things.some((t) => t.kind === 'thor'), left = plays ? say || 'Arrows and Space. Esc stops' : say || (now.kept.code ? `This is how ${round?.file ?? 'the code'} starts. Change it there` : may ? on : 'Only looking')
  return (
    <Frame className={plays ? 'gp plays' : 'gp'} strip={years > 1}>
      <style>{css}</style>
      <InBar>
        {may && <Undos undo={!!past.current.length && !plays && undo} redo={!!next.current.length && !plays && redo} />}
        {!live && <Btn on={plays} tip={plays ? 'Stop' : 'Try it with Thor'} keys={plays ? 'Esc' : 'Enter'} go={play}>{plays ? 'Stop' : 'Try it'}</Btn>}
      </InBar>
      <Rail>
        {TOOLS.map(([id, name, keys, img]) => <Pick key={id} name={name} keys={keys} on={tool === id && !plays} off={plays || (!may && id !== 'move')} go={() => setTool(id)} pic={img ? <img src={img} alt="" draggable={false} /> : id === 'line' ? ROPE : SIGNS.move} />)}
      </Rail>
      <Left now={now} picked={picked} may={may && !plays} painted={painted} art={art} pics={pics} tick={tick} size={board.current?.size ?? ((t) => ({ w: t.w, h: t.h }))} lent={scene ? PLACES[scene].name : null} pick={setPicked} keep={keep} light={(id) => { if (board.current) { board.current.lit = id; board.current.draw() } }}
        rename={(id, name) => keep(id.startsWith('group ') ? { ...now, kept: { ...now.kept, groups: { ...now.kept.groups, [id.slice(6)]: name } } } : whatIs(id) === 'piece' ? { ...now, place: { ...now.place, shapes: now.place.shapes.map((s, i) => (`p${i}` === id ? { ...s, name } : s)) } } : change(now, [id], { name }))} add={(at) => setPop({ at })} menu={(x, y, id) => setMenu({ x, y, id })} />
      {years > 1 && <Strip><nav className="gp-years" aria-label="School years">{Array.from({ length: years }, (_, i) => i + 1).map((y) => <button key={y} type="button" className={y === year ? 'on' : ''} aria-current={y === year ? 'true' : undefined} onClick={() => goTo(`/map/${map.slug}/game${y > 1 ? `?year=${y}` : ''}`, true)}><b>Year {y}</b><span>{rounds.find((r) => r.year === y)?.title ?? (y > 1 && !map.files[sceneOf(y)] ? 'like Year 1' : '')}</span></button>)}</nav></Strip>}
      <main className="p-view gp-view">
        <div className="gp-screen">
          <canvas ref={canvas} aria-label="The screen of the game" />
          {goneNote}
          {plays && <div className="gp-plays"><Btn on={mercy} tip="Your hearts stay, so you get to the end" go={(e) => { easy(); (e.currentTarget as HTMLElement).blur() }}>Can't lose</Btn></div>}
          {year > 1 && !round && !map.files[STAGE] && !fresh && <div className="gp-card gp-like" role="status">
            <strong>Year {year} plays like Year 1</strong>
            <span>It only needs a Scene of its own when something else happens.</span>
            {may && <div><Btn go={() => setFresh(true)}>Start empty</Btn><Btn go={() => { const first = scenes[0]; setFresh(true); if (first) keep({ ...last.current!, kept: first }) }}>Copy Year 1</Btn></div>}
          </div>}
          {round && !map.files[STAGE] && <div className="gp-card gp-like" role="status">
            {round.picture && map.files[round.picture] && <img src={map.files[round.picture].url} alt="" />}
            <strong>{round.title} is all in its code</strong>
            <div><Btn go={() => toCode()}>Open {round.file}</Btn></div>
          </div>}
          {plays && over?.over && <div className="gp-card" role="status">
            <strong>{over.over.title}</strong>
            {over.over.won && <span className="gp-stars" aria-label={`${over.over.stars} stars`}>{[1, 2, 3].map((n) => <i key={n} className={n <= over.over!.stars ? 'on' : ''} />)}</span>}
            {over.score > 0 && <span>{over.score === 1 ? '1 point' : `${over.score} points`}</span>}
            <div><Btn keys="Esc" go={stop}>Stop</Btn><Btn gold keys="Enter" go={once}>Again</Btn></div>
          </div>}
        </div>
        <Code size={board.current?.size} now={now} picked={picked} art={art} painted={painted} title={map.title} pick={setPicked} write={may ? () => props.go('code') : undefined} many={all.length} wrong={!!odd?.missing.length} from={now.kept.code && round ? { file: round.file, go: () => toCode() } : undefined}
          can={<Can name={picked.length === 1 ? all.find((o) => o.of.length === 1 && o.of[0] === picked[0])?.name : undefined} />}
          names={<Names now={now} all={all} picked={picked} art={art} pics={pics} tick={tick} pick={setPicked} apart={odd} put={may ? (a) => invite(a.name, a.x, a.y) : undefined} open={toCode} />} />
      </main>
      <Right now={now} picked={picked} may={may && !plays} painted={painted} art={art} files={map.files} pics={pics} tick={tick} size={board.current?.size ?? ((t) => ({ w: t.w, h: t.h }))} natural={(t) => board.current?.natural(t) ?? null} keep={keep} pick={setPicked} look={(id, at) => setPop({ at, id })} draw={draw} idea={idea} paint={() => { sendTo({ say: '', there: false, page: 'paint', tool: inYear('GAME', now.kept.stage) }); props.go('paint') }} naming={naming}
        which={<WhichPlace kept={now.kept} year={year} own={all_.flatMap((s) => (s.kept.stage === s.year ? [s.year] : []))} painted={painted} go={(to) => void goesTo(to)} copy={() => void text('drafts/stage.json').then((t) => keep({ ...last.current!, place: readStage(t) ?? START }))} />} tint={(id, from, to) => void tint(id, from, to)} show={show} begin={(kind) => void begin(kind)} ghosts={setGhosts} />
      <Line left={<span role="status">{left}</span>} middle={<><span ref={spot} />{wideOf(now.kept) > WIDE && !plays && <span className="gp-screens">{Array.from({ length: now.kept.long! }, (_, i) => <button key={i} type="button" data-tip={`Screen ${i + 1}`} onClick={() => board.current?.fit(i)}>{i + 1}</button>)}</span>}</>} right={<Zoom now={view.zoom} by={(w) => board.current?.zoomBy(w > 0 ? 1.25 : 0.8)} all={() => board.current?.fit()} name="Whole screen" />} help={keys} />
      {pop && <Pictures_ at={pop.at} close={() => setPop(null)} mine={mine} island={isle} thor={!hasThor} adds={!pop.id} people={!!pop.id && thingOf(now, pop.id)?.kind === 'who'} choose={(c) => void bring(c, pop.id)} spare={may ? spare : []} toss={toss} />}
      {draws && <Draw {...draws} done={(name, pic, at) => void drew(name, pic, at)} close={() => setDraws(null)} />}
      {menu && <Menu at={[menu.x, menu.y]} close={() => setMenu(null)} rows={menu.id && may ? [
        { name: 'Copy', keys: 'Ctrl C', go: copy }, { name: 'Cut', keys: 'Ctrl X', go: () => { copy(); away() } }, { name: 'Paste', keys: 'Ctrl V', go: () => paste(board.current!.to({ clientX: menu.x, clientY: menu.y })) }, { name: 'Duplicate', keys: 'Ctrl D', go: again }, null,
        { name: 'To the front', off: !many, go: () => ends(true) }, { name: 'To the back', off: !many, go: () => ends(false) }, { name: 'By its feet', off: !many, go: () => depth(undefined) }, null,
        ...(picked.length > 1 ? [{ name: 'Together', keys: 'Ctrl G', go: together }] : []), ...(picked.some((id) => board.current?.groupOf(id)) ? [{ name: 'Apart', keys: 'Ctrl Shift G', go: apart }] : []), { name: isOn('held') ? 'Unlock' : 'Lock', go: () => flag('held') }, { name: 'Hide', go: () => flag('off') }, null, { name: 'Delete', keys: 'Del', go: away },
      ] : [{ name: 'Paste', keys: 'Ctrl V', off: !may, go: () => paste(board.current!.to({ clientX: menu.x, clientY: menu.y })) }, { name: 'Whole screen', keys: '0', go: () => board.current?.fit() }]} />}
      {keysBox}
    </Frame>
  )
}
export const PICTURE = { W, H }
