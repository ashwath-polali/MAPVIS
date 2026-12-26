import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { boxOf } from '../blocks/corners.ts'
import { PAPER } from '../blocks/draw/space.ts'
import { knows, knowsHow } from '../ui/hint.ts'
import type { Next, Was } from './first.ts'
import { END, STEPS } from './first.ts'
import type { Stage } from './stage.ts'
import { TOOLS } from './tools.ts'
import './first.css'

const TRICK = 'first', KEY = 'mapvis.first', FAR = 14
interface Box { x0: number; y0: number; x1: number; y1: number }
type Way = 'right' | 'under' | 'over'

/** where he stopped, so a page that opens again goes on there. only on the same island */
const kept = () => { try { const [where, n] = JSON.parse(localStorage.getItem(KEY) ?? '[]') as [string, number]; return where === location.pathname ? n : null } catch { return null } }
const keep = (n: number | null) => { try { if (n === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify([location.pathname, n])) } catch { /* then it starts from the top next time */ } }

/** which step of the six he's at, or null when nobody has to show him anything */
export function useFirst(stage: Stage | undefined, may: boolean): [number | null, (n: number | null) => void] {
  const [at, set] = useState<number | null>(null), go = (n: number | null) => { keep(n); if (n === null) knows(TRICK); set(n) }
  useEffect(() => {
    if (!stage || !may) return set(null)
    const n = kept()
    if (n !== null) set(n)
    else if (!knowsHow(TRICK) && !stage.hands.plan.blocks.length) go(0)
  }, [stage, may])
  return [at, go]
}

const boxed = (e: Element | null | undefined): Box | null => { const r = e?.getBoundingClientRect(); return r && r.width ? { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom } : null }
const called = (all: string, name: RegExp) => [...document.querySelectorAll(all)].find((e) => name.test(e.textContent!.trim()))

/** what the line stands next to, on the screen, and on which side of it */
function find(s: Stage, next: Next): { box: Box; way: Way; rings: boolean } | null {
  const { view, hands } = s, button = (e: Element | null | undefined, way: Way) => { const box = boxed(e); return box && { box, way, rings: true } }
  if (next === 'move' || next === 'land' || next === 'hill' || next === 'path' || next === 'things') return button(document.querySelectorAll('.p-rail .p-tool')[TOOLS.indexOf(next) + 1], 'right')
  if (next === 'walk') return button(called('.p-bar .p-btn', /^(Walk|Stop)\b/), 'under')
  if (next === 'shelf') return button(document.querySelector('.shelf > button'), 'right')
  if (next === 'dock on the shelf') return button(called('.shelf > button', /^Dock$/) ?? called('.kinds > button', /^Needed$/), 'right')
  const c = view.canvas.getBoundingClientRect(), { dots } = view, spot = (x: number, y: number, way: Way = 'over', off = 0) => {
    const px = Math.min(c.right - 30, Math.max(c.left + 30, c.left + x)), py = Math.min(c.bottom - 30, Math.max(c.top + 80, c.top + y))
    return { box: { x0: px - off, y0: py - off, x1: px + off, y1: py + off }, way, rings: false }
  }
  const on = (x: number, y: number, way?: Way, off?: number) => { const [a, b] = view.toScreen(x, y); return spot(a / dots, b / dots, way, off) }
  if (next === 'the water') return spot(c.width / 2, c.height * 0.24)
  if (next === 'the knob') { const k = view.knobs().find((q) => q.h.id === 'tall' || q.h.id === 'gz'); if (k) return { box: { x0: c.left + k.x - 14, y0: c.top + k.y - 14, x1: c.left + k.x + 14, y1: c.top + k.y + 14 }, way: 'right', rings: false } }
  if (next === 'thor' && view.thor) return on(view.thor.at[0], view.thor.at[1] - 14, 'right', 16)
  const kind = next === 'the dock' ? 'dock' : next === 'the hill' ? 'hill' : 'land', all = hands.plan.blocks.flatMap((b, i) => (b.kind === kind ? [i] : [])), r = boxOf(hands.drawing, kind === 'land' ? all : all.slice(-1))
  if (!r) return on(PAPER.cx, PAPER.cy)
  // the beach next to the dock stays free, because that's where he goes with it
  return kind === 'dock' ? on(r.x1 - 8, (r.y0 + r.y1) / 2, 'right', 8) : on((r.x0 + r.x1) / 2, kind === 'hill' ? r.y0 : r.y0 * 0.62 + r.y1 * 0.38)
}

/** one line next to where he has to click. it goes on by itself as soon as he did it */
export function FirstWalk({ stage, at, go }: { stage: Stage; at: number; go: (n: number | null) => void }) {
  const line = useRef<HTMLDivElement>(null), ring = useRef<HTMLElement>(null), was = useRef<Was>({ plan: stage.hands.plan, thor: null, half: null }), [say, tell] = useState('')
  useLayoutEffect(() => {
    // the knobs of what he just did would lie under the next line he draws
    if (at && stage.hands.chosen.length) { stage.hands.choose([]); stage.changed() }
    was.current = { plan: stage.hands.plan, thor: stage.view.thor && [...stage.view.thor.at], half: null }
  }, [at])
  useEffect(() => {
    let id = 0, down = false
    const press = (e: PointerEvent) => { down = e.target === stage.view.canvas }, let_ = () => { down = false }
    const look = () => {
      id = requestAnimationFrame(look)
      const w = was.current, step = STEPS[at], thor = stage.view.thor?.at, b = line.current
      if (thor && !w.thor) w.thor = [...thor]
      if (!thor) w.thor = null
      if (!down && !w.half && step?.half?.(stage, w)) w.half = stage.hands.plan
      // he stopped walking at the end, so he knows the way back too
      if (!step && !thor) return go(null)
      if (step && !down && step.did(stage, w)) return go(at + 1)
      if (!b) return
      const [words, next] = step ? step.now(stage, w) : END, f = find(stage, next), i = ring.current!
      tell(words)
      // while he draws nothing lies in his way
      b.classList.toggle('away', down || !f)
      i.hidden = down || !f?.rings
      if (!f) return
      const { box } = f, { offsetWidth: wide, offsetHeight: high } = b, mx = (box.x0 + box.x1) / 2, my = (box.y0 + box.y1) / 2, way = f.way === 'over' && box.y0 - high - FAR < 52 ? 'under' : f.way
      const x = Math.max(8, Math.min(innerWidth - wide - 8, way === 'right' ? box.x1 + FAR : mx - wide / 2)), y = Math.max(8, Math.min(innerHeight - high - 8, way === 'right' ? my - high / 2 : way === 'under' ? box.y1 + FAR : box.y0 - high - FAR))
      b.dataset.way = way
      b.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
      b.style.setProperty('--at', `${Math.round(way === 'right' ? my - y : mx - x)}px`)
      if (f.rings) Object.assign(i.style, { left: `${box.x0 - 3}px`, top: `${box.y0 - 3}px`, width: `${box.x1 - box.x0 + 6}px`, height: `${box.y1 - box.y0 + 6}px` })
    }
    look()
    addEventListener('pointerdown', press, true)
    addEventListener('pointerup', let_, true)
    addEventListener('pointercancel', let_, true)
    return () => { cancelAnimationFrame(id); removeEventListener('pointerdown', press, true); removeEventListener('pointerup', let_, true); removeEventListener('pointercancel', let_, true) }
  }, [stage, at])
  const last = at >= STEPS.length
  return (
    <>
      <i className="first-ring" ref={ring} hidden />
      <div className="first away" ref={line} key={at}>
        <p aria-live="polite">{say}</p>
        <div>
          <span>{last ? 'Done' : `${at + 1} of ${STEPS.length}`}</span>
          {last ? <button type="button" onClick={() => go(null)}>Got it</button> : <><button type="button" onClick={() => go(at + 1 < STEPS.length ? at + 1 : null)}>Skip this one</button><button type="button" onClick={() => go(null)}>Skip all</button></>}
        </div>
      </div>
    </>
  )
}
