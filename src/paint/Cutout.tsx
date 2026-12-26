// a cover that costs nothing: a piece of a painting that's there already. somebody pulls the painting around behind the window until it looks good
import { useEffect, useRef, type MutableRefObject } from 'react'
import { TALL, WIDE } from './keep.ts'
import { canvasOf, cutOut, paper, pixOf, type Pix } from './pics.ts'
import type { Box } from './piece.ts'

const W = 688, H = 384, LEFT = (WIDE - W) / 2, TOP = (TALL - H) / 2
/** how big one painted pixel gets on the cover */
export const NEAR = [1, 2, 3, 4]
export interface From { name: string; url: string; /** it lies on the sea, and there's blue around it */ isle?: boolean; /** the thing somebody sees first */ first?: Box }

/** close enough that the big thing fills the window from one side to the other */
export const nearFor = (b?: Box) => (b ? Math.max(1, NEAR.findLastIndex((k) => W / k >= b[2] * 0.92 && H / k >= b[3] * 0.6)) : 1)

export function Cutout({ from, near, closer, take }: { from: From; near: number; closer: (way: 1 | -1) => void; take: MutableRefObject<(() => Pix) | null> }) {
  const box = useRef<HTMLCanvasElement>(null), all = useRef<HTMLCanvasElement | null>(null), at = useRef<[number, number] | null>(null), pic = useRef<HTMLCanvasElement | null>(null), sea = useRef<HTMLImageElement | null>(null), now = useRef(NEAR[near]), down = useRef<[number, number] | null>(null)
  now.current = NEAR[near]
  const draw = () => {
    const c = box.current?.getContext('2d'), p = pic.current, k = now.current
    if (!c || !p) return
    // what gets kept is a bit bigger than the window, so it's drawn first, and the window shows the middle of it
    const b = (all.current ??= paper(WIDE, TALL)[0]).getContext('2d')!
    at.current ??= from.first ? [from.first[0] + from.first[2] / 2, from.first[1] + from.first[3] / 2] : [p.width / 2, p.height / 2]
    // somebody can pull past the shore, but never so far that there's only water
    const [w, h] = [W / k / 2, H / k / 2], keep = (v: number, half: number, all: number) => (all <= half * 2 ? all / 2 : Math.max(half * 0.6, Math.min(all - half * 0.6, v)))
    at.current = [keep(at.current[0], w, p.width), keep(at.current[1], h, p.height)]
    b.imageSmoothingEnabled = false
    b.fillStyle = '#24485a'
    b.fillRect(0, 0, WIDE, TALL)
    if (sea.current) { const { naturalWidth: sw, naturalHeight: sh } = sea.current, s = Math.max(WIDE / sw, TALL / sh); b.drawImage(sea.current, (WIDE - sw * s) / 2, (TALL - sh * s) / 2, sw * s, sh * s) }
    b.drawImage(p, LEFT + Math.round((w - at.current[0]) * k), TOP + Math.round((h - at.current[1]) * k), p.width * k, p.height * k)
    c.drawImage(all.current, -LEFT, -TOP)
  }
  useEffect(() => {
    let gone = false
    at.current = null
    take.current = null
    const water = new Image()
    water.src = '/look/sea.webp'
    void Promise.all([pixOf(from.url), water.decode().catch(() => {})]).then(([p]) => {
      if (gone) return
      pic.current = canvasOf(from.isle ? cutOut(p) : p)
      sea.current = water.naturalWidth ? water : null
      draw()
      take.current = () => all.current!.getContext('2d')!.getImageData(0, 0, WIDE, TALL)
      box.current?.focus({ preventScroll: true })
    })
    return () => { gone = true; take.current = null }
  }, [from.url])
  useEffect(draw, [near])
  // a wheel that turns the page isn't heard by react, so it's asked for by hand
  useEffect(() => {
    const e = box.current!
    let sum = 0
    const wheel = (w: WheelEvent) => { w.preventDefault(); sum += w.deltaY; if (Math.abs(sum) > 60) { closer(sum < 0 ? 1 : -1); sum = 0 } }
    e.addEventListener('wheel', wheel, { passive: false })
    return () => e.removeEventListener('wheel', wheel)
  }, [closer])
  const move = (x: number, y: number) => { if (at.current) { at.current = [at.current[0] + x, at.current[1] + y]; draw() } }
  return (
    <div className="middle col cover_ cuts">
      <div className="screen">
        <canvas ref={box} width={W} height={H} tabIndex={0} aria-label="Your painting"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); down.current = [e.clientX, e.clientY] }}
          onPointerMove={(e) => {
            if (!down.current || !e.buttons) return
            const k = (e.currentTarget.clientWidth / W) * now.current
            move((down.current[0] - e.clientX) / k, (down.current[1] - e.clientY) / k)
            down.current = [e.clientX, e.clientY]
          }}
          onPointerUp={() => { down.current = null }}
          onKeyDown={(e) => {
            const by = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key]
            if (by) { e.preventDefault(); move(by[0] / now.current, by[1] / now.current) }
          }} />
      </div>
    </div>
  )
}
