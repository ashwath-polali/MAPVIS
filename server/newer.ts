import { readFileSync } from 'node:fs'
import { here, type Db, type Row } from './db.ts'

// a folder with real islands in it gets the tables of a newer MAPVIS. it only ever adds something, so nothing anybody made is gone afterwards

const COLUMNS = `select c.relname || '.' || a.attname id, c.relname tab, a.attname col, format_type(a.atttypid, a.atttypmod) type, a.attnotnull needs, pg_get_expr(d.adbin, d.adrelid) value
  from pg_attribute a join pg_class c on c.oid = a.attrelid left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped order by c.relname, a.attnum`
const RULES = `select conrelid::regclass || '.' || conname id, conrelid::regclass::text tab, conname col, pg_get_constraintdef(oid) def, contype kind from pg_constraint where connamespace = 'public'::regnamespace and contype in ('c', 'f', 'p', 'u')`
const LISTS = `select indexname id, indexdef def from pg_indexes where schemaname = 'public' and indexname not in (select conname from pg_constraint)`

const by = (rows: Row[]) => new Map(rows.map((r) => [r.id as string, r]))
/** the tables of a database, what they can hold and what makes them quick */
export const look = async (db: Pick<Db, 'many'>) => ({ columns: by(await db.many(COLUMNS)), rules: by(await db.many(RULES)), lists: by(await db.many(LISTS)) })

/** what had to be added, in words for the terminal */
export async function grown(db: Db, tables = readFileSync(new URL('./tables.sql', import.meta.url), 'utf8').replace(/\r/g, ''), fresh?: Db): Promise<string[]> {
  const now = fresh ?? await here(), want = await look(now)
  await now.close()
  return db.tx(async (t) => {
    const did: string[] = [], have = await look(t), there = new Set([...have.columns.values()].map((c) => c.tab))
    for (const [, name, all] of tables.matchAll(/^(?=create table (\w+) \()([\s\S]*?\n\);)/gm)) if (!there.has(name)) { await t.run(all); did.push(name) }
    const later = await look(t)
    for (const [id, c] of want.columns) {
      const was = later.columns.get(id)
      if (was && was.type !== c.type) throw new Error(`${id} was ${was.type} and is ${c.type} now, and nobody has said how to turn one into the other.`)
      if (was) continue
      await t.run(`alter table "${c.tab}" add column "${c.col}" ${c.type}${c.value ? ` default ${c.value}` : ''}${c.needs ? ' not null' : ''}`)
      did.push(id)
    }
    // the ones that point at another table come last, and a rule that's different takes the place of the old one
    const after = await look(t), order = (r: Row) => 'pucf'.indexOf(r.kind)
    for (const [id, r] of after.rules) if (want.rules.get(id)?.def !== r.def && want.columns.has([...want.columns.keys()].find((k) => k.startsWith(`${r.tab}.`)) ?? '')) await t.run(`alter table "${r.tab}" drop constraint "${r.col}"`)
    const left = (await look(t)).rules
    for (const [id, r] of [...want.rules].sort((a, b) => order(a[1]) - order(b[1]))) if (!left.has(id)) { await t.run(`alter table "${r.tab}" add constraint "${r.col}" ${r.def}`); did.push(id) }
    const lists = (await look(t)).lists
    for (const [id, l] of want.lists) {
      if (lists.get(id)?.def === l.def) continue
      if (lists.has(id)) await t.run(`drop index "${id}"`)
      await t.run(l.def)
      did.push(id)
    }
    return did
  })
}
