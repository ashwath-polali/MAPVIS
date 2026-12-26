import type { Dice } from '../draw/dice.ts'
import type { Named } from '../draw/ground.ts'
import type { Floor } from '../draw/joins.ts'
import type { Line } from '../draw/lines.ts'
import type { Pen } from '../draw/pen.ts'

/** one thing while it gets drawn, and what is left of it for the walk */
export interface Stand {
  pen: Pen
  dice: Dice
  floor: Floor
  b: Named
  x: number
  y: number
  z: number
  /** it stands on something else or hangs over his head, so he walks under it */
  up: boolean
  /** where it stops him */
  solid: Line[]
  /** a roof over his head */
  over: Line[]
}

export type Draw = (t: Stand) => void

/** he's two blocks tall, so a part that starts lower than this stops him */
export const HEAD = 1.9

export const hold = (t: Stand, p: Line) => {
  if (t.up) t.over.push(p)
  else if (t.b.solid ?? true) t.solid.push(p)
}
export const holdBox = (t: Stand, x0: number, y0: number, x1: number, y1: number) => hold(t, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
