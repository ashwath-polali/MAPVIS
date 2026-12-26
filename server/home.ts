import { cards, SMALL, WORKS, type Card } from './cards.ts'
import type { Ask, Row } from './db.ts'
import { address, list } from './names.ts'
import { id, isId, line, missing, No } from './no.ts'
import { groupFor } from './maps.ts'
import { HOW_MANY, MINE } from './reviews.ts'
import type { Me, Site } from './site.ts'

/** a folder of a group, or one of his own. parent is the one it lies in */
export interface Folder { id: string; name: string; maps: string[]; parent: string | null }
/** 'ocean' is a group that makes islands on an ocean for a game. everybody else just makes maps */
export type Kit = 'plain' | 'ocean'
export interface Game { name: string; url: string; code: string }
/** what somebody's own maps are for. it's the same as in a group, and nobody needs one for it */
export interface Own { kit: Kit; game: Game | null; /** a program has a key to get them with, and when it last did */ program: boolean; fetched: string | null }
export interface Home { me: Me | null; own: Own; folders: Folder[]; maps: Card[]; groups: { id: string; name: string; role: 'owner' | 'helper' | 'member' | 'viewer' | 'asked'; people: number; maps: number; /** how many somebody is still making, and how many are in the game */ works: number; live: number; /** how many maps need his yes, and people who want in */ waiting: number; kit: Kit; game: Game | null; /** up to four small ones of its maps */ pictures: string[] }[]; waiting: number }

const MOST = 100
/** the maps in it that aren't in the bin */
const LIES = `array(select u.id from unnest(f.maps) with ordinality u(id, n) join maps m on m.id = u.id where m.gone_at is null order by u.n)`
export const foldersOf = (t: Ask, me: string, group: string | null) => t.many<Folder>(`select f.id, f.name, ${LIES} maps, f.parent from folders f where case when $1::uuid is null then f.group_id is null and f.user_id = $2 else f.group_id = $1 end order by f.sort, f.name`, [group, me])

export const ownOf = async (t: Ask, me: string): Promise<Own> => { const u = (await t.one('select kit, game, game_key is not null program, game_at from users where id = $1', [me]))!; return { kit: u.kit, game: u.game ?? null, program: u.program, fetched: u.game_at && new Date(u.game_at).toISOString() } }

/** everything the first page needs */
export async function home(site: Site, me: Me | null): Promise<Home> {
  if (!me || me.newPassword) return { me, own: { kit: 'plain', game: null, program: false, fetched: null }, folders: [], maps: [], groups: [], waiting: 0 }
  const maps = await cards(site, site.db, me.id, `m.gone_at is null and (m.user_id = $1 or (exists(select 1 from builders b where b.map_id = m.id and b.user_id = $1) and (g.owner_id = $1 or exists(select 1 from members x where x.group_id = g.id and x.user_id = $1 and x.role <> 'asked'))))`)
  const groups = await site.db.many(`select g.id, g.name, case when g.owner_id = $1 then 'owner' else x.role end as role, (select count(*)::int + 1 from members y where y.group_id = g.id and y.role <> 'asked') people, (select count(*)::int from maps m where m.group_id = g.id and m.gone_at is null) maps, (select count(*)::int from maps m where m.group_id = g.id and m.gone_at is null and ${WORKS}) works, (select count(*)::int from maps m where m.group_id = g.id and m.gone_at is null and m.live is not null) live, ${HOW_MANY} waiting, g.kit, g.game,
      (select count(*)::int from reviews r join maps m on m.id = r.map_id where m.group_id = g.id and ${MINE}) + (select count(*)::int from members y where y.group_id = g.id and y.role = 'asked' and g.owner_id = $1) asks,
      (select json_agg(json_build_array(p.id, p.look->>0, p.look->>1)) from (select m.id, ${SMALL} look from maps m where m.group_id = g.id and m.gone_at is null order by m.live is null, m.changed_at desc) p where p.look is not null) pictures
    from groups g left join members x on x.group_id = g.id and x.user_id = $1 where g.owner_id = $1 or x.user_id is not null order by lower(g.name)`, [me.id])
  return {
    me, own: await ownOf(site.db, me.id), maps, waiting: groups[0]?.waiting ?? 0,
    folders: await foldersOf(site.db, me.id, null),
    // somebody who isn't in yet only sees the name
    groups: groups.map(({ waiting: _, asks, pictures, ...g }) => (g.role === 'asked' ? { ...g, people: 0, maps: 0, works: 0, live: 0, waiting: 0, game: null, pictures: [] } : { ...g, waiting: asks, pictures: (pictures ?? []).slice(0, 4).map(([m, file, sha]: string[]) => address(site, `maps/${m}`, file, sha)) })) as Home['groups'],
  }
}

/** where a folder lies: in a group, or with somebody's own maps. two people who sort at once come here one after the other */
async function place(t: Ask, me: Me, group: string | null): Promise<string | null> {
  if (group) return (await groupFor(t, me.id, group, 'start')).id
  await t.run('select 1 from users where id = $1 for update', [me.id])
  return null
}
/** all folders of one place. $1 is the group and $2 is him */
const THERE = '(case when $1::uuid is null then f.group_id is null and f.user_id = $2 else f.group_id = $1 end)'
/** the maps that can lie in them */
const MAPS = '(case when $1::uuid is null then m.group_id is null and m.user_id = $2 else m.group_id = $1 end)'

const one = async (t: Ask, me: Me, which: unknown): Promise<Row> => {
  const it = id(which, 'That folder'), f = await t.one('select group_id, user_id from folders where id = $1', [it])
  if (!f || (!f.group_id && f.user_id !== me.id)) throw missing('That folder')
  // somebody outside of the group doesn't learn that there is one
  if (f.group_id && !(await t.one("select 1 from groups g where g.id = $1 and (g.owner_id = $2 or exists(select 1 from members x where x.group_id = g.id and x.user_id = $2 and x.role <> 'asked'))", [f.group_id, me.id]))) throw missing('That folder')
  await place(t, me, f.group_id)
  const now = await t.one('select id, name, maps, parent, group_id, sort from folders where id = $1', [it])
  if (!now) throw missing('That folder')
  return now
}

/** the folder it goes into. it's one of the same place, and never itself or one that lies inside it */
async function above(t: Ask, me: Me, group: string | null, parent: unknown, it?: string): Promise<string | null> {
  if (parent === null || parent === undefined || parent === '') return null
  const p = (await t.one(`select f.id from folders f where f.id = $3 and ${THERE}`, [group, me.id, id(parent, 'That folder')]))?.id as string | undefined
  if (!p) throw missing('That folder')
  if (it && (await over(t, p)).includes(it)) throw new No(422, 'inside', "A folder can't go into itself.")
  return p
}
/** a folder and everything it lies in */
const over = async (t: Ask, it: string) => (await t.many<{ id: string }>('with recursive up as (select id, parent from folders where id = $1 union select f.id, f.parent from folders f join up on f.id = up.parent) select id from up', [it])).map((f) => f.id)

/** the maps out of a list that really lie in this place */
const real = async (t: Ask, me: Me, group: string | null, maps: string[]) => (await t.many<{ id: string }>(`select m.id from unnest($3::uuid[]) with ordinality u(id, n) join maps m on m.id = u.id where ${MAPS} order by u.n`, [group, me.id, maps])).map((m) => m.id)
const uuids = (v: unknown, what: string) => [...new Set(list(v, 1000, 'A folder').map((m) => { if (!isId(m)) throw missing(what); return String(m).toLowerCase() }))]
/** a map is in one folder at a time, so whoever takes it takes it out of the others */
const only = (t: Ask, me: Me, group: string | null, it: string, maps: string[]) => t.run(`update folders f set maps = array(select x from unnest(f.maps) with ordinality u(x, n) where x <> all($4::uuid[]) order by n) where f.id <> $3 and f.maps && $4::uuid[] and ${THERE}`, [group, me.id, it, maps])

/** what the page gets. one that's in the bin still knows its folder, so it goes back there when somebody brings it back */
const seen = async (t: Ask, it: string) => (await t.one<Folder>(`select f.id, f.name, ${LIES} maps, f.parent from folders f where f.id = $1`, [it]))!

export async function makeFolder(site: Site, me: Me, b: Row): Promise<Folder> {
  const name = line(b.name, 60, 'The name', true)
  return site.db.tx(async (t) => {
    const group = await place(t, me, b.group || null), parent = await above(t, me, group, b.parent)
    const n = (await t.one(`select count(*)::int n, coalesce(max(f.sort), 0) last from folders f where ${THERE}`, [group, me.id]))!
    if (n.n >= MOST) throw new No(409, 'full', `There are ${n.n} folders already, and that is the most.`)
    return seen(t, (await t.one('insert into folders (user_id, group_id, parent, name, sort) values ($1, $2, $3, $4, $5) returning id', [me.id, group, parent, name, n.last + 1]))!.id)
  })
}

export async function changeFolder(site: Site, me: Me, which: string, b: Row): Promise<Folder> {
  return site.db.tx(async (t) => {
    const f = await one(t, me, which), parent = b.parent === undefined ? f.parent : await above(t, me, f.group_id, b.parent, f.id)
    let maps: string[] = f.maps
    if (b.put !== undefined || b.out !== undefined) {
      // one goes in or out, and whatever somebody else put in here a second ago stays
      const out = new Set(uuids(b.out ?? [], 'That map')), put = (await real(t, me, f.group_id, uuids(b.put ?? [], 'That map')))
      maps = [...new Set([...f.maps.filter((m: string) => !out.has(m)), ...put])]
      await only(t, me, f.group_id, f.id, put)
    } else if (b.maps !== undefined) {
      // what's in the bin isn't on the page, so it stays in here
      const gone = (await t.many<{ id: string }>('select id from maps where id = any($1::uuid[]) and gone_at is not null', [f.maps])).map((m) => m.id)
      maps = [...new Set([...await real(t, me, f.group_id, uuids(b.maps, 'That map')), ...gone])]
      await only(t, me, f.group_id, f.id, maps)
    }
    await t.run('update folders set name = $2, maps = $3::uuid[], parent = $4 where id = $1', [f.id, b.name === undefined ? f.name : line(b.name, 60, 'The name', true), maps, parent])
    return seen(t, f.id)
  })
}

export async function sortFolders(site: Site, me: Me, order: unknown) {
  const ids = list(order, MOST, 'The folders').map((f) => id(f, 'That folder'))
  await site.db.run('update folders f set sort = o.n from unnest($2::uuid[]) with ordinality o(id, n) where f.id = o.id and f.user_id = $1 and f.group_id is null', [me.id, ids])
}

/** what a folder was, so somebody can have it back. to is where its things went, and null is the top */
export interface Dropped { id: string; name: string; group: string | null; parent: string | null; sort: number; maps: string[]; folders: string[] }

/** nothing in it gets lost: its maps and its folders move up into the folder above, or to the top */
export async function dropFolder(site: Site, me: Me, which: string): Promise<Dropped> {
  return site.db.tx(async (t) => {
    const f = await one(t, me, which), folders = (await t.many<{ id: string }>('select id from folders where parent = $1 order by sort, name', [f.id])).map((x) => x.id)
    if (f.parent) await t.run('update folders set maps = maps || $2::uuid[] where id = $1', [f.parent, f.maps])
    await t.run('update folders set parent = $2 where parent = $1', [f.id, f.parent])
    await t.run('delete from folders where id = $1', [f.id])
    return { id: f.id, name: f.name, group: f.group_id, parent: f.parent, sort: f.sort, maps: f.maps, folders }
  })
}

/** puts a folder back with everything that was in it */
export async function bringFolder(site: Site, me: Me, b: Row): Promise<Folder> {
  const it = id(b.id, 'That folder'), name = line(b.name, 60, 'The name', true), maps = uuids(b.maps, 'That map'), folders = uuids(b.folders, 'That folder')
  return site.db.tx(async (t) => {
    const group = await place(t, me, b.group || null)
    if (await t.one('select 1 from folders where id = $1', [it])) return (await one(t, me, it), seen(t, it))
    // the one it was in may be gone by now too, and then it's on the top
    const parent = b.parent ? await above(t, me, group, b.parent).catch(() => null) : null
    if ((await t.one(`select count(*)::int n from folders f where ${THERE}`, [group, me.id]))!.n >= MOST) throw new No(409, 'full', `There are ${MOST} folders already, and that is the most.`)
    const back = await real(t, me, group, maps)
    await t.run('insert into folders (id, user_id, group_id, parent, name, sort, maps) values ($1, $2, $3, $4, $5, $6, $7::uuid[])', [it, me.id, group, parent, name, Number.isInteger(b.sort) ? b.sort : 0, back])
    await only(t, me, group, it, back)
    // one it lies in now can't go into it
    const up = parent ? await over(t, parent) : []
    await t.run(`update folders f set parent = $3 where f.id = any($4::uuid[]) and f.id <> $3 and ${THERE}`, [group, me.id, it, folders.filter((x) => !up.includes(x))])
    return seen(t, it)
  })
}

/** a map that just got made or copied goes into this folder, when there still is one */
export async function lands(t: Ask, me: Me, map: string, group: string | null, folder: unknown) {
  if (!folder) return
  const it = id(folder, 'That folder')
  await only(t, me, group, it, [map])
  await t.run(`update folders f set maps = f.maps || $4::uuid where f.id = $3 and not $4::uuid = any(f.maps) and ${THERE}`, [group, me.id, it, map])
}

/** what he deleted and can still bring back */
export const bin = (site: Site, me: Me) => cards(site, site.db, me.id, `m.gone_at > now() - interval '30 days' and (m.user_id = $1 or g.owner_id = $1 or (m.made_by = $1 and exists(select 1 from members x where x.group_id = g.id and x.user_id = $1 and x.role <> 'asked')))`)
