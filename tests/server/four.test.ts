import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { describe, expect, it } from 'vitest'
import { here } from '../../server/db.ts'
import { finished, PASSWORD, people, SPOTS, world, type Somebody } from './helper.ts'

const w = world()

/** the owner, somebody who runs the group with him, two who can edit and one who can only look, and an island the first one of the two made */
async function club(tag: string) {
  const p = await people(w, tag), viewer = await w.person(`viewer-${tag}`), { owner, member, group } = p
  await w.site.db.run("insert into members (group_id, user_id, role) values ($1, $2, 'member')", [group, viewer.id])
  await owner.ask('PUT', `/api/groups/${group}/people/${viewer.id}`, { role: 'viewer' })
  await owner.ask('PATCH', `/api/groups/${group}`, { most: 1000 })
  const map = (await member.ask('POST', '/api/maps', { title: `Harbor ${tag}`, group })).body.map
  await member.ask('POST', `/api/maps/${map.id}/save`, { base: 1, files: finished(), spots: SPOTS })
  await member.ask('POST', `/api/maps/${map.id}/hand`, { drop: true })
  return { ...p, viewer, map: map.id as string, slug: map.slug as string }
}
const see = async (p: Somebody, map: string) => (await p.ask('GET', `/api/maps/${map}`)).body.map
const write = async (p: Somebody, map: string, words: string) => {
  const got = await p.ask('POST', `/api/maps/${map}/save`, { base: (await see(p, map)).rev, files: { 'paint.txt': words } })
  await p.ask('POST', `/api/maps/${map}/hand`, { drop: true })
  return got
}
const words = async (p: Somebody, map: string) => (await p.ask('GET', (await see(p, map)).files['paint.txt'].url)).bytes.toString()

describe('the four kinds of people in a group', () => {
  it('whoever can edit opens and changes every island, and is one of the people who build it from then on', async () => {
    const { owner, helper, member, other, map, group } = await club('edit')
    for (const [p, says] of [[other, 'from other'], [helper, 'from helper'], [owner, 'from the owner']] as const) {
      expect((await see(p, map)).may).toContain('build')
      expect((await write(p, map, says)).status).toBe(200)
      expect(await words(member, map)).toBe(says)
    }
    // the owner looks after all of them, so he isn't listed because of that
    expect((await see(member, map)).people.map((q: Somebody) => q.nick)).toEqual(['helper-edit', 'member-edit', 'other-edit'])
    expect((await other.ask('GET', '/api/home')).body.maps.map((m: { id: string }) => m.id)).toEqual([map])
    const all = (await owner.ask('GET', `/api/groups/${group}`)).body.group.people as { nick: string; maps: { id: string }[] }[]
    expect(Object.fromEntries(all.map((q) => [q.nick.split('-')[0], q.maps.length]))).toEqual({ owner: 0, helper: 1, member: 1, other: 1, viewer: 0 })
  })

  it("somebody who can only look sees everything and changes nothing", async () => {
    const { owner, viewer, map, group } = await club('look'), seen = await see(viewer, map)
    expect(seen.may).toEqual(['look'])
    expect(seen.files['map/scene.png'].url).toBeTruthy()
    expect((await viewer.ask('GET', `/api/groups/${group}`)).body.group).toMatchObject({ role: 'viewer', may: ['see', 'leave'], link: null })
    const got = await write(viewer, map, 'mine now')
    expect(got.status).toBe(403)
    expect(got.body.say).toBe('You can only look at this one. The owner of the group can change that.')
    expect((await viewer.ask('POST', '/api/maps', { title: 'Mine', group })).status).toBe(403)
    expect((await viewer.ask('POST', `/api/maps/${map}/ask`, { what: 'idea', says: '' })).status).toBe(403)
    // his own things have nothing to do with the group
    expect((await viewer.ask('POST', '/api/maps', { title: 'Alone' })).status).toBe(200)
    expect((await see(owner, map)).rev).toBe(2)
  })

  it('what is in the game stays the way it is until somebody else says yes', async () => {
    const { owner, helper, member, other, viewer, map, slug } = await club('game'), inGame = async () => {
      const got = (await w.nobody().ask('GET', `/api/v1/maps/${slug}`)).body
      return got.version as number | undefined
    }
    const ask = async (p: Somebody) => (await p.ask('POST', `/api/maps/${map}/ask`, { what: 'game', says: '' })).body.review.id, yes = async (p: Somebody, r: string) => (await p.ask('POST', `/api/reviews/${r}/answer`, { answer: 'yes', words: '' })).status
    const first = await ask(other)
    for (const p of [other, member, viewer]) expect(await yes(p, first)).toBe(403)
    expect(await inGame()).toBeUndefined()
    expect(await yes(helper, first)).toBe(200)
    expect(await inGame()).toBe(1)
    expect(await see(owner, map)).toMatchObject({ live: 1, works: false })

    // somebody changes it, so it's in the works again, and the game doesn't notice
    await write(other, map, 'a bigger harbor')
    expect(await see(owner, map)).toMatchObject({ live: 1, works: true })
    expect(await inGame()).toBe(1)
    // a helper who built on it doesn't say yes to it any more, also not when somebody else asks
    await write(helper, map, 'the biggest harbor')
    const second = await ask(member)
    expect(await yes(helper, second)).toBe(403)
    expect(await inGame()).toBe(1)
    expect(await yes(owner, second)).toBe(200)
    expect(await inGame()).toBe(2)
    expect((await owner.ask('GET', '/api/home')).body.groups[0]).toMatchObject({ people: 5, maps: 1, works: 0, live: 1 })
  })

  it('the owner takes the right away in the middle of it, and gives it back', async () => {
    const { owner, helper, member, viewer, map, group } = await club('away'), make = (p: Somebody, who: Somebody, role: string) => p.ask('PUT', `/api/groups/${group}/people/${who.id}`, { role })
    expect((await member.ask('POST', `/api/maps/${map}/hand`, {})).status).toBe(200)
    // nobody but the owner says what somebody may do
    for (const p of [helper, member, viewer]) expect((await make(p, viewer, 'helper')).status).toBe(403)
    expect((await make(owner, member, 'viewer')).body.group.people.find((p: Somebody) => p.id === member.id).role).toBe('viewer')
    expect((await member.ask('POST', `/api/maps/${map}/save`, { base: 2, files: {} })).status).toBe(403)
    // he isn't in the way of the others, and what he made still has his name on it
    expect(await see(owner, map)).toMatchObject({ hand: null, people: [{ nick: 'member-away' }] })
    expect((await see(member, map)).may).toEqual(['look'])
    expect((await member.ask('DELETE', `/api/maps/${map}`, {})).status).toBe(403)
    await make(owner, member, 'member')
    expect((await write(member, map, 'back again')).status).toBe(200)
  })
})

describe('an account', () => {
  it('gets another nickname, and he signs in with it from then on', async () => {
    const p = await w.person('first-name'), q = await w.person('taken')
    expect((await p.ask('PATCH', '/api/me', { nick: 'TAKEN' })).body).toMatchObject({ error: 'nick', say: 'Somebody has that nickname already.' })
    expect((await p.ask('PATCH', '/api/me', { nick: 'no spaces' })).status).toBe(422)
    expect((await p.ask('PATCH', '/api/me', { nick: ' second-name ' })).body.me.nick).toBe('second-name')
    // only the big letters is fine too
    expect((await p.ask('PATCH', '/api/me', { nick: 'Second-Name' })).body.me.nick).toBe('Second-Name')
    expect((await w.nobody().ask('POST', '/api/signin', { nick: 'first-name', password: PASSWORD })).status).toBe(401)
    expect((await w.nobody().ask('POST', '/api/signin', { nick: 'second-name', password: PASSWORD })).status).toBe(200)
    expect((await q.ask('GET', '/api/me')).body.me.nick).toBe('taken')
  })

  it('signs out here, or on every computer at once', async () => {
    const p = await w.person('three-tabs'), more = await Promise.all([1, 2].map(async () => { const q = w.nobody(); await q.ask('POST', '/api/signin', { nick: 'three-tabs', password: PASSWORD }); return q })), other = await w.person('stays-in')
    const inside = async (...all: Somebody[]) => Promise.all(all.map(async (q) => !!(await q.ask('GET', '/api/me')).body.me))
    await more[0].ask('POST', '/api/signout', {})
    expect(await inside(p, ...more)).toEqual([true, false, true])
    await p.ask('POST', '/api/keys', { back: 'http://localhost:5999/', state: 'x' })
    await p.ask('POST', '/api/signout', { everywhere: true })
    expect(await inside(p, ...more, other)).toEqual([false, false, false, true])
    expect(await w.site.db.many('select 1 from keys where user_id = $1', [p.id])).toEqual([])
    // somebody who isn't signed in can't throw anybody out
    expect((await w.nobody().ask('POST', '/api/signout', { everywhere: true })).status).toBe(200)
    expect(await inside(other)).toEqual([true])
  })
})

describe('a database from before', () => {
  it('gets what came later, keeps what it has, and opens as often as somebody wants', async () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'mapvis-old-')), old = await PGlite.create(folder)
    await old.exec(readFileSync(new URL('../../server/tables.sql', import.meta.url), 'utf8'))
    await old.exec("insert into users (nick, pass) values ('ash', 'x'), ('mia', 'x'); insert into groups (name, owner_id, code, link_on) select 'Club', id, 'abc', true from users where nick = 'ash'; insert into members (group_id, user_id, role) select g.id, u.id, 'member' from groups g, users u where u.nick = 'mia'")
    await old.close()
    for (const time of [1, 2, 3]) {
      const db = await here(folder)
      // with the old link somebody could only ask, so it goes off once. when the owner turned it on again it stays on
      expect(await db.one('select link_on, link_until, link_role from groups')).toEqual({ link_on: time > 1, link_until: null, link_role: 'member' })
      await db.run('update groups set link_on = true')
      expect(await db.run("update members set role = 'viewer'")).toBe(1)
      await expect(db.run("update members set role = 'king'")).rejects.toThrow()
      await db.close()
    }
    rmSync(folder, { recursive: true, force: true })
  })
})
