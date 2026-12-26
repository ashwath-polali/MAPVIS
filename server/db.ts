import { mkdirSync, readFileSync } from 'node:fs'
import type { PoolClient } from 'pg'
import { sha256 } from './vault.ts'

// the build puts newer.sql in here, because a server on the internet has no such file next to it. vite.config.ts does that
declare const __NEWER__: string | undefined

export type Row = Record<string, any>

export interface Ask {
  many<T = Row>(sql: string, values?: unknown[]): Promise<T[]>
  one<T = Row>(sql: string, values?: unknown[]): Promise<T | null>
  /** how many lines it changed */
  run(sql: string, values?: unknown[]): Promise<number>
}

export interface Db extends Ask {
  /** all of it or nothing */
  tx<T>(work: (t: Ask) => Promise<T>): Promise<T>
  /** how many questions the database got so far */
  asked(): number
  tables(): Promise<void>
  /** all of it in one file, for a backup. only the one in a folder can do that */
  copy?(): Promise<Blob>
  close(): Promise<void>
}

type Send = (sql: string, values: unknown[]) => Promise<{ rows: unknown[]; changed: number }>

const asker = (send: Send): Ask => ({
  many: async <T>(sql: string, values: unknown[] = []) => (await send(sql, values)).rows as T[],
  one: async <T>(sql: string, values: unknown[] = []) => ((await send(sql, values)).rows[0] as T) ?? null,
  run: async (sql, values = []) => (await send(sql, values)).changed,
})

const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8')
const tables = () => read('./tables.sql') + newer()
/** what came later, so a database from before gets it too and nobody has to start over */
const newer = () => (typeof __NEWER__ === 'string' ? __NEWER__ : read('./newer.sql').replace(/\r/g, ''))

/** a postgres that runs inside node, in a folder or only in the memory. from is a copy it starts with */
export async function here(folder?: string, from?: Blob): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite')
  if (folder) mkdirSync(folder, { recursive: true })
  const lite = await PGlite.create({ dataDir: folder, ...(from && { loadDataDir: from }) })
  let n = 0
  const db: Db = {
    ...asker(async (sql, values) => { n++; const r = await lite.query(sql, values); return { rows: r.rows, changed: r.affectedRows ?? 0 } }),
    async tx(work) {
      n += 2
      return await lite.transaction((t) => work(asker(async (sql, values) => { n++; const r = await t.query(sql, values); return { rows: r.rows, changed: r.affectedRows ?? 0 } }))) as Awaited<ReturnType<typeof work>>
    },
    asked: () => n,
    tables: async () => { await lite.exec(tables()) },
    copy: () => lite.dumpDataDir('none'),
    close: () => lite.close(),
  }
  if (await db.one("select 1 from information_schema.tables where table_name = 'users'")) await lite.exec(newer())
  else await db.tables()
  return db
}

const QUIET = 10_000
/** every newer.sql a database has been through leaves a line in here. so one question says if there's something to do, and an older MAPVIS that still runs somewhere sees its own line and leaves the newer tables alone */
const MARKS = 'create table if not exists grown (tables text primary key, at timestamptz not null default now())'

/** a postgres somewhere else. with grows it gets whatever is new before the first question, and that's how the server on the internet opens it */
export async function there(address: string, grows = false): Promise<Db> {
  const { default: pg } = await import('pg')
  const pool = new pg.Pool({ connectionString: address, max: 4, idleTimeoutMillis: QUIET, connectionTimeoutMillis: 15_000, allowExitOnIdle: true })
  let n = 0
  // one that broke while nobody used it must not take the server down
  pool.on('error', () => {})
  /** a line to the database. a server on the internet stands still between two requests, and a line that was quiet for that long can be dead without anybody knowing, so it gets a fresh one */
  async function line(): Promise<PoolClient & { quiet?: number }> {
    for (let i = 0; ;) {
      const began = Date.now()
      let c: PoolClient & { quiet?: number }
      // nothing got sent yet, so asking again is always fine. one that slept needs a moment to wake up. a wrong password stays wrong, and after a long wait there's no point
      try { c = await pool.connect() } catch (e) { if (/^(28|3D)/.test((e as { code?: string }).code ?? '') || Date.now() - began > 5000 || ++i > 2) throw e; await new Promise((go) => setTimeout(go, 300 * i)); continue }
      if (c.quiet && Date.now() - c.quiet >= QUIET) { c.release(true); continue }
      // when it breaks in the middle, whoever is asking gets to know it. without this it would take the whole server along
      c.on('error', gone)
      return c
    }
  }
  const gone = () => {}
  const back = (c: PoolClient & { quiet?: number }, broken: boolean) => { c.quiet = Date.now(); c.off('error', gone); c.release(broken) }
  async function once<T>(work: (t: Ask) => Promise<T>): Promise<T> {
    const c = await line()
    let broken = false
    try {
      n += 2
      // when the server goes away in the middle of it, the database doesn't wait for it all night with a locked map
      await c.query("begin; set local idle_in_transaction_session_timeout = '2min'")
      const out = await work(asker(async (sql, values) => { n++; const r = await c.query(sql, values); return { rows: r.rows, changed: r.rowCount ?? 0 } }))
      await c.query('commit')
      return out
    } catch (e) {
      await c.query('rollback').catch(() => { broken = true })
      throw e
    } finally {
      back(c, broken)
    }
  }
  const send: Send = async (sql, values) => {
    const c = await line()
    let broken = false
    n++
    // a plain ERROR is about the question, and everything else means that the line is gone
    try { const r = await c.query(sql, values); return { rows: r.rows, changed: r.rowCount ?? 0 } } catch (e) { broken = (e as { severity?: string }).severity !== 'ERROR'; throw e } finally { back(c, broken) }
  }
  async function tx<T>(work: (t: Ask) => Promise<T>): Promise<T> {
    // two who wait for each other: the database stops one of them, and it just starts over
    for (let i = 0; ; i++) try { return await once(work) } catch (e) { if ((e as { code?: string }).code !== '40P01' || i > 3) throw e }
  }
  /** runs once in every database, no matter how many servers start at the same moment. one of them does it, and the others wait here until it's done */
  const grow = (sql: string, first = false) => tx(async (t) => {
    await t.run("set local lock_timeout = '20s'")
    await t.run('select pg_advisory_xact_lock(5460)')
    if (!first && !(await t.one("select 1 from pg_class where relnamespace = 'public'::regnamespace and relname = 'users'"))) throw new Error('The database is empty. npm run server up <folder> brings one there, and npm run server tables makes a new one.')
    await t.run(MARKS)
    const mark = sha256(newer())
    if (await t.one('select 1 from grown where tables = $1', [mark])) return
    await t.run(sql)
    await t.run('insert into grown (tables) values ($1)', [mark])
  })
  async function look() {
    // a database from before this existed has no such table yet
    const had = await send('select 1 from grown where tables = $1', [sha256(newer())]).catch((e) => { if (e.code === '42P01') return null; throw e })
    if (!had?.rows.length) await grow(newer())
  }
  let looked: Promise<void> | undefined
  // before the first question and not when it starts, because a server that only shows a picture never asks the database, and then it can go on sleeping
  const fine = () => (grows ? looked ??= look().catch((e) => { looked = undefined; throw e }) : undefined)
  return {
    ...asker(async (sql, values) => { await fine(); return send(sql, values) }),
    async tx(work) { await fine(); return tx(work) },
    asked: () => n,
    tables: () => grow(tables(), true),
    close: () => pool.end(),
  }
}
