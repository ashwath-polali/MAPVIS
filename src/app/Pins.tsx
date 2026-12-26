import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'

/** anything that shows a picture somebody can move around */
export interface Moves { paint(): void; toScreen(x: number, y: number): [number, number]; dots: number }

/** signs that stay on their spot of the island while it moves. every child has data-x and data-y in pixels of the picture */
export function Pins({ view, children }: { view: Moves; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const place = () => {
    for (const e of (box.current?.children ?? []) as Iterable<HTMLElement>) {
      const [x, y] = view.toScreen(Number(e.dataset.x), Number(e.dataset.y))
      e.style.transform = `translate(${Math.round(x / view.dots)}px, ${Math.round(y / view.dots)}px)`
    }
  }
  useEffect(() => {
    const { paint } = view
    view.paint = () => { paint.call(view); place() }
    return () => { view.paint = paint }
  }, [view])
  useLayoutEffect(place)
  return <div className="pins" ref={box}>{children}</div>
}
