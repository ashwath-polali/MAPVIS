import { useEffect, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MOST_COLORS } from '../../blocks/art.ts'
import { cleanSheet } from '../../blocks/cutout.ts'
import { PadView } from '../../page/padview.ts'
import { PaperTools, paperSays } from '../../page/Paper.tsx'
import { Swatches } from '../../page/Swatches.tsx'
import { Btn, Frame, Line, Panel, Part, typing, Zoom } from '../../ui/pro.tsx'
import '../../page/side.css'

/** what a picture has in it, with as many colors as somebody can draw with. a painting has hundreds, and the ones it has most stay */
export function sheetOf(c: HTMLCanvasElement, w: number, h: number): { cells: Uint8Array; colors: string[] } {
  const s = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = s.getContext('2d', { willReadFrequently: true })!, cells = new Uint8Array(w * h), many = new Map<number, number>()
  g.imageSmoothingEnabled = false
  g.drawImage(c, 0, 0, w, h)
  const { data } = g.getImageData(0, 0, w, h), at = (i: number) => (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 100) many.set(at(i), (many.get(at(i)) ?? 0) + 1)
  const top = [...many].sort((a, b) => b[1] - a[1]).slice(0, MOST_COLORS).map(([v]) => v), near = new Map<number, number>()
  const close = (v: number) => {
    let best = 0, far = Infinity
    top.forEach((t, i) => { const d = ((t >> 16) - (v >> 16)) ** 2 + (((t >> 8) & 255) - ((v >> 8) & 255)) ** 2 + ((t & 255) - (v & 255)) ** 2; if (d < far) { far = d; best = i } })
    return best + 1
  }
  for (let i = 0; i < cells.length; i++) if (data[i * 4 + 3] > 100) { const v = at(i * 4); if (!near.has(v)) near.set(v, close(v)); cells[i] = near.get(v)! }
  return { cells, colors: top.map((v) => `#${v.toString(16).padStart(6, '0')}`) }
}
/** the drawing as a picture without the empty rows around it, and where it was on the paper */
export function drawing(cells: Uint8Array, colors: string[], w: number, h: number): { pic: HTMLCanvasElement; x: number; y: number } | null {
  let l = w, r = -1, t = h, b = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (cells[y * w + x]) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y }
  if (r < 0) return null
  const c = Object.assign(document.createElement('canvas'), { width: r - l + 1, height: b - t + 1 }), g = c.getContext('2d', { willReadFrequently: true })!
  for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) { const v = cells[y * w + x]; if (v) { g.fillStyle = colors[v - 1]; g.fillRect(x - l, y - t, 1, 1) } }
  return { pic: c, x: l, y: t }
}

const MOST_WIDE = 320, MOST_HIGH = 200
type Props = {
  name: string
  /** it has no name of its own yet, so it gets asked for one here */
  asks?: boolean
  size: { w: number; h: number }
  /** the color its box had */
  color?: string
  was?: HTMLCanvasElement | null
  /** k is how many times bigger it is in the game than on the paper, because a very big box has no paper */
  done: (name: string, pic: HTMLCanvasElement, at: { x: number; y: number; k: number }) => void
  close: () => void
}
/** somebody draws a picture for his game, pixel by pixel as big as it's going to be */
export function Draw({ name, asks, size, color, was, done, close }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null), at = useRef<PadView | null>(null), [pad, setPad] = useState<PadView | null>(null), [, again] = useReducer((n: number) => n + 1, 0), [called, setCalled] = useState(asks ? '' : name)
  const k = Math.max(1, size.w / MOST_WIDE, size.h / MOST_HIGH), w = Math.max(4, Math.round(size.w / k)), h = Math.max(4, Math.round(size.h / k)), field = useRef<HTMLInputElement>(null)
  const end = () => {
    const p = at.current!
    p.typed()
    const d = drawing(p.cells, p.colors, w, h)
    if (!d) return close()
    if (!called.trim()) return field.current?.focus()
    done(called.trim(), d.pic, { x: d.x, y: d.y, k })
  }
  const finish = useRef(end)
  finish.current = end
  useEffect(() => {
    const board = cleanSheet(w, h), old = was && sheetOf(was, w, h)
    if (old) { board.cells = old.cells; board.colors = old.colors }
    const p = new PadView(canvas.current!, board), el = canvas.current!
    p.color = board.colors[0] ?? color ?? '#343046'
    p.changed = again
    p.drew = again
    p.went = again
    at.current = p
    if (import.meta.env.DEV) (window as unknown as { pad: PadView }).pad = p
    setPad(p)
    p.whole()
    const wheel = (e: WheelEvent) => { e.preventDefault(); p.wheel(e); again() }, big = new ResizeObserver(() => p.again())
    el.addEventListener('wheel', wheel, { passive: false })
    big.observe(el)
    document.body.classList.add('pad-open')
    const press = (e: KeyboardEvent) => {
      if (typing(e)) { /* Enter is done with the name or the color, not with the drawing */ if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); (e.target as HTMLElement).blur() } return }
      if (e.key === 'Tab' || /^F\d+$/.test(e.key) || ((e.ctrlKey || e.metaKey) && ['r', 's'].includes(e.key.toLowerCase()))) return
      e.stopImmediatePropagation()
      if (e.key === ' ' && !p.typing) { p.space = true; e.preventDefault(); return again() }
      if (p.key(e)) return e.preventDefault()
      if (e.key === 'Escape') { e.preventDefault(); finish.current() }
    }, lift = (e: KeyboardEvent) => { if (e.key === ' ') { p.space = false; again() } }
    addEventListener('keydown', press, true)
    addEventListener('keyup', lift, true)
    return () => { p.stop(); el.removeEventListener('wheel', wheel); big.disconnect(); document.body.classList.remove('pad-open'); removeEventListener('keydown', press, true); removeEventListener('keyup', lift, true) }
  }, [])
  const used = [...new Set(pad?.colors ?? [])].slice(0, 20), pulled = pad?.pulled, held = pad?.space ? 'grabs' : pad?.tool === 'text' ? 'types' : ''
  return createPortal(
    <div className="pad-over">
      <Frame className="pad" list={false} strip>
        <PaperTools pad={pad} again={again} />
        <div className={`p-view ${held}`}>
          <canvas ref={canvas} onPointerDown={(e) => pad?.pointerdown(e.nativeEvent)} onPointerMove={(e) => pad?.pointermove(e.nativeEvent)} onPointerUp={() => pad?.pointerup()} onPointerCancel={() => pad?.pointerup()} onPointerLeave={() => pad?.leave()} onContextMenu={(e) => e.preventDefault()} />
        </div>
        <Panel right title={called || 'Your picture'} foot={<div className="pad-foot"><Btn off={!pad || pad.empty} go={() => pad?.clear()}>Clear</Btn><Btn gold go={end} tip="Back to the game" keys="Esc">Done</Btn></div>}>
          {asks && <Part name="What is this?"><input ref={field} className="p-field" value={called} maxLength={30} spellCheck={false} placeholder="dragon" onChange={(e) => setCalled(e.target.value)} /></Part>}
          <Part name="In this picture"><div className="p-colors pad-own">{Array.from({ length: 20 }, (_, i) => (used[i] ? <button key={i} type="button" className={pad?.color === used[i] ? 'on' : ''} aria-label={used[i]} style={{ background: used[i] }} onClick={() => pad?.dye(used[i])} /> : <i key={i} />))}</div></Part>
          <Part name="All colors"><Swatches hex now={pad?.color} set={(c) => pad?.dye(c)} /></Part>
        </Panel>
        <Line left={paperSays(pad)} middle={pulled ? `${pulled[0]} x ${pulled[1]}` : `${w} x ${h}`} right={<Zoom name="All of it" now={(pad?.zoom ?? 8) / 8} by={(way) => { pad?.zoomBy(way > 0 ? 1.25 : 0.8); again() }} all={() => { pad?.whole(); again() }} />} />
      </Frame>
    </div>,
    document.body,
  )
}
