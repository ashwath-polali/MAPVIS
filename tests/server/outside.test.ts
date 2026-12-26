import { beforeAll, describe, expect, it } from 'vitest'
import { brakes } from '../../server/brake.ts'
import type { Row } from '../../server/db.ts'
import { bucket, remembering, type Files } from '../../server/files.ts'
import { wideOf } from '../../server/png.ts'
import { sha256 } from '../../server/vault.ts'
import { b64, finished, mapJson, open, PASSWORD, people, plainPng, SPOTS, storageHere, world, type Somebody } from './helper.ts'

const w = world()

async function live(p: { owner: Somebody; member: Somebody; group: string }, title: string) {
  const { id, slug } = (await p.member.ask('POST', '/api/maps', { title, group: p.group })).body.map
  await p.member.ask('POST', `/api/maps/${id}/save`, { base: 1, files: finished(), spots: SPOTS })
  const again = async () => { const r = (await p.member.ask('POST', `/api/maps/${id}/ask`, { what: 'game' })).body.review; expect((await p.owner.ask('POST', `/api/reviews/${r.id}/answer`, { answer: 'yes', words: '' })).status).toBe(200) }
  await again()
  return { id: id as string, slug: slug as string, again }
}

describe('another website', () => {
  it("can't do anything in his name", async () => {
    const p = await w.person('target'), map = (await p.ask('POST', '/api/maps', { title: 'Mine' })).body.map.id
    const from = [{ origin: 'https://evil.example' }, { origin: 'null' }, { origin: '' }, { origin: w.url.replace('http:', 'https:').replace(/\d+$/, '1') }, { origin: `${w.url}.evil.example` }, { origin: `http://evil.example/${w.url}` }]
    for (const headers of from) for (const [method, way, body] of [['DELETE', `/api/maps/${map}`, {}], ['POST', '/api/maps', { title: 'x' }], ['DELETE', '/api/me', { password: PASSWORD }], ['POST', '/api/signin', { nick: 'target', password: PASSWORD }], ['PATCH', `/api/maps/${map}`, { title: 'x' }], ['PUT', '/api/me/key', { key: null }]] as const) {
      const got = await p.ask(method, way, body, headers)
      expect([headers, method, got.status, got.body.error]).toEqual([headers, method, 403, 'website'])
    }
    // a form without the line at all, like an old browser would send it
    const bare = await fetch(`${w.url}/api/maps/${map}`, { method: 'DELETE', headers: { cookie: p.cookie } })
    expect(bare.status).toBe(403)
    expect((await p.ask('GET', '/api/home')).body.maps).toMatchObject([{ title: 'Mine' }])
    // and nobody else's page can read an answer, because it never says it's allowed to
    for (const way of ['/api/home', `/api/maps/${map}`]) expect((await p.ask('GET', way, undefined, { origin: 'https://evil.example' })).headers.get('access-control-allow-origin')).toBeNull()
  })

  it('that is ours too can be put on a list', async () => {
    const two = await open({ also: ['https://mapvis.example'] })
    try {
      const got = await two.nobody().ask('POST', '/api/signup', { nick: 'friend', password: PASSWORD }, { origin: 'https://mapvis.example' })
      expect(got.status).toBe(200)
      expect((await two.nobody().ask('POST', '/api/signup', { nick: 'friend2', password: PASSWORD }, { origin: 'http://mapvis.example' })).status).toBe(403)
    } finally { await two.close() }
  })
})

describe('the paintings of finished islands', () => {
  it('come from the storage to anybody, and one that is missing says so', async () => {
    const nobody = w.nobody(), body = Buffer.from('a painting')
    expect((await nobody.ask('GET', '/api/show/band')).status).toBe(404)
    await w.site.files.put('show/band.webp', body)
    await w.site.files.put('style/place.png', body)
    const got = await nobody.ask('GET', '/api/show/band')
    expect([got.status, got.headers.get('content-type'), got.headers.get('cache-control')]).toEqual([200, 'image/webp', 'public, max-age=86400, s-maxage=86400'])
    expect(got.bytes.equals(body)).toBe(true)
    for (const way of ['Band', 'band.webp', '..%2Fstyle%2Fplace', '%2e%2e', 'a'.repeat(80), '-band']) expect([way, (await nobody.ask('GET', `/api/show/${way}`)).status]).toEqual([way, 404])
  })

  it('say how wide they are in all three kinds of webp', () => {
    const webp = (kind: string, rest: number[]) => Buffer.concat([Buffer.from(`RIFF\0\0\0\0WEBP${kind}\0\0\0\0`, 'latin1'), Buffer.from(rest), Buffer.alloc(12)])
    expect(wideOf(webp('VP8L', [0x2f, 0x7f, 0x42, 0x00, 0x00]))).toBe(640)
    expect(wideOf(webp('VP8X', [0, 0, 0, 0, 0x7f, 0x02, 0]))).toBe(640)
    expect(wideOf(webp('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, 0x80, 0x42]))).toBe(640)
    for (const no of [plainPng(), Buffer.from('RIFF'), webp('ALPH', [])]) expect(wideOf(no)).toBeNull()
  })
})

describe('strange requests', () => {
  it('get a sentence and never break the server', async () => {
    const p = await w.person('strange')
    expect((await p.ask('GET', '/api/nothing')).status).toBe(404)
    expect((await p.ask('GET', '/api/signin')).status).toBe(405)
    for (const body of ['{', '[]', '"x"', '7', 'null', '\u0000']) expect((await p.ask('POST', '/api/maps', body)).status).toBe(400)
    expect((await p.ask('POST', '/api/maps', '')).status).toBe(422)
    for (const way of ['/api/maps/%', '/api/maps/%00', "/api/maps/'%20or%201=1", '/api/maps/..%2F..%2Fsecret', `/api/maps/${'a'.repeat(3000)}`, '/api/groups/1', '/api/reviews/x', '/api/paint/x', '/api/join/%27', '/api//maps', '/api/maps/']) expect([way, (await p.ask('GET', way)).status]).toEqual([way, 404])
    // things that would confuse a database
    for (const title of ["Robert'); drop table maps;--", '\u0000\u0001x', '🐼🐼🐼', 'a\nb']) expect((await p.ask('POST', '/api/maps', { title })).status).toBe(200)
    expect((await p.ask('POST', '/api/maps', { title: { $gt: '' } })).status).toBe(400)
    expect((await p.ask('POST', '/api/maps', JSON.parse('{"title":"x","__proto__":{"group":"y"}}'))).status).toBe(200)
    // half a letter and a letter that's zero, everywhere text goes into the database
    const map = (await p.ask('POST', '/api/maps', { title: 'x\ud800' })).body.map
    expect(map.title).toBe('x\ufffd')
    for (const meta of [{ a: '\u0000' }, { a: '\ud800' }]) expect((await p.ask('POST', `/api/maps/${map.id}/save`, { base: 1, spots: [{ name: 'a', kind: 'point', x: 1, y: 1, meta }] })).status).toBe(422)
    for (const nick of ['\u0000', 'a\ud800', 'x'.repeat(5000)]) expect((await p.ask('POST', '/api/signin', { nick, password: PASSWORD })).status).toBe(401)
    expect((await p.ask('POST', '/api/groups', { name: 'x', about: '\u0000\udc00' })).status).toBe(200)
    expect(w.log.filter((l) => / 500 /.test(l))).toEqual([])
  })

  it('the log says what was asked for and never who or what', async () => {
    const p = await w.person('quiet-one'), { id, slug } = (await p.ask('POST', '/api/maps', { title: 'Secret Lagoon' })).body.map
    await p.ask('GET', `/api/maps/${slug}`)
    await p.ask('POST', '/api/signin', { nick: 'quiet-one', password: 'wrong-wrong' })
    const all = w.log.join('\n')
    expect(all).toMatch(/^GET \/api\/maps\/:map 200 \d+ ms$/m)
    for (const secret of ['quiet-one', p.id, id, slug, 'Secret', 'wrong-wrong', '127.0.0.1', p.cookie]) expect(all).not.toContain(secret)
  })

  it('the database breaks, and its own words stay in the log without the names in them', async () => {
    const two = await open()
    try {
      const p = await two.person('unlucky')
      two.site.db.one = async () => { throw Object.assign(new Error('duplicate key "unlucky" (nick)=(unlucky) violates \'unlucky\''), { code: 'XX000' }) }
      const got = await p.ask('GET', '/api/home')
      expect([got.status, got.body]).toEqual([500, { error: 'server', say: 'Something broke on the server. Try it again in a minute.' }])
      expect(two.log.join('\n')).toMatch(/GET \/api\/home broke\. Error XX000/)
      expect(two.log.join('\n')).not.toContain('unlucky')
    } finally { await two.close() }
  })

  it('too many at once have to wait', async () => {
    let now = 0
    const brake = brakes(() => now), tries = (n: number, who = 'a school') => { let ok = 0; for (let i = 0; i < n; i++) try { brake('account', who); ok++ } catch (e) { expect((e as { status: number }).status).toBe(429) } return ok }
    expect(tries(80)).toBe(60)
    expect(tries(5, 'somebody else')).toBe(5)
    now += 10_000
    expect(tries(80)).toBe(5)
    now += 3_600_000
    expect(tries(80)).toBe(60)
    const slow = await open({}, brakes())
    try {
      const all = await Promise.all(Array.from({ length: 70 }, () => slow.nobody().ask('POST', '/api/signin', { nick: 'nobody', password: 'x' })))
      expect(all.filter((r) => r.status === 429).length).toBeGreaterThanOrEqual(8)
    } finally { await slow.close() }
  })
})

describe('what the game reads', () => {
  it('works the way the old MAPVIS answered', async () => {
    const p = await people(w, 'old'), { id, slug, again } = await live(p, 'Old Harbor'), nobody = w.nobody()
    const got = await nobody.ask('GET', `/api/v1/maps/${slug}`)
    expect(got.headers.get('access-control-allow-origin')).toBe('*')
    expect(got.headers.get('cache-control')).toBe('public, max-age=60, s-maxage=60')
    expect(Object.keys(got.body)).toEqual(['slug', 'version', 'publishedAt', 'map', 'files', 'folder'])
    expect(got.body.files['scene.png']).toEqual({ bytes: plainPng().length, sha256: sha256(plainPng()), url: `/api/v1/maps/${slug}/file/1/scene.png` })
    const file = await nobody.ask('GET', got.body.files['scene.png'].url)
    expect([file.status, file.headers.get('content-type'), file.headers.get('cache-control'), file.headers.get('access-control-allow-origin')]).toEqual([200, 'image/png', 'public, max-age=31536000, s-maxage=86400, immutable', '*'])
    // nothing in there says who made it
    expect(JSON.stringify(got.body)).not.toMatch(/member-old|owner-old/)
    expect(JSON.stringify(got.body)).not.toContain(p.member.id)

    // a second version, and the first one stays the way it was
    await p.member.ask('POST', `/api/maps/${id}/save`, { base: 2, files: { 'map/scene.png': b64(plainPng(64, 64, 5)) } })
    await again()
    const old = await nobody.ask('GET', `/api/v1/maps/${slug}?v=1`)
    expect([old.body.version, old.body.files['scene.png'].sha256, old.headers.get('cache-control')]).toEqual([1, sha256(plainPng()), 'public, max-age=31536000, s-maxage=86400, immutable'])
    expect((await nobody.ask('GET', `/api/v1/maps/${slug}`)).body.files['scene.png'].sha256).toBe(sha256(plainPng(64, 64, 5)))
    expect((await nobody.ask('GET', `/api/v1/maps/${slug}/versions`)).body).toEqual({ slug, versions: [{ version: 2, bytes: expect.any(Number), published_at: expect.any(String) }, { version: 1, bytes: expect.any(Number), published_at: expect.any(String) }] })
    expect((await nobody.ask('GET', `/api/v1/maps/${slug}/anchors`)).body).toEqual({ slug, anchors: [{ name: 'dock', kind: 'door', to: 'hub' }, { name: 'host', kind: 'post', label: 'the host' }, { name: 'start', kind: 'spawn' }] })
    const row = (await nobody.ask('GET', '/api/v1/maps')).body.maps.find((m: Row) => m.slug === slug)
    expect(row).toEqual({ slug, title: 'Old Harbor', w: 64, h: 64, base_w: 48, base_h: 48, updated_at: expect.any(String), version: 2, anchors: 3 })
    expect((await nobody.ask('GET', '/api/v1/maps?with=anchors')).body.maps.find((m: Row) => m.slug === slug).anchors[0]).toEqual({ name: 'dock', kind: 'door', x: 30, y: 50, r: 6, to: 'hub' })

    for (const way of ['/api/v1/maps/nothing', `/api/v1/maps/${slug}?v=9`, `/api/v1/maps/${slug}?v=x`, `/api/v1/maps/${slug}/file/1/../../x`, `/api/v1/maps/${slug}/file/1/nothing.png`, `/api/v1/maps/${slug}/file/9/scene.png`, `/api/v1/maps/${slug}/file/1/__proto__`, '/api/v1/maps/nothing/versions', '/api/v1/maps/nothing/anchors', `/api/v1/maps/${id}`]) expect([way, (await nobody.ask('GET', way)).status]).toEqual([way, 404])
    expect((await fetch(`${w.url}/api/v1/maps/${slug}`, { method: 'OPTIONS' })).status).toBe(204)
    expect((await nobody.ask('POST', `/api/v1/maps/${slug}`, {})).status).toBe(405)
    expect((await nobody.ask('DELETE', `/api/v1/maps/${slug}`, {}, { origin: 'https://evil.example' })).status).toBe(405)

    // the owner takes it out of the game, and it's gone with all its versions
    expect((await p.owner.ask('DELETE', `/api/maps/${id}`, {})).body.error).toBe('live')
    await p.owner.ask('DELETE', `/api/maps/${id}/live`, {})
    for (const way of ['', '?v=1', '/versions', '/anchors', '/file/1/scene.png']) expect([way, (await nobody.ask('GET', `/api/v1/maps/${slug}${way}`)).status]).toEqual([way, 404])
    // python knows it by its name, so that stays
    expect((await p.owner.ask('PATCH', `/api/maps/${id}`, { slug: 'other-name' })).status).toBe(409)
    await again()
    expect((await nobody.ask('GET', `/api/v1/maps/${slug}`)).body.version).toBe(3)
  })

  it('shows an unfinished map only to somebody with a key who may see it', async () => {
    const p = await people(w, 'key'), { id, slug } = (await p.member.ask('POST', '/api/maps', { title: 'Not Yet', group: p.group })).body.map
    await p.member.ask('POST', `/api/maps/${id}/save`, { base: 1, files: finished(), spots: SPOTS })
    for (const back of ['https://evil.example/', 'http://evil.example/', 'http://localhost.evil.example/', 'http://user@localhost/', 'http://localhost@evil.example/', 'javascript:alert(1)', 'https://localhost/', '', undefined]) expect((await p.member.ask('POST', '/api/keys', { back, state: 'x' })).status).toBeGreaterThanOrEqual(400)
    const key = async (who: Somebody) => { const { go } = (await who.ask('POST', '/api/keys', { back: 'http://localhost:5555/mapvis?a=1', state: 'abc' })).body, u = new URL(go); expect([u.origin, u.pathname, u.searchParams.get('state'), u.searchParams.get('a')]).toEqual(['http://localhost:5555', '/mapvis', 'abc', '1']); return u.searchParams.get('key')! }
    const now = (k: string | null, extra = '') => w.nobody().ask('GET', `/api/v1/maps/${slug}?now=1${extra}`, undefined, k === null ? {} : { authorization: `Bearer ${k}` })
    const mine = await key(p.member), theirs = await key(p.stranger)
    expect((await now(null)).status).toBe(401)
    expect((await now('a'.repeat(43))).status).toBe(401)
    expect((await now(theirs)).status).toBe(404)
    // the cover lies next to the pictures in the game, and one folder up in here
    const cover = '{"shut":420}'
    await p.member.ask('POST', `/api/maps/${id}/save`, { base: 2, files: { 'cover.json': cover } })
    const got = await now(mine)
    expect(got.body).toMatchObject({ slug, version: 'now-3', map: { slug, anchors: SPOTS } })
    expect([got.body.folder['cover.json'], (await w.nobody().ask('GET', got.body.folder['pictures/cover.json'].url)).bytes.toString()]).toEqual([undefined, cover])
    expect((await w.nobody().ask('GET', got.body.files['scene.png'].url)).bytes.equals(plainPng())).toBe(true)
    expect(got.headers.get('cache-control')).toBe('no-store')
    // it only reads, and it's no cookie
    expect((await w.nobody().ask('GET', '/api/home', undefined, { authorization: `Bearer ${mine}` })).body.me).toBeNull()
    expect(JSON.stringify(await w.site.db.many('select * from keys'))).not.toContain(mine)
    // somebody who gets taken out sees nothing with it any more
    await p.owner.ask('DELETE', `/api/groups/${p.group}/people/${p.member.id}`, {})
    expect((await now(mine)).status).toBe(404)
    const list = (await p.member.ask('GET', '/api/keys')).body.keys
    expect(list).toHaveLength(1)
    expect((await p.stranger.ask('DELETE', `/api/keys/${list[0].id}`, {})).status).toBe(404)
    await p.member.ask('DELETE', `/api/keys/${list[0].id}`, {})
    expect((await now(mine)).status).toBe(401)
  })

  it('an unfinished map says so to play.py', async () => {
    const p = await people(w, 'half'), { slug, id } = (await p.member.ask('POST', '/api/maps', { title: 'Half', group: p.group })).body.map
    const { go } = (await p.member.ask('POST', '/api/keys', { back: 'http://127.0.0.1:5555/', state: '' })).body
    const now = () => w.nobody().ask('GET', `/api/v1/maps/${slug}?now=1`, undefined, { authorization: `Bearer ${new URL(go).searchParams.get('key')}` })
    expect((await now()).body).toMatchObject({ error: 'not ready', boxes: {} })
    // the game shows the boxes from the Scene, long before there's a painting or a floor
    const things = [{ id: 'a', name: 'Machine', kind: 'box', x: 320, y: 80, w: 34, h: 44, color: '#2f918b' }, ...[1, 2, 3].map((n) => ({ id: `b${n}`, name: `target ${n}`, kind: 'box', x: 150 * n, y: 126, w: 64, h: 28, color: '#ea8a4b' })), { id: 'c', name: 'Go', kind: 'words', x: 320, y: 60, w: 40, h: 20 }]
    expect((await p.member.ask('POST', `/api/maps/${id}/save`, { base: 1, files: { 'tool/stage.json': JSON.stringify({ things }) } })).status).toBe(200)
    expect((await now()).body).toMatchObject({ error: 'not ready', boxes: { machine: [34, 44, '#2f918b'], target: [64, 28, '#ea8a4b'] } })
  })
})

describe('the storage online', () => {
  const s3 = storageHere(), { kept, seen } = s3
  let files: Files
  beforeAll(() => { files = bucket(s3.at()) })

  it('puts, gets, lists and drops', async () => {
    const map = 'maps/00000000-0000-4000-8000-000000000001', body = plainPng(), key = `${map}/${sha256(body)}`
    expect(await files.get(key)).toBeNull()
    await files.put(key, body)
    expect((await files.get(key))!.equals(body)).toBe(true)
    const more = Array.from({ length: 5 }, (_, i) => `${map}/${sha256(String(i))}`)
    for (const k of more) await files.put(k, Buffer.from('x'))
    expect(await files.list(`${map}/`)).toEqual([key, ...more].sort())
    await files.drop(more)
    expect(await files.list(`${map}/`)).toEqual([key])
    for (const bad of ['../x', 'maps/x/y', 'maps/00000000-0000-4000-8000-000000000001/../x', '', 'style/../x.png', 'style/x.txt', 'style/a/b.png']) await expect(files.put(bad, body)).rejects.toThrow()
    await files.put('style/place.png', body)
    expect((await files.get('style/place.png'))!.equals(body)).toBe(true)
    await files.put('show/band.webp', body)
    expect((await files.get('show/band.webp'))!.equals(body)).toBe(true)
    for (const bad of ['show/band.png', 'show/../band.webp', 'show/a/b.webp', 'show/.webp']) await expect(files.put(bad, body)).rejects.toThrow()
  })

  it('keeps everything in a folder of its own, and never touches what somebody else has in there', async () => {
    const map = 'maps/00000000-0000-4000-8000-000000000002', key = `${map}/${sha256('mine')}`, theirs = [`maps/hub/scene.png`, `ui/ship.png`, 'publish/x', 'cs/x', 'cscx/y', key]
    for (const k of theirs) kept.set(k, Buffer.from('theirs'))
    const at = s3.at()
    for (const prefix of ['csc', 'csc/', '/csc/', ' csc/ ']) {
      const own = bucket({ ...at, prefix })
      expect(await own.get(key)).toBeNull()
      await own.put(key, Buffer.from('mine'))
      await own.put('style/place.png', Buffer.from('mine'))
      expect(kept.get(`csc/${key}`)!.toString()).toBe('mine')
      expect((await own.get(key))!.toString()).toBe('mine')
      expect(await own.list(`${map}/`)).toEqual([key])
      expect((await own.all()).map((f) => [f.key, f.bytes])).toEqual([[key, 4], ['style/place.png', 4]])
      await expect(own.drop(['maps/hub/scene.png'])).rejects.toThrow()
      await own.drop([key, 'style/place.png'])
      expect(await own.all()).toEqual([])
    }
    for (const k of theirs) expect(kept.get(k)!.toString()).toBe('theirs')
    // and without the folder only what's called like something of ours is in the list
    expect((await bucket(at).all()).map((f) => f.key)).toContain(key)
    for (const k of theirs.slice(0, 5)) expect((await bucket(at).all()).map((f) => f.key)).not.toContain(k)
    for (const k of theirs) kept.delete(k)
  })

  it('a whole island works with it, and what was read once comes out of the memory', async () => {
    const online = await open({ files: remembering(files) })
    try {
      const p = await people(online, 's3'), { id, slug } = await live(p, 'Far Away')
      const got = (await online.nobody().ask('GET', `/api/v1/maps/${slug}`)).body, before = seen.length
      for (let i = 0; i < 5; i++) expect((await online.nobody().ask('GET', got.files['scene.png'].url)).bytes.equals(plainPng())).toBe(true)
      expect(seen.length).toBe(before)
      await p.owner.ask('DELETE', `/api/maps/${id}/live`, {})
      for (const x of [p.helper, p.member, p.other]) await p.owner.ask('DELETE', `/api/groups/${p.group}/people/${x.id}`, {})
      expect((await p.owner.ask('DELETE', `/api/groups/${p.group}`, { password: PASSWORD })).status).toBe(200)
      expect([...kept.keys()].filter((k) => k.includes(id))).toEqual([])
    } finally { await online.close() }
  })
})

it('the map.json of a page goes into the game without what does not belong there', async () => {
  const p = await people(w, 'json'), { id, slug } = (await p.member.ask('POST', '/api/maps', { title: 'Clean', group: p.group })).body.map
  await p.member.ask('POST', `/api/maps/${id}/save`, { base: 1, files: finished({ 'map/map.json': mapJson({ slug: 'hub', id: 'hub', version: 99, title: 'Other', anchors: [{ name: 'evil', kind: 'door' }], provenance: { owner: 'x@example.com' } }) }), spots: SPOTS })
  const r = (await p.member.ask('POST', `/api/maps/${id}/ask`, { what: 'game' })).body.review
  await p.owner.ask('POST', `/api/reviews/${r.id}/answer`, { answer: 'yes' })
  const { map } = (await w.nobody().ask('GET', `/api/v1/maps/${slug}`)).body
  expect(map).toMatchObject({ id: slug, slug, version: 1, title: 'Clean', anchors: SPOTS })
  expect(JSON.stringify(map)).not.toMatch(/example|evil/)
})
