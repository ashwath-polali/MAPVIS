import { useEffect, useRef } from 'react'
import { atX, atY, PAPER } from '../blocks/draw/space.ts'
import type { Plan } from '../blocks/plan.ts'
import { picture, SEA, sharp, water, type Isle } from '../ui/sea.ts'
import { shown } from '../ui/shown.ts'
import type { Step } from './grow.worker.ts'

/** islands that were really made like this: what somebody drew, and what the painter made of it */
const ISLES = ['band', 'culinary']
/** the painting and the drawing of an island. it goes round and round as long as the page is open, so everything gets here once and right at the start */
const had = new Map<string, Promise<[HTMLImageElement | null, Plan]>>()
function both(name: string) {
  if (!had.has(name)) had.set(name, Promise.all([shown(name), fetch(`/look/${name}.json`).then((r) => r.json() as Promise<Plan>)]))
  const got = had.get(name)!
  got.catch(() => had.delete(name))
  return got
}
/** where the steps lie, and how big they are. the last one is the big island */
const SPOTS = [[8, 20, 0.42], [204, 46, 0.54], [400, 82, 0.68], [652, 150, 0.86], [1012, 40, 1.68]] as const
const BIG = SPOTS[4], EVERY = 85, DRAWS = 2300, STAYS = 9000

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((ok, no) => {
  const t = setTimeout(ok, ms)
  signal.addEventListener('abort', () => (clearTimeout(t), no(signal.reason)), { once: true })
})
const frames = (ms: number, signal: AbortSignal, f: (k: number) => void) => new Promise<void>((ok, no) => {
  let start = 0
  const one = (now: number) => {
    if (signal.aborted) return no(signal.reason)
    start ||= now
    const k = Math.min(1, (now - start) / ms)
    f(k)
    if (k < 1) requestAnimationFrame(one)
    else ok()
  }
  requestAnimationFrame(one)
})
const soft = (k: number) => k * k * (3 - 2 * k)

/** an island that somebody draws, piece by piece, until a line goes over it and it's painted. the line can be dragged */
export function Grow() {
  const box = useRef<HTMLDivElement>(null), touched = useRef(0)

  useEffect(() => {
    const el = box.current!, end = new AbortController(), { signal } = end, still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const [lake, drawn, painted] = ['.lake', '.drawn', '.painted'].map((c) => el.querySelector<HTMLCanvasElement>(c)!), small = [...el.querySelectorAll<HTMLCanvasElement>('.step')], lines = [...el.querySelectorAll<SVGPathElement>('path')], pen = el.querySelector<HTMLElement>('.pen')!, two = el.querySelector<HTMLElement>('.two')!
    const cut = (k: number) => (two.style.setProperty('--cut', `${k}%`), two.setAttribute('aria-valuenow', String(Math.round(k))))

    const show = async (name: string) => {
      const [shallow, [painting, plan]] = await Promise.all([picture('/look/shallow.webp'), both(name)])
      if (signal.aborted) return
      const [w, h] = plan.paper!, [ox, oy] = plan.origin!, isles: Isle[] = [], big: Isle = { pic: drawn, w, h, x: BIG[0], y: BIG[1], s: BIG[2] }
      const worker = new Worker(new URL('./grow.worker.ts', import.meta.url), { type: 'module' }), ready: Step[] = []
      let done = false, asked = 0, got: (() => void) | undefined
      const more = () => { while (!done && asked < 8) { asked++; worker.postMessage({ more: true }) } }
      worker.onmessage = ({ data }: MessageEvent<Step | null>) => {
        if (data) ready.push(data)
        else done = true
        got?.()
      }
      signal.addEventListener('abort', () => worker.terminate(), { once: true })
      worker.postMessage({ plan })
      more()
      const next = async () => {
        while (!ready.length && !done) await new Promise<void>((ok) => (got = ok))
        asked--
        more()
        return ready.shift()
      }

      // the edge of its land, the way a pencil draws it
      const edge = plan.blocks[0].shape!.map(([x, y]) => [ox + atX(x, y) - PAPER.cx, oy + atY(x, y) - PAPER.cy]), round = edge.map((p, i) => [p, edge[(i + 1) % edge.length]].map((q) => q)).flatMap(([a, b]) => Array.from({ length: 6 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / 6, a[1] + ((b[1] - a[1]) * k) / 6]))
      const near = round.map((_, i) => [0, 1].map((z) => Array.from({ length: 9 }, (_, k) => round[(i + k - 4 + round.length) % round.length][z]).reduce((s, v) => s + v) / 9))
      const way = (x: number, y: number, s: number) => `M${near.map((p) => `${(x + p[0] * s).toFixed(1)} ${(y + p[1] * s).toFixed(1)}`).join(' L')} Z`
      lines.forEach((l) => l.setAttribute('d', l.classList.contains('far') ? way(...SPOTS[0]) : way(...BIG)))
      const long = lines[0].getTotalLength()
      const paint = (list: Isle[]) => water(lake.getContext('2d')!, shallow, list, 105)
      const keep = (i: number, pic: CanvasImageSource) => {
        const [x, y, s] = SPOTS[i], c = small[i - 1]
        sharp(c, pic, w, h)
        isles.push({ pic: c, w, h, x, y, s })
        c.classList.add('there')
      }

      el.classList.remove('done', 'fade')
      small.forEach((c) => c.classList.remove('there'))
      drawn.getContext('2d')!.clearRect(0, 0, drawn.width, drawn.height)
      cut(100)
      el.classList.toggle('bare', !painting)
      if (painting) sharp(painted, painting, w, h)
      paint([])
      el.classList.add('draws')
      if (!still) await frames(DRAWS, signal, (k) => {
        const at = lines[0].getPointAtLength(long * soft(k))
        lines.forEach((l) => l.classList.contains('near') && (l.style.strokeDasharray = `${long * soft(k)} ${long}`))
        pen.style.setProperty('--x', String(at.x))
        pen.style.setProperty('--y', String(at.y))
      })
      lines.forEach((l) => l.classList.contains('far') && l.classList.add('there'))
      // on a slow computer the land takes a moment, and until then the line stays
      const land = await next()
      el.classList.remove('draws')

      let last: ImageBitmap | undefined, wet = 0
      for (let s = land; s; s = await next()) {
        const t = performance.now()
        sharp(drawn, s.pic, w, h)
        if (s.part !== 'things' || s.last || wet++ % 12 === 0) paint([...isles, big])
        if (s.last) keep(s.part === 'land' ? 1 : s.part === 'hills' ? 2 : 3, s.pic)
        last?.close()
        last = s.pic
        if (!still) await wait(Math.max(0, (s.part === 'things' ? EVERY : EVERY * 1.4) - (performance.now() - t)), signal)
      }
      worker.terminate()
      // a server without the paintings only shows how it gets drawn
      if (!painting) {
        if (still) return
        await wait(STAYS, signal)
        el.classList.add('fade')
        return wait(900, signal)
      }
      if (!still) await wait(900, signal)
      big.pic = painting
      paint([...isles, big])
      el.classList.add('done')
      if (still) return cut(50)
      const free = () => performance.now() - touched.current > 6000
      await frames(2600, signal, (k) => free() && cut(100 - 100 * soft(k)))
      await wait(STAYS, signal)
      while (!free()) await wait(1000, signal)
      // once back and forth, so somebody sees that the line can be moved
      await frames(1600, signal, (k) => free() && cut(55 * soft(k)))
      await wait(2600, signal)
      while (!free()) await wait(1000, signal)
      await frames(1200, signal, (k) => free() && cut(55 - 55 * soft(k)))
      await wait(3000, signal)
      while (!free()) await wait(1000, signal)
      el.classList.add('fade')
      await wait(900, signal)
    }

    const run = async () => {
      if (!still) void both(ISLES[1]).catch(() => {})
      for (let i = 0; !signal.aborted; i++) {
        await show(ISLES[i % ISLES.length])
        if (still) return
      }
    }
    run().catch((e) => signal.aborted || console.error(e))
    return () => end.abort()
  }, [])

  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.buttons || box.current!.classList.contains('bare')) return
    const r = e.currentTarget.getBoundingClientRect()
    touched.current = performance.now()
    e.currentTarget.style.setProperty('--cut', `${Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))}%`)
  }
  const key = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowLeft: -5, ArrowRight: 5 }[e.key]
    if (!by || box.current!.classList.contains('bare')) return
    touched.current = performance.now()
    e.currentTarget.style.setProperty('--cut', `${Math.min(100, Math.max(0, parseFloat(e.currentTarget.style.getPropertyValue('--cut')) + by))}%`)
  }
  return (
    <div className="sea grow" ref={box}>
      <img src="/look/sea.webp" alt="" />
      <canvas className="lake" width={SEA.w} height={SEA.h} />
      {SPOTS.slice(1, 4).map(([x, y, s]) => <canvas key={x} className="at sized step" style={{ '--x': x, '--y': y, '--w': 512 * s } as React.CSSProperties} />)}
      <div className="at sized two" role="slider" aria-label="From the drawing to the painting" aria-valuemin={0} aria-valuemax={100} aria-valuenow={50} tabIndex={0} style={{ '--x': BIG[0], '--y': BIG[1], '--w': 512 * BIG[2] } as React.CSSProperties} onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), drag(e))} onPointerMove={drag} onKeyDown={key}>
        <canvas className="painted" /><canvas className="drawn" /><i />
      </div>
      <svg viewBox={`0 0 ${SEA.w} ${SEA.h}`}><path className="near dark" /><path className="near" /><path className="far dark" /><path className="far" /></svg>
      <img className="at sized pen pixels" src="/look/pencil.webp" alt="" style={{ '--x': 1100, '--y': 500, '--w': 150 } as React.CSSProperties} />
    </div>
  )
}
