import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { typing } from './pro.tsx'

const MOST = 8
/** closer and further for a picture that's made of html, with the same mouse and the same keys as on every other page: the wheel, + and -, 0 for all of it, and space, the right or the middle button to pull it around.
    view goes on what cuts it off, and style on what gets bigger. another `what` starts from the whole picture again */
export function useNear(what: unknown) {
  const view = useRef<HTMLDivElement>(null), [at, setAt] = useState({ x: 0, y: 0, k: 1 }), now = useRef(at)
  now.current = at
  const set = (x: number, y: number, k: number) => {
    const { clientWidth: w = 0, clientHeight: h = 0 } = view.current ?? {}, far = (v: number, long: number) => Math.max(long * (1 - k), Math.min(0, v))
    setAt((now.current = { x: far(x, w), y: far(y, h), k }))
  }
  const by = (f: number, px?: number, py?: number) => {
    const r = view.current?.getBoundingClientRect(), { x, y, k } = now.current, to = Math.max(1, Math.min(MOST, k * f)), u = px === undefined ? (r?.width ?? 0) / 2 : px - (r?.left ?? 0), v = py === undefined ? (r?.height ?? 0) / 2 : py - (r?.top ?? 0)
    set(u - ((u - x) * to) / k, v - ((v - y) * to) / k, to)
  }
  const all = () => set(0, 0, 1), does = useRef({ by, set, all })
  does.current = { by, set, all }
  useEffect(() => all(), [what])
  useEffect(() => {
    const el = view.current, end = new AbortController(), { signal } = end
    if (!el) return
    let space = false, from: { x: number; y: number; px: number; py: number } | null = null
    // a list in the picture that has more than it shows keeps its wheel
    const rolls = (e: Element | null): boolean => !!e && e !== el && ((e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY)) || rolls(e.parentElement))
    el.addEventListener('wheel', (e) => {
      if (rolls(e.target as Element)) return
      e.preventDefault()
      const { x, y, k } = now.current
      if (!e.ctrlKey && (e.deltaX !== 0 || (e.deltaMode === 0 && Math.abs(e.deltaY) < 40))) return does.current.set(x - e.deltaX, y - e.deltaY, k)
      does.current.by(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX, e.clientY)
    }, { signal, passive: false })
    el.addEventListener('pointerdown', (e) => {
      if (!space && e.button !== 1 && e.button !== 2) return
      e.preventDefault()
      e.stopPropagation()
      el.setPointerCapture(e.pointerId)
      from = { x: e.clientX, y: e.clientY, px: now.current.x, py: now.current.y }
    }, { signal, capture: true })
    el.addEventListener('pointermove', (e) => { if (from) does.current.set(from.px + e.clientX - from.x, from.py + e.clientY - from.y, now.current.k) }, { signal })
    for (const n of ['pointerup', 'pointercancel'] as const) el.addEventListener(n, () => { from = null }, { signal })
    el.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    addEventListener('keydown', (e) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.p-over, .over')) return
      if (e.key === ' ' && !(e.target as Element).closest?.('button, a')) { e.preventDefault(); space = true; el.style.cursor = 'grab' }
      if (e.key === '0') does.current.all()
      if (e.key === '+' || e.key === '=') does.current.by(1.25)
      if (e.key === '-') does.current.by(0.8)
    }, { signal })
    const free = () => { space = false; el.style.cursor = '' }
    addEventListener('keyup', (e) => { if (e.key === ' ') free() }, { signal })
    addEventListener('blur', free, { signal })
    return () => end.abort()
  }, [])
  const style: CSSProperties | undefined = at.k === 1 ? undefined : { transform: `translate(${at.x}px, ${at.y}px) scale(${at.k})` }
  return { view, style, now: at.k, by: (way: 1 | -1) => by(way > 0 ? 1.25 : 0.8), all }
}
