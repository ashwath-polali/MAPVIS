import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { here } from '../../server/db.ts'
import type { Dropped, Folder } from '../../server/home.ts'
import { world, type Somebody } from './helper.ts'

const w = world()

/** a group with one of each kind in it */
async function people(name: string) {
  const [owner, helper, member, viewer, stranger] = await Promise.all(['owner', 'admin', 'member', 'viewer', 'stranger'].map((r) => w.person(`${name}-${r}`)))
  const group = (await owner.ask('POST', '/api/groups', { name })).body.group.id as string
  for (const [p, role] of [[helper, 'helper'], [member, 'member'], [viewer, 'viewer']] as const) await w.site.db.run('insert into members (group_id, user_id, role) values ($1, $2, $3)', [group, p.id, role])
  return { owner, helper, member, viewer, stranger, group }
}
const map = async (p: Somebody, title: string, more: object = {}) => (await p.ask('POST', '/api/maps', { title, ...more })).body.map.id as string
const make = async (p: Somebody, name: string, more: object = {}) => (await p.ask('POST', '/api/folders', { name, ...more })).body.folder as Folder
const change = (p: Somebody, id: string, body: object) => p.ask('PATCH', `/api/folders/${id}`, body)
const of = async (p: Somebody, group?: string) => (group ? (await p.ask('GET', `/api/groups/${group}`)).body.group.folders : (await p.ask('GET', '/api/home')).body.folders) as Folder[]
const named = async (p: Somebody, group?: string) => Object.fromEntries((await of(p, group)).map((f) => [f.name, f]))

describe('folders of a group', () => {
  it('everybody who can edit changes them, whoever only looks sees them, and nobody else knows them', async () => {
    const { owner, helper, member, viewer, stranger, group } = await people('sorters')
    const sports = await make(member, 'Sports', { group })
    expect(sports).toEqual({ id: sports.id, name: 'Sports', maps: [], parent: null })
    expect((await change(helper, sports.id, { name: 'All sports' })).status).toBe(200)
    expect((await change(owner, sports.id, { name: 'Sports' })).body.folder.name).toBe('Sports')
    expect(await of(viewer, group)).toEqual([sports])
    // one of the group isn't one of his own
    expect(await of(member)).toEqual([])
    for (const [p, status] of [[viewer, 403], [stranger, 404]] as const) {
      expect((await p.ask('POST', '/api/folders', { name: 'x', group })).status).toBe(status)
      expect((await change(p, sports.id, { name: 'x' })).status).toBe(status)
      expect((await p.ask('DELETE', `/api/folders/${sports.id}`, {})).status).toBe(status)
      expect((await p.ask('POST', '/api/folders/back', { id: crypto.randomUUID(), name: 'x', group, parent: null, sort: 1, maps: [], folders: [] })).status).toBe(status)
    }
    expect(await of(owner, group)).toEqual([sports])
  })

  it('hold maps of the group, and a map is in one of them', async () => {
    const { owner, member, group } = await people('holders'), [a, b] = [await map(member, 'A', { group }), await map(member, 'B', { group })], own = await map(member, 'Mine')
    const [one, two] = [await make(owner, 'One', { group }), await make(owner, 'Two', { group })]
    expect((await change(owner, one.id, { maps: [a, b] })).body.folder.maps).toEqual([a, b])
    // his own map isn't one of the group, so it can't lie there
    expect((await change(member, two.id, { maps: [b, own] })).body.folder.maps).toEqual([b])
    expect((await of(owner, group)).map((f) => f.maps)).toEqual([[a], [b]])
    // and his own folder doesn't take one of the group
    const his = await make(member, 'His')
    expect((await change(member, his.id, { maps: [a, own] })).body.folder.maps).toEqual([own])
    expect((await of(owner, group))[0].maps).toEqual([a])
  })

  it('lie in each other, but never in themselves', async () => {
    const { owner, stranger, group } = await people('nested'), a = await make(owner, 'A', { group }), b = await make(owner, 'B', { group, parent: a.id }), c = await make(owner, 'C', { group, parent: b.id })
    expect([a.parent, b.parent, c.parent]).toEqual([null, a.id, b.id])
    for (const into of [a.id, b.id, c.id]) expect((await change(owner, a.id, { parent: into })).status).toBe(422)
    expect((await change(owner, c.id, { parent: null })).body.folder.parent).toBe(null)
    expect((await change(owner, a.id, { parent: c.id })).body.folder.parent).toBe(c.id)
    // a folder stays in its own place
    const own = await make(owner, 'Own'), foreign = await make(stranger, 'Foreign')
    for (const into of [own.id, foreign.id, crypto.randomUUID()]) expect((await change(owner, a.id, { parent: into })).status).toBe(404)
    expect((await change(owner, own.id, { parent: a.id })).status).toBe(404)
    expect((await owner.ask('POST', '/api/folders', { name: 'x', parent: a.id })).status).toBe(404)
  })

  it('a folder that goes leaves everything in the one above, and undo puts it all back', async () => {
    const { owner, member, group } = await people('undo'), [m, n, o] = [await map(owner, 'M', { group }), await map(owner, 'N', { group }), await map(owner, 'O', { group })]
    const top = await make(owner, 'Top', { group }), mid = await make(owner, 'Mid', { group, parent: top.id }), low = await make(owner, 'Low', { group, parent: mid.id })
    await change(owner, top.id, { maps: [m] })
    await change(owner, mid.id, { maps: [n, o] })
    const before = await of(owner, group)
    const was = (await member.ask('DELETE', `/api/folders/${mid.id}`, {})).body.was as Dropped
    expect(was).toMatchObject({ id: mid.id, name: 'Mid', group, parent: top.id, maps: [n, o], folders: [low.id] })
    let now = await named(owner, group)
    expect(now).toMatchObject({ Top: { maps: [m, n, o] }, Low: { parent: top.id } })
    expect(now.Mid).toBeUndefined()
    expect((await member.ask('POST', '/api/folders/back', was)).body.folder).toEqual({ id: mid.id, name: 'Mid', maps: [n, o], parent: top.id })
    expect(await of(owner, group)).toEqual(before)
    // twice does nothing
    expect((await member.ask('POST', '/api/folders/back', was)).status).toBe(200)
    expect(await of(owner, group)).toEqual(before)

    // one on the top leaves it all on the top
    const gone = (await owner.ask('DELETE', `/api/folders/${top.id}`, {})).body.was as Dropped
    now = await named(owner, group)
    expect(now.Mid.parent).toBe(null)
    expect(Object.values(now).flatMap((f) => f.maps)).toEqual([n, o])
    // by now the other one is the one it would lie in, so only that one doesn't come along
    expect((await owner.ask('POST', '/api/folders/back', { ...gone, parent: low.id })).body.folder).toMatchObject({ parent: low.id, maps: [m] })
    expect((await named(owner, group)).Mid.parent).toBe(null)
  })

  it('stay when whoever made them deletes his account', async () => {
    const { owner, member, group } = await people('stays'), f = await make(member, 'Stays', { group })
    expect((await member.ask('DELETE', '/api/me', { password: 'correct-horse-7' })).status).toBe(200)
    expect(await of(owner, group)).toEqual([f])
  })
})

describe('a map and its folder', () => {
  it('a new one lands in the folder, a copy next to the first one, and one in the bin comes back to where it was', async () => {
    const { owner, group } = await people('lands')
    for (const where of [{ group }, {}]) {
      const f = await make(owner, 'F', where), m = await map(owner, 'M', { ...where, folder: f.id }), maps = async () => (await of(owner, where.group)).find((x) => x.id === f.id)!.maps
      expect(await maps()).toEqual([m])
      const copied = (await owner.ask('POST', `/api/maps/${m}/copy`, where)).body.map.id
      expect(await maps()).toEqual([m, copied])
      await owner.ask('DELETE', `/api/maps/${m}`, {})
      expect(await maps()).toEqual([copied])
      // somebody sorts while it's in the bin, and it still knows where it was
      await change(owner, f.id, { maps: [copied] })
      await owner.ask('POST', `/api/maps/${m}/back`, {})
      expect((await maps()).sort()).toEqual([m, copied].sort())
    }
  })

  it('one that goes into the group leaves his own folder', async () => {
    const { owner, group } = await people('moves'), own = await make(owner, 'Own'), theirs = await make(owner, 'Theirs', { group }), m = await map(owner, 'M', { folder: own.id })
    await owner.ask('POST', `/api/maps/${m}/move`, { group, folder: theirs.id })
    expect((await of(owner))[0].maps).toEqual([])
    expect((await of(owner, group))[0].maps).toEqual([m])
  })
})

describe('what a group is for', () => {
  it('is plain maps until it has an ocean, and the first page knows', async () => {
    const { owner, member, helper, group } = await people('kinds'), m = await map(member, 'M', { group })
    const home = async (p: Somebody) => (await p.ask('GET', '/api/home')).body.groups[0]
    expect(await home(owner)).toMatchObject({ kit: 'plain', game: null, waiting: 0, pictures: [], maps: 1, people: 4 })
    expect((await owner.ask('GET', `/api/maps/${m}`)).body.map).toMatchObject({ kit: 'plain', game: null })
    const game = { name: 'The game', url: 'https://example.com', code: 'abc' }
    await w.site.db.run("update groups set kit = 'ocean', game = $2::jsonb where id = $1", [group, JSON.stringify(game)])
    expect(await home(member)).toMatchObject({ kit: 'ocean', game })
    expect((await owner.ask('GET', `/api/groups/${group}`)).body.group).toMatchObject({ kit: 'ocean', game, folders: [] })
    expect((await owner.ask('GET', `/api/maps/${m}`)).body.map).toMatchObject({ kit: 'ocean', game })
    // whoever says yes sees how many wait for him, and nobody else does
    await w.site.db.run("with v as (insert into versions (map_id, rev, by_id, why, files, spots) values ($1::uuid, 1, $2::uuid, 'asked', '{}', '[]') returning id) insert into reviews (map_id, what, by_id, version_id) select $1::uuid, 'idea', $2::uuid, id from v", [m, member.id])
    expect([(await home(owner)).waiting, (await home(helper)).waiting, (await home(member)).waiting]).toEqual([1, 1, 0])
  })
})

it('a database from before gets it all, and nothing in it looks empty afterwards', async () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'mapvis-old-')), [me, club, game, chess] = Array.from({ length: 4 }, () => crypto.randomUUID()), [a, b, own] = Array.from({ length: 3 }, () => crypto.randomUUID())
  let db = await here(folder)
  await db.run('alter table folders drop column group_id, drop column parent')
  await db.run('alter table groups drop column kit, drop column game')
  await db.run("insert into users (id, nick, pass) values ($1, 'old', 'x')", [me])
  for (const [id, places, key] of [[club, { waters: [], places: [{ id: 'one' }] }, null], [game, {}, 'key'], [chess, {}, null]] as const) await db.run('insert into groups (id, name, owner_id, code, places, game_key) values ($1::uuid, $5, $2, $5, $3::jsonb, $4)', [id, me, JSON.stringify(places), key, id])
  for (const [id, slug, group] of [[a, 'a', club], [b, 'b', club], [own, 'own', null]] as const) await db.run('insert into maps (id, slug, title, user_id, group_id) values ($1, $2, $2::text, $3, $4)', [id, slug, group ? null : me, group])
  for (const [name, maps] of [['theirs', [a, b]], ['mixed', [own, a]], ['empty', []]] as const) await db.run('insert into folders (user_id, name, maps) values ($1, $2, $3::uuid[])', [me, name, maps])
  await db.close()
  // it runs every time, so twice has to be the same as once
  for (let i = 0; i < 2; i++) {
    db = await here(folder)
    expect(Object.fromEntries((await db.many('select id, kit from groups')).map((g) => [g.id, g.kit]))).toEqual({ [club]: 'ocean', [game]: 'ocean', [chess]: 'plain' })
    expect(Object.fromEntries((await db.many('select name, group_id, parent from folders')).map((f) => [f.name, [f.group_id, f.parent]]))).toEqual({ theirs: [club, null], mixed: [null, null], empty: [null, null] })
    await db.close()
  }
  rmSync(folder, { recursive: true, force: true })
})
