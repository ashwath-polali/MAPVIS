import { useEffect, useRef, useState } from 'react'
import { Sea, useIsland } from '../finish/kit.tsx'
import type { IslandPage } from './island.ts'
import { Pins, type Moves } from './Pins.tsx'
import type { Looked } from './Viewer.tsx'

const WAY: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** a painted island the way the game shows it, with everything that moves. Thor walks where somebody clicks */
export default function Painted({ page, walking = false, click, pins, stopped, covered }: Looked & { page: IslandPage }) {
  const { view, sea, it, wrong } = useIsland(page, undefined, () => covered ?? (innerHeight <= 760 ? [140, 64, 140, 72] : [172, 84, 172, 96])), [moves, setMoves] = useState<Moves>(), now = useRef({ walking, click, stopped }), s = it?.stage
  now.current = { walking, click, stopped }
  useEffect(() => {
    if (!s) return
    const m: Moves = { dots: 1, toScreen: (x, y) => s.toScreen(x, y), paint() {} }, end = new AbortController(), { signal } = end, el = view.current!, held = new Set<string>()
    s.moved = () => m.paint()
    setMoves(m)
    let from: [number, number] | null = null, far = 0
    el.addEventListener('pointerdown', (e) => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      el.setPointerCapture(e.pointerId)
      from = [e.clientX, e.clientY]
      far = 0
    }, { signal })
    el.addEventListener('pointermove', (e) => {
      if (!from) return
      const [dx, dy] = [e.clientX - from[0], e.clientY - from[1]]
      if (far < 5 && (far = Math.max(far, Math.hypot(dx, dy))) < 5) return
      s.pan(dx, dy)
      from = [e.clientX, e.clientY]
    }, { signal })
    el.addEventListener('pointerup', (e) => {
      if (from && far < 5) {
        const p = s.toPaper(e.clientX, e.clientY)
        if (now.current.walking) s.walk(p)
        else if (s.solid(p)) now.current.click?.(p.x, p.y)
      }
      from = null
    }, { signal })
    el.addEventListener('wheel', (e) => { e.preventDefault(); s.zoomAt(e.clientX, e.clientY, e.deltaY < 0) }, { signal, passive: false })
    const push = () => { const all = [...held].map((k) => WAY[k]); s.push(all.reduce((n, w) => n + w[0], 0), all.reduce((n, w) => n + w[1], 0)) }
    addEventListener('keydown', (e) => {
      if (!now.current.walking || e.target instanceof HTMLInputElement) return
      if (e.key === 'Escape') now.current.stopped?.()
      if (!WAY[e.key]) return
      e.preventDefault()
      held.add(e.key)
      push()
    }, { signal })
    const up = (e?: KeyboardEvent) => { if (e) held.delete(e.key); else held.clear(); push() }
    addEventListener('keyup', up, { signal })
    addEventListener('blur', () => up(), { signal })
    return () => end.abort()
  }, [s])
  return <><Sea view={view} sea={sea}>{wrong && <p className="plate say wrong">{wrong}</p>}</Sea>{moves && <Pins view={moves}>{pins}</Pins>}</>
}
