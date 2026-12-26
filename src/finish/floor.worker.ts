import type { Spotted } from './engine/floor.js'
import { walkOver, type Pixels } from './legs.ts'

// the engine's own look at a finished floor. it takes a few seconds, so it has a worker of its own and nobody waits for it

/** the files of the map, by their names */
export type Walks = Record<'map.json' | 'scene.png' | 'levels.png', Blob> & { 'occluders.png'?: Blob }
/** broke is what went wrong with the walk itself. nobody knows anything about the floor then */
export type Walked = { wrong: Spotted[]; look: Spotted[]; ms: number; broke?: string }

/** the pixels exactly as they are in the file */
async function pixels(b: Blob): Promise<Pixels> {
  const img = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), { width, height } = img
  const c = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
  c.drawImage(img, 0, 0)
  return { width, height, data: c.getImageData(0, 0, width, height).data }
}

self.onmessage = async ({ data }: MessageEvent<Walks>) => {
  const t = performance.now(), files: Parameters<typeof walkOver>[0] = {}, tell = (w: Omit<Walked, 'ms'>) => (self as unknown as Worker).postMessage({ ...w, ms: performance.now() - t } satisfies Walked)
  try {
    for (const [n, b] of Object.entries(data)) if (b) files[n] = n.endsWith('.json') ? new Uint8Array(await b.arrayBuffer()) : await pixels(b)
    tell(await walkOver(files))
  } catch (e) {
    tell({ wrong: [], look: [], broke: String((e as Error)?.stack ?? e) })
  }
}
