import { mapvis, type Thing } from '../../server/client.ts'
import type { Block } from '../blocks/plan.ts'
import { keep, kept, type Kept } from '../page/kept.ts'

const got = new Map<string, Block[]>()

/** the blocks of a thing. every one gets loaded once */
export async function blocksOf(t: Thing): Promise<Block[] | null> {
  const f = t.files['thing.json'], old = f && got.get(f.sha)
  if (!f || old) return old ?? null
  const { blocks } = (await (await fetch(f.url)).json()) as { blocks: Block[] }
  got.set(f.sha, blocks)
  return blocks
}

/** everything somebody can build with again: what he kept, what his groups have, and what never got further than this browser */
export async function ownThings(): Promise<Kept[]> {
  const { things } = await mapvis.things(), all = await Promise.all(things.filter((t) => t.kind === 'shapes').map(async (t) => ({ id: t.id, name: t.name, blocks: await blocksOf(t).catch(() => null) })))
  const there = all.filter((k): k is Kept => !!k.blocks), known = new Set(there.map((k) => JSON.stringify(k.blocks)))
  return [...there, ...kept().filter((k) => !known.has(JSON.stringify(k.blocks)))]
}

/** it's in this browser first, so nothing is lost when the server can't be reached */
export async function keepThing(name: string, blocks: Block[]): Promise<Kept[]> {
  const [k, ...rest] = keep(name, blocks)
  try {
    await mapvis.makeThing({ name: k.name, what: '', kind: 'shapes', files: { 'thing.json': JSON.stringify({ blocks: k.blocks }) } })
    return await ownThings()
  } catch (e) {
    console.warn(e)
    return [k, ...rest]
  }
}
