import type { Row } from './db.ts'
import { broken, No } from './no.ts'
import { sizeOf } from './png.ts'
import type { Site } from './site.ts'
import { sha256 } from './vault.ts'

/** the files of a map or a thing: what each is called, the sha256 of what's in it, and how many bytes */
export type Sheet = Record<string, [string, number]>

export const KINDS: Record<string, string> = { json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', png: 'image/png', webp: 'image/webp', py: 'text/plain; charset=utf-8' }
// the names are the ones in an island's folder in the repo. up to three folders deep, because old maps have those. a thing can be called "brass light", so a space in the middle is fine
const PART = '[a-z0-9](?:[a-z0-9 _-]{0,62}[a-z0-9_-])?', NAME = new RegExp(`^(?:(?:${PART}\\/){0,3}${PART}\\.(json|txt|png|webp)|code\\/[A-Za-z_]\\w{0,60}\\.py)$`)
const MOST_EACH: Record<string, number> = { json: 1_500_000, txt: 100_000, py: 500_000, png: 3_100_000, webp: 3_100_000 }
/** a ball that rolls over a whole field is two hundred pictures, and baseball has seventeen films like that */
const MOST_FILES = 5000
const MOST_BYTES = 40 * 1024 * 1024
/** the games of an island: what they are, a copy of their code to read and a picture of each. they come out of the repo and never go back there */
export const GAMES = /^(games\.json$|code\/|games\/)/
export const withoutGames = (sheet: Sheet): Sheet => Object.fromEntries(Object.entries(sheet).filter(([n]) => !GAMES.test(n)))
/** what stays in mapvis when a map gets copied into the repo or into the game. idea.json says who told somebody a fact */
export const OURS = /^(small\.|guide\.|idea\.|drafts\/|tool\/|things\/|games\.json$|code\/|games\/)/
/** what a map keeps when the game brings a newer one of it. the game never says anything about its drawing, and not always something about its ground */
export const HIS = new RegExp(`${OURS.source}|^(plan|island)\\.json$`)

export const ending = (name: string) => name.slice(name.lastIndexOf('.') + 1)

export function rightName(name: string) {
  if (!NAME.test(name)) throw new No(422, 'name', `A file can't be called "${name.slice(0, 80)}". Use small letters, numbers, spaces, - and _, and it has to end in .json, .txt, .png or .webp.`)
  return name
}

/** what came with a request, looked at before anybody trusts it */
export function given(name: string, v: unknown): Buffer {
  rightName(name)
  const b64 = (v as { b64?: unknown } | null)?.b64, end = ending(name)
  let b: Buffer
  if (typeof v === 'string') b = Buffer.from(v, 'utf8')
  else if (typeof b64 === 'string') b = Buffer.from(b64.replace(/^data:[\w/+.-]+;base64,/, ''), 'base64')
  else throw broken(`${name} has to be text or { b64: ... }.`)
  if (b.length > MOST_EACH[end]) throw new No(413, 'big', `${name} is too big. The most is ${(MOST_EACH[end] / 1e6).toFixed(1)} MB.`)
  if (!b.length) throw new No(422, 'empty', `${name} is empty.`)
  // the paintings of a finished island lie locked in the islands repo, because everybody can read that one
  if (b.toString('latin1', 0, 8) === 'BLHS Art') throw new No(422, 'locked', `${name} is locked. Open the island first, that's npm run island open in the game's repo.`)
  if (end === 'png') {
    const s = sizeOf(b)
    if (!s) throw new No(422, 'file', `${name} isn't a png.`)
    if (s.w > 4096 || s.h > 4096) throw new No(422, 'file', `${name} is ${s.w} by ${s.h}, and 4096 is the most.`)
  } else if (end === 'webp') {
    if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') throw new No(422, 'file', `${name} isn't a webp.`)
  } else {
    const text = b.toString('utf8')
    if (text.includes('\0') || text.includes('\ufffd')) throw new No(422, 'file', `${name} isn't text.`)
    if (end === 'json') try { JSON.parse(text) } catch { throw new No(422, 'file', `${name} isn't json, so nobody could read it later.`) }
  }
  return b
}

export interface Brought { name: string; body: Buffer; sha: string }
export const bring = (name: string, v: unknown): Brought => { const body = given(name, v); return { name, body, sha: sha256(body) } }

export function fits(sheet: Sheet) {
  const all = Object.values(sheet)
  if (all.length > MOST_FILES) throw new No(413, 'big', `That's ${all.length} files, and ${MOST_FILES} is the most.`)
  if (all.reduce((n, [, b]) => n + b, 0) > MOST_BYTES) throw new No(413, 'big', 'All the files together are more than 40 MB, and that is the most.')
}

// ---- addresses that work without a cookie and without a question to the database ----

const DAY = 86_400_000, today = () => Math.floor(Date.now() / DAY)
/** a file has the same address for everybody for 30 days, or the browsers and the network would have to get every picture again every day */
const SAME = 30

/** an address for one file. nobody can guess one, and it works for 30 days longer than it's given out, because a page can lie open for a while */
export function address(site: Site, where: string, name: string, sha: string) {
  const file = `${where}/${sha}.${ending(name)}`, day = today() - (today() % SAME)
  return `/api/file/${file}?d=${day}&k=${site.vault.sign(`${file}:${day}`)}`
}

/** the key of the file in the storage, its kind and how many seconds the address is still good, or null when it was made up or is too old */
export function addressed(site: Site, rest: string, url: URL): { key: string; kind: string; left: number } | null {
  const day = Number(url.searchParams.get('d')), got = /^((?:maps|things)\/[0-9a-f-]{36}\/[0-9a-f]{64})\.(json|txt|png|webp|py)$/.exec(rest), left = Math.floor(((day + 2 * SAME) * DAY - Date.now()) / 1000)
  if (!got || !Number.isInteger(day) || left <= 0 || day > today() + 1) return null
  return site.vault.signed(`${rest}:${day}`, url.searchParams.get('k') ?? '') ? { key: got[1], kind: KINDS[got[2]], left } : null
}

export interface FileInfo { sha: string; bytes: number; url: string }
export const listed = (site: Site, where: string, sheet: Sheet): Record<string, FileInfo> =>
  Object.fromEntries(Object.entries(sheet).sort(([a], [b]) => (a < b ? -1 : 1)).map(([n, [sha, bytes]]) => [n, { sha, bytes, url: address(site, where, n, sha) }]))

// ---- the name of a map ----

// the game has maps of its own called this, and its tools ask for them by name
const TAKEN = new Set('hub panther-maw castaway beach home-sea harbor maw maw-east maw-west atc-1 atlas-1 bandstand-1 plaza-1 stadium-1 workshop-1 hello broken maw-demo starter new home join group play'.split(' '))

export const slugOf = (title: string) => title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^[-0-9]+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'island'
export const free = (slug: string) => !TAKEN.has(slug)

export function rightSlug(v: unknown): string {
  if (typeof v !== 'string' || !/^[a-z][a-z0-9-]{1,47}$/.test(v)) throw new No(422, 'slug', 'Python needs a simple name. Use small letters, numbers and -, and start with a letter.')
  if (!free(v)) throw new No(409, 'slug', `The game has an island called ${v} already.`)
  return v
}

/** a list the page sent, or a sentence about why it can't be one */
export function list(v: unknown, most: number, what: string): Row[] {
  if (!Array.isArray(v)) throw broken(`${what} didn't come as a list.`)
  if (v.length > most) throw new No(413, 'big', `${what} can have ${most} at most.`)
  return v
}
