import type { PointerEvent as ReactPointerEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Color } from '../blocks/plan.ts'
import { Pick } from '../ui/pro.tsx'
import { GROUND, MANY, fromHue, hexOf, toHue } from './swatches.ts'

/** the colors of the game and every other one, each of them always on the same spot. `grass` shows the colors of the ground first */
export function Swatches({ now, set, grass = false, hex = false }: { now?: Color | null; set: (c: string, stays?: boolean) => void; grass?: boolean; /** colors as numbers and not as names */ hex?: boolean }) {
  const known = grass ? [...MANY, ...GROUND] : MANY, is = (c: string) => now === c || (hex && !!now && hexOf(now) === hexOf(c)), own = now !== undefined && now !== null && !known.some(is)
  const one = (c: string) => <button key={c} type="button" className={is(c) ? 'on' : ''} data-tip={c} aria-label={c} style={{ background: hexOf(c) }} onClick={() => set(hex ? hexOf(c) : c)} />
  const [wide, setWide] = useState(false), any = <button type="button" className={own ? 'any on' : 'any'} data-tip="Any color" aria-label="Any color" aria-expanded={wide} style={own ? { background: hexOf(now) } : undefined} onClick={() => setWide(!wide)} />
  return (
    <div className="p-colors">
      {MANY.map(one)}
      {any}
      {/* the colors of the ground have a line of their own, so no other color ever moves */}
      {grass && <i className="p-gone" />}
      {grass && GROUND.filter((c) => !MANY.includes(c)).map(one)}
      {wide && <Rainbow now={now === undefined || now === null ? '#d86a4a' : hexOf(now)} set={(c) => set(c, true)} />}
    </div>
  )
}
/** every color there is: light and dark of one of them, all of them in a row under it, and its number */
function Rainbow({ now, set }: { now: string; set: (c: string) => void }) {
  const [at, setAt] = useState(() => toHue(now)), last = useRef(now), [text, setText] = useState<string | null>(null), hex = fromHue(at), [h, s, v] = at
  useEffect(() => { if (now !== last.current) last.current = now, setAt(toHue(now)) }, [now])
  const done = (c: string) => { last.current = c; set(c) }
  const pull = (to: (x: number, y: number) => [number, number, number]) => {
    const go = (e: ReactPointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(), k = (v: number) => Math.min(1, Math.max(0, v)); setAt(to(k((e.clientX - r.left) / r.width), k((e.clientY - r.top) / r.height))) }
    return { onPointerDown: (e: ReactPointerEvent<HTMLElement>) => { e.currentTarget.setPointerCapture(e.pointerId); go(e) }, onPointerMove: (e: ReactPointerEvent<HTMLElement>) => { if (e.buttons) go(e) }, onPointerUp: () => done(hex) }
  }
  const typed = (t: string) => { const c = t.trim().replace(/^#?/, '#').toLowerCase(); setText(null); if (/^#[0-9a-f]{6}$/.test(c)) setAt(toHue(c)), done(c) }
  return (
    <div className="p-rainbow">
      <div className="field" style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${h} 100% 50%))` }} {...pull((x, y) => [h, x, 1 - y])}><i style={{ left: `${s * 100}%`, top: `${100 - v * 100}%`, background: hex }} /></div>
      <div className="hues" {...pull((x) => [Math.min(359, x * 360), s, v])}><i style={{ left: `${(h / 360) * 100}%` }} /></div>
      <label><span>#</span><input value={text ?? hex.slice(1)} aria-label="The number of the color" maxLength={7} spellCheck={false} onChange={(e) => setText(e.target.value)} onBlur={(e) => text !== null && typed(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') typed(e.currentTarget.value) }} /></label>
    </div>
  )
}

/** the color of a tool: one small square in the strip, and all of them under it when somebody opens it */
export function ColorPick({ name = 'Color', now, set }: { name?: string; now: Color; set: (c: string) => void }) {
  const [at, setAt] = useState<[number, number] | null>(null), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!at) return
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) setAt(null) }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setAt(null) } }
    addEventListener('pointerdown', out, true)
    addEventListener('keydown', key, true)
    return () => { removeEventListener('pointerdown', out, true); removeEventListener('keydown', key, true) }
  }, [at])
  return (
    <>
      <Pick on={!!at} pic={<i className="p-dye" style={{ background: hexOf(now) }} />} go={(e) => { const r = e.currentTarget.getBoundingClientRect(), end = e.currentTarget.closest('.p-strip')?.getBoundingClientRect().right ?? innerWidth; setAt(at ? null : [Math.min(r.left, end - 252), r.bottom + 4]) }}>{name}</Pick>
      {at && createPortal(<div className="p-frame p-pop" ref={box} style={{ left: at[0], top: at[1] }}><Swatches now={now} set={(c, stays) => { set(c); if (!stays) setAt(null) }} /></div>, document.body)}
    </>
  )
}
