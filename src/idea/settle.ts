import { near, PLACE, SHORE } from './isles.ts'

/** how far down (or up, below zero) the idea has to go so that every line of it lies inside of the dotted line, with this much water in between
    and nothing on top of a button. undefined means it's too much for letters of this size */
export function settle(text: HTMLElement, air: number): number | undefined {
  const bar = parseFloat(getComputedStyle(text).getPropertyValue('--bar')) || 0, z = near(PLACE.room!, bar), ox = innerWidth / 2 - PLACE.x * z, oy = (innerHeight + bar) / 2 - PLACE.y * z
  const shore = new Path2D(SHORE), pen = document.createElement('canvas').getContext('2d')!
  const inside = (x: number, y: number) => pen.isPointInPath(shore, (x - ox) / z, (y - oy) / z)

  // the letters themselves and not their boxes, because a box is wider than what's in it
  const lines: DOMRect[] = [...text.querySelectorAll('.ring')].map((e) => e.getBoundingClientRect()), walk = document.createTreeWalker(text, NodeFilter.SHOW_TEXT), range = document.createRange()
  while (walk.nextNode()) {
    range.selectNodeContents(walk.currentNode)
    lines.push(...range.getClientRects())
  }
  const taken = [...document.querySelectorAll('.then > *, .sent-back, .idea-say, .yes > *, .foot > *')].map((e) => e.getBoundingClientRect())
  const free = (r: DOMRect, by: number) => {
    const left = r.left - air, right = r.right + air, top = r.top + by - air / 3, bottom = r.bottom + by + air / 3
    return inside(left, top) && inside(right, top) && inside(left, bottom) && inside(right, bottom) && !taken.some((t) => t.left < right && t.right > left && t.top < bottom && t.bottom > top)
  }
  for (let by = 0; by <= innerHeight / 12; by += 4) for (const n of by ? [-by, by] : [0]) if (lines.every((r) => free(r, n))) return n
}
