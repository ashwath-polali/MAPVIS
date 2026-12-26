import { useEffect, useRef, useState, type ReactNode } from 'react'
import css from '../page/page.css?inline'
import type { Stage } from '../page/stage.ts'
import { Pins } from './Pins.tsx'
import { scoped } from './scoped.ts'
import { onlyLook, stageOf } from './table.ts'

/** the ocean and the island look the same as on the Build page, so they take their css from there */
const STYLE = scoped(css, '.only')

export interface Looked { walking?: boolean; click?: (x: number, y: number) => void; /** what lies on the picture and moves with it */ pins?: ReactNode; stopped?: () => void; /** what lies over the picture: left, top, right and bottom */ covered?: [number, number, number, number] }

/** an island out of blocks that somebody only looks at. Thor can walk on it */
export function Blocks({ text, map, walking = false, click, pins, stopped, covered }: Looked & { text: string; map: { slug: string; title: string } }) {
  const canvas = useRef<HTMLCanvasElement>(null), sea = useRef<HTMLDivElement>(null), [stage, setStage] = useState<Stage>(), on = useRef(click), off = useRef(stopped)
  on.current = click
  off.current = stopped
  useEffect(() => {
    const s = stageOf(canvas.current!, sea.current!, text, map, covered)
    let was = false
    onlyLook(s, (x, y) => on.current?.(x, y))
    // with the pencil in the hand nothing lights up under the mouse, and a press never gets as far as drawing
    s.pick({ tool: 'land' })
    // Escape stops the walk in there, and the button out here has to know
    s.changed = () => { if (was && !s.view.thor) off.current?.(); was = !!s.view.thor }
    setStage(s)
    Object.assign(window, { mapvis: s })
    return () => s.end()
  }, [text])
  useEffect(() => { if (stage && walking !== !!stage.view.thor) stage.walk() }, [stage, walking])
  return (
    <>
      <div className="only" style={{ height: '100%' }}><style>{STYLE}</style><div className="page"><div className="sea" ref={sea}><i /><i /></div><canvas ref={canvas} /></div></div>
      {stage && <Pins view={stage.view}>{pins}</Pins>}
    </>
  )
}
