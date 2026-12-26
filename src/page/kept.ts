import type { Block } from '../blocks/plan.ts'

/** things somebody made and kept. they stay in this browser */
export interface Kept { id: string; name: string; blocks: Block[] }

const THINGS = 'mapvis.things'
const get = <T,>(key: string, or: T): T => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? or
  } catch {
    return or
  }
}
const set = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {
    // a full browser only means that it isn't there next time
  }
}

export const kept = (): Kept[] => get<Kept[]>(THINGS, [])

/** the middle of the first block is where the mouse holds it */
export function keep(name: string, blocks: Block[]): Kept[] {
  const [x, y] = blocks[0]?.at ?? [0, 0], here = blocks.map((b) => {
    const { z: _z, ...rest } = b
    return { ...(b.z !== undefined && blocks.length === 1 ? rest : b), ...(b.at ? { at: [b.at[0] - x, b.at[1] - y] as [number, number] } : {}) }
  })
  // two things with the same name both stay
  const old = kept(), same = old.find((k) => JSON.stringify(k.blocks) === JSON.stringify(here))
  let own = name
  for (let n = 2; !same && old.some((k) => k.name === own); n++) own = `${name} ${n}`
  const all = same ? [same, ...old.filter((k) => k !== same)] : [{ id: `own ${own}`, name: own, blocks: here }, ...old]
  set(THINGS, all)
  return all
}
