import type { Spot } from '../../server/client.ts'
import { stripIn } from '../paint/moves.ts'
import type { Here } from './Here.tsx'

// a painted thing that moves all day on the island. the islands of the game have those in their map: a line in assets.json, with all of its pictures on the same sheet as the host's.
// so the game plays it by itself, and nobody has to write python for it

/** how many pictures a second. a minigame shows twelve */
export const SPEEDS: [string, number][] = [['Slow', 5], ['Normal', 8], ['Fast', 12]]
export const NORMAL = 8
const /** seconds it stands still when it only moves now and then */ BREAK = 2.5
/** how tall people are in the pictures of a game, and how tall they are on an island next to the height a map gives Thor. the game makes a thing as big as that says */
const IN_A_GAME = 67, PERSON = 0.77

type Files = Record<string, { sha: string } | undefined>
type Rect = [number, number, number, number]
export type Sheet = { w: number; h: number; frames: Record<string, Rect> }
/** a line of assets.json. at is only there for the ones out of here, and says whose spot it is. the game doesn't look at it */
export type Asset = { id: string; at?: string; frames?: string[]; framesAt?: Rect[] } & Record<string, unknown>
export type Assets = { assets?: Asset[]; atlas?: string } & Record<string, unknown>

/** the file with the pictures of a move */
export function stripOf(files: Files, here: Here | undefined): { file: string; many: number; sha: string } | null {
  if (!here?.thing || !here.plays) return null
  for (const [file, f] of Object.entries(files)) { const s = f && stripIn(file); if (s && s.key === `${here.thing}-${here.plays}`) return { file, many: s.many, sha: f.sha } }
  return null
}
/** a move that somebody took away on Paint isn't one any more, so then it's a thing that stands still again */
export const asNow = (files: Files, here: Here | undefined): Here | undefined => {
  if (!here?.plays || stripOf(files, here)) return here
  const { plays: _, fps: __, rests: ___, ...still } = here
  return still
}

const hereOf = (q: Spot) => q.meta?.here as Here | undefined
export const nameOf = (h: Here) => h.who ?? h.thing ?? ''
/** a name can only be there once, so the second one of the same gets a number */
export const nameIn = (here: Here, before: Here[]) => { const own = nameOf(here), n = before.filter((h) => nameOf(h) === own).length; return n ? `${own}-${n + 1}` : own }

export interface Mover { id: string; at: string; x: number; y: number; fps: number; rests: boolean; hidden: boolean; still: string; file: string; many: number; sha: string }
/** everything that moves all day, in the order of the spots */
export function movers(spots: Spot[], files: Files): Mover[] {
  const all = spots.flatMap((q) => { const here = hereOf(q); return here ? [{ q, here }] : [] })
  return all.flatMap(({ q, here }, i) => {
    const strip = stripOf(files, here), still = `art/${here.thing}.png`
    return strip ? [{ id: nameIn(here, all.slice(0, i).map((b) => b.here)), at: q.name, x: q.x, y: q.y, fps: here.fps ?? NORMAL, rests: !!here.rests && !!files[still], hidden: !!here.hidden, still, ...strip, sha: `${strip.sha} ${(here.rests && files[still]?.sha) || ''}`.trim() }] : []
  })
}

type Size = [number, number]
/** one picture that goes onto the sheet: the file it's from, which one of how many in there, and where it goes */
export type Cut = { from: string; n: number; many: number; to: Rect; name: string }
const MOST = 2048

/**
 * the same map with these things in it. everybody else stays exactly where he was, on the map and on the sheet, and the new pictures come under theirs.
 * size is how big a picture of each file is, tall is the height the map gives Thor, and up says how much further down something goes when it stands on a table
 */
export function laid(had: Assets | null, sheet: Sheet, all: Mover[], size: (file: string) => Size, tall: number, up: (x: number, y: number) => number): { assets: Assets; sheet: Sheet; cuts: Cut[]; gone: string[]; /** how much of the old sheet stays */ keeps: Size } {
  const old = (had?.assets ?? []).filter((a) => a.at), others = (had?.assets ?? []).filter((a) => !a.at), mine = (f: string) => old.some((a) => f.startsWith(`assets/${a.id}/`))
  const were = Object.entries(sheet.frames), theirs = were.filter(([f]) => !mine(f)), own = were.filter(([f]) => mine(f)), high = own.length ? Math.min(...own.map(([, r]) => r[1])) - 1 : sheet.h
  const wide = own.length ? Math.max(0, ...theirs.map(([, [x, , w]]) => x + w + 1)) : sheet.w, scale = Math.round(((tall * PERSON) / IN_A_GAME) * 1e4) / 1e4
  let x = 1, y = high + 1, row = 0, w = wide
  const put = ([a, b]: Size): Rect => {
    if (x > 1 && x + a + 1 > MOST) [x, y, row] = [1, y + row + 1, 0]
    const at: Rect = [x, y, a, b]
    x += a + 1
    row = Math.max(row, b)
    w = Math.max(w, x)
    return at
  }
  const cuts: Cut[] = [], frames = Object.fromEntries(theirs), taken = new Set(others.map((a) => a.id)), out = all.map((m): Asset => {
    let id = m.id
    while (taken.has(id)) id += '-2'
    taken.add(id)
    const cut = (from: string, n: number, many: number, name: string) => { const c = { from, n, many, name: `assets/${id}/${name}.png`, to: put(size(from)) }; cuts.push(c); frames[c.name] = c.to; return c.name }
    // while it waits it's the still picture, over and over, the way the other islands have it
    const waits = m.rests ? Array<string>(Math.round(m.fps * BREAK)).fill(cut(m.still, 0, 1, 'still')) : [], names = [...waits, ...Array.from({ length: m.many }, (_, n) => cut(m.file, n, m.many, String(n)))], z = up(m.x, m.y)
    return { id, group: 'props', at: m.at, made: m.sha, frames: names, fps: m.fps, x: m.x, y: m.y, scale, scaleX: scale, scaleY: scale, rot: 0, flipX: false, flipY: false, ...(z > 0 && { z }), ...(m.hidden && { hidden: true }), framesAt: names.map((n) => frames[n]) }
  })
  const files = new Set(cuts.map((c) => c.name)), before = new Set(old.flatMap((a) => a.frames ?? []))
  return {
    assets: { ...had, assets: [...others, ...out], ...((others.length || out.length || had?.atlas) && { atlas: had?.atlas ?? 'atlas.png' }) }, cuts, gone: [...before].filter((f) => !files.has(f)), keeps: [wide, high],
    sheet: { ...sheet, w: Math.max(1, w), h: cuts.length ? y + row + 1 : Math.max(1, high), frames },
  }
}

const picture = async (b: Blob, w?: number, h?: number) => {
  const img = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = Object.assign(document.createElement('canvas'), { width: w ?? img.width, height: h ?? img.height })
  c.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0)
  return c
}
const png = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture')))))
const reds = async (b: Blob | null) => { if (!b) return null; const c = await picture(b), d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; return { w: c.width, of: (x: number, y: number) => d[(y * c.width + x) * 4] ?? 0 } }

/** the files of the map that have to change, so what moves on the page moves in the game too. null when it's all right already. made are the ones python has just written */
export async function moving(file: (name: string) => Promise<Blob | null>, files: Files, spots: Spot[], made: Record<string, Blob> = {}): Promise<Record<string, string | Blob | null> | null> {
  const get = async (n: string) => made[n] ?? (await file(n)), json = async <T>(n: string): Promise<T | null> => { const b = await get(n); return b ? (JSON.parse(await b.text()) as T) : null }
  const all = movers(spots, files), had = await json<Assets>('map/assets.json')
  if (!all.length && !had?.assets?.some((a) => a.at)) return null
  const info = await json<{ character?: { heightPx?: number }; occluders?: { id: number; baseline: number }[] }>('map/map.json')
  // nobody knows the floor yet, and python writes all of it in a moment
  if (!info) return null
  const pics = new Map<string, HTMLCanvasElement>()
  for (const n of new Set(all.flatMap((m) => [m.file, ...(m.rests ? [m.still] : [])]))) { const b = await file(n); if (!b) return null; pics.set(n, await picture(b)) }
  const [floor, hides, was, json_] = await Promise.all([get('map/levels.png').then(reds), get('map/occluders.png').then(reds), get('map/atlas.png'), json<Sheet>('map/atlas.json')]), old = was && (await picture(was))
  const under = (x: number, y: number) => Math.max(y, ...[[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]].map(([a, b]) => { const id = hides?.of(x + a, y + b); return (id && info.occluders?.find((o) => o.id === id)?.baseline) || 0 }))
  const many = Object.fromEntries(all.map((m) => [m.file, m.many])), size = (f: string): Size => [Math.floor(pics.get(f)!.width / (many[f] ?? 1)), pics.get(f)!.height]
  const got = laid(had, { frames: {}, ...json_, w: old?.width ?? 0, h: old?.height ?? 0 }, all, size, info.character?.heightPx ?? 27, (x, y) => { const down = floor?.of(x, y) ? 0 : under(x, y) - y; return down > 0 ? down + 1 : 0 })
  if (JSON.stringify(got.assets) === JSON.stringify(had)) return null
  const c = Object.assign(document.createElement('canvas'), { width: got.sheet.w, height: got.sheet.h }), ctx = c.getContext('2d')!, out: Record<string, string | Blob | null> = Object.fromEntries(got.gone.map((f) => [`map/${f}`, null]))
  if (old && got.keeps[0] && got.keeps[1]) ctx.drawImage(old, 0, 0, got.keeps[0], got.keeps[1], 0, 0, got.keeps[0], got.keeps[1])
  for (const { from, n, name, to: [x, y, w, h] } of got.cuts) {
    const one = Object.assign(document.createElement('canvas'), { width: w, height: h })
    one.getContext('2d')!.drawImage(pics.get(from)!, -n * w, 0)
    ctx.drawImage(one, x, y)
    out[`map/${name}`] = await png(one)
  }
  return { ...out, 'map/assets.json': `${JSON.stringify(got.assets, null, 2)}\n`, 'map/atlas.json': `${JSON.stringify(got.sheet)}\n`, 'map/atlas.png': await png(c) }
}

/** the pictures of a move, to show it on the page */
export interface Film { strip: HTMLCanvasElement; many: number; fps: number; rests: boolean }
export async function filmOf(files: Files, here: Here, file: (name: string) => Promise<Blob | null>): Promise<Film | null> {
  const is = stripOf(files, here), b = is && (await file(is.file))
  return b ? { strip: await picture(b), many: is.many, fps: here.fps ?? NORMAL, rests: !!here.rests } : null
}
/** which picture it is after t seconds. null is the still one, while it takes a break */
export function frameAt({ many, fps, rests }: Film, t: number): number | null {
  const waits = rests ? Math.round(fps * BREAK) : 0, n = Math.floor(t * fps) % (waits + many)
  return n < waits ? null : n - waits
}
