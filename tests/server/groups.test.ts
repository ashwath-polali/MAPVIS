import { describe, expect, it } from 'vitest'
import { finished, PASSWORD, people, world, type Somebody } from './helper.ts'

const w = world()
const PLACES = {
  waters: [{ id: 'arts', name: 'Arts', x: 0, y: 0 }],
  places: [
    { id: 'choir', name: 'Choir', kind: 'club', water: 'arts', x: 10, y: 20, about: 'People sing.', who: 'free' }, { id: 'yearbook', name: 'Yearbook', kind: 'class', water: 'arts', x: 30, y: 20, about: '', who: 'free', years: 2 },
    { id: 'band', name: 'Band', kind: 'class', water: 'arts', x: 50, y: 20, about: '', who: 'done', years: 4 },
  ],
}
const owners = async (group: string) => (await w.site.db.one<{ n: number }>("select count(*)::int n from groups where id = $1 and owner_id is not null", [group]))!.n

describe('the link of a group', () => {
  it('is off until the owner turns it on, and then whoever has it is in', async () => {
    const owner = await w.person('own1'), p = await w.person('new1')
    const g = (await owner.ask('POST', '/api/groups', { name: 'Harbor', about: 'We build harbors.' })).body.group
    expect(g).toMatchObject({ role: 'owner', link: { on: false }, people: [{ nick: 'own1', role: 'owner' }], asking: [], painting: { most: 0, used: 0, left: 0, hasKey: false } })
    const code = g.link.code
    for (const who of [p, w.nobody()]) expect((await who.ask('GET', `/api/join/${code}`)).status).toBe(404)
    expect((await p.ask('POST', `/api/join/${code}`, {})).status).toBe(404)
    const link = (await owner.ask('PUT', `/api/groups/${g.id}/link`, { on: true })).body.link
    expect(link).toMatchObject({ on: true, code, role: 'member' })
    expect(Math.round((+new Date(link.until) - Date.now()) / 86_400_000)).toBe(7)
    // the page can say what it is before he has an account
    expect((await w.nobody().ask('GET', `/api/join/${code}`)).body).toEqual({ group: { id: g.id, name: 'Harbor', about: 'We build harbors.', owner: 'own1' }, role: null, as: 'member' })
    expect((await w.nobody().ask('POST', `/api/join/${code}`, {})).status).toBe(401)
    // looking at the page isn't being in it
    expect((await p.ask('GET', `/api/groups/${g.id}`)).status).toBe(404)
    expect((await p.ask('POST', '/api/maps', { title: 'Too early', group: g.id })).status).toBe(404)
    for (const _ of [1, 2]) expect((await p.ask('POST', `/api/join/${code}`, {})).body).toEqual({ role: 'member' })
    expect((await owner.ask('POST', `/api/join/${code}`, {})).body).toEqual({ role: 'owner' })
    expect((await p.ask('GET', '/api/home')).body.groups).toEqual([{ id: g.id, name: 'Harbor', role: 'member', people: 2, maps: 0, works: 0, live: 0, waiting: 0, kit: 'plain', game: null, pictures: [] }])
    const yes = (await owner.ask('GET', `/api/groups/${g.id}`)).body.group
    expect(yes.people.map((x: Somebody & { role: string }) => [x.nick, x.role])).toEqual([['own1', 'owner'], ['new1', 'member']])
    const his = (await p.ask('GET', `/api/groups/${g.id}`)).body.group
    // what only the owner needs isn't there for anybody else
    expect(his).toMatchObject({ role: 'member', link: null, asking: [] })
    expect((await p.ask('GET', '/api/me')).body.me.home).toEqual({ id: g.id, name: 'Harbor', owner: 'own1' })
  })

  it('stops working when it is turned off or when there is a fresh one', async () => {
    const { owner, stranger, group, code } = await people(w, 'link')
    await owner.ask('PUT', `/api/groups/${group}/link`, { on: false })
    const off = await stranger.ask('POST', `/api/join/${code}`, {}), never = await stranger.ask('POST', '/api/join/abcdefghjkmn', {})
    expect(off.status).toBe(404)
    // nobody can tell a link that's off from one that was never there
    expect(off.body).toEqual(never.body)
    const { link } = (await owner.ask('PUT', `/api/groups/${group}/link`, { on: true, fresh: true })).body
    expect(link.code).not.toBe(code)
    expect((await stranger.ask('POST', `/api/join/${code}`, {})).status).toBe(404)
    expect((await stranger.ask('POST', `/api/join/${link.code}`, {})).body).toEqual({ role: 'member' })
  })

  it('stops by itself, and gives what the owner picked for it', async () => {
    const { owner, helper, member, stranger, gone, group, code } = await people(w, 'days'), set = async (what: object) => (await owner.ask('PUT', `/api/groups/${group}/link`, what)).body.link
    expect(await set({ days: 0, role: 'viewer' })).toEqual({ on: true, code, until: null, role: 'viewer' })
    expect((await w.nobody().ask('GET', `/api/join/${code}`)).body.as).toBe('viewer')
    expect((await stranger.ask('POST', `/api/join/${code}`, {})).body).toEqual({ role: 'viewer' })
    // somebody who's in already stays what he is, and nobody gets more out of a second link
    for (const [p, role] of [[helper, 'helper'], [member, 'member']] as const) expect((await p.ask('POST', `/api/join/${code}`, {})).body).toEqual({ role })
    await set({ role: 'member' })
    expect((await stranger.ask('POST', `/api/join/${code}`, {})).body).toEqual({ role: 'viewer' })

    expect(Math.round((+new Date((await set({ days: 1 })).until) - Date.now()) / 3_600_000)).toBe(24)
    await w.site.db.run("update groups set link_until = now() - interval '1 minute' where id = $1", [group])
    expect((await gone.ask('POST', `/api/join/${code}`, {})).status).toBe(404)
    expect((await owner.ask('GET', `/api/groups/${group}`)).body.group.link).toMatchObject({ on: false })
    // turned on again it has a week, and not the minute from before
    expect(+new Date((await set({ on: true })).until)).toBeGreaterThan(Date.now() + 6 * 86_400_000)
    expect((await gone.ask('POST', `/api/join/${code}`, {})).status).toBe(200)
    for (const what of [{ days: 3 }, { days: '7' }, { role: 'helper' }, { role: 'owner' }]) expect((await owner.ask('PUT', `/api/groups/${group}/link`, what)).status).toBe(400)
    for (const p of [helper, member]) expect((await p.ask('PUT', `/api/groups/${group}/link`, { days: 30 })).status).toBe(403)
  })

  it("somebody who asked before links let people right in still gets his answer from the owner", async () => {
    const { owner, helper, stranger, group } = await people(w, 'yes')
    await w.site.db.run("insert into members (group_id, user_id, role) values ($1, $2, 'asked')", [group, stranger.id])
    expect((await owner.ask('GET', '/api/waiting')).body.list).toMatchObject([{ kind: 'join', person: { nick: 'stranger-yes' } }])
    expect((await owner.ask('GET', '/api/home')).body.waiting).toBe(1)
    expect((await stranger.ask('GET', '/api/home')).body.groups).toMatchObject([{ role: 'asked', people: 0, maps: 0 }])
    expect((await helper.ask('PUT', `/api/groups/${group}/people/${stranger.id}`, { role: 'member' })).status).toBe(403)
    expect((await stranger.ask('PUT', `/api/groups/${group}/people/${stranger.id}`, { role: 'member' })).status).toBe(404)
    expect((await stranger.ask('GET', `/api/groups/${group}`)).status).toBe(404)
    // somebody who never asked can't be put in either
    const quiet = await w.person('quiet-yes')
    expect((await owner.ask('PUT', `/api/groups/${group}/people/${quiet.id}`, { role: 'member' })).status).toBe(404)
    for (const role of ['owner', 'asked', '', null]) expect((await owner.ask('PUT', `/api/groups/${group}/people/${stranger.id}`, { role })).status).toBe(400)
    // a no
    expect((await owner.ask('DELETE', `/api/groups/${group}/people/${stranger.id}`, {})).body.group.asking).toEqual([])
    expect((await stranger.ask('GET', '/api/home')).body.groups).toEqual([])
  })
})

describe('somebody who gets taken out', () => {
  it("sees nothing any more, isn't in the way, and what he built stays", async () => {
    const { owner, other, group, code } = await people(w, 'out')
    const map = (await other.ask('POST', '/api/maps', { title: 'Old tower', group })).body.map
    const saved = await other.ask('POST', `/api/maps/${map.id}/save`, { base: 1, files: finished() })
    const file = saved.body.files['paint.txt'].url
    expect((await owner.ask('GET', `/api/maps/${map.id}`)).body.map.hand).toMatchObject({ nick: 'other-out', mine: false })
    const got = await owner.ask('DELETE', `/api/groups/${group}/people/${other.id}`, {})
    expect(got.body.group.people.map((p: Somebody) => p.nick)).not.toContain('other-out')
    for (const [method, way, body] of [['GET', `/api/maps/${map.id}`], ['GET', '/api/maps/old-tower'], ['POST', `/api/maps/${map.id}/save`, { base: 2, files: {} }], ['POST', `/api/maps/${map.id}/hand`, {}], ['GET', `/api/groups/${group}`]] as const) expect((await other.ask(method, way, body)).status).toBe(404)
    expect((await other.ask('GET', '/api/home')).body).toMatchObject({ maps: [], groups: [] })
    expect((await owner.ask('GET', `/api/maps/${map.id}`)).body.map).toMatchObject({ people: [], hand: null, title: 'Old tower' })
    // the address of a file he had open works until the day is over, and that's the only thing left
    expect((await other.ask('GET', file)).status).toBe(200)
    // the link he had doesn't bring him back
    expect((await other.ask('POST', `/api/join/${code}`, {})).status).toBe(404)
    expect((await other.ask('GET', `/api/maps/${map.id}`)).status).toBe(404)
  })

  it('can also go by himself, but the owner has to hand it over first', async () => {
    const { owner, member, helper, group } = await people(w, 'leave')
    expect((await member.ask('DELETE', `/api/groups/${group}/people/${member.id}`, {})).body).toEqual({ group: null })
    expect((await member.ask('DELETE', `/api/groups/${group}/people/${helper.id}`, {})).status).toBe(404)
    expect((await helper.ask('DELETE', `/api/groups/${group}/people/${helper.id}`, {})).status).toBe(200)
    const stay = await owner.ask('DELETE', `/api/groups/${group}/people/${owner.id}`, {})
    expect([stay.status, stay.body.say]).toEqual([403, 'You own this group, so hand it to somebody else first.'])
  })
})

describe('the owner', () => {
  it('is always exactly one, also when he hands it over', async () => {
    const { owner, helper, member, stranger, foreign, group } = await people(w, 'hand')
    const hand = (p: Somebody, to: string, password = PASSWORD) => p.ask('POST', `/api/groups/${group}/owner`, { person: to, password })
    expect((await hand(owner, helper.id, 'not-my-password')).status).toBe(403)
    expect((await hand(owner, stranger.id)).status).toBe(404)
    expect((await hand(owner, foreign.id)).status).toBe(404)
    expect((await hand(owner, owner.id)).status).toBe(404)
    // two at once: one of them wins, and there's still one owner
    const both = await Promise.all([hand(owner, helper.id), hand(owner, member.id)])
    expect(both.map((r) => r.status).sort()).toEqual([200, 403])
    expect(await owners(group)).toBe(1)
    const now = (await owner.ask('GET', `/api/groups/${group}`)).body.group
    expect(now.role).toBe('helper')
    expect(now.people.filter((p: { role: string }) => p.role === 'owner')).toHaveLength(1)
    expect(now.people).toHaveLength(4)
    // what only an owner can do is over for him right away
    expect((await owner.ask('PATCH', `/api/groups/${group}`, { most: 9999 })).status).toBe(403)
    expect((await owner.ask('PUT', `/api/groups/${group}/link`, { on: false })).status).toBe(403)
  })

  it("can't be taken out or made something else by a helper or by himself", async () => {
    const { owner, helper, group } = await people(w, 'boss')
    expect((await helper.ask('DELETE', `/api/groups/${group}/people/${owner.id}`, {})).status).toBe(403)
    expect((await owner.ask('PUT', `/api/groups/${group}/people/${owner.id}`, { role: 'member' })).status).toBe(404)
    expect((await helper.ask('PUT', `/api/groups/${group}/people/${helper.id}`, { role: 'helper' })).status).toBe(403)
  })

  it('closes the group only when nobody else is in it, and everything goes with it', async () => {
    const { owner, helper, member, other, group } = await people(w, 'close')
    const map = (await owner.ask('POST', '/api/maps', { title: 'Last one', group })).body.map.id
    await owner.ask('POST', `/api/maps/${map}/save`, { base: 1, files: finished() })
    expect((await owner.ask('DELETE', `/api/groups/${group}`, { password: PASSWORD })).status).toBe(409)
    for (const p of [helper, member, other]) await owner.ask('DELETE', `/api/groups/${group}/people/${p.id}`, {})
    expect((await owner.ask('DELETE', `/api/groups/${group}`, { password: 'not-my-password' })).status).toBe(403)
    expect((await w.site.files.list(`maps/${map}/`)).length).toBeGreaterThan(3)
    expect((await owner.ask('DELETE', `/api/groups/${group}`, { password: PASSWORD })).status).toBe(200)
    expect(await w.site.files.list(`maps/${map}/`)).toEqual([])
    expect((await owner.ask('GET', `/api/maps/${map}`)).status).toBe(404)
  })
})

describe('a new password from the owner', () => {
  it('works once, and then he has to pick his own', async () => {
    const { owner, helper, member, group } = await people(w, 'pass')
    const fresh = (p: Somebody, who: Somebody, password = PASSWORD) => p.ask('POST', `/api/groups/${group}/people/${who.id}/password`, { password })
    expect((await fresh(helper, member)).status).toBe(403)
    expect((await fresh(owner, member, 'not-my-password')).status).toBe(403)
    const { password } = (await fresh(owner, member)).body
    expect(password).toMatch(/^[a-z]+-[a-z]+-[a-z]+-[a-z]+-\d\d$/)
    // he's out everywhere, and the old one is worth nothing
    expect((await member.ask('GET', '/api/me')).body.me).toBeNull()
    expect((await member.ask('POST', '/api/signin', { nick: 'member-pass', password: PASSWORD })).status).toBe(401)
    expect((await member.ask('POST', '/api/signin', { nick: 'member-pass', password })).body.me.newPassword).toBe(true)
    for (const way of ['/api/things', `/api/groups/${group}`, '/api/bin', '/api/keys']) expect((await member.ask('GET', way)).body.error).toBe('password')
    expect((await member.ask('GET', '/api/home')).body).toMatchObject({ me: { newPassword: true }, maps: [], groups: [] })
    expect((await member.ask('POST', '/api/maps', { title: 'x' })).status).toBe(403)
    expect((await member.ask('POST', '/api/me/password', { now: password, next: 'my-very-own-one' })).body.me.newPassword).toBe(false)
    expect((await member.ask('GET', `/api/groups/${group}`)).status).toBe(200)
    // the new password isn't in the log or in the table
    expect(JSON.stringify([w.log, await w.site.db.many('select * from users')])).not.toContain(password)
  })

  it("only for people whose first group it is, or somebody could take over an account with a link", async () => {
    const { member, owner } = await people(w, 'first'), thief = await w.person('thief')
    const trap = (await thief.ask('POST', '/api/groups', { name: 'Come in' })).body.group.id, { code } = (await thief.ask('PUT', `/api/groups/${trap}/link`, { on: true })).body.link
    const fresh = (who: Somebody) => thief.ask('POST', `/api/groups/${trap}/people/${who.id}/password`, { password: PASSWORD })
    for (const p of [member, owner]) {
      await p.ask('POST', `/api/join/${code}`, {})
      expect((await fresh(p)).status).toBe(403)
      // also not after the thief made him something else
      await thief.ask('PUT', `/api/groups/${trap}/people/${p.id}`, { role: 'viewer' })
      expect((await fresh(p)).status).toBe(403)
      expect((await p.ask('GET', '/api/me')).body.me.nick).toBe(p.nick)
    }
    expect((await fresh(await w.person('not-in-it'))).status).toBe(404)
  })
})

describe('the ocean of a group', () => {
  it('shows what is free, and a place belongs to one map', async () => {
    const { owner, helper, member, other, foreign, group } = await people(w, 'sea')
    expect((await owner.ask('PUT', `/api/groups/${group}/places`, PLACES)).body).toEqual({ places: 3 })
    expect((await owner.ask('PUT', `/api/groups/${group}/places`, { places: [{ id: 'a', name: 'A', x: 1, y: 1 }, { id: 'a', name: 'B', x: 1, y: 1 }] })).status).toBe(422)
    expect((await owner.ask('PUT', `/api/groups/${group}/places`, { places: [{ id: 'a', name: 'A', x: 'here' }] })).status).toBe(400)
    expect((await owner.ask('PUT', `/api/groups/${group}/places`, { places: [{ id: 'a', name: 'A', x: 1, y: 1, years: 5 }] })).status).toBe(400)
    // three people want the choir at the same moment
    const all = await Promise.all([member, other, helper].map((p) => p.ask('POST', '/api/maps', { title: `Choir by ${p.nick}`, group, spot: 'choir' })))
    expect(all.map((r) => r.status).sort()).toEqual([200, 409, 409])
    expect(all.find((r) => r.status === 409)!.body).toMatchObject({ error: 'spot', say: expect.stringMatching(/builds Choir already\. Take another place\.$/) })
    const map = all.find((r) => r.status === 200)!.body.map
    // and nothing is left of the two that were slower
    expect((await owner.ask('GET', `/api/groups/${group}`)).body.group).toMatchObject({ free: 1, maps: [{ id: map.id, spot: 'choir' }] })
    const sea = (await member.ask('GET', `/api/groups/${group}/places`)).body
    expect(sea.waters).toEqual(PLACES.waters)
    expect(sea.places.map((p: { id: string; free: boolean; map: { id: string } | null }) => [p.id, p.free, p.map?.id ?? null])).toEqual([['choir', false, map.id], ['yearbook', true, null], ['band', false, null]])
    // and everybody hears how many rounds he needs, before he makes them up
    expect(sea.places.map((p: { years?: number }) => p.years)).toEqual([undefined, 2, 4])
    expect(map.years).toBeNull()
    expect((await owner.ask('POST', '/api/maps', { title: 'Yearbook', group, spot: 'yearbook' })).body.map.years).toBe(2)
    expect((await member.ask('POST', '/api/maps', { title: 'Band', group, spot: 'band' })).body.error).toBe('spot')
    expect((await member.ask('POST', '/api/maps', { title: 'Moon', group, spot: 'moon' })).status).toBe(422)
    expect((await foreign.ask('POST', '/api/maps', { title: 'Yearbook', group, spot: 'yearbook' })).status).toBe(404)
    expect((await owner.ask('POST', '/api/maps', { title: 'Band', group, spot: 'band' })).status).toBe(200)
    // whoever deletes his map makes the place free again
    const by = [member, other, helper].find((p) => p.nick === map.people[0].nick)!
    expect((await by.ask('DELETE', `/api/maps/${map.id}`, {})).status).toBe(200)
    expect((await other.ask('POST', '/api/maps', { title: 'Choir again', group, spot: 'choir' })).status).toBe(200)
    // it comes back from the bin without the place, because somebody has it now
    expect((await owner.ask('POST', `/api/maps/${map.id}/back`, {})).body.map.spot).toBeNull()
  })
})
