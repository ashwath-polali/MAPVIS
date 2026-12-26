import { Fragment, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { IslandPage } from '../app/island.ts'
import { isArea } from './Areas.tsx'
import { GROUNDS, type Ground } from './brush.ts'
import { floorOf } from './engine/play.js'
import { Finish } from './finish.ts'
import { Far, LOOKS, useBusy } from './going.tsx'
import { wordFor } from './life.ts'
import type { Pt } from './stage.ts'
import { step } from './sounds.ts'
import { falls, isSmall, NOT_HERE, SMALL } from './small.ts'
import type { Named } from './worker.ts'
import { asks, floorOf as walked, sendTo, useErrand, wrongs, type Mark, type Stairs } from './wrong.ts'
import { drawFeet, footAt } from './feet.ts'
import { boxOf, type Lamp, type Side } from './movers.ts'
import { knows, useHint } from '../ui/hint.ts'
import { Notes, useLast } from './yes.tsx'
import { useInTheGame } from './NowWrite.tsx'
import { backOrOn, Btn, Cut, InBar, Line, Pick, Strip, Undos, useKeys, Zoom } from '../ui/pro.tsx'
import { isGray } from './gray.ts'
import { covered, Desk, NotDrawn, Tags, TooBig } from './kit.tsx'
import { across, OnIsland, TIPS, toolFor, TOOL_KEYS, Tools, useWays } from './Both.tsx'
import { onFinish } from '../page/shortcuts.ts'

type Tool = 'walk' | 'floor' | 'ground' | 'alive'
const WAYS = { alive: ['stop', 'turns', 'wiggles', 'goes', 'water', 'smoke', 'steam', 'fire', 'lamp', ...SMALL], floor: ['floor', 'wall', 'stairs', 'behind', 'front'], ground: [...GROUNDS, 'none'] } as const
/** the first one of what moves, what glows, the animals, what comes down and what covers him */
const APART = ['turns', 'water', 'cat', 'leaves', 'behind']
const WORDS: Record<string, string> = { stop: 'On, off', goes: 'Goes along', none: 'Nothing', floor: 'Floor', wall: 'Wall', behind: 'Walks behind', front: 'In front' }
/** the two that are about what covers him, and not about where he walks */
const covers = (way: string) => way === 'behind' || way === 'front'
/** what somebody does with a tool. every ground gets painted the same way */
const trick = (tool: Tool, way: string) => (tool === 'ground' && way !== 'none' ? 'ground' : way)
const word = (w: string) => WORDS[w] ?? w[0].toUpperCase() + w.slice(1)
const COLORS: Record<string, string> = { wood: '#b5763a', stone: '#a9adb8', grass: '#7fa83f', sand: '#ecd08c', dirt: '#8a5a3c', snow: '#f2f6fa', none: 'transparent', floor: '#8fdcc6', wall: '#f7a58c', stairs: '#f0bd5c', behind: '#a9b8ff', front: 'transparent' }
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
const SAYS: Record<string, string> = {
  walk: 'Click somewhere and Thor goes there.', stop: 'Click something that moves.', water: 'Draw along the water.', smoke: 'Click where the smoke comes out.', steam: 'Click what is hot.', fire: 'Click where the fire burns.', lamp: 'Click the lamp.', turns: 'Click what turns, then pull its middle.', wiggles: 'Click what wiggles.', goes: 'Pull something along its way.',
  floor: 'Paint where Thor can walk.', wall: "Paint where Thor can't go.", stairs: 'Pull over an empty place for new stairs.', behind: 'Paint what Thor walks behind.', front: 'Paint what never covers Thor.', ground: 'Click a floor, or paint.', none: 'Paint over it to clear it.',
}
Object.assign(SAYS, {
  sparks: 'Click where they fly up.', cat: 'Click where it sits. Pull, and it walks there and back.', bird: 'Click a roof or a branch.', pigeons: 'Click on the ground.', leaves: 'Pull over the place where they fall.', snow: 'Pull over the place where it snows. A click is the whole island.',
})
const SIZES = [3, 6, 12]
const KEYS = onFinish(TOOL_KEYS)

const MOVES = ['turns', 'wiggles', 'goes'], LAMPS: ['on' | 'off' | Lamp, string][] = [['on', 'On'], ['off', 'Off'], ['blinks', 'Blinks'], ['in turn', 'One by one']]
const SIDES: [Side, string][] = [['left', 'On a left wall'], ['right', 'On a right wall'], ['flat', 'Lies flat']]
/** what's open next to something on the island: a lamp, or something Thor walks into */
type Open = { x: number; y: number; lamp?: string; into?: Mark }
/** what somebody has in his hand of some stairs: one corner, or -1 for all of them */
type Grip = { name: string; i: number; from: Pt; q: [number, number][]; moves?: boolean; /** it's the foot of something, and no stairs */ foot?: true }
/** the corner next to here, or all four of the stairs he's in the middle of */
function gripAt(stairs: Stairs, p: Pt, near: number): Grip | null {
  let best: Grip | null = null
  for (const [name, q] of Object.entries(stairs)) q.forEach(([x, y], i) => { const d = Math.hypot(x - p.x, y - p.y); if (d < near) [best, near] = [{ name, i, from: p, q }, d] })
  if (best) return best
  const inside = (q: [number, number][]) => q.reduce((on, [x, y], i) => { const [a, b] = q[(i + 3) % 4]; return y > p.y !== b > p.y && p.x < ((a - x) * (p.y - y)) / (b - y) + x ? !on : on }, false)
  for (const [name, q] of Object.entries(stairs)) if (inside(q)) best = { name, i: -1, from: p, q }
  return best
}


export default function FinishPage(props: IslandPage) {
  const view = useRef<HTMLDivElement>(null), sea = useRef<HTMLDivElement>(null), [it, setIt] = useState<Finish>(), [turn, setTurn] = useState(0), [, again] = useReducer((n: number) => n + 1, 0)
  const [tool, setTool] = useState<Tool>('walk'), [ways, setWays] = useState<Record<string, string>>({ alive: 'stop', floor: 'floor', ground: 'wood' }), [size, setSize] = useState(1), [near, setNear] = useState<Named | null>(null), [open, setOpen] = useState<Open | null>(null), [held, setHeld] = useState('')
  const way = tool === 'walk' ? 'walk' : ways[tool], busy = it?.busy, s = it?.stage, builds = props.may.includes('build'), other = builds && props.map.hand && !props.map.hand.mine ? props.map.hand.nick : '', { last } = useLast(props), inGame = useInTheGame(props.map)
  const [keys, keysBox] = useKeys(KEYS), ways__ = useWays(props)
  // what the mouse needs to know, always the newest
  const now = useRef({ tool, way, size, near, builds, held }), pull = useRef<[number, number][] | null>(null), fresh = useRef<{ a: Pt; b: Pt } | null>(null), lit = useRef<number[] | null>(null), mouse = useRef<Pt | null>(null), line = useRef<Pt[] | null>(null), grip = useRef<Grip | null>(null)
  now.current = { tool, way, size, near, builds, held }
  const mover = it?.moves.find((m) => m.name === held)

  // python may still be at it from before, and it goes on when somebody leaves this page
  useEffect(() => {
    let gone = false, f: Finish | undefined
    void Finish.of(props).then(async (got) => {
      f = got
      if (gone) return got.leave()
      await got.enter(props, again, view.current!, sea.current!, covered(272))
      if (gone || !got.stage) return
      got.stage.moved = again
      setIt(got)
      if (import.meta.env.DEV) Object.assign(window, { finish: got })
    })
    const size = () => { if (f?.stage) { f.stage.covered = covered(272); f.stage.fit() } }
    addEventListener('resize', size)
    return () => { gone = true; removeEventListener('resize', size); f?.leave(); setIt(undefined) }
    // it stays as long as this island is open, and starts when nobody else builds it any more
  }, [props.map.id, !other, turn])
  useBusy(props)
  // the light belongs to the island, so it looks the way it was picked on Build. a painting has its own light already
  if (s) s.when = isGray(props.map.files) ? it?.plan?.time : undefined
  useEffect(() => { setNear(null); setOpen(null); setHeld(''); lit.current = null; if (it) it.empty = null; if (view.current) view.current.style.cursor = '' }, [it, tool, way])
  // somebody clicked something in the list, so he gets the tool for it and sees where it is
  const errand = useErrand('finish')
  useEffect(() => {
    if (!errand?.tool || !s) return
    setTool(errand.tool as Tool)
    if (errand.way) setWays((w) => ({ ...w, [errand.tool!]: errand.way! }))
    if (errand.marks?.length) s.fit()
  }, [errand, s])
  const pickTool = (t: Tool) => { sendTo(null); setTool(t) }
  // what's wrong with the floor is marked as long as he has the brush for it in his hand
  const levels = s?.levels, marks = useMemo(() => {
    // the floor of one that's in the game is the game's own
    if (!it || !s?.levels || tool !== 'floor' || covers(way) || inGame !== false) return []
    if (busy) return errand?.marks ?? []
    const at = props.map.spots.find((q) => q.kind === 'spawn') ?? it.lands
    return wrongs(it.found.say, props.map.spots, at ? walked(s.levels, s.w, s.h, [at.x, at.y]) : null, it.found.walk, { fine: it.fine, stairs: it.found.stairs }).filter((r) => r.page === 'finish').flatMap((r) => r.marks ?? [])
  }, [it, it?.found, it?.fine, levels, busy, tool, covers(way), props.map.spots, errand, inGame])

  // the floor and the ground are painted on the island while somebody works on them
  const paint = () => {
    if (!it || !s?.colors || it.wrong?.why === 'big') return
    if (now.current.tool === 'floor' && covers(now.current.way)) {
      const on = it.covering, { w } = s
      s.cover((p) => (on[p] ? [169, 184, 255, on[p - 1] && on[p + 1] && on[p - w] && on[p + w] ? 120 : 255] : null), 1)
      s.paintAlpha = 1
    } else if (now.current.tool === 'floor') { s.colorFloor(it.block.mask); s.paintAlpha = 1 }
    else if (now.current.tool === 'ground') {
      const c = GROUNDS.map((g) => rgb(COLORS[g])), { w } = s
      s.cover((p) => { const g = it.ground[p]; if (!g) return null; const edge = it.ground[p - 1] !== g || it.ground[p + 1] !== g || it.ground[p - w] !== g || it.ground[p + w] !== g; return [...c[g - 1], edge ? 255 : 130] }, 1)
      s.paintAlpha = 1
    } else s.paintAlpha = 0
  }
  useEffect(paint, [it, s, tool, way, it?.busy, it?.awake, it?.found])

  // rings show what python found, then only what the mouse is close to
  useEffect(() => {
    if (!it || !s) return
    s.each = (dt) => {
      const { tool, way, size, near } = now.current, at = mouse.current
      if (it.shown !== null && (it.shown += dt) > 3.4) it.shown = null
      s.draw((g) => {
        if (it.shown !== null) it.names.forEach((n, i) => {
          const t = (it.shown! - (i % 24) * 0.09) / 0.8
          if (t < 0 || t > 1) return
          const [x0, y0, x1, y1] = n.box, r = Math.max(7, Math.min(40, Math.hypot(x1 - x0, y1 - y0) / 2)) * (0.5 + t * 0.7)
          g.ellipse((x0 + x1) / 2, (y0 + y1) / 2, r, r * 0.8).stroke({ width: 2, color: 0xf0bd5c, alpha: 1 - t })
        })
        if (tool === 'alive' && way === 'stop') for (const n of it.names) {
          const lit = near?.name === n.name, off = it.off.has(n.name), [x0, y0, x1, y1] = n.box
          // leaves and snow come down over more than the spot he clicks
          const over = lit && it.reach(n.name)
          if (over) g.poly(over.flat()).stroke({ width: 1, color: 0x8fdcc6, alpha: 0.9 })
          else if (lit) g.rect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4).stroke({ width: 1, color: 0x8fdcc6, alpha: 1 })
          else g.circle((x0 + x1) / 2, (y0 + y1) / 2, 2.4).fill({ color: off ? 0xf7a58c : 0x8fdcc6, alpha: 0.95 }).stroke({ width: 1, color: 0x0b1a22 })
        }
        // what turns or goes along, with its middle and its line
        const px_ = s.toPaper(1, 0).x - s.toPaper(0, 0).x, m = MOVES.includes(way) ? it.moves.find((o) => o.name === now.current.held) : undefined, edge = (rows: number[], color: number) => { for (let i = 0; i < rows.length; i += 3) { g.rect(rows[i + 1] - 1, rows[i], 1, 1).fill({ color }); g.rect(rows[i + 2] + 1, rows[i], 1, 1).fill({ color }) } }
        if (MOVES.includes(way) && lit.current) edge(lit.current, 0xf7ead0)
        if (MOVES.includes(way)) for (const o of it.moves) { const [x0, y0, x1, y1] = boxOf(o.rows); if (o !== m) g.circle((x0 + x1) / 2, (y0 + y1) / 2, 3 * px_).fill({ color: 0x8fdcc6 }).stroke({ width: px_, color: 0x0b1a22 }) }
        const way_ = pull.current ?? m?.line
        if (way_ && way_.length > 1) for (const [width, color] of [[4, 0x0b1a22], [2, 0x8fdcc6]]) { g.moveTo(...way_[0]); for (const p of way_) g.lineTo(...p); g.stroke({ width: width * px_, color, cap: 'round', join: 'round' }) }
        if (m && m.does !== 'goes') { const [x, y] = m.at; g.circle(x, y, 7 * px_).fill({ color: 0xf0bd5c }).stroke({ width: 2 * px_, color: 0x0b1a22 }); g.moveTo(x - 4 * px_, y).lineTo(x + 4 * px_, y).moveTo(x, y - 4 * px_).lineTo(x, y + 4 * px_).stroke({ width: 1.5 * px_, color: 0x0b1a22 }) }
        const f = fresh.current
        if (f) for (const [width, color] of [[4, 0x0b1a22], [2, 0xf0bd5c]]) g.rect(Math.min(f.a.x, f.b.x), Math.min(f.a.y, f.b.y), Math.abs(f.a.x - f.b.x), Math.abs(f.a.y - f.b.y)).stroke({ width: width * px_, color })
        // what he drew stays there until the real one runs or burns
        const soft = 0.4 + 0.3 * Math.abs(Math.sin(performance.now() / 350))
        for (const c of it.coming.values()) c.outline ? g.poly(c.outline.flat()).fill({ color: 0x7fd6e8, alpha: soft }) : g.circle(c.x!, c.y!, 6).fill({ color: 0xf0bd5c, alpha: soft })
        const l = line.current
        if (l && l.length > 1) { g.moveTo(l[0].x, l[0].y); for (const p of l) g.lineTo(p.x, p.y); g.stroke({ width: SIZES[size] * 2, color: 0x7fd6e8, alpha: 0.75, cap: 'round', join: 'round' }) }
        if (way === 'behind') { const px = s.toPaper(1, 0).x - s.toPaper(0, 0).x; drawFeet(g, it.behind, grip.current ?? (at && footAt(it.behind, at, 11 * px)), px) }
        if (way === 'stairs') {
          const px = s.toPaper(1, 0).x - s.toPaper(0, 0).x, held = grip.current ?? (at && !fresh.current ? gripAt(it.stairs, at, 11 * px) : null)
          for (const [name, q] of Object.entries(it.stairs)) {
            for (const [width, color] of [[4, 0x0b1a22], [2, 0xf0bd5c]]) g.poly(q.flat()).stroke({ width: width * px, color })
            q.forEach(([x, y], i) => g.circle(x, y, (held?.name === name && held.i === i ? 9 : 7) * px).fill({ color: held?.name === name && held.i === i ? 0xf7ead0 : 0xf0bd5c }).stroke({ width: 2 * px, color: 0x0b1a22 }))
          }
        } else if (at && (tool === 'floor' || tool === 'ground' || way === 'water')) g.circle(at.x, at.y, SIZES[size]).stroke({ width: 1, color: 0xf7ead0 })
        else if (at && tool === 'alive' && way !== 'stop' && !MOVES.includes(way)) g.circle(at.x, at.y, 5).stroke({ width: 1, color: 0xf7ead0 })
      })
    }
    s.step = (p) => {
      const i = (Math.round(p.y) * s.w + Math.round(p.x)) * 4, g = it.ground[i / 4]
      const guess = s.colors ? floorOf(s.colors[i], s.colors[i + 1], s.colors[i + 2]) : 'grass'
      void step(g ? GROUNDS[g - 1] : it.mostly ?? (guess === 'water' ? 'sand' : guess)).catch(() => {})
    }
  }, [it, s])

  // the mouse: a click walks, a drag moves the view, and a brush paints
  useEffect(() => {
    const el = view.current
    if (!it || !s || !el) return
    let from: { x: number; y: number; sx: number; sy: number; pan: boolean; paints: boolean } | null = null, last: Pt | null = null, space = false, first: Pt | null = null, middle = false
    const at = (e: PointerEvent) => s.toPaper(e.clientX, e.clientY)
    const holds = (p: Pt): Grip | null => {
      const { way, builds } = now.current, near = 11 * (s.toPaper(1, 0).x - s.toPaper(0, 0).x), foot = way === 'behind' && builds ? footAt(it.behind, p, near) : null
      return foot ? { ...foot, foot: true } : way === 'stairs' && builds ? gripAt(it.stairs, p, near) : null
    }
    const closest = (p: Pt) => {
      let best: Named | null = null, far = 1e9
      for (const n of it.names) {
        const [x0, y0, x1, y1] = n.box, inside = p.x > x0 - 3 && p.x < x1 + 3 && p.y > y0 - 3 && p.y < y1 + 3, d = inside ? (x1 - x0) * (y1 - y0) * 0.004 : 6 + Math.hypot(p.x - (x0 + x1) / 2, p.y - (y0 + y1) / 2)
        if (d < far && (inside || d < 16)) [best, far] = [n, d]
      }
      return best
    }
    const dab = (p: Pt) => {
      const { tool, way, size } = now.current, r = SIZES[size], n = last ? Math.max(1, Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / (r / 2))) : 1
      for (let i = 1; i <= n; i++) it.brush(last ? { x: last.x + ((p.x - last.x) * i) / n, y: last.y + ((p.y - last.y) * i) / n } : p, r, way as Parameters<Finish['brush']>[2])
      if (tool === 'ground' && way !== 'none' && (!last || n > 1) && Math.random() < 0.3) void step(way as Ground).catch(() => {})
      last = p
      paint()
    }
    const down = (e: PointerEvent) => {
      if (e.target !== s.canvas && e.target !== el) return
      setOpen(null)
      el.setPointerCapture(e.pointerId)
      const { tool, way, builds } = now.current, pan = space || e.button !== 0, paints = !pan && builds && way !== 'stairs' && !holds(at(e)) && (tool === 'ground' ? !!s.colors : tool === 'floor' && !!s.levels)
      from = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, pan, paints }
      const p = at(e), m = MOVES.includes(way) && builds && !pan ? it.moves.find((o) => o.name === now.current.held) : undefined
      middle = false
      if (paints && tool === 'floor') { it.start(); last = null; dab(p) }
      else if (paints) first = p
      else if (m && m.does !== 'goes' && Math.hypot(m.at[0] - p.x, m.at[1] - p.y) < 12 * (s.toPaper(1, 0).x - s.toPaper(0, 0).x)) { middle = true; it.start() }
      else if (!pan && builds && way === 'goes' && (it.moverAt(p) || it.thing(p))) pull.current = [[Math.round(p.x), Math.round(p.y)]]
      else if (!pan && builds && way === 'water') line.current = [at(e)]
      else if (!pan && builds && way === 'cat') pull.current = [[Math.round(p.x), Math.round(p.y)]]
      else if (!pan && builds && falls(way)) fresh.current = { a: p, b: p }
      else if (!pan) { grip.current = holds(p); if (!grip.current && builds && way === 'stairs') fresh.current = { a: p, b: p } }
    }
    const move = (e: PointerEvent) => {
      const p = (mouse.current = at(e)), { tool, way, near } = now.current
      if (!from) {
        el.style.cursor = holds(p) ? 'grab' : ''
        if (MOVES.includes(way)) lit.current = it.moverAt(p)?.rows ?? it.thing(p)?.rows ?? null
        if (tool === 'alive' && way === 'stop') { const n = closest(p); if (n?.name !== near?.name) setNear(n) }
        return
      }
      if (first) {
        // a click fills the whole floor, and pulling paints
        if (Math.hypot(e.clientX - from.sx, e.clientY - from.sy) < 5) return
        it.start()
        last = null
        dab(first)
        first = null
      }
      if (from.paints) return dab(p)
      if (middle) return it.sets(now.current.held, { at: [Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2] }, true)
      if (pull.current) { const l = pull.current[pull.current.length - 1]; if (Math.hypot(p.x - l[0], p.y - l[1]) > 3) pull.current.push([Math.round(p.x), Math.round(p.y)]); return }
      if (fresh.current) { fresh.current.b = p; return }
      const g = grip.current
      if (g) {
        if (!g.moves) { if (Math.hypot(e.clientX - from.sx, e.clientY - from.sy) < 3) return; g.moves = true; it.start(); el.style.cursor = 'grabbing' }
        const q = g.q.map(([x, y], i): [number, number] => (g.i < 0 || g.i === i ? [x + p.x - g.from.x, y + p.y - g.from.y] : [x, y]))
        return g.foot ? it.foot(g.name, q) : it.pull(g.name, q)
      }
      if (line.current) { const l = line.current[line.current.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > 3) line.current.push(p); return }
      if (!from.pan && Math.hypot(e.clientX - from.sx, e.clientY - from.sy) < 6) return
      from.pan = true
      s.pan(e.clientX - from.x, e.clientY - from.y)
      from.x = e.clientX
      from.y = e.clientY
    }
    const up = (e: PointerEvent) => {
      const f = from, p = at(e), { tool, way, size, builds } = now.current
      from = null
      if (!f) return
      if (!f.pan && builds && tool !== 'walk') sendTo(null)
      if (!f.pan) knows(`finish ${trick(tool, way)}`)
      if (first) {
        first = null
        it.start()
        if (!it.fill(p, way as Ground | 'none')) { last = null; dab(p) }
        else if (way !== 'none') void step(way as Ground).catch(() => {})
        paint()
        return void it.done('ground')
      }
      if (f.paints) return void it.done(tool === 'ground' ? 'ground' : covers(way) ? 'behind' : 'floor').then(paint)
      if (middle) { middle = false; return it.keeps() }
      if (pull.current) {
        const l = pull.current
        pull.current = null
        if (way === 'cat') return it.puts(way, { x: l[0][0], y: l[0][1] }, p)
        if (l.length > 3) setHeld(it.lets({ x: l[0][0], y: l[0][1] }, 'goes', l.filter((_, i) => i % 2 === 0 || i === l.length - 1))?.name ?? '')
        else setHeld(it.moverAt(p)?.name ?? '')
        return
      }
      if (fresh.current) {
        const { a, b } = fresh.current, x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y)
        fresh.current = null
        if (isSmall(way)) return it.puts(way, a, b)
        if (x1 - x0 > 6 && y1 - y0 > 6) { it.start(); it.newStairs([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); void it.done('floor') }
        return
      }
      const g = grip.current
      grip.current = null
      if (g) { el.style.cursor = 'grab'; if (g.moves) void it.done(g.foot ? 'behind' : 'floor').then(paint); return }
      if (line.current) {
        const l = line.current
        line.current = null
        if (l.length > 2) void it.put(water(l, SIZES[size]))
        return
      }
      if (f.pan) return
      if (tool === 'walk') return void s.walk(p)
      if (!builds || tool !== 'alive') return
      if (way === 'stop') { const n = closest(p); if (n?.lights?.length) setOpen({ x: (n.box[0] + n.box[2]) / 2, y: n.box[1], lamp: n.name }); else if (n) it.flip(n.name); return }
      if (way === 'turns' || way === 'wiggles') { const was = it.moverAt(p); setHeld((was?.does === way ? was : it.lets(p, way))?.name ?? ''); return }
      if (isSmall(way)) return it.puts(way, p, p)
      const x = Math.round(p.x), y = Math.round(p.y)
      void it.put(way === 'fire' || way === 'lamp' ? { kind: way, x, y, hand: true } : { kind: way, x, y })
    }
    const leave = () => { mouse.current = null; setNear(null) }
    const wheel = (e: WheelEvent) => s.wheel(e)
    const menu = (e: Event) => e.preventDefault()
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('contextmenu', menu)
    const held = new Set<string>(), dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }
    const go = () => { let x = 0, y = 0; for (const k of held) { x += dirs[k][0]; y += dirs[k][1] } s.push(Math.sign(x), Math.sign(y)) }
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, [role=dialog]')) return
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key
      const back = backOrOn(e)
      if (back) { e.preventDefault(); if (now.current.builds) it[back](); return paint() }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (dirs[k]) { e.preventDefault(); held.add(k); return go() }
      if (k === ' ') { e.preventDefault(); space = true; el.style.cursor = 'grab'; return }
      if (k === 'Escape') return pickTool('walk')
      if (k === '0') return s.fit()
      if (k === '+' || k === '=' || k === '-') return s.zoomAt(innerWidth / 2, innerHeight / 2, k !== '-')
      const t = toolFor(k)
      if (t && t[3] === 'spots') return across(props.go, t[0])
      if (t && now.current.builds) pickTool(t[0] as Tool)
    }
    const free = (e: KeyboardEvent) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (k === ' ') { space = false; el.style.cursor = '' } if (held.delete(k)) go() }
    const calm = () => { space = false; held.clear(); go() }
    addEventListener('keydown', key)
    addEventListener('keyup', free)
    addEventListener('blur', calm)
    return () => {
      for (const [n, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['pointerleave', leave], ['wheel', wheel], ['contextmenu', menu]] as [string, EventListener][]) el.removeEventListener(n, f)
      removeEventListener('keydown', key)
      removeEventListener('keyup', free)
      removeEventListener('blur', calm)
    }
  }, [it, s])

  const wrong = it?.wrong, off = near && it?.off.has(near.name), hint = useHint(s ? `finish ${trick(tool, way)}` : '', SAYS[trick(tool, way)])
  let says = way === 'behind' && it?.behind.length ? 'Pull its line to where it stands.' : hint
  if (it?.coming.size) says = "It's on its way."
  if (it?.empty) says = NOT_HERE[it.empty] ?? 'Nothing there. Try right next to it.'
  if (other || !builds) says = other ? `${other} is building.` : 'Only looking.'
  if (errand?.todo && errand.tool === tool && (!errand.way || errand.way === way)) says = errand.todo
  const shows = !!busy
  // whoever watches it work reads for a moment that it's done
  const [done, setDone] = useState(false), watched = useRef(false)
  useEffect(() => {
    if (shows) { watched.current = true; return setDone(false) }
    if (!watched.current || wrong) return
    watched.current = false
    setDone(true)
    const t = setTimeout(() => setDone(false), 5000)
    return () => clearTimeout(t)
  }, [!!shows, !!wrong])
  if (done && !it?.empty && !errand?.todo) says = 'Done.'

  /** a mark on the island is a button. what can be mended is mended, and for the rest he's close to it with the right brush in his hand */
  const mend = (m: Mark) => {
    if (!it || !s) return
    if (m.says === 'He walks into it' || m.says === 'Is this floor?') return setOpen({ x: m.x, y: m.y, into: m })
    if (it.mends(m)) return
    const stairs = m.says === 'From the side' || m.says === 'These stairs'
    setTool('floor')
    setWays((w) => ({ ...w, floor: stairs ? 'stairs' : 'floor' }))
    s.fit([m.x - 80, m.y - 50, m.x + 80, m.y + 50])
  }
  const can = builds && !!s, ways_ = tool === 'walk' || !it ? [] : [...WAYS[tool]]
  return (
    <Desk sea={sea} view={view} list strip={tool !== 'walk'}>
      {it && !wrong?.why.match(/build|paint/) && wrong?.why !== 'big' && (
        <>
          <InBar>
            {builds && <Undos undo={it.canUndo && (() => { it.undo(); paint() })} redo={it.canRedo && (() => { it.redo(); paint() })} />}
            {wrong && <Btn gold go={() => it.run()}>Try again</Btn>}
          </InBar>
          <Tools kit={props.map.kit} half="finish" now={tool} pick={(id) => pickTool(id as Tool)} off={(id) => !can && id !== 'walk'} builds={builds} go={props.go} />
          <OnIsland spots={props.map.spots.filter((q) => q.kind === 'post' || isArea(q))} {...ways__} open={(id, name) => across(props.go, id, name)} />
          <Strip>
            {can && ways_.map((w) => <Fragment key={w}>{APART.includes(w) && <Cut />}<Pick on={w === way} pic={tool !== 'alive' && COLORS[w] ? <i className="dye" style={{ background: COLORS[w] }} /> : undefined} go={() => { sendTo(null); setWays({ ...ways, [tool]: w }); if (tool === 'ground' && w !== 'none') void step(w as Ground).catch(() => {}) }}>{word(w)}</Pick></Fragment>)}
            {can && tool !== 'walk' && (tool !== 'alive' || way === 'water') && way !== 'stairs' && <><Cut />{SIZES.map((r, i) => <Pick key={r} tip={['Small brush', 'Middle brush', 'Big brush'][i]} on={i === size} go={() => setSize(i)} pic={<i className="nib" style={{ width: 6 + i * 6, height: 6 + i * 6 }} />} />)}</>}
            {can && mover && MOVES.includes(way) && <><Cut />
              <Pick tip="Slower" go={() => it.sets(mover.name, { every: Math.min(60, Math.round(mover.every * 1.4 * 10) / 10) })}>Slower</Pick>
              <Pick tip="Faster" go={() => it.sets(mover.name, { every: Math.max(0.4, Math.round((mover.every / 1.4) * 10) / 10) })}>Faster</Pick>
              {mover.does === 'turns' && <Pick tip="The other way round" on={!!mover.back} go={() => it.sets(mover.name, { back: mover.back ? undefined : true })}>Other way</Pick>}
              {mover.does === 'goes' && <Pick tip="Starts over at the end of its line" on={!!mover.round} go={() => it.sets(mover.name, { round: mover.round ? undefined : true })}>Starts over</Pick>}
              {mover.does === 'turns' && SIDES.map(([id, tip]) => <Pick key={id} tip={tip} on={mover.side === id} go={() => it.sets(mover.name, { side: id })} pic={<i className={`side-of ${id}`} />} />)}
              <Pick tip="It stands still again" go={() => { it.stops(mover.name); setHeld('') }}>Stop</Pick>
            </>}
          </Strip>
          {near && s && <Tag at={s.toScreen((near.box[0] + near.box[2]) / 2, near.box[1])} say={`${wordFor(near.kind)}${off ? ', off' : ''}`} lit={!off} />}
          {s && !busy && tool === 'floor' && inGame === false && !covers(way) && !marks.length && <Tags all={asks(it.found.say, it.found.walk).filter((m) => !it.fine.some(([x, y]) => Math.hypot(x - m.x, y - m.y) < 14))} to={(x, y) => s.toScreen(x, y)} go={builds ? mend : undefined} />}
          {s && <Tags bad all={marks.filter((m) => m.says !== 'Too narrow')} to={(x, y) => s.toScreen(x, y)} go={builds ? mend : undefined} />}
          {s && open && builds && <div className="next-to" role="menu" style={{ left: s.toScreen(open.x, open.y)[0], top: s.toScreen(open.x, open.y)[1] }}>
            {open.lamp ? LAMPS.map(([how, name]) => <Pick key={how} on={how === (it.off.has(open.lamp!) ? 'off' : it.lamps[open.lamp!] ?? 'on')} go={() => it.lamp(open.lamp!, how)}>{name}</Pick>) : <>
              <Pick go={() => { it.good({ say: 'Thor walks into something.', there: false, page: 'finish', marks: [open.into!] }); setOpen(null) }}>He steps over it</Pick>
              <Pick go={() => { it.around(open.into!); setOpen(null) }}>He walks around it</Pick>
              <Pick go={() => props.go('build')}>Move it</Pick>
            </>}
          </div>}
          {s && marks.filter((m) => m.says === 'Too narrow').map((m) => { const [left, top] = s.toScreen(m.x, m.y); return <button key={`${m.x} ${m.y}`} className="ring" style={{ left, top }} disabled={!builds} aria-label="Make it wider" data-tip="Too narrow. Click makes it wider" onClick={() => it.wider(m)} /> })}
          {wrong && <div className="p-note"><span role="status">{wrong.why === 'memory' ? 'This computer ran out of memory. Close some tabs and try again.' : wrong.why === 'offline' ? "MAPVIS can't be reached right now. Check the internet." : "That didn't work. Try again, or ask a helper."}</span></div>}
          {keysBox}
          <Line left={<>
            <span role="status">{wrong ? '' : (says || (tool === 'floor' && covers(way) ? SAYS[way] : TIPS[tool])).replace(/\.$/, '')}</span>
            {errand?.fine && says === errand.todo && builds && !wrong && <button className="p-do" onClick={() => { it.good(errand); sendTo(null) }}>It's fine</button>}
            {busy && <><i className="p-cut" /><Far of={busy} /><span role="status">{LOOKS[busy.step]}</span></>}
          </>} right={s && <Zoom now={s.zoom / s.dots} by={(w) => s.zoomAt(innerWidth / 2, innerHeight / 2, w > 0)} all={() => s.fit()} name="Whole map" time={s.when} />} help={keys} />
          {s && <Notes last={last} may={props.may} at={(x, y) => s.toScreen(x, y)} />}
        </>
      )}
      {it && wrong?.why === 'big' && <>
        <TooBig {...props} done={() => setTurn((n) => n + 1)} />
        <Line left={null} right={s && <Zoom now={s.zoom / s.dots} by={(w) => s.zoomAt(innerWidth / 2, innerHeight / 2, w > 0)} all={() => s.fit()} name="Whole map" />} />
      </>}
      {wrong && /build|paint/.test(wrong.why) && <NotDrawn go={props.go} />}
    </Desk>
  )
}

export const Tag = ({ at, say, lit, bad }: { at: [number, number]; say: string; lit?: boolean; bad?: boolean }) => <span className={`spot ${lit ? 'lit' : ''} ${bad ? 'bad' : ''}`} style={{ left: at[0], top: at[1] }}>{say}</span>

/** a drawn line as water that runs along it */
function water(l: Pt[], r: number) {
  const side = (k: number) => l.map((p, i) => {
    const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], n = Math.hypot(b.x - a.x, b.y - a.y) || 1
    return [Math.round(p.x - ((b.y - a.y) / n) * r * k), Math.round(p.y + ((b.x - a.x) / n) * r * k)] as [number, number]
  })
  const flow = l.filter((_, i) => i % 3 === 0 || i === l.length - 1).map((p) => [Math.round(p.x), Math.round(p.y)] as [number, number])
  // straight down and long is a waterfall
  const a = l[0], b = l[l.length - 1], falls = b.y - a.y > 24 && Math.abs(b.x - a.x) < (b.y - a.y) * 0.3
  return { kind: falls ? 'waterfall' : 'stream', hand: true as const, outline: [...side(1), ...side(-1).reverse()], flow }
}
