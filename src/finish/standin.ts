import { cutOf } from './Here.tsx'
import type { IslandPage } from '../app/island.ts'
import CAST from './cast.json'

// an island without a host is empty in the game, and a painting of him takes a yes. so one of the students stands there until then, the same one every time

/** which one of them. what the idea says about the host decides if it's a boy or a girl */
export function whoStands(id: string, looks = ''): string {
  const she = /\b(she|her|woman|girl|lady|mrs|ms|queen|grandma|mother)\b/i.test(looks), he = /\b(he|his|him|man|boy|guy|mr|king|grandpa|father)\b/i.test(looks), all = CAST.students.filter((n) => she === he || n.startsWith(she ? 'girl' : 'boy'))
  let h = 7
  for (const c of id) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0
  return all[h % all.length]
}

/** his picture, on the same paper a painted one has. null on a computer without the pictures of the game */
export async function standIn(who: string, file: IslandPage['file']): Promise<Blob | null> {
  const cut = await cutOf({ who }, file).catch(() => null)
  if (!cut) return null
  const c = Object.assign(document.createElement('canvas'), { width: 80, height: 80 })
  c.getContext('2d')!.drawImage(cut.pic, (80 - cut.pic.width) >> 1, 74 - cut.pic.height)
  return new Promise((ok) => c.toBlob(ok, 'image/png'))
}
