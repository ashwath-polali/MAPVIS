import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { backup, needed } from './backup.ts'
import { here, there, type Db } from './db.ts'
import { crew, disk, patient, type Files, type Found } from './files.ts'
import { night, rowsNow, rowsOf } from './night.ts'
import { MARKS, pour, still, sums, take } from './rows.ts'
import { opened, storage, whoRuns } from './start.ts'

// the MAPVIS in a folder of this laptop goes onto the internet, and a whole backup of the one on the internet comes back down. both can break off and start again, because what's there already stays there

type Env = Record<string, string | undefined>
type Say = (line: string) => void

const many = (n: number) => n.toLocaleString('en-US'), mb = (n: number) => many(Math.round(n / 1e6)), sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
const plus = (all: Pick<Found, 'bytes'>[]) => all.reduce((n, f) => n + f.bytes, 0)
/** how many files go at once. big ones go four at a time, or a slow line takes longer for each of them than the storage waits */
const HANDS = 48, BIG = 300_000

/** a lot of files from one place into another. gives back the ones that aren't what their name says, and those don't go anywhere */
async function carry(from: Files, to: Files, all: Pick<Found, 'key' | 'bytes'>[], say: Say): Promise<string[]> {
  const began = Date.now(), whole = plus(all), broken: string[] = []
  let n = 0, bytes = 0
  const tell = setInterval(() => {
    const left = Math.round((Date.now() - began) / 1000 * (all.length - n) / Math.max(1, n))
    say(`${many(n)} of ${many(all.length)} files, ${mb(bytes)} of ${mb(whole)} MB, ${left > 90 ? `about ${Math.round(left / 60)} minutes` : `about ${left} seconds`} to go`)
  }, 3000)
  const one = async (f: Pick<Found, 'key' | 'bytes'>) => {
    const body = await from.get(f.key)
    // a file of a map is called after what's in it, so a broken one gets noticed here and not in a year
    if (!body || (/^(maps|things)\//.test(f.key) && sha(body) !== f.key.slice(-64))) broken.push(f.key)
    else await to.put(f.key, body)
    n++
    bytes += f.bytes
  }
  try {
    await crew(all.filter((f) => f.bytes <= BIG), HANDS, one)
    await crew(all.filter((f) => f.bytes > BIG), 4, one)
  } catch (e) {
    throw new Error(`It stopped after ${many(n)} of ${many(all.length)} files. Type the same thing again and it goes on from there. (${(e as Error).name} ${(e as Error).message})`)
  } finally { clearInterval(tell) }
  if (all.length) say(`${many(n)} files, ${mb(bytes)} MB, in ${Math.round((Date.now() - began) / 1000)} seconds`)
  return broken
}

function settings(env: Env, more: string[] = []) {
  const gone = ['DATABASE_URL', 'S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', ...more].filter((n) => !env[n])
  if (gone.length) throw new Error(`For the one on the internet it needs ${gone.join(', ')}.`)
  return { address: env.DATABASE_URL!, files: patient(storage(env), 7) }
}

/** the database in a folder, but a copy of it, so nothing in the folder changes */
async function lent<T>(folder: string, work: (db: Db) => Promise<T>): Promise<T> {
  const next = mkdtempSync(path.join(tmpdir(), 'mapvis-up-')), away = () => rmSync(next, { recursive: true, force: true })
  process.once('exit', away)
  try {
    for (const n of ['database', 'tables']) if (existsSync(path.join(folder, n))) cpSync(path.join(folder, n), path.join(next, n), { recursive: true })
    const db = await opened(next)
    try { return await work(db) } finally { await db.close() }
  } finally { away(); process.off('exit', away) }
}

type Sums = Awaited<ReturnType<typeof sums>>
const same = (a: Sums, b: Sums) => a.size === b.size && [...a].every(([n, x]) => b.get(n)?.sum === x.sum && b.get(n)?.n === x.n)

/** everything in a folder of this laptop goes into an empty database and into the storage. with instead it takes the place of what's there. true when both sides are the same afterwards */
export async function up(env: Env, folder: string, instead: boolean, say: Say, open = there): Promise<boolean> {
  const { address, files } = settings(env), here_ = path.resolve(folder), runs = whoRuns(here_)
  if (!existsSync(path.join(here_, 'database', 'PG_VERSION'))) throw new Error(`There's no database in ${here_}.`)
  if (runs) throw new Error(`MAPVIS still runs with that folder, and its number is ${runs}. Close it first, and then type this again.`)
  const secret = existsSync(path.join(here_, 'secret')) ? readFileSync(path.join(here_, 'secret'), 'utf8').trim() : ''
  if (env.MAPVIS_SECRET && env.MAPVIS_SECRET.trim() !== secret) throw new Error("MAPVIS_SECRET isn't what's in the file secret of that folder, so no key for the painter would open any more.")
  const db = await open(address), mine = disk(path.join(here_, 'files'))
  try {
    return await lent(here_, async (from) => {
      const whole = await still(from, (t) => take(t)), was = await still(from, sums), need = await needed(from)
      // it only ever takes the place of another MAPVIS, and never of something else that lives in the same database
      const other = (await db.many<{ n: string }>("select relname n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'")).map((r) => r.n).filter((n) => n !== MARKS && !was.has(n))
      if (other.length) throw new Error(`Something else lives in that database already: ${other.slice(0, 5).join(', ')}. MAPVIS needs one of its own.`)
      const had = await still(db, sums), people = had.get('users')?.n ?? 0, there_ = same(was, had)
      if (people && !there_ && !instead) throw new Error(`There are ${people} people in the online one already, so nothing happened. If this folder should take the place of everything in there, type  npm run server up ${folder} replace`)

      // the files go first. the pages only find them when the rows are there, and those come all at once at the end
      const all = await mine.all(), online = new Map((await files.all()).map((f) => [f.key, f.bytes])), next = all.filter((f) => online.get(f.key) !== f.bytes || /^(style|show)\//.test(f.key))
      say(`${many(all.length)} files and ${mb(plus(all))} MB are in ${here_}, and ${many(all.filter((f) => online.get(f.key) === f.bytes).length)} of them are online already.`)
      const broken = await carry(mine, files, next, say)
      if (there_) say('The rows are all there already.')
      else {
        if (people) say(`What was online until now is in the backup ${(await night(db, files)).name}.`)
        await db.tx(async (t) => {
          await t.run("set local time zone 'UTC'")
          await pour(t, whole)
          // still nobody sees them, and if one letter is different they never will
          const now = await sums(t)
          if (!same(was, now)) throw new Error(`The rows came out different in ${[...was].filter(([n, x]) => now.get(n)?.sum !== x.sum).map(([n]) => n).join(', ')}, so nothing changed online.`)
        })
        // the first one who opens a page would have to wait for this otherwise
        const on = await open(address, true)
        try { await on.one('select 1 yes') } finally { await on.close() }
        say('All rows are online.')
      }

      // and now both sides get counted again, from what's really there
      const now = await still(db, sums), got = new Map((await files.all()).map((f) => [f.key, f.bytes])), lacks = all.filter((f) => got.get(f.key) !== f.bytes), lost = [...need].filter((k) => !got.has(k))
      const lines: [string, string, string][] = [...was].map(([n, x]) => [n, many(x.n), many(now.get(n)?.n ?? 0)])
      for (const kind of ['maps', 'things', 'style', 'show']) lines.push([`files in ${kind}`, ...[all, all.filter((f) => got.get(f.key) === f.bytes)].map((l) => many(l.filter((f) => f.key.startsWith(`${kind}/`)).length)) as [string, string]])
      say(`\n${[['', 'laptop', 'online'], ...lines].map(([a, b, c]) => `${a.padEnd(18)}${b.padStart(10)}${c.padStart(10)}`).join('\n')}\n`)
      if (broken.length) say(`${many(broken.length)} files are broken on this laptop, so they stayed here: ${broken.slice(0, 3).join(', ')}`)
      if (lost.length) say(`${many(lost.length)} files that a map needs aren't there: ${lost.slice(0, 3).join(', ')}`)
      const fine = same(was, now) && !lacks.length && !lost.length
      say(fine ? 'Both sides are the same, down to the last letter.' : 'The two sides are NOT the same. Type the same thing again, and it only does what is missing.')
      if (!env.MAPVIS_SECRET) say(`MAPVIS_SECRET online has to be what's in ${path.join(here_, 'secret')}.`)
      return fine
    })
  } finally { await db.close() }
}

/** a whole backup of the one on the internet, the way it is now or the way it was in one of its nights. it goes into a folder that looks like the one of a laptop: a zip in backups, and every picture once in files */
export async function down(env: Env, folder: string, which: string | null, say: Say, open = there): Promise<{ name: string; lost: string[] }> {
  const { address, files } = settings(env, ['MAPVIS_SECRET']), to = path.resolve(folder), mine = disk(path.join(to, 'files')), lite = await here()
  try {
    for (let i = 1; ; i++) {
      let whole
      if (which) whole = await rowsOf(files, which)
      else {
        const db = await open(address)
        try { whole = (await rowsNow(db, files, async () => null)).whole } finally { await db.close() }
      }
      await lite.tx((t) => pour(t, whole))
      const need = await needed(lite), got = new Map((await mine.all()).map((f) => [f.key, f.bytes])), online = await files.all()
      const next = online.filter((f) => (need.has(f.key) && got.get(f.key) !== f.bytes) || (/^(style|show)\//.test(f.key) && got.get(f.key) !== f.bytes)), away = [...need].filter((k) => !got.has(k) && !online.some((f) => f.key === k))
      say(`${many(need.size)} files belong to it, and ${many([...need].filter((k) => got.has(k)).length)} of them are in ${to} already.`)
      mkdirSync(to, { recursive: true })
      const lost = [...away, ...await carry(files, mine, next, say)]
      // somebody can save while this runs, and then a file from a minute ago isn't needed any more and can be gone
      if (lost.length && !which && i < 3) { say('Somebody changed something in the meantime, so it looks again.'); continue }
      return { name: await backup(to, lite, new Date(), { secret: Buffer.from(env.MAPVIS_SECRET!.trim()) }), lost }
    }
  } finally { await lite.close() }
}
