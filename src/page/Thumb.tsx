import { useEffect, useRef } from 'react'
import { pictures } from '../blocks/ask.ts'
import type { Block } from '../blocks/plan.ts'

/** a small picture of something that somebody made */
export function Thumb({ blocks }: { blocks: Block[] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => pictures([{ id: 'own', name: 'own', blocks, beach: false, rocks: false }], (p) => {
    const c = canvas.current
    if (!c) return
    Object.assign(c, { width: p.w, height: p.h })
    c.getContext('2d')!.putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0)
  }), [blocks])
  return <canvas ref={canvas} width={1} height={1} />
}
