import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react'
import { read } from '../blocks/file.ts'
import type { Plan } from '../blocks/plan.ts'
import { picture, SEA, sharp, water } from '../ui/sea.ts'
import { shown } from '../ui/shown.ts'
import { Numbers } from './Isle.tsx'
import { canvasOf, drawn, easel, pixOf, type Pix } from './pics.ts'
import { Reveal } from './reveal.ts'

/** how wide our own islands are, in pixels */
const MID = SEA.w / 2, SIZE = 630, NEXT = SIZE / 2 + 10, OURS = 512

/** one of our islands that's done, how it was drawn and how it got painted */
async function done(name: string) {
  const [painting, plan] = await Promise.all([shown(name), fetch(`/look/${name}.json`).then((r) => r.text()).then(read)])
  return { from: drawn(plan).pic, to: painting && await pixOf(painting.src), pieces: plan.blocks.length }
}

/** the last look before anybody asks: a finished island that turns into its painting, and next to it the own drawing. enter skips it.
    whoever has no drawing yet only sees the finished one, in the middle, because that's what makes somebody want to build */
export function Check({ mine, plan, spots = [], lit, over }: { mine?: Pix; plan?: Plan; spots?: { id: string; at: [number, number] }[]; lit?: string; over?: (id: string) => void }) {
  // both of them are as big as they are next to each other in the game
  const LEFT = mine ? MID - NEXT : MID, RIGHT = MID + NEXT, Y = mine ? 482 : 522, unit = SIZE / Math.max(OURS, mine?.width ?? 0)
  const lake = useRef<HTMLCanvasElement>(null), left = useRef<HTMLCanvasElement>(null), right = useRef<HTMLCanvasElement>(null), own = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), skip = useRef<(() => void) | null>(null), many = useRef<HTMLSpanElement>(null)
  // somebody who builds Band looks at Culinary Arts
  const other = /band|music|orchestra/i.test(plan?.name ?? '') ? 'culinary' : 'band'
  useEffect(() => {
    let id = 0, gone = false
    if (mine) sharp(own.current!, canvasOf(mine), mine.width, mine.height)
    void Promise.all([done(other), picture('/look/shallow.webp')]).then(([{ from, to, pieces }, shallow]) => {
      if (gone) return
      const lies = (p: Pix, x: number) => ({ pic: canvasOf(p), w: p.width, h: p.height, x: x - (p.width * unit) / 2, y: Y - (p.height * unit) / 2, s: unit })
      water(lake.current!.getContext('2d')!, shallow, [lies(from, LEFT), ...(mine ? [lies(mine, MID + NEXT)] : [])], 105)
      many.current!.textContent = `${pieces} pieces`
      sharp(left.current!, canvasOf(from), from.width, from.height)
      const cut = (k: number) => box.current?.style.setProperty('--cut', `${k}%`)
      cut(100)
      // a server without the painting only shows how it was drawn
      if (!to) return
      sharp(right.current!, canvasOf(to), to.width, to.height)
      const ends = () => { sharp(left.current!, canvasOf(from), from.width, from.height); box.current!.classList.add('both'); skip.current = null }
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { ends(); return cut(50) }
      const show = new Reveal(from, to, undefined, 0.75), start = performance.now() + 900, on = easel()
      let over = 0
      skip.current = () => { over = performance.now(); cut(0); ends() }
      const step = (now: number) => {
        const t = now - start
        if (!over && t < show.long) { if (t > 0) sharp(left.current!, on(show.at(t)), from.width, from.height) }
        else {
          if (!over) { over = now; cut(0); ends() }
          const k = Math.min(1, Math.max(0, (now - over - 900) / 1700))
          if (box.current?.dataset.held) return
          cut(50 * k * k * (3 - 2 * k))
          if (k === 1) return
        }
        id = requestAnimationFrame(step)
      }
      id = requestAnimationFrame(step)
    }).catch(() => {})
    return () => { gone = true; cancelAnimationFrame(id) }
  }, [mine, other, unit, LEFT, Y])
  // the line can be moved here too, and a click before it's there skips the painting
  const move = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); if (e.buttons && e.currentTarget.classList.contains('both')) { e.currentTarget.dataset.held = '1'; e.currentTarget.style.setProperty('--cut', `${Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100))}%`) } }
  const at = (x: number, p?: Pix) => ({ '--x': x - ((p?.width ?? OURS) * unit) / 2, '--y': Y - ((p?.height ?? OURS) * unit) / 2, '--w': (p?.width ?? OURS) * unit, aspectRatio: p ? `${p.width} / ${p.height}` : '1' }) as CSSProperties
  return (
    <div className="sea next">
      <img src="/look/sea.webp" alt="" />
      <canvas className="lake" width={SEA.w} height={SEA.h} ref={lake} />
      <div className="at sized two slides" ref={box} style={at(LEFT)} onPointerDown={(e) => { if (skip.current) return skip.current(); e.currentTarget.setPointerCapture(e.pointerId); move(e) }} onPointerMove={move}>
        <canvas className="painted" ref={right} /><canvas className="drawn" ref={left} /><i /><span className="l">drawn</span><span className="r">painted</span>
        <b className="told n">{other === 'band' ? 'Band' : 'Culinary Arts'} <span className="dim" ref={many} /></b>
      </div>
      {mine && <div className="at sized two mine" style={at(RIGHT, mine)}><canvas ref={own} /><Numbers all={spots} w={mine.width} h={mine.height} on={lit} over={over} /><b className="told n">Yours <span className="dim">{plan?.blocks.length} pieces</span></b></div>}
    </div>
  )
}
