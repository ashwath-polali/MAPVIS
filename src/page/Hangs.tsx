import type { Hands } from '../blocks/hands.ts'
import type { Block } from '../blocks/plan.ts'
import { Yes } from '../ui/pro.tsx'

/** every piece of a shape hangs, or none does. Thor never bumps into what hangs, and nobody stands on it */
export function hung(b: Block, on: boolean): Block {
  const { solid: _s, walk: _w, ...rest } = b, parts = b.parts?.map(({ hangs: _h, ...p }) => (on ? { ...p, hangs: true } : p))
  return on ? { ...rest, solid: false, parts } : { ...rest, ...(b.walk && { walk: true }), parts }
}
/** and a shape with its shadow or without */
export const shaded = (b: Block, on: boolean): Block => ({ ...b, parts: b.parts?.map(({ shadow: _s, ...p }) => (on ? p : { ...p, shadow: false })) })

/** cloth, a net or a flag, and something so tall that its shadow would lie over everything. one shape or many at once */
export function Hangs({ hands }: { hands: Hands }) {
  const { plan, chosen } = hands, all = chosen.map((i) => plan.blocks[i])
  if (!all.length || !all.every((b) => b.kind === 'model' && !b.hole && b.parts?.length)) return null
  const every = (is: (p: NonNullable<Block['parts']>[number]) => boolean) => all.every((b) => b.parts!.every(is)), set = (to: (b: Block) => Block) => hands.replan({ ...plan, blocks: plan.blocks.map((b, i) => (chosen.includes(i) ? to(b) : b)) })
  const hangs = every((p) => !!p.hangs), shadow = every((p) => p.shadow !== false)
  return (
    <>
      <Yes name="It hangs" tip="It sways, and Thor walks under it" on={hangs} set={(on) => set((b) => hung(b, on))} />
      <Yes name="It has a shadow" on={shadow} set={(on) => set((b) => shaded(b, on))} />
    </>
  )
}
