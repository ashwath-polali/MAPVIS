import type { Block } from '../blocks/plan.ts'

/** a thing somebody picked on another page. it hangs on his mouse as soon as the Build page is there */
export interface InHand { id: string; name: string; blocks: Block[] }

const KEY = 'mapvis.hand'
export const inHand = (t: InHand) => sessionStorage.setItem(KEY, JSON.stringify(t))
export function fromHand(): InHand | null {
  const t = sessionStorage.getItem(KEY)
  sessionStorage.removeItem(KEY)
  return t ? (JSON.parse(t) as InHand) : null
}
