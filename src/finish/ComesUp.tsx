import { useEffect, useRef } from 'react'
import type { Lies, Sight } from '../ui/Ocean.tsx'
import { picture } from '../ui/sea.ts'
import { Rising, Spray, Waves, type Cuts } from './rising.ts'
import { hear, ready } from './sounds.ts'
import { paper } from './stage.ts'

// the day an island gets into the game: it comes up out of the water between the others, waves run away from it, and then the camera goes back until he sees everybody who lives around it

/** in seconds: how long it takes to come up, when the camera starts to go back and how long that takes, and when he reads the name */
const UP = 4.3, BACK = 4.7, WAY = 2.6, NAME = 6.4
/** when the waves start, and how strong they are */
const WAVES: [number, number][] = [[1.55, 1], [2.15, 0.9], [2.85, 0.8], [3.55, 0.65], [4.3, 0.5], [5.1, 0.32]]
const HEARD: [number, string, number][] = [[0.2, 'wave', 0.7], [1.5, 'splash_big', 1], [2.6, 'gull', 0.9], [3.1, 'wave', 1], [NAME, 'bell', 1]]
/** a marker that far to the left and to the right of the island says how close the camera is. from a million on the browser writes 1.007e+06, so not that far */
const FAR = 1e5
/** how many pixels of water are over its highest spot at first */
const SEEN = 50

/** the tests take their pictures with everything slower */
const SLOW = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('slow') ?? 1) : 1

const ease = (k: number) => { const q = Math.min(1, Math.max(0, k)); return q < 0.5 ? 4 * q ** 3 : 1 - (2 - 2 * q) ** 3 / 2 }
/** it starts and stops softer than the camera does */
const gentle = (k: number) => { const q = Math.min(1, Math.max(0, k)); return q < 0.5 ? 2 * q * q : 1 - (2 - 2 * q) ** 2 / 2 }
const any = <T,>(of: T[]) => of[Math.floor(Math.random() * of.length)]

type Isle = { x: number; y: number; w: number; h: number }
/** how far back the camera goes: until three of the others are there too, but never so far that nobody can read their names */
function wideOf({ x, y }: Isle, others: Lies[]): number {
  const most = innerHeight <= 760 ? 0.38 : 0.45, least = 0.31
  const fits = others.map((o) => Math.min((innerWidth / 2 - 120) / Math.abs(o.x - x), (innerHeight * (o.y < y ? 0.3 : 0.56)) / Math.abs(o.y - y))).sort((a, b) => b - a).filter((z) => z >= least).slice(0, 3)
  return Math.min(most, fits.at(-1) ?? most)
}

/** where the camera is at that second. from close up it goes back until the island lies over its name, and everybody around it is there */
export function sightAt(t: number, isle: Isle, others: Lies[] = []): Sight {
  const close = Math.min(1.12, (innerHeight * 0.8) / isle.h, (innerWidth * 0.7) / isle.w), wide = wideOf(isle, others), k = ease((t - BACK) / WAY)
  const zoom = Math.exp(Math.log(close * (0.9 + 0.1 * ease(t / BACK))) * (1 - k) + Math.log(wide) * k), down = innerHeight * (0.52 * (1 - k)) + (innerHeight * 0.47 - (isle.h * wide) / 2) * k
  return { x: isle.x, y: isle.y - (down - innerHeight / 2) / zoom, zoom }
}

/** up says that the ocean can draw the island by itself from now on, and there that he can read the name. a click or a key jumps to the end */
export function ComesUp({ isle, size, others, up, there }: { isle: Lies & { pic: string }; size: { w: number; h: number }; others: Lies[]; up: () => void; there: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), marks = useRef<HTMLSpanElement>(null), now = useRef({ others, up, there })
  now.current = { others, up, there }
  useEffect(() => {
    const c = canvas.current!, ctx = c.getContext('2d')!, sea = c.closest<HTMLElement>('.ocean')!, [west, east, here] = [...marks.current!.children] as HTMLElement[], end = new AbortController(), { signal } = end, calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    let t = 0, last = 0, isUp = false, isThere = false, heard = 0, stop = () => {}
    const jump = () => { if (t < NAME) { t = NAME; heard = HEARD.length - 1 } }
    const tell = () => {
      if (!isUp && t >= UP) { isUp = true; now.current.up() }
      if (!isThere && t >= NAME) { isThere = true; now.current.there() }
      for (; heard < HEARD.length && t >= HEARD[heard][0]; heard++) void hear(HEARD[heard][1], HEARD[heard][2]).catch(() => {})
    }
    const look = () => sea.dispatchEvent(new CustomEvent('look', { detail: sightAt(t, { x: isle.x, y: isle.y, ...size }, now.current.others) }))
    addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { if (t < NAME) e.preventDefault(); jump() } }, { signal })
    c.addEventListener('pointerdown', jump, { signal })
    for (const [, name] of HEARD) void ready(name).catch(() => {})
    if (calm) jump()

    void Promise.all([picture(isle.pic), picture('/look/tide-light.webp'), picture('/py/sea.webp'), fetch('/py/sea.json').then((r) => r.json() as Promise<Cuts>)]).then(([pic, tide, sheet, cuts]) => {
      if (signal.aborted) return
      const rise = new Rising(pic), waves = new Waves(pic), spray = new Spray(sheet, cuts), light = ctx.createPattern(tide, 'repeat')!, mask = paper(1, 1), soft = paper(1, 1), k = size.w / pic.naturalWidth, x0 = isle.x - size.w / 2, y0 = isle.y - size.h / 2
      let owed = 0, bubbles = 0, gulls = 0, softAt = 0, rim = 0
      /** the light water around it, the same as the ocean draws it. blurring it takes long, so it's only done again when the camera is somewhere else by then */
      const soften = (zoom: number) => {
        if (softAt && Math.abs(zoom / softAt - 1) < 0.08) return
        softAt = zoom
        const far = Math.min(90, 190 * zoom), w = size.w * zoom, h = size.h * zoom, s = soft.getContext('2d')!
        rim = far * 2.4
        for (const one of [mask, soft]) Object.assign(one, { width: Math.ceil((w + rim * 2) / 4), height: Math.ceil((h + rim * 2) / 4) })
        mask.getContext('2d')!.drawImage(pic, rim / 4, rim / 4, w / 4, h / 4)
        for (const [wide, times] of [[far / 2.2, 3], [far / 5, 2]]) {
          s.filter = `blur(${Math.max(1, wide / 4)}px)`
          for (let i = 0; i < times; i++) s.drawImage(mask, 0, 2)
        }
      }
      /** what comes off it on the way up, always where the water stands on it just then */
      const splash = (dt: number, down: number) => {
        if (t > 0.3 && down > rise.top && (bubbles += dt * 9) > 1) { bubbles--; spray.at(isle.x + (Math.random() - 0.5) * size.w * 0.6, isle.y + (Math.random() - 0.3) * size.h * 0.5, 'ring') }
        const often = down > rise.top || t > UP - 0.3 ? 0 : t < 2.4 ? 30 : 13
        for (owed += often * dt; owed > 1; owed--) {
          const u = Math.floor(Math.random() * rise.w), v = rise.foot[u] < 0 ? null : rise.shore(u, down)
          if (v !== null) spray.at(x0 + u * k, y0 + v * k, t < 2.2 && Math.random() < 0.3 ? 'blow' : any(['small', 'wide', 'wide'] as const))
        }
        if (gulls < 5 && t > 2.1 + gulls * 0.32) { const side = gulls++ % 2 ? 1 : -1; spray.fly(isle.x + side * size.w * Math.random() * 0.25, isle.y - size.h * Math.random() * 0.2, side * (52 + Math.random() * 58), -16 - Math.random() * 44) }
      }
      const frame = (at: number) => {
        if (signal.aborted) return
        const dt = last && sea.dataset.ready !== undefined ? Math.min(0.12, (at - last) / 1000) / SLOW : 0
        last = at
        t += dt
        tell()
        if (t < BACK + WAY + 0.4) look()
        const W = innerWidth, H = innerHeight, [left, top] = sea.style.backgroundPosition.split(' ').map(parseFloat), px = (m: HTMLElement) => Number(/-?\d+/.exec(m.style.transform)?.[0] ?? 0), zoom = (px(east) - px(west)) / (2 * FAR)
        if (c.width !== W || c.height !== H) Object.assign(c, { width: W, height: H })
        const to = (x: number, y: number): [number, number] => [left + x * zoom, top + y * zoom], box = (x: number, y: number, w: number, h: number) => [...to(x, y), w * zoom, h * zoom] as const, whole = box(x0, y0, size.w, size.h)
        // one drawing for the whole way. its shadow is there from the start, and a third of the way up it breaks through
        const down = (rise.top + SEEN) * (1 - gentle(t / UP)), own = here.style.display === 'none' || !here.style.display && !isUp
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = 1
        ctx.clearRect(0, 0, W, H)
        if (own && t > 1.4) {
          soften(zoom)
          const scale = Math.min(1.7, Math.max(0.55, zoom / 0.45)), grown = zoom / softAt
          ctx.globalAlpha = 0.86 * ease((t - 1.4) / (UP - 1.4))
          ctx.drawImage(soft, whole[0] - rim * grown, whole[1] - rim * grown, soft.width * 4 * grown, soft.height * 4 * grown)
          ctx.globalAlpha = 1
          ctx.globalCompositeOperation = 'source-in'
          light.setTransform(new DOMMatrix([scale, 0, 0, scale, left, top]))
          ctx.fillStyle = light
          ctx.fillRect(0, 0, W, H)
          ctx.globalCompositeOperation = 'source-over'
        }
        const run = WAVES.filter(([from]) => t > from).map(([from, strong]): [number, number] => [6 + (t - from) * 92, strong]).filter(([out]) => out < waves.left)
        if (run.length) {
          waves.draw(run)
          ctx.drawImage(waves.sheet, ...box(x0 - waves.left * k, y0 - waves.above * k, waves.sheet.width * waves.cell * k, waves.sheet.height * waves.cell * k))
        }
        // nothing of it runs over the other islands
        ctx.globalCompositeOperation = 'destination-out'
        for (const l of now.current.others) {
          const p = l.pic && pics.get(l.pic), w = p ? l.wide ?? p.naturalWidth : 0
          if (p) ctx.drawImage(p, ...box(l.x - w / 2, l.y - (w * p.naturalHeight) / p.naturalWidth / 2, w, (w * p.naturalHeight) / p.naturalWidth))
        }
        ctx.globalCompositeOperation = 'source-over'
        if (own) {
          rise.draw(down)
          ctx.imageSmoothingEnabled = zoom !== 1
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(rise.sheet, ...box(x0, y0, size.w, rise.sheet.height * k))
        }
        splash(dt, down)
        spray.draw(ctx, dt, zoom, to)
        requestAnimationFrame(frame)
      }
      const pics = new Map<string, HTMLImageElement>()
      const get = () => { for (const { pic: p } of now.current.others) if (p && !pics.has(p)) void picture(p).then((i) => pics.set(p, i), () => {}) }
      get()
      const again = setInterval(get, 400)
      stop = () => clearInterval(again)
      // after the ocean's own frame, so both of them are at the same place
      setTimeout(() => requestAnimationFrame(frame))
    }).catch(() => { t = NAME; heard = HEARD.length; tell(); look() })
    return () => { end.abort(); stop() }
  }, [])
  return (
    <>
      <canvas className="comes-up" ref={canvas} />
      <span ref={marks}><i data-at="west" data-spot={`${isle.x - FAR} ${isle.y}`} /><i data-at="east" data-spot={`${isle.x + FAR} ${isle.y}`} /><i data-at={isle.id} /></span>
    </>
  )
}
