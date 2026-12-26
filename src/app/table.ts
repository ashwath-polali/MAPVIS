import { read } from '../blocks/file.ts'
import { Hands } from '../blocks/hands.ts'
import type { Plan } from '../blocks/plan.ts'
import { Desk, EMPTY } from '../page/desk.ts'
import { Stage } from '../page/stage.ts'
import { newKey, Store, type Shelf } from '../page/store.ts'

/** nobody draws here, so the list of the drawing page stays empty */
function nowhere(): Shelf {
  const all = new Map<string, string>()
  return { getItem: (k) => all.get(k) ?? null, setItem: (k, v) => void all.set(k, v), removeItem: (k) => void all.delete(k) }
}

/** the ocean with an island on it, for somebody who only looks at it */
export function stageOf(canvas: HTMLCanvasElement, sea: HTMLElement, text: string, map: { slug: string; title: string }, covered?: [number, number, number, number]): Stage {
  const plan: Plan = { ...(text ? read(text) : EMPTY), id: map.slug, name: map.title, key: newKey() }, stage = new Stage(canvas, sea, new Desk(new Hands(plan), new Store(nowhere()), newKey()))
  stage.view.covered = covered ?? (innerHeight <= 760 ? [12, 64, 12, 72] : [12, 92, 12, 96])
  stage.view.fit()
  return stage
}

/** a drag moves the ocean, a click gives the spot, and nothing on the island can change */
export function onlyLook(stage: Stage, click?: (x: number, y: number) => void) {
  const { canvas, view, hands } = stage
  let from: [number, number, number, number] | null = null, far = 0
  hands.key = () => false
  const spot = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return view.toPaper((e.clientX - r.left) * view.dots, (e.clientY - r.top) * view.dots) }
  canvas.addEventListener('pointerdown', (e) => {
    e.stopImmediatePropagation()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    canvas.setPointerCapture(e.pointerId)
    from = [e.clientX, e.clientY, view.x, view.y]
    far = 0
  }, { capture: true })
  canvas.addEventListener('pointermove', (e) => {
    if (!from) return
    far = Math.max(far, Math.hypot(e.clientX - from[0], e.clientY - from[1]))
    if (far < 5) return
    view.x = from[2] - ((e.clientX - from[0]) * view.dots) / view.zoom
    view.y = from[3] - ((e.clientY - from[1]) * view.dots) / view.zoom
    stage.paintSoon()
  })
  canvas.addEventListener('pointerup', (e) => {
    if (from && far < 5 && !view.thor) click?.(...spot(e))
    from = null
  })
}
