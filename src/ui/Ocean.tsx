import { useEffect, useRef, type ReactNode } from 'react'
import { picture } from './sea.ts'

/** something that lies on a big ocean: x and y are its middle, in pixels of the ocean */
export interface Lies { id: string; x: number; y: number; pic: string | null; /** how wide it is. the picture knows it when nobody says */ wide?: number }
export interface Sight { x: number; y: number; zoom: number }

const TIDE = { w: 1600, h: 750 }, CLOSE = 1.2
const paper = () => {
  const c = document.createElement('canvas')
  return [c, c.getContext('2d')!] as const
}

/** an ocean as big as somebody likes. it can be pulled around, and the wheel or two fingers go closer.
    labels are normal html with data-at, and they stay under the island with that id.
    boxes says what lies on top of the ocean, so no name is under one of them when the page opens */
export function Ocean({ isles, start, bounds, pressed, hovers, children, ready = true, boxes, hold, zoomed }: { /** how close somebody is, every time it changes */ zoomed?: (zoom: number) => void; isles: Lies[]; start: Sight; bounds: [number, number, number, number]; pressed?: (id: string | null, at: [number, number]) => void; /** where the mouse is on the ocean, for something that hangs on it */ hovers?: (at: [number, number]) => void; children?: ReactNode; /** every island has its real picture */ ready?: boolean; boxes?: string; /** this one stays where it is in the window when the islands get another order. without it that's the one in the middle */ hold?: string | null }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), list = useRef(isles), sight = useRef<Sight>(start), told = useRef(pressed), hovered = useRef(hovers), tells = useRef(zoomed), said = useRef(0), stale = useRef(true), all = useRef(ready)
  if (list.current !== isles) {
    const { x, y, zoom } = sight.current, far = (l: Lies) => Math.hypot(l.x - x, l.y - y), old = list.current.find((l) => l.id === hold) ?? list.current.reduce<Lies | undefined>((a, l) => (!a || far(l) < far(a) ? l : a), undefined), now = old && isles.find((l) => l.id === old.id)
    if (now && (now.x !== old.x || now.y !== old.y)) sight.current = { zoom, x: x + now.x - old.x, y: y + now.y - old.y }
  }
  list.current = isles
  told.current = pressed
  hovered.current = hovers
  tells.current = zoomed
  all.current = ready
  stale.current = true

  useEffect(() => {
    const el = box.current!, c = canvas.current!, ctx = c.getContext('2d')!, end = new AbortController(), { signal } = end, [mask, m] = paper(), [soft, s] = paper(), pics = new Map<string, HTMLImageElement | null>()
    let light: CanvasPattern | null = null, tide = false, down: { x: number; y: number; sx: number; sy: number; far: boolean } | null = null, over: string | null = null, go: Sight | null = null, held = new Set<string>(), last = 0
    void picture('/look/tide-light.webp').then((p) => { light = ctx.createPattern(p, 'repeat'); stale.current = true })
    // with slow internet the water comes in one piece and not as a stripe that grows
    void picture('/look/tide.webp').then(() => { tide = true; el.dataset.tide = ''; stale.current = true })
    const least = () => Math.min(innerWidth / (bounds[2] - bounds[0]), innerHeight / (bounds[3] - bounds[1]))
    const keep = (q: Sight): Sight => ({ zoom: Math.min(CLOSE, Math.max(least(), q.zoom)), x: Math.min(bounds[2], Math.max(bounds[0], q.x)), y: Math.min(bounds[3], Math.max(bounds[1], q.y)) })
    const size = () => { c.width = innerWidth; c.height = innerHeight; stale.current = true }
    const load = (src: string) => {
      if (!pics.has(src)) {
        pics.set(src, null)
        picture(src).then((p) => { pics.set(src, p); stale.current = true }, () => {})
      }
      return pics.get(src) ?? null
    }
    const rect = (l: Lies, p: HTMLImageElement) => {
      const { x, y, zoom } = sight.current, w = (l.wide ?? p.naturalWidth) * zoom, h = (w * p.naturalHeight) / p.naturalWidth
      return [(l.x - x) * zoom + c.width / 2 - w / 2, (l.y - y) * zoom + c.height / 2 - h / 2, w, h] as const
    }
    const lying = () => (boxes ? [...document.querySelectorAll(boxes)].map((b) => b.getBoundingClientRect()) : [])
    const seen = (l: Lies) => { const { x, y, zoom } = sight.current; return Math.abs(l.x - x) * zoom < innerWidth / 2 + 200 && Math.abs(l.y - y) * zoom < innerHeight / 2 + 200 }
    const spot = (e: MouseEvent): [number, number] => { const { x, y, zoom } = sight.current; return [x + (e.clientX - c.width / 2) / zoom, y + (e.clientY - c.height / 2) / zoom] }
    const at = (e: MouseEvent) => {
      const all = [...list.current].sort((a, b) => b.y - a.y)
      for (const l of all) {
        const p = l.pic && pics.get(l.pic), r = p && rect(l, p)
        if (r && e.clientX > r[0] + r[2] * 0.08 && e.clientX < r[0] + r[2] * 0.92 && e.clientY > r[1] + r[3] * 0.1 && e.clientY < r[1] + r[3]) return l.id
      }
      return null
    }
    const paint = () => {
      if (Math.round(sight.current.zoom * 100) !== said.current) { said.current = Math.round(sight.current.zoom * 100); tells.current?.(sight.current.zoom) }
      const { x, y, zoom } = sight.current, W = c.width, H = c.height, k = Math.min(1.7, Math.max(0.55, zoom / 0.45)), left = W / 2 - x * zoom, top = H / 2 - y * zoom
      if (tide) Object.assign(el.style, { backgroundSize: `${TIDE.w * k}px ${TIDE.h * k}px`, backgroundPosition: `${left}px ${top}px` })
      const there = [...list.current].sort((a, b) => a.y - b.y).flatMap((l) => {
        const p = l.pic ? load(l.pic) : null, r = p && rect(l, p)
        return p && r && r[0] < W + 60 && r[1] < H + 60 && r[0] + r[2] > -60 && r[1] + r[3] > -60 ? [{ l, p, r }] : []
      })
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      ctx.clearRect(0, 0, W, H)
      if (light && there.length) {
        const n = 4, far = Math.min(90, 190 * zoom)
        Object.assign(mask, { width: Math.ceil(W / n), height: Math.ceil(H / n) })
        Object.assign(soft, { width: mask.width, height: mask.height })
        for (const { p, r } of there) m.drawImage(p, r[0] / n, r[1] / n, r[2] / n, r[3] / n)
        for (const [wide, times] of [[far / 2.2, 3], [far / 5, 2]]) {
          s.filter = `blur(${Math.max(1, wide / n)}px)`
          for (let i = 0; i < times; i++) s.drawImage(mask, 0, 2)
        }
        ctx.globalAlpha = 0.86
        ctx.drawImage(soft, 0, 0, soft.width * n, soft.height * n)
        ctx.globalAlpha = 1
        ctx.globalCompositeOperation = 'source-in'
        light.setTransform(new DOMMatrix([k, 0, 0, k, left, top]))
        ctx.fillStyle = light
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'source-over'
      }
      ctx.imageSmoothingQuality = 'high'
      for (const { l, p, r } of there) {
        ctx.imageSmoothingEnabled = zoom !== 1
        ctx.globalAlpha = 1
        ctx.drawImage(p, ...r)
        if (l.id === over) {
          ctx.globalCompositeOperation = 'lighter'
          ctx.globalAlpha = 0.16
          ctx.drawImage(p, ...r)
          ctx.globalCompositeOperation = 'source-over'
        }
      }
      const spots = new Map(there.map((q) => [q.l.id, q])), boxed = lying()
      for (const label of el.querySelectorAll<HTMLElement>('[data-at]')) {
        const q = spots.get(label.dataset.at!), own = label.dataset.spot?.split(' ').map(Number), px = q ? q.r[0] + q.r[2] / 2 : own ? (own[0] - x) * zoom + W / 2 : 0, py = q ? q.r[1] + q.r[3] : own ? (own[1] - y) * zoom + H / 2 : 0
        label.style.display = q || own ? '' : 'none'
        label.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px)`
        label.classList.toggle('mouse', !!q && q.l.id === over)
        // a name that would lie under a box isn't there until the ocean moves
        const b = q && (label.firstElementChild as HTMLElement)
        if (b) label.classList.toggle('under-it', boxed.some((o) => px - b.offsetWidth / 2 < o.right + 6 && px + b.offsetWidth / 2 > o.left - 6 && py + b.offsetTop < o.bottom + 6 && py + b.offsetTop + b.offsetHeight > o.top - 6))
      }
      el.dataset.near = zoom > 0.3 ? 'close' : zoom > 0.2 ? 'middle' : 'far'
    }
    const closer = (by: number, px = innerWidth / 2, py = innerHeight / 2) => {
      const { x, y, zoom } = sight.current, z = Math.min(CLOSE, Math.max(least(), zoom * by)), wx = (px - innerWidth / 2) / zoom + x, wy = (py - innerHeight / 2) / zoom + y
      go = null
      sight.current = keep({ zoom: z, x: wx - (px - innerWidth / 2) / z, y: wy - (py - innerHeight / 2) / z })
      stale.current = true
    }
    c.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, sx: sight.current.x, sy: sight.current.y, far: false }; go = null; c.setPointerCapture(e.pointerId) }, { signal })
    c.addEventListener('pointermove', (e) => {
      if (!down) {
        const was = over
        over = at(e)
        hovered.current?.(spot(e))
        c.style.cursor = over ? 'pointer' : 'grab'
        if (was !== over) stale.current = true
        return
      }
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.far = true
      if (!down.far) return
      c.style.cursor = 'grabbing'
      const { zoom } = sight.current
      sight.current = keep({ zoom, x: down.sx - (e.clientX - down.x) / zoom, y: down.sy - (e.clientY - down.y) / zoom })
      stale.current = true
    }, { signal })
    // the name of the island under the mouse comes up from far away too, and it stays while the mouse is on the name
    c.addEventListener('pointerleave', (e) => { if (over && !(e.relatedTarget as Element | null)?.closest?.('[data-at]')) { over = null; stale.current = true } }, { signal })
    c.addEventListener('pointerup', (e) => { if (down && !down.far) told.current?.(at(e), spot(e)); down = null }, { signal })
    c.addEventListener('pointercancel', () => (down = null), { signal })
    // a mouse wheel and two fingers that pinch go closer, and two fingers that slide move the ocean
    el.addEventListener('wheel', (e) => {
      if ((e.target as Element).closest('.panel')) return
      e.preventDefault()
      const slides = !e.ctrlKey && (e.deltaX !== 0 || (e.deltaMode === 0 && Math.abs(e.deltaY) < 40))
      if (!slides) return closer(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX, e.clientY)
      const { x, y, zoom } = sight.current
      sight.current = keep({ zoom, x: x + e.deltaX / zoom, y: y + e.deltaY / zoom })
      stale.current = true
    }, { signal, passive: false })
    const typing = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement || !!document.querySelector('.over, .p-over')
    addEventListener('keydown', (e) => {
      if (typing(e)) return
      if (e.key.startsWith('Arrow')) { held.add(e.key); e.preventDefault() }
      if (e.key === '+' || e.key === '=') closer(1.25)
      if (e.key === '-') closer(0.8)
      if (e.key === '0') go = keep({ ...sight.current, zoom: 0 })
    }, { signal })
    el.addEventListener('closer', (e) => closer((e as CustomEvent<number>).detail), { signal })
    addEventListener('keyup', (e) => held.delete(e.key), { signal })
    addEventListener('blur', () => held.clear(), { signal })
    addEventListener('resize', size, { signal })
    // the page can say where to look: el.dispatchEvent(new CustomEvent('look', { detail }))
    el.addEventListener('look', (e) => { go = keep({ ...sight.current, ...(e as CustomEvent<Partial<Sight>>).detail }) }, { signal })
    /** before anybody sees the islands, all of it moves a little until the names are clear of the boxes */
    const settle = () => {
      el.dataset.ready = ''
      const names = [...el.querySelectorAll<HTMLElement>('.under')].filter((n) => n.style.display !== 'none').map((n) => n.firstElementChild!.getBoundingClientRect()), over = lying(), W = innerWidth, H = innerHeight
      let best = [0, 0], least = Infinity
      for (let dx = -264; dx <= 264; dx += 12) for (let dy = -180; dy <= 180; dy += 12) {
        let cost = Math.hypot(dx, dy)
        for (const n of names) {
          const l = n.left + dx, r = n.right + dx, t = n.top + dy, b = n.bottom + dy
          if (r < 0 || l > W || b < 0 || t > H) continue
          if (over.some((o) => l < o.right + 10 && r > o.left - 10 && t < o.bottom + 10 && b > o.top - 10)) cost += 1000
          if (l < 4 || r > W - 4 || t < 4 || b > H - 4) cost += 150
        }
        if (cost < least) [best, least] = [[dx, dy], cost]
      }
      const { x, y, zoom } = sight.current
      sight.current = keep({ zoom, x: x - best[0] / zoom, y: y - best[1] / zoom })
      stale.current = true
    }
    const opened = performance.now()
    const frame = (now: number) => {
      if (signal.aborted) return
      if (el.dataset.ready === undefined && !stale.current && ((all.current && list.current.every((l) => !l.pic || pics.get(l.pic) !== null || !seen(l))) || now - opened > 1200)) settle()
      const dt = Math.min(50, now - last) / 1000
      last = now
      if (held.size) {
        const { x, y, zoom } = sight.current, by = (700 / zoom) * dt
        sight.current = keep({ zoom, x: x + ((held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0)) * by, y: y + ((held.has('ArrowDown') ? 1 : 0) - (held.has('ArrowUp') ? 1 : 0)) * by })
        stale.current = true
      }
      if (go) {
        const q = sight.current, k = 1 - Math.exp(-dt * 7)
        sight.current = { x: q.x + (go.x - q.x) * k, y: q.y + (go.y - q.y) * k, zoom: q.zoom + (go.zoom - q.zoom) * k }
        if (Math.hypot(go.x - q.x, go.y - q.y) * q.zoom < 0.6 && Math.abs(go.zoom / q.zoom - 1) < 0.002) go = null
        stale.current = true
      }
      if (stale.current) { stale.current = false; paint() }
      requestAnimationFrame(frame)
    }
    sight.current = keep(start)
    size()
    paint()
    requestAnimationFrame(frame)
    return () => end.abort()
  }, [])
  return <div className="ocean" ref={box}><canvas ref={canvas} /><i className="glow" />{children}</div>
}
