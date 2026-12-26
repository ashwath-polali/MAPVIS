import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { Note } from '../../server/client.ts'
import { PAPER } from '../blocks/draw/space.ts'
import { picture, SEA, sharp, water } from '../ui/sea.ts'
import { camera, type Stop } from './close.ts'
import { short } from './first.ts'
import { news, Repaint, Working } from './part.ts'
import { canvasOf, easel, lit as light, topOf, type Drawn, type Pix } from './pics.ts'
import type { Box } from './piece.ts'
import { Reveal, Waiting } from './reveal.ts'
import { useWindow } from './window.ts'

/** still is the drawing, waits is while it gets painted, comes is the painting the moment it's there, and both is the line somebody can drag */
export interface Shown { from: Pix | null; to: Pix | null; mode: 'still' | 'waits' | 'comes' | 'both'; key: string; drawn: Drawn | null; lit: string[]; island: boolean; /** the line between the two begins in the middle */ half?: boolean; /** only this gets painted again, and from is the painting before that */ part?: Box }

/** the free room between the tools and the words, on the picture of the sea */
const ROOM = { x: 702, y: 472, w: 1000, h: 696 }
/** and when there's nothing to write: the middle of the window, a little bigger. a sentence over it takes some of that room */
const WIDE = 1.07, LOW = 1
const SEEN = 'mapvis.painted'
const seenAll = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN) ?? '[]') as string[] } catch { return [] } }
const soft = (k: number) => k * k * (3 - 2 * k)
/** how long the way to the next thing takes, how long somebody looks at it, and how long the line needs over it */
const FLY = 800, LOOK = 450, OVER = 600
const still_ = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** the numbers of the list, right where each one is about. two on the same spot stand side by side */
export const Numbers = ({ all, w, h, on, over }: { all: { id: string; at: [number, number] }[]; w: number; h: number; on?: string; over?: (id: string) => void }) => <>{all.map((s, i) => <b key={s.id} className={`spot_ n${s.id === on ? ' on' : ''}`} style={{ left: `${(s.at[0] / w) * 100}%`, top: `${(s.at[1] / h) * 100}%`, translate: `${28 * all.slice(0, i).filter((o) => Math.hypot(o.at[0] - s.at[0], o.at[1] - s.at[1]) < 16).length}px 0` }} onPointerEnter={() => over?.(s.id)} onPointerLeave={() => over?.('')}>{i + 1}</b>)}</>

/** the island in the middle of the page: the drawing, and how it turns into the painting. a note has the pixels of the big paper everything is drawn on, and the picture is a piece of that */
export function Isle({ shown, pins, choose, came, wide, low, near, frame, pick, spots = [], lit: lit_, overSpot }: { spots?: { id: string; at: [number, number] }[]; lit?: string; overSpot?: (id: string) => void; shown: Shown; pins: Note[]; choose: (name: string) => void; /** the key of the painting that's completely there now, and nothing while one comes in */ came: (key: string) => void; wide: boolean; /** a sentence stands over it */ low?: boolean; /** what somebody looks at from close by */ near?: Stop; /** a dotted line round the only thing that gets painted again */ frame?: Box; /** a click on a painting, in its own pixels */ pick?: (x: number, y: number) => void }) {
  const { from, to, mode, key, drawn, island, part } = shown, one = to ?? from, w = one?.width ?? 512, h = one?.height ?? 512, s = Math.min(ROOM.w / w, ROOM.h / h)
  const lake = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), left = useRef<HTMLCanvasElement>(null), right = useRef<HTMLCanvasElement>(null), skip = useRef<() => void>(() => {})
  const [over, setOver] = useState<string | null>(null), [plays, setPlays] = useState(false), win = useWindow(), sweep = useRef(0)
  const at = { x: ROOM.x - (w * s) / 2, y: ROOM.y - (h * s) / 2, s }, cam = near && camera(near.box, at, SEA, win, [wide ? SEA.w / 2 : ROOM.x, 500], [wide ? 0.62 : 0.46, 0.58], [ROOM.x, ROOM.y])
  const names = over ? [over] : shown.lit, mask = useMemo(() => { if (!drawn || !names.length) return null; const all = names.map((n) => drawn.mask(n)); return all.reduce((a, b) => a.map((v, i) => v | b[i]) as Uint8Array) }, [drawn, names.join()])
  // from close by nobody needs a line that lies somewhere next to the island
  const cut = (k: number) => { box.current?.style.setProperty('--cut', `${k}%`); box.current?.toggleAttribute('data-all', k <= 0 || k >= 100); box.current?.toggleAttribute('data-left', k < 14); box.current?.toggleAttribute('data-right', k > 86) }
  const foam = (p: Pix | null) => {
    const c = lake.current?.getContext('2d')
    if (c) void picture('/look/shallow.webp').then((shallow) => water(c, shallow, p && island ? [{ pic: canvasOf(p), w, h, x: ROOM.x - (w * s) / 2, y: ROOM.y - (h * s) / 2, s }] : [], 105))
  }

  // the drawing, with one thing in the light while somebody points at it
  useEffect(() => {
    if (!from || !left.current || mode === 'waits' || (mode === 'comes' && !seenAll().includes(key))) return
    sharp(left.current, canvasOf(mask && mode === 'still' ? light(from, mask) : from), w, h)
    if (mode === 'still') cut(100)
  }, [from, mask, mode, key])
  useEffect(() => foam(mode === 'still' || mode === 'waits' ? from : to), [from, to, mode, s])

  useEffect(() => {
    if (mode !== 'waits' || !from) return
    // that goes on for minutes, so half of the frames are enough
    const on = easel(), all = part ? null : new Waiting(from), some = part && new Working(from, part), start = performance.now()
    let id = 0, last = 0
    cut(100)
    const one = (now: number) => { if (now - last > 30) { last = now; sharp(left.current!, some ? some.after(now - start) : on(all!.after(now - start)), w, h) } id = requestAnimationFrame(one) }
    id = requestAnimationFrame(one)
    return () => cancelAnimationFrame(id)
  }, [mode, from, part?.join()])

  // the painting comes in while somebody watches, once. after that there's a line between the two
  useEffect(() => {
    if (!to || (mode !== 'comes' && mode !== 'both')) return
    sharp(right.current!, canvasOf(to), w, h)
    if (mode === 'both' || !from) { cut(shown.half && from && !near && !seenAll().includes(key) ? 50 : 0); return came(key) }
    if (seenAll().includes(key)) { cut(near ? 0 : 50); return came(key) }
    came('')
    const still = still_(), fresh = part ? news(from, to) : null, some = fresh && new Repaint(from, to, fresh), all = part ? null : new Reveal(from, to, undefined, island ? 1 : 0.8), on = easel(), long = some?.long ?? all?.long ?? 0
    let id = 0, start = 0, sweeps = 0, half = false
    const end = () => {
      localStorage.setItem(SEEN, JSON.stringify([...seenAll().filter((k) => k !== key), key].slice(-60)))
      sharp(left.current!, canvasOf(from), w, h)
      cut(0)
      foam(to)
      // from close by the line goes over the one thing anyway
      sweeps = near ? Infinity : performance.now()
      setPlays(false)
      came(key)
    }
    const step = (now: number) => {
      if (document.visibilityState !== 'visible') { start = 0; id = requestAnimationFrame(step); return }
      if (sweeps === Infinity) return
      if (sweeps) {
        // the line comes over it once, so somebody sees that it can be moved
        const k = Math.min(1, Math.max(0, (now - sweeps - 700) / 1500))
        cut(50 * soft(k))
        if (k < 1) id = requestAnimationFrame(step)
        return
      }
      start ||= now
      const t = now - start
      if (t >= long || still) end()
      else {
        sharp(left.current!, some ? some.at(t) : on(all!.at(t)), w, h)
        cut(100)
        if (!half && t > long * 0.45) { half = true; foam(to) }
      }
      id = requestAnimationFrame(step)
    }
    setPlays(true)
    skip.current = () => { if (!sweeps) end() }
    id = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(id); setPlays(false) }
  }, [to, key, mode === 'comes', mode === 'both'])

  // something nobody drew stands in the light, and on the drawing there's only water in the same place
  const shine = near?.lit
  useEffect(() => {
    if (!shine || plays || !to || !from) return
    const both_ = (f: (p: Pix) => Pix) => { if (right.current) sharp(right.current, canvasOf(f(to)), w, h); if (left.current) sharp(left.current, canvasOf(f(from)), w, h) }
    both_((p) => light(p, shine))
    return () => both_((p) => p)
  }, [shine, plays, to, from, w, h])

  // from close by. on every thing the line goes over it once and back, so somebody sees what they drew and what it turned into
  useEffect(() => {
    if (!near || plays || !to) return
    const [x, , wide_] = near.box, a = (x / w) * 100, b = ((x + wide_) / w) * 100, from_ = parseFloat(box.current?.style.getPropertyValue('--cut') || '0'), start = performance.now()
    if (still_()) return cut(0)
    const step = (now: number) => {
      const t = now - start - FLY, k = (n: number) => soft(Math.max(0, Math.min(1, n / OVER)))
      cut(t < LOOK ? from_ * (1 - soft(Math.max(0, Math.min(1, (t + FLY) / FLY)))) : t < LOOK * 2 + OVER ? a + (b - a) * k(t - LOOK) : a + (b - a) * (1 - k(t - LOOK * 2 - OVER)))
      if (t < LOOK * 2 + OVER * 2) sweep.current = requestAnimationFrame(step)
      else cut(0)
    }
    sweep.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(sweep.current)
  }, [near?.name, near?.box[0], !!to, plays, w])
  // and afterwards it's in the middle again
  const close = useRef(false)
  useEffect(() => { if (!near && close.current && both) cut(50); close.current = !!near }, [!!near])

  // the line moves when somebody pulls, and a click is for the thing under it
  const down = useRef<[number, number] | null>(null)
  const spot = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const [x, y] = spot(e)
    if (mode === 'still' && drawn) return setOver(drawn.at(Math.floor(x * w), Math.floor(y * h)))
    if (down.current && Math.hypot(e.clientX - down.current[0], e.clientY - down.current[1]) > 5) down.current = null
    if (e.buttons && !down.current && !plays && (mode === 'comes' || mode === 'both')) { cancelAnimationFrame(sweep.current); cut(Math.max(0, Math.min(100, x * 100))) }
  }
  const top = mask && mode === 'still' ? topOf(mask, w) : null
  // a name over something that goes up to the bar would be behind it, so then it's on the thing itself, or under a small one
  const u = Math.max(win.w / SEA.w, win.h / SEA.h), foot = mask ? Math.floor(mask.lastIndexOf(1) / w) : 0, up = !top || (at.y + top[1] * s - SEA.h / 2) * u + win.h / 2 > (win.h <= 760 ? 112 : 130) ? '' : (foot - top[1]) * s * u > 160 ? ' in' : ' under'
  const both = (mode === 'comes' || mode === 'both') && !plays && !!to && !!from
  return (
    <div className="sea">
      <img src="/look/sea.webp" alt="" />
      <div className={`float${wide ? ' wide' : ''}${cam ? ' near' : ''}`} style={{ '--k': cam ? cam.k : low ? LOW : WIDE, '--dx': `${((cam ? cam.x : SEA.w / 2 - ROOM.x) / SEA.w) * 100}%`, '--dy': cam ? `${(cam.y / SEA.h) * 100}%` : low ? '3.9%' : '1.6%', transformOrigin: `${(ROOM.x / SEA.w) * 100}% ${(ROOM.y / SEA.h) * 100}%` } as CSSProperties}>
      <canvas className="lake" width={SEA.w} height={SEA.h} ref={lake} />
      <div ref={box} className={`at sized two${island ? '' : ' flat'}${both ? ' slides' : ''}`} style={{ '--x': at.x, '--y': at.y, '--w': w * s, aspectRatio: `${w} / ${h}` } as CSSProperties} role={both ? 'slider' : undefined} aria-label={both ? 'From the drawing to the painting' : undefined} aria-valuenow={both ? 50 : undefined} tabIndex={both ? 0 : undefined}
        onPointerDown={(e) => { if (plays) return skip.current(); if (both) { e.currentTarget.setPointerCapture(e.pointerId); if (pick) down.current = [e.clientX, e.clientY]; else move(e) } else if (over) choose(over) }} onPointerMove={move} onPointerLeave={() => setOver(null)}
        onPointerUp={(e) => { if (down.current) { const [x, y] = spot(e); pick?.(Math.max(0, Math.min(w - 1, Math.floor(x * w))), Math.max(0, Math.min(h - 1, Math.floor(y * h)))) } down.current = null }}
        onKeyDown={(e) => { const by = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (by && both) { e.preventDefault(); cut(Math.max(0, Math.min(100, parseFloat(e.currentTarget.style.getPropertyValue('--cut')) + by))) } }}>
        <canvas className="painted" ref={right} hidden={!to || plays} /><canvas className="drawn" ref={left} hidden={!from} />
        {both && <><i /><span className="l">{part ? 'before' : 'drawn'}</span><span className="r">{part ? 'now' : 'painted'}</span></>}
        {frame && <div className="frame" style={{ left: `${(Math.max(0, frame[0] - 3) / w) * 100}%`, top: `${(Math.max(0, frame[1] - 3) / h) * 100}%`, width: `${((Math.min(w, frame[0] + frame[2] + 3) - Math.max(0, frame[0] - 3)) / w) * 100}%`, height: `${((Math.min(h, frame[1] + frame[3] + 3) - Math.max(0, frame[1] - 3)) / h) * 100}%` }} />}
        {top && names.map((n) => <b key={n} className={`name n${up}`} style={{ left: `${(top[0] / w) * 100}%`, top: `${((up === ' under' ? foot : top[1]) / h) * 100}%` }}>{drawn ? short(drawn.names, n) : n}</b>).slice(0, 1)}
        {mode === 'still' && <Numbers all={spots} w={w} h={h} on={lit_} over={overSpot} />}
        {mode === 'still' && drawn && pins.map((p) => <div key={p.id} className="pinned n" style={{ left: `${((p.x - PAPER.cx + drawn.origin[0]) / w) * 100}%`, top: `${((p.y - PAPER.cy + drawn.origin[1]) / h) * 100}%` }}><p>{p.says}</p></div>)}
      </div>
      </div>
    </div>
  )
}
