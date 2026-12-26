import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { guarded } from './backup.ts'
import { here, there, type Db } from './db.ts'
import { bucket, disk, patient, remembering, type Files } from './files.ts'
import { grown } from './newer.ts'
import { staying } from './night.ts'
import { pixelLab, pretend } from './painter.ts'
import type { Site } from './site.ts'
import { sha256, vault } from './vault.ts'

type Env = Record<string, string | undefined>

export const folderOf = (env: Env = process.env) => path.resolve(env.MAPVIS_DATA || '.mapvis')
/** where the pictures are, also for somebody who doesn't need the database */
export const storage = (env: Env = process.env): Files => (env.S3_BUCKET ? bucket({ endpoint: env.S3_ENDPOINT!, bucket: env.S3_BUCKET, id: env.S3_ACCESS_KEY_ID!, secret: env.S3_SECRET_ACCESS_KEY!, region: env.S3_REGION, prefix: env.S3_PREFIX }) : disk(path.join(folderOf(env), 'files')))

/** everything out of the environment, and without a database address everything in a folder on this laptop */
export async function start(env: Env = process.env): Promise<Site> {
  const address = env.DATABASE_POOLED_URL || env.DATABASE_URL, hosted = !!env.VERCEL || env.NODE_ENV === 'production'
  if (hosted) {
    const gone = ['MAPVIS_SECRET', 'S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'CRON_SECRET'].filter((n) => !env[n])
    if (!address) gone.unshift('DATABASE_URL')
    if (gone.length) throw new Error(`MAPVIS can't start without ${gone.join(', ')}`)
  }
  const folder = folderOf(env), at = address ? null : only(folder)
  return {
    db: address ? await there(address, true) : await opened(folder),
    // nothing leaves the storage as long as a backup needs it. on a laptop those are in the folder, and on the internet they're in the storage and the night looks after them
    files: env.S3_BUCKET ? (address ? staying(remembering(patient(storage(env), 3, 5000))) : remembering(storage(env))) : remembering(guarded(storage(env), folder)),
    ...(address && env.S3_BUCKET && env.CRON_SECRET && { night: { files: patient(storage(env), 5), word: env.CRON_SECRET, say: (l: string) => console.log(l) } }),
    vault: vault(env.MAPVIS_SECRET || secret(at ?? folder)),
    // a laptop only paints for real, and pays for it, when somebody says so. PAINTED is a folder with paintings we have already, for the pretend one
    painter: hosted || env.MAPVIS_PAINT === 'real' ? pixelLab() : pretend(Number(env.TAKES ?? 4000), env.PAINTED),
    hosted, also: (env.MAPVIS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean), work: 1 << 16,
  }
}

function secret(folder: string) {
  const at = path.join(folder, 'secret')
  mkdirSync(folder, { recursive: true })
  if (!existsSync(at)) writeFileSync(at, randomBytes(32).toString('base64'))
  return readFileSync(at, 'utf8')
}

/** the number of another MAPVIS that has this folder open right now, or 0 */
export function whoRuns(folder: string): number {
  const mark = path.join(folder, 'running'), n = existsSync(mark) ? Number(readFileSync(mark, 'utf8')) : 0
  return n && n !== process.pid && alive(n) ? n : 0
}

/** the database in a folder breaks when two programs have it open, so the second one stops here */
function only(folder: string): string {
  const mark = path.join(folder, 'running')
  mkdirSync(folder, { recursive: true })
  const other = whoRuns(folder)
  if (other) throw new Error(`MAPVIS runs already with the folder ${folder}. Stop that one first (its number is ${other}).`)
  writeFileSync(mark, String(process.pid))
  process.once('exit', () => { if (existsSync(mark) && Number(readFileSync(mark, 'utf8')) === process.pid) rmSync(mark) })
  return folder
}

/** the database in a folder. one from an older MAPVIS gets whatever is new, and nothing in it is lost */
export async function opened(folder: string): Promise<Db> {
  const made = path.join(folder, 'tables'), at = path.join(folder, 'database'), tables = sha256(readFileSync(new URL('./tables.sql', import.meta.url), 'utf8').replace(/\r/g, '')), had = existsSync(path.join(at, 'PG_VERSION'))
  const db = await here(at).catch((e) => { throw had ? new Error(`The database in ${folder} doesn't open. npm run server back lists the backups, and npm run server back <name> brings one back.\n${(e as Error)?.message ?? e}`) : e })
  if (had && (!existsSync(made) || readFileSync(made, 'utf8') !== tables)) {
    const did = await grown(db)
    if (did.length) console.log(`The database is from an older MAPVIS, so it got ${did.join(', ')}.`)
  }
  writeFileSync(made, tables)
  return db
}

/** after a laptop went off in the middle its number is still written down, and by now that can be the number of any other program */
function alive(pid: number) {
  try { process.kill(pid, 0) } catch (e) { if ((e as { code?: string }).code !== 'EPERM') return false }
  try { return process.platform !== 'win32' || /node|mapvis/i.test(execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/NH', '/FO', 'CSV'], { encoding: 'utf8', windowsHide: true })) } catch { return true }
}
