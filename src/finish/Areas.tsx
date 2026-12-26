import { useEffect, useRef, type RefObject } from 'react'
import type { Spot } from '../../server/client.ts'
import type { Graphics } from './engine/play.js'
import type { Pt, Stage } from './stage.ts'

// an area is a piece of the ground with a name, and code waits until Thor walks into it. the server and the game call it a region

export type Rect = [number, number, number, number]
type Sides = { l?: boolean; t?: boolean; r?: boolean; b?: boolean }
/** a region without a box is only the name of a place, and that one stays with the other spots */
export const isArea = (q: Spot): q is Spot & { rect: Rect } => q.kind === 'region' && !!q.rect
/** smaller than this nobody wanted one */
const LEAST = 8

/** which sides of it are close to here. none of them in its middle, and null when it's somewhere else */
export function sidesAt([l, t, r, b]: Rect, { x, y }: Pt, near: number): Sides | null {
  if (x < l - near || x > r + near || y < t - near || y > b + near) return null
  // a small one keeps a middle, or nobody could move it any more
  const w = Math.min(near, (r - l) / 4), h = Math.min(near, (b - t) / 4)
  return { l: x < l + w, r: x > r - w, t: y < t + h, b: y > b - h }
}
/** those sides somewhere else. without a side all of it moves */
export function pulled([l, t, r, b]: Rect, at: Sides, dx: number, dy: number): Rect {
  const all = !at.l && !at.r && !at.t && !at.b
  return boxFrom({ x: l + (all || at.l ? dx : 0), y: t + (all || at.t ? dy : 0) }, { x: r + (all || at.r ? dx : 0), y: b + (all || at.b ? dy : 0) })
}
export const boxFrom = (a: Pt, b: Pt): Rect => [Math.round(Math.min(a.x, b.x)), Math.round(Math.min(a.y, b.y)), Math.round(Math.max(a.x, b.x)), Math.round(Math.max(a.y, b.y))]
/** the floor in it that's closest to its middle, because walk_to goes there. null when he never gets into it */
export function floorIn([l, t, r, b]: Rect, gets: (x: number, y: number) => boolean): Pt | null {
  const x = Math.round((l + r) / 2), y = Math.round((t + b) / 2)
  let best: Pt | null = null, least = Infinity
  for (let v = t; v <= b; v++) for (let u = l; u <= r; u++) { const d = Math.hypot(u - x, v - y); if (d < least && gets(u, v)) [best, least] = [{ x: u, y: v }, d] }
  return best
}
/** he gets into it somewhere */
export function opens([l, t, r, b]: Rect, gets: (x: number, y: number) => boolean): boolean {
  for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) if (gets(x, y)) return true
  return false
}
/** the smallest one here, because it could lie inside of another */
const areaAt = (all: Spot[], { x, y }: Pt) => all.filter(isArea).filter(({ rect: [l, t, r, b] }) => x >= l && x <= r && y >= t && y <= b).sort((a, b) => size(a.rect) - size(b.rect))[0]
const size = ([l, t, r, b]: Rect) => (r - l) * (b - t)
export const codeFor = (name: string) => [`yield wait_for("${name}")`, 'yield say("You found it!")']

/** the mouse while somebody has the tool in his hand. gives the one he's pulling on right now */
export function useAreas(s: Stage | undefined, view: RefObject<HTMLDivElement | null>, now: { on: boolean; all: Spot[]; chosen?: Spot; keep(rect: Rect, name?: string): void; pick(name: string | null): void }) {
  const is = useRef(now), live = useRef<{ name?: string; rect: Rect } | null>(null)
  is.current = now
  useEffect(() => {
    const el = view.current
    if (!s || !el) return
    let from: { p: Pt; x: number; y: number; name?: string; rect?: Rect; sides: Sides } | null = null, space = false, pans = false
    const at = (e: PointerEvent) => s.toPaper(e.clientX, e.clientY), near = () => 9 * (s.toPaper(1, 0).x - s.toPaper(0, 0).x)
    const held = (p: Pt) => { const q = is.current.chosen, sides = q && isArea(q) ? sidesAt(q.rect, p, near()) : null; return sides && q ? { name: q.name, rect: q.rect as Rect, sides } : null }
    const down = (e: PointerEvent) => {
      if (!is.current.on || (e.target !== s.canvas && e.target !== el)) return
      if (e.button || space) return void (pans = true)
      e.stopImmediatePropagation()
      ;(document.activeElement as HTMLElement | null)?.blur?.()
      el.setPointerCapture(e.pointerId)
      from = { p: at(e), x: e.clientX, y: e.clientY, sides: {} }
    }
    const move = (e: PointerEvent) => {
      if (!is.current.on || pans) return
      e.stopImmediatePropagation()
      const p = at(e)
      if (!from) { const h = held(p); el.style.cursor = h ? cursor(h.sides) : 'crosshair'; return }
      if (!live.current && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 5) return
      // only now, because the click before it could have finished a name
      if (!live.current) from = { ...from, ...held(from.p) }
      live.current = from.rect ? { name: from.name, rect: pulled(from.rect, from.sides, p.x - from.p.x, p.y - from.p.y) } : { rect: boxFrom(from.p, p) }
    }
    const up = (e: PointerEvent) => {
      if (pans) return void (pans = false)
      if (!from) return
      e.stopImmediatePropagation()
      const { p } = from, l = live.current
      from = live.current = null
      if (!l) return is.current.pick(areaAt(is.current.all, p)?.name ?? null)
      if (l.rect[2] - l.rect[0] >= LEAST && l.rect[3] - l.rect[1] >= LEAST) is.current.keep(l.rect, l.name)
    }
    const key = (e: KeyboardEvent) => { if (e.key === ' ') space = e.type === 'keydown' }
    const all: [string, EventListener][] = [['pointerdown', down as EventListener], ['pointermove', move as EventListener], ['pointerup', up as EventListener], ['pointercancel', up as EventListener]]
    for (const [n, f] of all) el.addEventListener(n, f, true)
    addEventListener('keydown', key)
    addEventListener('keyup', key)
    return () => { for (const [n, f] of all) el.removeEventListener(n, f, true); removeEventListener('keydown', key); removeEventListener('keyup', key) }
  }, [s])
  useEffect(() => { if (!now.on && view.current) view.current.style.cursor = '' }, [now.on])
  return live
}
const cursor = ({ l, t, r, b }: Sides) => ((l && t) || (r && b) ? 'nwse-resize' : (r && t) || (l && b) ? 'nesw-resize' : l || r ? 'ew-resize' : t || b ? 'ns-resize' : 'grab')

/** px is how big one pixel of the screen is on the island */
export function drawAreas(g: Graphics, all: Spot[], chosen: string | undefined, live: { name?: string; rect: Rect } | null, px: number) {
  const shows = [...all.filter(isArea).map((q) => ({ name: q.name, rect: live && live.name === q.name ? live.rect : q.rect })), ...(live && !live.name ? [{ name: '', rect: live.rect }] : [])]
  for (const { name, rect: [l, t, r, b] } of shows) {
    const lit = name === (live ? live.name ?? '' : chosen)
    g.rect(l, t, r - l, b - t).fill({ color: 0x8fdcc6, alpha: lit ? 0.3 : 0.16 })
    for (const [width, color] of [[lit ? 5 : 4, 0x0b1a22], [lit ? 3 : 2, 0x8fdcc6]]) g.rect(l, t, r - l, b - t).stroke({ width: width * px, color })
    if (lit) for (const [x, y] of [[l, t], [r, t], [r, b], [l, b]]) g.rect(x - 5 * px, y - 5 * px, 10 * px, 10 * px).fill({ color: 0xf7ead0 }).stroke({ width: 2 * px, color: 0x0b1a22 })
  }
}
