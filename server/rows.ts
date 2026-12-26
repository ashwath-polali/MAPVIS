import type { Ask, Db } from './db.ts'
import { look } from './newer.ts'
import { createHash } from 'node:crypto'

// a whole database that goes from one postgres into another one. a row travels as the json its own database makes of it, so a time keeps its last digit and a number too. the tables travel along,
// because a backup from last month has the tables of last month

export interface Whole {
  /** what makes the tables, and what goes on them after all the rows are in. two of them can point at each other, so it has to be this way round */
  make: string[]
  after: string[]
  /** the rows of every table, each one a line of json that nobody in between reads */
  rows: Map<string, string[]>
}

/** which changes a database has been through. that's about the database and not about the maps, so it never goes along */
export const MARKS = 'grown'
const names = async (t: Ask) => (await t.many<{ n: string }>("select relname n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1")).map((r) => r.n)
const md5 = (s: string) => createHash('md5').update(s).digest('hex')

/** reads all of it from one and the same moment, while other people go on saving */
export const still = <T>(db: Db, work: (t: Ask) => Promise<T>): Promise<T> => db.tx(async (t) => {
  await t.run('set transaction isolation level repeatable read, read only')
  await t.run("set local time zone 'UTC'")
  return work(t)
})

/** everything in a database. a row that's in had already doesn't come over the line again, because a free database counts every byte */
export async function take(t: Ask, had?: Whole): Promise<Whole> {
  const { columns, rules, lists } = await look(t), tables = new Map<string, string[]>(), rows: Whole['rows'] = new Map()
  for (const c of columns.values()) if (c.tab !== MARKS) tables.set(c.tab, [...tables.get(c.tab) ?? [], `"${c.col}" ${c.type}${c.value ? ` default ${c.value}` : ''}${c.needs ? ' not null' : ''}`])
  for (const n of tables.keys()) {
    const old = new Map((had?.rows.get(n) ?? []).map((j) => [md5(j), j]))
    const all = await t.many<{ h: string; j: string | null }>(`select h, case when h = any($1::text[]) then null else j end j from (select j, md5(j) h from (select to_jsonb(x)::text j from "${n}" x) y) z`, [[...old.keys()]])
    rows.set(n, all.map((r) => r.j ?? old.get(r.h)!))
  }
  return {
    make: [...tables].map(([n, all]) => `create table "${n}" (${all.join(', ')})`),
    after: [...[...rules.values()].filter((r) => r.tab !== MARKS).sort((a, b) => 'pucf'.indexOf(a.kind) - 'pucf'.indexOf(b.kind)).map((r) => `alter table ${r.tab} add constraint "${r.col}" ${r.def}`), ...[...lists.values()].map((l) => l.def as string)],
    rows,
  }
}

/** a few rows at a time, or one question gets too long */
function* packs(all: string[], most = 2_000_000) {
  let some: string[] = [], n = 0
  for (const j of all) {
    if (some.length && n + j.length > most) { yield some; some = []; n = 0 }
    some.push(j)
    n += j.length
  }
  if (some.length) yield some
}

/** puts it into a database, and whatever was in there goes away. do it in a tx, and either all of it is there afterwards or nothing changed */
export async function pour(t: Ask, w: Whole): Promise<void> {
  const old = await names(t)
  if (old.length) await t.run(`drop table ${old.map((n) => `"${n}"`).join(', ')} cascade`)
  for (const s of w.make) await t.run(s)
  for (const [n, all] of w.rows) for (const some of packs(all)) await t.run(`insert into "${n}" select * from jsonb_populate_recordset(null::"${n}", $1::jsonb)`, [`[${some.join(',')}]`])
  for (const s of w.after) await t.run(s)
}

/** how many rows every table has, and a number that's only the same on two sides when every letter in them is */
export async function sums(t: Ask): Promise<Map<string, { n: number; sum: string }>> {
  const out = new Map<string, { n: number; sum: string }>()
  for (const n of await names(t)) if (n !== MARKS) out.set(n, (await t.one<{ n: number; sum: string }>(`select count(*)::int n, md5(coalesce(string_agg(h, '' order by h collate "C"), '')) sum from (select md5(to_jsonb(x)::text) h from "${n}" x) y`))!)
  return out
}
