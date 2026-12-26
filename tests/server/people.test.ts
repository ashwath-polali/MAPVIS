import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { finished, open, PASSWORD, SPOTS, world } from './helper.ts'

const w = world()
const wrong = { password: 'not-the-right-one' }

describe('an account', () => {
  it('needs a nickname and a password and nothing else', async () => {
    const p = w.nobody(), got = await p.ask('POST', '/api/signup', { nick: 'Marlin', password: PASSWORD, email: 'x@example.com', name: 'Somebody' })
    expect(got.status).toBe(200)
    expect(got.body.me).toEqual({ id: expect.any(String), nick: 'Marlin', newPassword: false, hasKey: false, home: null, at: expect.any(String) })
    expect((await p.ask('GET', '/api/me')).body.me.nick).toBe('Marlin')
    expect(JSON.stringify(await w.site.db.many('select * from users'))).not.toMatch(/example|Somebody/)
    // big and small letters are the same name
    expect((await w.nobody().ask('POST', '/api/signup', { nick: 'marlin', password: PASSWORD })).status).toBe(409)
    const back = w.nobody()
    expect((await back.ask('POST', '/api/signin', { nick: ' MARLIN ', password: PASSWORD })).status).toBe(200)
    expect((await back.ask('GET', '/api/home')).body).toMatchObject({ me: { nick: 'Marlin' }, folders: [], maps: [], groups: [], waiting: 0 })
  })

  it('says why a nickname or a password is no good', async () => {
    const say = async (nick: unknown, password: unknown) => { const r = await w.nobody().ask('POST', '/api/signup', { nick, password }); return [r.status, r.body.error] }
    for (const nick of ['', 'a', 'a b', 'x@y.com', '-dash', 'a'.repeat(21), '<b>hi</b>', 'münchen']) expect(await say(nick, PASSWORD)).toEqual([422, 'nick'])
    expect(await say(7, PASSWORD)).toEqual([400, 'broken'])
    for (const password of ['short', 'password1', 'Baseball', 'aaaaaaaaaa', 'pelican-9', 'x'.repeat(201), 12345678, undefined]) expect(await say('pelican-9', password)).toEqual([422, 'password'])
  })

  it('keeps no password and no cookie the way it is, and says neither in an answer or in the log', async () => {
    const p = await w.person('secretive'), all = JSON.stringify([await w.site.db.many('select * from users'), await w.site.db.many('select * from sessions')])
    const cookie = p.cookie.split('=')[1]
    expect(cookie).toHaveLength(43)
    expect(all).not.toContain(PASSWORD)
    expect(all).not.toContain(cookie)
    expect(all).toMatch(/scrypt\$/)
    for (const way of ['/api/me', '/api/home']) expect(JSON.stringify((await p.ask('GET', way)).body)).not.toMatch(/scrypt|tries|pass"/)
    expect(w.log.join('\n')).not.toMatch(/secretive|Marlin|127\.0\.0\.1/i)
    expect(w.log.join('\n')).not.toContain(cookie)
  })

  it('has a cookie no page can read, and only over https when it is on the internet', async () => {
    const got = await w.nobody().ask('POST', '/api/signup', { nick: 'baker', password: PASSWORD })
    expect(got.headers.get('set-cookie')).toMatch(/^mapvis=[\w-]{43}; Path=\/; Max-Age=5184000; HttpOnly; SameSite=Lax$/)
    const online = await open({ hosted: true })
    try {
      const there = await online.nobody().ask('POST', '/api/signup', { nick: 'baker', password: PASSWORD })
      expect(there.headers.get('set-cookie')).toMatch(/^__Host-mapvis=[\w-]{43}; .*HttpOnly; SameSite=Lax; Secure$/)
    } finally { await online.close() }
  })

  it('ends when he signs out, and by itself after sixty days', async () => {
    const p = await w.person('visitor'), old = p.cookie
    await w.site.db.run("update sessions set ends_at = now() - interval '1 second' where user_id = $1", [p.id])
    expect((await p.ask('GET', '/api/me')).body.me).toBeNull()
    await p.ask('POST', '/api/signin', { nick: 'visitor', password: PASSWORD })
    // the one that was over is gone from the table too
    expect((await w.site.db.many('select 1 from sessions where user_id = $1', [p.id]))).toHaveLength(1)
    const stolen = p.cookie
    await p.ask('POST', '/api/signout', {})
    p.cookie = stolen
    expect((await p.ask('GET', '/api/me')).body.me).toBeNull()
    p.cookie = old
    expect((await p.ask('GET', '/api/bin')).status).toBe(401)
    // one that's made up, and one that has something nasty in it
    for (const c of ['mapvis=' + 'a'.repeat(43), "mapvis=' or 1=1 --", 'mapvis=']) { p.cookie = c; expect((await p.ask('GET', '/api/me')).body.me).toBeNull() }
  })
})

describe('a wrong password', () => {
  it('makes him wait, longer every time, and the right one is no way around it', async () => {
    await w.person('forgetful')
    const p = w.nobody(), tries: (number | undefined)[] = []
    const again = (password: string) => p.ask('POST', '/api/signin', { nick: 'forgetful', password })
    for (let i = 0; i < 3; i++) expect((await again('nope-nope')).status).toBe(401)
    for (let i = 0; i < 7; i++) {
      const got = await again(PASSWORD)
      expect(got.status).toBe(429)
      expect(got.body.say).toMatch(/Try again in \d+ (second|minute)s?\./)
      expect(Number(got.headers.get('retry-after'))).toBe(got.body.wait)
      tries.push(got.body.wait)
      // as if he had waited that long, and then it's wrong again
      await w.site.db.run("update users set tried_at = tried_at - interval '301 seconds' where lower(nick) = 'forgetful'")
      expect((await again('nope-nope')).status).toBe(401)
    }
    expect(tries).toEqual([4, 8, 16, 32, 64, 128, 256])
    await w.site.db.run("update users set tried_at = tried_at - interval '301 seconds' where lower(nick) = 'forgetful'")
    expect((await again(PASSWORD)).status).toBe(200)
    expect((await again('nope-nope')).status).toBe(401)
    expect((await again(PASSWORD)).status).toBe(200)
  })

  it("doesn't get more tries by asking thirty times at once", async () => {
    await w.person('popular')
    const all = await Promise.all(Array.from({ length: 30 }, (_, i) => w.nobody().ask('POST', '/api/signin', { nick: 'popular', password: `guess-number-${i}` })))
    expect(all.filter((r) => r.status === 401)).toHaveLength(3)
    expect(all.filter((r) => r.status === 429)).toHaveLength(27)
  })

  it("says the same as for a name that isn't there", async () => {
    await w.person('realname')
    const a = await w.nobody().ask('POST', '/api/signin', { nick: 'realname', ...wrong }), b = await w.nobody().ask('POST', '/api/signin', { nick: 'nobody-here', ...wrong })
    expect([a.status, a.body]).toEqual([b.status, b.body])
  })

  it('counts everywhere a password is asked for', async () => {
    const p = await w.person('careful')
    for (let i = 0; i < 3; i++) expect((await p.ask('DELETE', '/api/me', wrong)).status).toBe(403)
    expect((await p.ask('DELETE', '/api/me', { password: PASSWORD })).status).toBe(429)
    expect((await p.ask('POST', '/api/me/password', { now: PASSWORD, next: 'another-good-one' })).status).toBe(429)
  })
})

describe('his own password', () => {
  it('changes, and everybody else who was signed in with it is out', async () => {
    const p = await w.person('changer'), other = w.nobody()
    await other.ask('POST', '/api/signin', { nick: 'changer', password: PASSWORD })
    await p.ask('POST', '/api/keys', { back: 'http://localhost:5555/', state: 'x' })
    expect((await p.ask('POST', '/api/me/password', { now: 'wrong-wrong', next: 'another-good-one' })).status).toBe(403)
    expect((await p.ask('POST', '/api/me/password', { now: PASSWORD, next: 'changer' })).status).toBe(422)
    expect((await p.ask('POST', '/api/me/password', { now: PASSWORD, next: 'another-good-one' })).status).toBe(200)
    expect((await p.ask('GET', '/api/me')).body.me.nick).toBe('changer')
    expect((await other.ask('GET', '/api/me')).body.me).toBeNull()
    expect(await w.site.db.many('select 1 from keys where user_id = $1', [p.id])).toEqual([])
    expect((await w.nobody().ask('POST', '/api/signin', { nick: 'changer', password: PASSWORD })).status).toBe(401)
    expect((await w.nobody().ask('POST', '/api/signin', { nick: 'changer', password: 'another-good-one' })).status).toBe(200)
  })
})

describe('his key for PixelLab', () => {
  it('goes in and never comes out', async () => {
    const p = await w.person('painter'), key = 'made-up-key-0123456789-abcdef'
    for (const bad of ['short', 7, 'has spaces in it, so it is no key', '<script>alert(1)</script>', undefined]) expect((await p.ask('PUT', '/api/me/key', { key: bad })).status).toBe(422)
    const got = await p.ask('PUT', '/api/me/key', { key })
    expect(got.body.me.hasKey).toBe(true)
    const { paint_key: kept } = (await w.site.db.one('select paint_key from users where id = $1', [p.id]))!
    expect(kept).not.toContain(key)
    expect(w.site.vault.open(kept, `user ${p.id}`)).toBe(key)
    // copied to somebody else it's worth nothing
    expect(() => w.site.vault.open(kept, 'user somebody-else')).toThrow()
    const said = await Promise.all(['/api/me', '/api/home', '/api/things', '/api/bin'].map((way) => p.ask('GET', way)))
    expect(JSON.stringify([got.body, said.map((r) => r.body), w.log])).not.toContain(key)
    expect((await p.ask('PUT', '/api/me/key', { key: null })).body.me.hasKey).toBe(false)
  })
})

describe('delete my account', () => {
  it('takes everything with it, out of the tables and out of the storage', async () => {
    const p = await w.person('leaver'), owner = await w.person('stayer')
    const club = (await owner.ask('POST', '/api/groups', { name: 'Stays' })).body.group.id, { code } = (await owner.ask('PUT', `/api/groups/${club}/link`, { on: true })).body.link
    await p.ask('POST', `/api/join/${code}`, {})
    await owner.ask('PUT', `/api/groups/${club}/people/${p.id}`, { role: 'member' })
    const own = (await p.ask('POST', '/api/groups', { name: 'All mine' })).body.group.id
    const maps = []
    for (const group of [undefined, own, club]) {
      const m = (await p.ask('POST', '/api/maps', { title: 'Island', group })).body.map.id
      maps.push(m)
      expect((await p.ask('POST', `/api/maps/${m}/save`, { base: 1, files: finished(), spots: SPOTS })).status).toBe(200)
    }
    const thing = (await p.ask('POST', '/api/things', { name: 'Shed', what: '', kind: 'shapes', files: { 'thing.json': '{}' } })).body.thing.id
    await p.ask('POST', '/api/folders', { name: 'Tries' })
    await p.ask('POST', '/api/keys', { back: 'http://localhost:5555/', state: 'x' })
    await p.ask('POST', `/api/maps/${maps[2]}/ask`, { what: 'paint', says: 'mine' })
    const there = (kind: string, id: string) => existsSync(path.join(w.folder, 'files', kind, id)) && readdirSync(path.join(w.folder, 'files', kind, id)).length > 0
    expect([there('maps', maps[0]), there('maps', maps[1]), there('maps', maps[2]), there('things', thing)]).toEqual([true, true, true, true])

    expect((await p.ask('DELETE', '/api/me', {})).status).toBe(403)
    expect((await p.ask('DELETE', '/api/me', wrong)).status).toBe(403)
    const got = await p.ask('DELETE', '/api/me', { password: PASSWORD })
    expect(got.status).toBe(200)
    expect(p.cookie).toBe('mapvis=')
    // what he built for the group stays, and nothing says any more who it was
    expect([there('maps', maps[0]), there('maps', maps[1]), there('maps', maps[2]), there('things', thing)]).toEqual([false, false, true, false])
    for (const t of ['users', 'sessions', 'keys', 'groups', 'members', 'maps', 'builders', 'versions', 'reviews', 'notes', 'folders', 'things', 'paintings', 'published', 'stored']) {
      const all = JSON.stringify(await w.site.db.many(`select * from ${t}`))
      expect(all, t).not.toContain(p.id)
      expect(all, t).not.toContain('leaver')
    }
    const left = (await owner.ask('GET', `/api/maps/${maps[2]}`)).body.map
    expect(left).toMatchObject({ people: [], changed: { by: null }, reviews: [{ by: null }] })
    expect((await w.nobody().ask('POST', '/api/signin', { nick: 'leaver', password: PASSWORD })).status).toBe(401)
  })

  it('takes along what he started in the same moment', async () => {
    for (const what of ['map', 'group']) {
      const p = await w.person(`hasty-${what}`), { site } = w
      let gone: ReturnType<typeof p.ask>, id = ''
      // it's in the table already but nobody else can see it yet, and that's when he deletes his account
      await site.db.tx(async (t) => {
        id = (await t.one(what === 'group' ? "insert into groups (name, owner_id, code) values ('Late', $1, 'late-late-late') returning id" : "insert into maps (slug, title, user_id, made_by) values ('late-island', 'Late', $1, $1) returning id", [p.id]))!.id as string
        await site.files.put(`maps/${id}/${'a'.repeat(64)}`, Buffer.from('hello'))
        gone = p.ask('DELETE', '/api/me', { password: PASSWORD })
        await new Promise((ok) => setTimeout(ok, 400))
      })
      expect((await gone!).status, what).toBe(200)
      expect(await site.db.many('select id from users where id = $1 union all select id from groups where owner_id = $1 union all select id from maps where user_id = $1', [p.id]), what).toEqual([])
      if (what === 'map') expect(await site.files.list(`maps/${id}/`)).toEqual([])
    }
  })

  it("doesn't work while other people are in a group he owns", async () => {
    const owner = await w.person('boss'), p = await w.person('worker')
    const group = (await owner.ask('POST', '/api/groups', { name: 'Busy' })).body.group.id, { code } = (await owner.ask('PUT', `/api/groups/${group}/link`, { on: true })).body.link
    await p.ask('POST', `/api/join/${code}`, {})
    await owner.ask('PUT', `/api/groups/${group}/people/${p.id}`, { role: 'member' })
    const got = await owner.ask('DELETE', '/api/me', { password: PASSWORD })
    expect(got.status).toBe(409)
    expect(got.body.say).toBe('You own Busy, and there are other people in it. Hand it to one of them first.')
    await owner.ask('POST', `/api/groups/${group}/owner`, { person: p.id, password: PASSWORD })
    expect((await owner.ask('DELETE', '/api/me', { password: PASSWORD })).status).toBe(200)
    expect((await p.ask('GET', `/api/groups/${group}`)).body.group).toMatchObject({ role: 'owner', people: [{ nick: 'worker', role: 'owner' }] })
  })
})
