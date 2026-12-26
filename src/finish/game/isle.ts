import { isHole } from '../../blocks/holes.ts'
import type { Small } from '../../blocks/helper.ts'
import { called, treeOf, type Node } from '../../blocks/groups.ts'
import { shifted } from '../../blocks/moved.ts'
import { FLOORS, LAID, LINKS, type Block, type Plan } from '../../blocks/plan.ts'
import { grown } from '../../blocks/resized.ts'
import { middleOf } from '../../blocks/turn.ts'
import { bareName } from '../../blocks/names.ts'

// whatever somebody built or drew on his island is a picture for the game too

export interface Piece { name: string; blocks: Block[] }
const GROUND = new Set([...FLOORS, ...LAID, ...LINKS])
/** more than that is half an island and not a thing */
const MOST = 160

/** everything on the island that could stand in a game. groups come first, because they're what somebody made himself */
export function pieces(plan: Pick<Plan, 'blocks' | 'groups'>): Piece[] {
  const groups: Piece[] = [], loose: Piece[] = [], had = new Set<string>()
  const put = (list: Piece[], name: string, which: number[]) => {
    const blocks = which.map((i) => plan.blocks[i]).filter((b) => !GROUND.has(b.kind) && !(b.kind === 'model' && !b.parts?.length && !b.art)), key = bareName(name).toLowerCase()
    if (!blocks.length || blocks.length > MOST || had.has(key)) return
    had.add(key)
    list.push({ name: bareName(name), blocks })
  }
  const go = (all: Node[]) => {
    for (const n of all) if (n.group) put(groups, n.name, n.blocks)
    for (const n of all) if (!n.group && !isHole(plan.blocks[n.block!])) put(loose, called(plan.blocks[n.block!]), [n.block!])
    for (const n of all) if (n.group) go(n.inside)
  }
  go(treeOf(plan as Plan))
  return [...groups, ...loose]
}

let helper: Worker | undefined, count = 0
const waits = new Map<string, (s: Small) => void>()
const small = (blocks: Block[]) => new Promise<Small>((done) => {
  if (!helper) {
    helper = new Worker(new URL('../../blocks/helper.ts', import.meta.url), { type: 'module' })
    helper.onmessage = ({ data }: MessageEvent<Small>) => { waits.get(data.id)?.(data); waits.delete(data.id) }
  }
  const id = `game ${count++}`
  waits.set(id, done)
  helper.postMessage({ id, plan: { id: 'own', name: 'own', blocks, beach: false, rocks: false } })
})

/** next to Thor it's as big as on the island. he is one and a half times as tall in a game */
const LIKE = 1.5, WIDEST = 300, HIGHEST = 220, LEAST = 26
export const sizeFor = (w: number, h: number) => {
  const k = Math.max(LIKE, LEAST / Math.max(w, h))
  return Math.min(k, WIDEST / w, HIGHEST / h)
}

/** one thing of the island as a picture. it gets drawn bigger and not pulled bigger, so its pixels are the ones of the game */
export async function pictured(piece: Piece): Promise<HTMLCanvasElement | null> {
  const mids = piece.blocks.map(middleOf), [x, y] = [0, 1].map((i) => (Math.min(...mids.map((m) => m[i])) + Math.max(...mids.map((m) => m[i]))) / 2)
  const blocks = piece.blocks.map((b) => shifted(b, -x, -y)), first = await small(blocks), k = sizeFor(first.w, first.h), s = Math.abs(k - 1) < 0.08 ? first : await small(blocks.map((b) => grown(b, k, [0, 0])))
  // smoke and other thin air is nothing to put into a game
  let much = 0
  for (let i = 3; i < s.rgba.length; i += 4) if (s.rgba[i] > 127) much++
  if (s.w < 2 || s.h < 2 || much < 24) return null
  const c = Object.assign(document.createElement('canvas'), { width: s.w, height: s.h })
  c.getContext('2d', { willReadFrequently: true })!.putImageData(new ImageData(s.rgba, s.w, s.h), 0, 0)
  return c
}
