import { promisify } from 'node:util'
import { gunzip, gzip } from 'node:zlib'
import { needed, tooMany } from './backup.ts'
import type { Ask, Db } from './db.ts'
import type { Files, Found } from './files.ts'
import { still, take, type Whole } from './rows.ts'
import { used } from './save.ts'
import type { Site } from './site.ts'

// on the internet nobody starts a program every day, so the backup comes by itself every night. it's two files in the storage: <when>.rows.gz with every row of every table, and <when>.files.gz with the names
// of all the files that belong to them. nothing gets deleted there during the day. the night throws away what's in no backup and in nothing anybody has now

const small = promisify(gzip), big = promisify(gunzip), DAY = 24 * 60 * 60_000

/** the server doesn't know where anybody lives, so 2026-12-26-110312 is the time in London */
const nameOf = (d: Date) => d.toISOString().slice(0, 19).replace('T', '-').replaceAll(':', '')
export const timeOf = (name: string) => new Date(`${name.slice(0, 10)}T${name.slice(11, 13)}:${name.slice(13, 15)}:${name.slice(15, 17)}Z`)

/** the nights that are in the storage, the newest one first. the names of the files get written last, so a night that broke off doesn't count */
export const nights = async (files: Files): Promise<string[]> => (await files.list('backups/')).filter((k) => k.endsWith('.files.gz')).map((k) => k.slice(8, 25)).sort().reverse()

async function open(files: Files, key: string): Promise<string> {
  const got = await files.get(key)
  if (!got) throw new Error(`There's no ${key} in the storage.`)
  return (await big(got)).toString('utf8')
}

export interface Info { maps: number; live: number; people: number; at: string; files: string[] }
export const infoOf = async (files: Files, name: string): Promise<Info> => JSON.parse(await open(files, `backups/${name}.files.gz`))

/** all the rows the way they were that night */
export async function rowsOf(files: Files, name: string): Promise<Whole> {
  const [head, ...lines] = (await open(files, `backups/${name}.rows.gz`)).trimEnd().split('\n'), rows: Whole['rows'] = new Map()
  for (const l of lines) {
    const i = l.indexOf('\t'), n = l.slice(0, i), all = rows.get(n)
    if (all) all.push(l.slice(i + 1))
    else rows.set(n, [l.slice(i + 1)])
  }
  return { ...JSON.parse(head) as Pick<Whole, 'make' | 'after'>, rows }
}

/** all the rows of right now. what was there last night comes out of the storage, and only the rest comes from the database */
export async function rowsNow<T>(db: Db, files: Files, more: (t: Ask) => Promise<T>): Promise<{ whole: Whole; more: T }> {
  const [last] = await nights(files), had = last ? await rowsOf(files, last).catch(() => undefined) : undefined
  return still(db, async (t) => ({ whole: await take(t, had), more: await more(t) }))
}

/** writes one backup into the storage */
export async function night(db: Db, files: Files, now = new Date()): Promise<{ name: string; rows: number; bytes: number; info: Info; all: Found[] }> {
  const { whole, more } = await rowsNow(db, files, async (t) => ({
    need: await needed(t), counts: (await t.one('select (select count(*) from maps where gone_at is null)::int maps, (select count(*) from maps where live is not null and gone_at is null)::int live, (select count(*) from users)::int people'))!,
  }))
  const name = nameOf(now), lines = [...whole.rows].flatMap(([n, all]) => all.map((j) => `${n}\t${j}`))
  const body = await small([JSON.stringify({ make: whole.make, after: whole.after }), ...lines, ''].join('\n')), key = `backups/${name}.rows.gz`
  await files.put(key, body)
  // it only counts when it can be read again
  if (!(await files.get(key))?.equals(body)) throw new Error('The backup came out broken, so the old ones stay.')
  // every name of a file that stands anywhere in a row counts too, or a new kind of thing that nobody put on the list would lose its files
  const said = new Set(lines.flatMap((l) => l.match(/[0-9a-f]{64}/g) ?? [])), all = await files.all()
  for (const f of all) if (said.has(f.key.slice(-64))) more.need.add(f.key)
  const info = { ...more.counts, at: now.toISOString(), files: [...more.need].sort() } as Info
  await files.put(`backups/${name}.files.gz`, await small(JSON.stringify(info)))
  return { name, rows: lines.length, bytes: body.length, info, all }
}

/** throws away what none of these nights needs. a file gets here before its map knows about it, so the ones from the last day always stay */
async function sweep(db: Db, files: Files, all: Found[], keep: string[], now: Date): Promise<number> {
  const need = new Set<string>(), old = new Map<string, string[]>()
  for (const n of keep) for (const k of (await infoOf(files, n)).files) need.add(k)
  for (const f of all) {
    const [kind, id] = f.key.split('/'), whose = `${kind}/${id}`
    if (/^(maps|things)$/.test(kind) && !need.has(f.key) && +now - f.at > DAY) old.set(whose, [...old.get(whose) ?? [], f.key])
  }
  let gone = 0
  for (const [whose, keys] of old) gone += await db.tx(async (t) => {
    const [kind, id] = whose.split('/') as ['maps' | 'things', string]
    // whoever saves this map right now has to wait until that's over, or he'd get a file that's gone a moment later
    await t.run(`select 1 from ${kind} where id = $1 for update`, [id])
    const has = await used(t, kind, id), out = keys.filter((k) => !has.has(k.slice(-64)))
    await files.drop(out)
    return out.length
  })
  return gone
}

/** a free database holds 500 MB, and when that's full nobody can save anything any more. so long before that every map only keeps this many of its old saves */
const FULL = 300_000_000, SAVES = 20
const sizeOf = async (db: Db) => (await db.one<{ n: number }>('select pg_database_size(current_database())::float8 n'))!.n
const mb = (n: number) => `${Math.round(n / 1e6).toLocaleString('en-US')} MB`

/** never takes one that somebody asked with or that was in the game. the backup of tonight still has all of them, so their files go when that one does */
async function slim(db: Db): Promise<number> {
  const n = await db.run(`delete from versions v using (select id, row_number() over (partition by map_id order by at desc) n from versions where why in ('saved', 'aside', 'thrown') and number is null) x
    where x.id = v.id and x.n > $1 and not exists (select 1 from reviews r where r.version_id = v.id)`, [SAVES])
  // a postgres keeps the room of what's gone until somebody tells it to give it back. when it doesn't want to, the next saves go in there, so that's no reason to stop the night
  if (n) await db.run('vacuum full versions').catch(() => {})
  return n
}

export interface Night { backup: string; rows?: number; files?: number; /** files that left the storage */ gone?: number; /** old saves that left the database because it got big */ saves?: number; database: string; storage: string }

/** what happens every night. the host can ask twice, and then the second time only says how big everything is */
export async function nightly(site: Site, now = new Date(), full = FULL): Promise<Night> {
  const { files, say } = site.night!, had = await nights(files), size = await sizeOf(site.db), plus = (all: Found[]) => all.reduce((n, f) => n + f.bytes, 0)
  if (had[0] && +now - +timeOf(had[0]) < DAY / 2) return { backup: had[0], database: mb(size), storage: mb(plus(await files.all())) }
  const did = await night(site.db, files, now), all = [did.name, ...had], away = tooMany(all)
  await site.db.run('delete from sessions where ends_at < now()')
  const saves = size > full ? await slim(site.db) : 0, database = mb(saves ? await sizeOf(site.db) : size), storage = mb(plus(did.all))
  for (const n of away) for (const part of ['files', 'rows']) await files.drop([`backups/${n}.${part}.gz`])
  // one that broke off in the middle left its rows behind
  await files.drop(did.all.map((f) => f.key).filter((k) => k.endsWith('.rows.gz') && !all.includes(k.slice(8, 25))))
  const gone = await sweep(site.db, files, did.all, all.filter((n) => !away.includes(n)), now)
  say(`backup ${did.name} has ${did.info.maps} maps, ${did.info.people} people, ${did.rows} rows and the names of ${did.info.files.length} files, ${(did.bytes / 1e6).toFixed(1)} MB. there are ${all.length - away.length} of them now. ${gone} files that nobody needs any more are gone${saves ? `, and ${saves} old saves, because the database had ${mb(size)}` : ''}. the database has ${database} and the storage ${storage}.`)
  return { backup: did.name, rows: did.rows, files: did.info.files.length, gone, saves, database, storage }
}

/** nothing leaves the storage during the day. the night looks after that, because its backups may still need it */
export const staying = (files: Files): Files => ({ ...files, stays: true, drop: async () => {} })
