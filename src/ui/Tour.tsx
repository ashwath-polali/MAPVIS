import { useEffect, useState } from 'react'
import { knows, knowsHow } from './hint.ts'
import './tour.css'

/** a pointer: what it sits on, tried one after the other, and what it says */
export type Point = [on: string, say: string]
const trick = (name: string) => `tour ${name}`

/** opens by itself the first time somebody is on a page where he can do something, and after that only with the ? */
export function useTour(name: string, may: boolean): [on: boolean, set: (on: boolean) => void] {
  const [on, set] = useState<string | null>(null)
  useEffect(() => {
    set(null)
    if (!may || knowsHow(trick(name))) return
    // the page needs a moment until everything is where it belongs
    const t = setTimeout(() => set(name), 900)
    return () => clearTimeout(t)
  }, [name, may])
  return [on === name, (to) => { if (!to) knows(trick(name)); set(to ? name : null) }]
}

interface At { x: number; y: number }
const seen = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth && r.top < innerHeight ? r : null }
/** where a pointer sits: on the corner of a button, and in the upper middle of something big */
function spotOf(on: string): At | null {
  for (const one of on.split(' | ')) for (const e of document.querySelectorAll(one)) {
    const r = seen(e)
    if (!r) continue
    return r.width > 420 && r.height > 260 ? { x: r.left + r.width / 2, y: r.top + r.height * 0.3 } : { x: Math.min(r.right, innerWidth - 16), y: Math.max(r.top, 60) + Math.min(r.height / 2, 22) }
  }
  return null
}

/** three numbers on the real things of a page. the open one says its line, and a click on another one opens that */
export function Tour({ name, points, close }: { name: string; points: Point[]; close: () => void }) {
  const [n, setN] = useState(0), [at, setAt] = useState<(At | null)[]>([]), last = n === points.length - 1
  useEffect(() => { setN(0) }, [name])
  useEffect(() => {
    let id = 0
    const look = () => { const now = points.map(([on]) => spotOf(on)); setAt((was) => (JSON.stringify(was) === JSON.stringify(now) ? was : now)); id = window.setTimeout(look, 200) }
    look()
    return () => clearTimeout(id)
  }, [points])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Enter') return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.key === 'Escape' || last) close()
      else setN(n + 1)
    }
    addEventListener('keydown', key, true)
    document.documentElement.classList.add('touring')
    return () => { removeEventListener('keydown', key, true); document.documentElement.classList.remove('touring') }
  }, [n, last])
  const p = at[n] ?? { x: innerWidth / 2, y: innerHeight / 3 }, left = Math.max(12, Math.min(innerWidth - 332, p.x - 160)), under = p.y < innerHeight - 170
  if (!at.length) return null
  return (
    <div className="tour" role="dialog" aria-label="How this page works">
      {at.map((q, i) => q && <button key={i} type="button" className={`tour-dot${i === n ? ' on' : ''}`} style={{ left: q.x, top: q.y }} aria-label={`${i + 1} of ${points.length}`} onClick={() => setN(i)}>{i + 1}</button>)}
      <div className={`tour-say${under ? '' : ' up'}`} style={{ left, top: under ? p.y + 24 : p.y - 24 }}>
        <p>{points[n][1]}</p>
        <div><span>{n + 1} of {points.length}</span>{!last && <button type="button" onClick={close}>Got it</button>}<button type="button" className="go" autoFocus onClick={() => (last ? close() : setN(n + 1))}>{last ? 'Got it' : 'Next'}</button></div>
      </div>
    </div>
  )
}
