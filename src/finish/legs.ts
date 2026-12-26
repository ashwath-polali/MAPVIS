import { mount, tryFloor, type Spotted } from './engine/floor.js'

export type Pixels = { width: number; height: number; data: Uint8ClampedArray | Uint8Array }

/** he walks over all of a finished floor with the walking of the game. files are the ones in the folder of a map, and a picture is its pixels */
export async function walkOver(files: Record<string, Uint8Array | Pixels>): Promise<{ wrong: Spotted[]; look: Spotted[] }> {
  const at = (p: string) => files[p.replace('/map/', '')]
  mount({ readFile: at, analyzePath: (p) => ({ exists: !!at(p) }) }, { read: (p) => p as unknown as Pixels })
  const { wrong, look } = await tryFloor('/map', null, { every: 6, clicks: 60 })
  return { wrong, look }
}
