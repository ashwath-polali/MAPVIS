import { takenOut, wordsOn } from './back.ts'
import { OTHER, WAYS, type Kind } from './orders.ts'
import { alone, cleaned, flipped, framed, hard, piece, tight, whole, Bad } from './cut.ts'
import type { Said } from './extra.ts'
import { cutOut, dried, fileOf, imageOf, pixOf, smaller, type Pix } from './pics.ts'
import { strip, stripIn } from './moves.ts'
import { darker, skinOf } from './skin.ts'
import type { Job } from '../../server/client.ts'

/** a trophy wider or taller than this doesn't fit in its place on the shelf */
export const SHELF: [number, number] = [48, 56]
/** a cover lies on this many pixels, and the window shows the 688 x 384 in the middle of it at most */
export const WIDE = 720, TALL = 400

/** a trophy nobody has earned yet: its shape in the dark. the little plate on its base stays, only dull */
export function unlit(p: Pix): Pix {
  const { width: w, height: h } = p, out = new ImageData(new Uint8ClampedArray(p.data), w, h), d = out.data, a = p.data
  for (let i = 0; i < d.length; i += 4) {
    const t = Math.min(1, (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / 255)
    d[i] = Math.floor(44 + 38 * t); d[i + 1] = Math.floor(22 + 22 * t); d[i + 2] = Math.floor(28 + 16 * t)
  }
  for (let y = Math.max(0, h - 9); y < h; y++) {
    const row = Array.from({ length: w }, (_, x) => (y * w + x) * 4).filter((i) => a[i] > 190 && a[i + 1] > 130 && a[i + 2] < 110)
    if (row.length > 7) for (const i of row) d.set([148, 98, 56, 255], i)
  }
  return out
}

/** the cover in its two halves. a painted one is as big as the window, so its edges go on the other way round for a few pixels. one that somebody cut out goes on by itself */
export function halves(p: Pix): [Pix, Pix] {
  const all = p.width === WIDE && p.height === TALL ? p : whole(p), side = (WIDE - all.width) / 2, top = (TALL - all.height) / 2, out = new ImageData(WIDE, TALL), turn = (n: number, most: number) => (n < 0 ? -1 - n : n >= most ? 2 * most - 1 - n : n)
  for (let y = 0; y < TALL; y++) for (let x = 0; x < WIDE; x++) { const i = (turn(y - top, all.height) * all.width + turn(x - side, all.width)) * 4; out.data.set(all.data.subarray(i, i + 4), (y * WIDE + x) * 4) }
  return [piece(out, 0, 0, WIDE / 2, TALL), piece(out, WIDE / 2, 0, WIDE / 2, TALL)]
}

/** the files of a cover, whoever painted it */
export async function coverFiles(p: Pix): Promise<Record<string, string | Blob>> {
  const [l, r] = halves(p), away = WIDE / 2 + (WIDE - 688) / 2, idle = [0, 8, 1500]
  return {
    'pictures/cover-left.webp': await fileOf(l, 'image/webp'), 'pictures/cover-right.webp': await fileOf(r, 'image/webp'),
    'cover.json': `${JSON.stringify({ shut: 420, open: 480, sounds: ['door_close', 'door_open'], bump: 2, pieces: [{ src: 'cover-left', at: [0, 0], from: [-away, 0], idle }, { src: 'cover-right', at: [WIDE / 2, 0], from: [away, 0], idle }] }, null, 1)}\n`,
  }
}

/** no picture in a map can be wider than this */
const WIDEST = 4096
/** a move turned into one long picture, with the name python knows it by. an older one of the same move goes away. files are the names of everything in the map */
export async function keepMove(job: Job, without: number[], files: string[]): Promise<Record<string, Blob | null>> {
  const { key, feet, ...how } = job.move!, s = strip(await Promise.all(job.pictures.map((p) => pixOf(p.url))), how, feet, { without }), name = `art/${key}-${s.many}.png`
  if (s.pix.width > WIDEST) throw new Bad('This one is too long for the game. Take out a few pictures.')
  return { ...Object.fromEntries(files.filter((f) => f !== name && stripIn(f)?.key === key).map((f) => [f, null])), [name]: await fileOf(imageOf(s.pix)) }
}

/** the files a painting turns into when somebody keeps it, with the names the island factory gives them */
export async function keep(kind: Kind, job: Job, pick: (part: string) => number, said: Said[string] = []): Promise<Record<string, string | Blob | null>> {
  const pics = job.pictures, one = pics[pick('')] ?? pics[0], out: Record<string, string | Blob | null> = {}, get = (url: string) => pixOf(url)
  if (!one) throw new Bad('Nothing came back.')
  if (kind === 'island') {
    // exactly what came back, only with his words on it, without shallow water and without what nobody drew and somebody took out, and what it was painted from. somebody can go on building, and the floor still has to be the one on the painting
    const came = await get(one.url), p = await takenOut(await wordsOn(came, job), job, said), dry = dried(p)
    out['drafts/island.png'] = dry || p !== came ? await fileOf(dry ?? p) : await fetch(one.url).then((r) => r.blob())
    out['drafts/island-small.png'] = await fileOf(smaller(tight(cutOut(p)), 120))
    for (const n of ['guide.png', 'guide.json', 'plan.json']) if (job.from[n]) out[`drafts/${n}`] = await fetch(job.from[n].url).then((r) => r.blob())
  } else if (kind === 'game') out['art/stage.png'] = await fileOf(whole(await get(one.url)))
  else if (kind === 'things') await Promise.all([...new Set(pics.map((p) => p.part))].map(async (part) => { const all = pics.filter((p) => p.part === part); const one_ = all[pick(part)] ?? all[0]; out[`art/${part}.png`] = await fileOf(imageOf(alone(await get(one_.url), !!one_.whole))) }))
  else if (kind === 'host') {
    // whoever breathes, waits and turns gets painted from these, so they all have the skin somebody chose
    const came = await Promise.all(pics.map((p) => get(p.url))), step = pick('skin'), skin = step > 0 ? skinOf(came[pics.findIndex((p) => p.part === 'south')] ?? came[0]) : null, all = framed(skin ? came.map((p) => imageOf(darker(p, skin, step))) : came)
    await Promise.all(pics.map(async (p, i) => { out[`drafts/host/${p.part}.png`] = await fileOf(hard(all[i])) }))
  } else if (kind === 'breathing') {
    // every second one, that's what somebody who stands in the game has. a side can also take the other one turned round, or the picture where they stand still,
    // and one that never came back stands still too
    await Promise.all(WAYS.flatMap((way) => [0, 2, 4, 6].map(async (n) => {
      const how = pick(way), p = (how !== 2 && pics.find((x) => x.part === `${how === 1 ? OTHER[way] : way}/${n}`)) || job.from[`drafts/host/${way}.png`], c = p && hard(await get(p.url))
      if (c) out[`drafts/host/breathing/${way}-${n / 2}.png`] = await fileOf(how === 1 ? flipped(c) : c)
    })))
  } else if (kind === 'busy') await Promise.all(pics.map(async (p, i) => { out[`drafts/host/busy-${String(i).padStart(2, '0')}.png`] = await fileOf(hard(await get(p.url))) }))
  else if (kind === 'face') {
    const p = await get(one.url), step = pick('skin'), skin = step > 0 ? skinOf(p, true) : null
    out['pictures/face.png'] = await fileOf(cleaned(skin ? imageOf(darker(p, skin, step)) : p))
  }
  else if (kind === 'cover') Object.assign(out, await coverFiles(await get(one.url)))
  else {
    const t = tight(cleaned(await get(one.url)))
    if (t.width > SHELF[0] || t.height > SHELF[1]) throw new Bad("This one doesn't fit on the shelf. Take another one.")
    out['pictures/trophy.png'] = await fileOf(t)
    out['pictures/trophy-dark.png'] = await fileOf(unlit(t))
  }
  return out
}
