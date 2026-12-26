import type { Full } from '../../server/client.ts'
import { cutout } from '../blocks/cutout.ts'
import { STEP } from '../blocks/draw/space.ts'
import { sheetOf } from '../finish/game/Draw.tsx'
import type { Kept } from '../page/kept.ts'

/** a sheet of Draw it is never wider or higher than this */
const MOST = 96
const made = new Map<string, Promise<Kept | null>>()

/** the pictures of the game that can stand on the island too. the place and the single pictures of something that moves can't */
export const artOf = (files: Full['files']) => Object.entries(files).filter(([n]) => /^art\/[^/]+\.png$/.test(n) && n !== 'art/stage.png' && !/-\d+\.png$/.test(n))

/** what somebody drew on Game, as things for the shelf on Build. a pixel of it is as big as a pixel of the island */
export async function drawnOnGame(files: Full['files'], file: (name: string) => Promise<Blob | null | undefined>): Promise<Kept[]> {
  const all = await Promise.all(artOf(files).map(([n, { sha }]) => {
    if (!made.has(sha)) made.set(sha, (async () => {
      const b = await file(n)
      if (!b) return null
      const p = await createImageBitmap(b), k = Math.max(1, p.width / MOST, p.height / MOST), [w, h] = [p.width, p.height].map((v) => Math.max(1, Math.round(v / k))), c = Object.assign(document.createElement('canvas'), { width: p.width, height: p.height })
      c.getContext('2d')!.drawImage(p, 0, 0)
      const { cells, colors } = sheetOf(c, w, h), name = n.slice(4, -4).replaceAll(/[_-]/g, ' '), block = cutout(cells, w, h, colors, [0, 0], name, STEP)
      return block && { id: `art ${sha}`, name, blocks: [block] }
    })().catch(() => null))
    return made.get(sha)!
  }))
  return all.filter((k): k is Kept => !!k)
}
