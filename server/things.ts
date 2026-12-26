import type { Ask, Row } from './db.ts'
import { carry, groupFor } from './maps.ts'
import { mayThing, needThing, type ThingSeat } from './may.ts'
import { count, countSheet } from './meter.ts'
import { clear } from './files.ts'
import { bring, fits, listed, rightName, slugOf, type Brought, type FileInfo, type Sheet } from './names.ts'
import { broken, id, line, missing, No } from './no.ts'
import { putInto, store, type Saved } from './save.ts'
import type { Me, Site } from './site.ts'

// things somebody made once and wants to use again: a building out of blocks, or a picture

const MOST = 400

export interface Thing { id: string; name: string; what: string; kind: 'shapes' | 'picture'; group: { id: string; name: string } | null; by: string | null; inGame: boolean; files: Record<string, FileInfo>; at: string; may: string[] }

const THING = `t.*, g.name group_name, u.nick by, t.user_id = $1 mine, case when g.owner_id = $1 then 'owner' else (select role from members where group_id = t.group_id and user_id = $1 and role <> 'asked') end as role
  from things t left join groups g on g.id = t.group_id left join users u on u.id = t.made_by`
const seat = (x: Row, me: string): ThingSeat => ({ mine: !!x.mine, role: x.role ?? null, made: x.made_by === me })

const shown = (site: Site, x: Row, me: string): Thing => ({
  id: x.id, name: x.name, what: x.what, kind: x.kind, group: x.group_id ? { id: x.group_id, name: x.group_name } : null, by: x.by, inGame: x.in_game, files: listed(site, `things/${x.id}`, x.files), at: new Date(x.at).toISOString(), may: mayThing(seat(x, me)),
})

async function find(t: Ask, me: string, which: unknown, word: string, lock = false): Promise<Row> {
  const what = id(which, 'That thing')
  if (lock) await t.run('select 1 from things where id = $1 for update', [what])
  const x = await t.one(`select ${THING} where t.id = $2`, [me, what])
  if (!x) throw missing('That thing')
  needThing(seat(x, me), word)
  return x
}

export const things = async (site: Site, me: Me) =>
  (await site.db.many(`select ${THING} where t.user_id = $1 or g.owner_id = $1 or exists(select 1 from members x where x.group_id = t.group_id and x.user_id = $1 and x.role <> 'asked') order by t.at desc limit 1000`, [me.id])).map((x) => shown(site, x, me.id))

export const thing = async (site: Site, me: Me, which: string) => shown(site, await find(site.db, me.id, which, 'use'), me.id)

const counted = (site: Site, me: Me, put: Brought[]) => count(site.db, me.id, put.length, put.reduce((n, f) => n + f.body.length, 0))

async function room(t: Ask, me: Me, group: string | null) {
  const n = (await t.one(`select count(*)::int n from things where ${group ? 'group_id' : 'user_id'} = $1`, [group ?? me.id]))!.n
  if (n >= MOST) throw new No(409, 'full', `That's ${n} things already, and ${MOST} is the most.`)
}

export async function make(site: Site, me: Me, b: Row): Promise<string> {
  const name = line(b.name, 60, 'The name', true), what = line(b.what, 300, 'What it is'), come = files(b.files)
  if (b.kind !== 'shapes' && b.kind !== 'picture') throw broken("kind has to be 'shapes' or 'picture'.")
  if (!come.put.length) throw new No(422, 'empty', "There's nothing in it yet.")
  fits(Object.fromEntries(come.put.map((f) => [f.name, [f.sha, f.body.length] as [string, number]])))
  await counted(site, me, come.put)
  return site.db.tx(async (t) => {
    const group = b.group ? (await groupFor(t, me.id, b.group, 'start')).id : null
    await room(t, me, group)
    const x = await t.one('insert into things (user_id, group_id, made_by, name, what, kind) values ($1, $2, $3, $4, $5, $6) returning id', [group ? null : me.id, group, me.id, name, what, b.kind])
    const sheet = await store(site, `things/${x!.id}`, {}, come.put)
    await t.run('update things set files = $2::jsonb where id = $1', [x!.id, JSON.stringify(sheet)])
    return x!.id as string
  })
}

function files(v: unknown): { put: Brought[]; away: string[] } {
  if (v === undefined) return { put: [], away: [] }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw broken('files has to be { name: what is in it }.')
  const all = Object.entries(v)
  return { put: all.filter(([, f]) => f !== null).map(([n, f]) => bring(n, f)), away: all.filter(([, f]) => f === null).map(([n]) => rightName(n)) }
}

export async function change(site: Site, me: Me, which: string, b: Row) {
  const come = files(b.files)
  await counted(site, me, come.put)
  await site.db.tx(async (t) => {
    const x = await find(t, me.id, which, 'use', true), s = seat(x, me.id)
    if (b.name !== undefined || b.what !== undefined || b.files !== undefined) needThing(s, 'change')
    if (b.inGame !== undefined) needThing(s, 'in the game')
    const sheet = { ...(x.files as Sheet), ...Object.fromEntries(come.put.map((f) => [f.name, [f.sha, f.body.length] as [string, number]])) }
    for (const n of come.away) delete sheet[n]
    fits(sheet)
    if (!Object.keys(sheet).length) throw new No(422, 'empty', 'A thing needs one file at least.')
    await store(site, `things/${x.id}`, x.files, come.put)
    await t.run('update things set name = $2, what = $3, files = $4::jsonb, in_game = $5, at = now() where id = $1', [
      x.id, b.name === undefined ? x.name : line(b.name, 60, 'The name', true), b.what === undefined ? x.what : line(b.what, 300, 'What it is'), JSON.stringify(sheet), b.inGame === undefined ? x.in_game : !!b.inGame])
    const needed = new Set(Object.values(sheet).map(([sha]) => sha))
    await site.files.drop(Object.values(x.files as Sheet).filter(([sha]) => !needed.has(sha)).map(([sha]) => `things/${x.id}/${sha}`))
  })
}

/** from his own to the group's or the other way. it's a thing of its own after that */
export async function copy(site: Site, me: Me, which: string, b: Row): Promise<string> {
  await countSheet(site.db, me.id, (await find(site.db, me.id, which, 'use')).files)
  return site.db.tx(async (t) => {
    const x = await find(t, me.id, which, 'use', true), group = b.group ? (await groupFor(t, me.id, b.group, 'start')).id : null
    await room(t, me, group)
    const n = await t.one('insert into things (user_id, group_id, made_by, name, what, kind, files) values ($1, $2, $3, $4, $5, $6, $7::jsonb) returning id', [group ? null : me.id, group, me.id, x.name, x.what, x.kind, JSON.stringify(x.files)])
    await carry(site, `things/${x.id}`, `things/${n!.id}`, x.files)
    return n!.id as string
  })
}

/** takes a thing over into a map. the map has its own copy after that, so nothing changes in it when the thing does */
export const use = async (site: Site, me: Me, map: string, b: Row): Promise<Saved> => {
  await countSheet(site.db, me.id, (await find(site.db, me.id, b.thing, 'use')).files)
  return putInto(site, me, map, b.base, (t) => taken(t, me, b))
}
async function taken(t: Ask, me: Me, b: Row) {
  const x = await find(t, me.id, b.thing, 'use', true), name = slugOf(x.name)
  return { from: `things/${x.id}`, files: Object.fromEntries(Object.entries(x.files as Sheet).map(([n, f]) => [rightName(`things/${name}/${n}`), f])) }
}

export async function toss(site: Site, me: Me, which: string) {
  await site.db.tx(async (t) => {
    const x = await find(t, me.id, which, 'delete', true)
    await t.run('delete from things where id = $1', [x.id])
    await clear(site.files, [`things/${x.id}/`])
  })
}
