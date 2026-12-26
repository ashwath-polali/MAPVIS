import { useEffect, useState } from 'react'
import { mapvis, type Card, type FileInfo } from '../../server/client.ts'
import { painted } from '../../server/gray.ts'
import { smallOf } from './small.ts'

const drawn = new Map<string, Promise<string | null>>(), looked = new Map<string, Promise<string | null>>()

/** the picture of an island out of its files. one without a small picture gets it drawn right here, once for every list, and it's null when nobody has drawn anything yet */
export function pictureIn(files: Record<string, FileInfo>): Promise<string | null> {
  if (files['small.webp']) return Promise.resolve(files['small.webp'].url)
  const painting = painted(files) || !files['plan.json'] ? files['map/scene.png'] : undefined, from = painting ?? files['plan.json']
  if (!from) return Promise.resolve(null)
  if (!drawn.has(from.sha)) drawn.set(from.sha, (async () => {
    const got = await (await fetch(from.url)).blob(), pic = await smallOf(painting ? got : null, painting ? null : await got.text())
    return pic && URL.createObjectURL(pic)
  })().catch(() => (drawn.delete(from.sha), null)))
  return drawn.get(from.sha)!
}

export function pictureOf(m: Card): Promise<string | null> {
  if (m.picture) return Promise.resolve(m.picture)
  const key = `${m.id} ${m.changed.at}`
  if (!looked.has(key)) looked.set(key, mapvis.map(m.id).then(({ map }) => pictureIn(map.files)).catch(() => (looked.delete(key), null)))
  return looked.get(key)!
}

/** undefined says that it's still coming */
export function usePicture(m: Card): string | null | undefined {
  const [pic, setPic] = useState<string | null>()
  useEffect(() => { let gone = false; void pictureOf(m).then((p) => gone || setPic(p)); return () => { gone = true } }, [m.id, m.picture, m.changed.at])
  return m.picture ?? pic
}
