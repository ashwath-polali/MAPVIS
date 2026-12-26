import type { Small } from '../blocks/helper.ts'
import type { Block } from '../blocks/plan.ts'
import { shifted } from '../blocks/moved.ts'
import { middleOf } from '../blocks/turn.ts'

/** small pictures of what's on the island. a thing that only moved or got another name keeps its own, and all new ones of a moment go to the helper together */
const known = new Map<string, string>(), keys = new WeakMap<Block, string>(), waits = new Map<string, { blocks: Block[]; told: (() => void)[] }>()
/** a number for each picture, because a group of big things would have a very long key */
const short = new Map<string, number>()
let going = false, helper: Worker | undefined

const bare = ({ name: _n, group: _g, answers: _a, hidden: _h, locked: _l, on: _o, z: _z, ...b }: Block): Block => b as Block
export function keyOf(blocks: Block[]): string {
  if (blocks.length > 1) {
    const [x, y] = middleOf(blocks[0])
    return blocks.slice(0, 60).map((b) => { const [u, v] = middleOf(b), key = keyOf([b]); if (!short.has(key)) short.set(key, short.size); return `${short.get(key)} ${Math.round((u - x) * 10)} ${Math.round((v - y) * 10)} ${b.on ?? ''} ${b.z ?? ''}` }).join()
  }
  const [b] = blocks, old = keys.get(b)
  if (old) return old
  const [x, y] = middleOf(b), key = JSON.stringify(shifted(bare(b), -x, -y))
  keys.set(b, key)
  return key
}
/** the picture, or nothing yet. `told` runs when it's there */
export function thumb(blocks: Block[], told: () => void): string | undefined {
  const key = keyOf(blocks), had = known.get(key)
  if (had !== undefined) return had
  const w = waits.get(key)
  if (w) w.told.push(told)
  else waits.set(key, { blocks: (blocks.length > 1 ? blocks : [bare(blocks[0])]).map((b) => (b.hole ? { ...b, hole: undefined } : b)), told: [told] })
  if (!going) going = true, setTimeout(work, 60)
  return undefined
}
function work() {
  const all = [...waits].slice(0, 80)
  if (!all.length) return void (going = false)
  let left = all.length
  helper ??= new Worker(new URL('../blocks/helper.ts', import.meta.url), { type: 'module' })
  helper.onmessage = ({ data: p }: MessageEvent<Small>) => {
    const key = p.id, w = waits.get(key)
    waits.delete(key)
    const c = document.createElement('canvas')
    Object.assign(c, { width: p.w || 1, height: p.h || 1 })
    if (p.w) c.getContext('2d', { willReadFrequently: true })!.putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0)
    if (known.size > 600) known.clear()
    known.set(key, c.toDataURL())
    w?.told.forEach((f) => f())
    if (!--left) work()
  }
  // every one of them is the same island for the helper, so it only works out the rocks and waves once
  for (const [key, { blocks }] of all) helper.postMessage({ id: key, plan: { id: 'own', name: 'own', blocks, beach: false, rocks: false } })
}
