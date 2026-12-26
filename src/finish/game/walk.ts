// Thor on the screen of a minigame, by the same rules as the game: Actor.move, Game._blocked and Game._walk_about in minigame.py
import type { Area, Thing } from './kept.ts'

/** how wide his feet are for a wall, and how far he goes in a second when nobody says anything else */
export const FEET = 16, SPEED = 150
export const STEP = 1 / 60
const SLANT = 0.7071

export type Room = { floor: Area; walls: Area[] }

export function blocked({ floor, walls }: Room, x: number, y: number, half = FEET / 2): boolean {
  if (x - half < floor.x || x + half > floor.x + floor.w || y < floor.y || y > floor.y + floor.h) return true
  return walls.some((w) => x + half > w.x && x - half < w.x + w.w && y > w.y && y < w.y + w.h)
}

/** one step with the arrow keys. he slides along a wall, because right and down are tried on their own */
export function step(room: Room, at: { x: number; y: number }, dx: number, dy: number, speed = SPEED, dt = STEP): { x: number; y: number; hit: boolean } {
  let far = speed * dt, { x, y } = at, hit = false
  if (dx && dy) far *= SLANT
  if (dx) { if (blocked(room, x + dx * far, y)) hit = true; else x += dx * far }
  if (dy) { if (blocked(room, x, y + dy * far)) hit = true; else y += dy * far }
  return { x, y, hit }
}

/** what's wrong with where he starts, in a few words. he couldn't take a single step */
export function stuck(room: Room, thor: Pick<Thing, 'x' | 'y'> | undefined): string {
  if (!thor) return ''
  const { floor, walls } = room, half = FEET / 2
  if (thor.x - half < floor.x || thor.x + half > floor.x + floor.w || thor.y < floor.y || thor.y > floor.y + floor.h) return "Thor isn't on the floor."
  return walls.some((w) => thor.x + half > w.x && thor.x - half < w.x + w.w && thor.y > w.y && thor.y < w.y + w.h) ? 'Thor stands in a wall.' : ''
}
