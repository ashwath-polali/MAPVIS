import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { here, type Db } from './db.ts'
import type { Files } from './files.ts'
import { end, packed, unpacked } from './zip.ts'

// a folder with real islands in it can be brought back. a backup is one zip with the whole database and the names of all the pictures that belong to it. the pictures lie in the folder files, and as long as a backup
// needs one it stays there, so a backup is small and still complete

export const MOST = 14
const DAY = 24 * 60 * 60_000
/** what's next to the database and belongs to it. secret opens the keys for the painter */
const ALSO = ['secret', 'tables', 'game-key']

const inside = (folder: string) => path.join(folder, 'backups')
/** the names of the backups, the newest one first */
export const backups = (folder: string): string[] => (existsSync(inside(folder)) ? readdirSync(inside(folder)).filter((f) => /^\d{4}-\d\d-\d\d-\d{6}\.zip$/.test(f)).sort().reverse() : [])
const when = (d: Date) => `${d.getFullYear()}-${[d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')}-${[d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join('')}`
/** 2026-12-25-154000.zip was made on Dec 25 at 15:40 */
export const said = (name: string) => { const [y, m, d, t] = name.slice(0, -4).split('-'); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1]} ${+d}, ${y}, ${t.slice(0, 2)}:${t.slice(2, 4)}` }
const age = (name: string) => { const [y, m, d, t] = name.slice(0, -4).split('-').map(Number); return Date.now() - +new Date(y, m - 1, d, Math.floor(t / 10_000), Math.floor(t / 100) % 100, t % 100) }

/** every picture and every other file something in the database points at */
export async function needed(db: Pick<Db, 'many'>): Promise<Set<string>> {
  const all = await db.many<{ k: string }>(`select distinct 'maps/' || x.id || '/' || (f.value->>0) k from (select id, files from maps union all select map_id, files from versions union all select map_id, files from published) x, jsonb_each(x.files) f
    union select distinct 'maps/' || map_id || '/' || (p->>0) from paintings, jsonb_array_elements(files) p where map_id is not null
    union select distinct 'things/' || t.id || '/' || (f.value->>0) from things t, jsonb_each(t.files) f`)
  return new Set(all.map((r) => r.k))
}

const listOf = (folder: string, name: string): string[] => JSON.parse(unpacked(readFileSync(path.join(inside(folder), name)), ['files.json']).get('files.json')!.toString('utf8')).files

/** writes one, and gives back its name. whoever saves at the same moment waits until the database is copied. other has what's in there instead of the file next to the database */
export async function backup(folder: string, db: Db, now = new Date(), other: Record<string, Buffer> = {}): Promise<string> {
  const files = await needed(db), copy = Buffer.from(await (await db.copy!()).arrayBuffer())
  for (const k of await needed(db)) files.add(k)
  const counts = await db.one('select (select count(*) from maps where gone_at is null)::int maps, (select count(*) from maps where live is not null and gone_at is null)::int live, (select count(*) from users)::int people'), name = `${when(now)}.zip`
  const parts: [string, Buffer][] = [['database.tar', copy], ['files.json', Buffer.from(JSON.stringify({ ...counts, at: now.toISOString(), files: [...files].sort() }))], ...ALSO.filter((f) => other[f] || existsSync(path.join(folder, f))).map((f): [string, Buffer] => [f, other[f] ?? readFileSync(path.join(folder, f))])]
  const out: Buffer[] = [], lines: Buffer[] = []
  let at = 0
  for (const [n, b] of parts) { const p = packed(n, b, at, now); out.push(p.bytes); lines.push(p.line); at += p.bytes.length }
  mkdirSync(inside(folder), { recursive: true })
  const to = path.join(inside(folder), name)
  writeFileSync(`${to}.new`, Buffer.concat([...out, end(lines, at)]))
  // it only counts when it can be read again
  if (!unpacked(readFileSync(`${to}.new`)).get('database.tar')?.equals(copy)) throw new Error('The backup came out broken, so the old ones stay.')
  renameSync(`${to}.new`, to)
  held.delete(folder)
  return name
}

/** which ones are too many, out of a list with the newest one first. a day with a lot of them loses its older ones first, so the other days stay */
export function tooMany(all: string[], most = MOST): string[] {
  const gone: string[] = []
  for (let left = all; left.length > most; left = all.filter((n) => !gone.includes(n))) {
    const twice = left.filter((n, i) => i > 0 && left[i - 1].slice(0, 10) === n.slice(0, 10))
    gone.push(twice.at(-1) ?? left.at(-1)!)
  }
  return gone
}

export function thin(folder: string, most = MOST): string[] {
  const gone = tooMany(backups(folder), most)
  for (const n of gone) rmSync(path.join(inside(folder), n))
  if (gone.length) held.delete(folder)
  return gone
}

const held = new Map<string, Set<string>>()
/** everything a backup still needs */
export function keptBack(folder: string): Set<string> {
  if (!held.has(folder)) held.set(folder, new Set(backups(folder).flatMap((n) => listOf(folder, n))))
  return held.get(folder)!
}

/** the storage never throws away what a backup needs */
export const guarded = (files: Files, folder: string): Files => ({
  put: (key, body) => files.put(key, body), get: (key) => files.get(key), list: (prefix) => files.list(prefix), all: () => files.all(),
  async drop(keys) { const need = keptBack(folder); await files.drop(keys.filter((k) => !need.has(k))) },
})

/** the files no backup and nothing in the database needs. only when nobody else has the folder open, because a picture gets here before its island knows about it */
export async function sweep(folder: string, db: Db): Promise<number> {
  const need = await needed(db), kept = keptBack(folder), top = path.join(folder, 'files')
  let n = 0
  for (const kind of ['maps', 'things']) for (const id of existsSync(path.join(top, kind)) ? readdirSync(path.join(top, kind)) : []) {
    const at = path.join(top, kind, id)
    for (const f of readdirSync(at)) { const k = `${kind}/${id}/${f}`; if (!need.has(k) && !kept.has(k)) { rmSync(path.join(at, f), { force: true }); n++ } }
    if (!readdirSync(at).length) rmSync(at, { recursive: true, force: true })
  }
  return n
}

/** a new one when the last one is a day old */
export async function daily(folder: string, db: Db): Promise<string | null> {
  const [last] = backups(folder)
  if (last && age(last) < DAY) return null
  const name = await backup(folder, db)
  thin(folder)
  return name
}

/** right after a program let go of a folder Windows sometimes still says no */
async function moved(from: string, to: string) {
  for (let n = 0; ; n++) {
    try { return renameSync(from, to) } catch (e) { if (n >= 20) throw e }
    await new Promise((go) => setTimeout(go, 250))
  }
}

export interface Back { name: string; maps: number; people: number; /** pictures that belong to it and aren't there, or aren't what they were */ lost: string[]; /** where the database from before is now */ before: string | null }

/** puts a backup back. nobody may have the folder open. the database from before goes next to it, so this can be undone too. the name can also be a zip in another folder, and then its pictures come along */
export async function back(folder: string, name: string): Promise<Back> {
  const zip = path.isAbsolute(name) ? name : path.join(inside(folder), name), beside = path.join(path.dirname(zip), '..', 'files')
  const all = unpacked(readFileSync(zip)), copy = all.get('database.tar'), info = JSON.parse(all.get('files.json')!.toString('utf8'))
  if (!copy) throw new Error(`${name} has no database in it.`)
  // first it has to open somewhere else, and only then it takes the place of the one that's there
  const next = path.join(folder, 'database-next'), now = path.join(folder, 'database')
  rmSync(next, { recursive: true, force: true })
  const db = await here(next, new Blob([new Uint8Array(copy)])), n = await db.one('select (select count(*) from maps where gone_at is null)::int maps, (select count(*) from users)::int people')
  await db.close()
  let before: string | null = null
  if (existsSync(now)) {
    for (const old of readdirSync(folder).filter((f) => f.startsWith('database-before-'))) rmSync(path.join(folder, old), { recursive: true, force: true })
    before = path.join(folder, `database-before-${when(new Date())}`)
    await moved(now, before)
  }
  await moved(next, now)
  for (const f of ALSO) if (all.has(f)) writeFileSync(path.join(folder, f), all.get(f)!)
  // the pictures the pages show and the ones for the painter belong to no island, and they come too
  const show = ['style', 'show'].flatMap((d) => (existsSync(path.join(beside, d)) ? readdirSync(path.join(beside, d)).map((f) => `${d}/${f}`) : []))
  if (path.resolve(beside) !== path.resolve(folder, 'files')) for (const k of [...info.files as string[], ...show]) {
    const to = path.join(folder, 'files', ...k.split('/')), from = path.join(beside, ...k.split('/'))
    if (existsSync(to) || !existsSync(from)) continue
    mkdirSync(path.dirname(to), { recursive: true })
    copyFileSync(from, to)
  }
  const lost = (info.files as string[]).filter((k) => {
    const at = path.join(folder, 'files', ...k.split('/'))
    return !existsSync(at) || createHash('sha256').update(readFileSync(at)).digest('hex') !== k.slice(-64)
  })
  return { name: path.basename(zip), maps: n!.maps, people: n!.people, lost, before }
}

/** the list for the terminal */
export const shown = (folder: string) => backups(folder).map((n) => { const i = JSON.parse(unpacked(readFileSync(path.join(inside(folder), n)), ['files.json']).get('files.json')!.toString('utf8')); return `${n.slice(0, -4)}   ${said(n)}   ${i.maps} islands, ${i.people} ${i.people === 1 ? 'person' : 'people'}, ${(statSync(path.join(inside(folder), n)).size / 1e6).toFixed(1)} MB` })
