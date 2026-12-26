import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { sha256 } from '../../server/vault.ts'
import { b64, finished, mapJson, people, plainPng, SPOTS, WORDS, world, type Somebody } from './helper.ts'

// the repo of the game talks to MAPVIS with a key of its own. it brings finished islands in and takes the ones out that are in the game

const w = world()

type Files = Record<string, Buffer>
const buffers = (files: Record<string, string | { b64: string }>): Files => Object.fromEntries(Object.entries(files).map(([n, f]) => [n, typeof f === 'string' ? Buffer.from(f) : Buffer.from(f.b64, 'base64')]))
const island = (more: Record<string, string | { b64: string }> = {}) => { const { 'plan.json': _, ...rest } = finished({ 'map/map.json': mapJson({ id: 'golf-map', title: 'Golf', version: 4, anchors: SPOTS }), ...more }); return buffers(rest) }
const names = (files: Files) => Object.fromEntries(Object.entries(files).map(([n, b]) => [n, [sha256(b), b.length]]))

async function repo(tag: string) {
  const who = await people(w, tag), key = randomBytes(32).toString('base64url')
  await w.site.db.run('update groups set game_key = $2 where id = $1', [who.group, sha256(key)])
  const ask = (method: string, way: string, body?: unknown, k = key) => w.nobody().ask(method, `/api/v1/game${way}`, body, { authorization: `Bearer ${k}` })
  /** the way the repo does it: first only the names, and then what MAPVIS doesn't have */
  const send = async (way: string, files: Files, more = {}) => {
    const b = { ...more, files: names(files) }, first = await ask('POST', way, b)
    if (!first.body.need) return first
    for (const n of first.body.need) expect((await ask('POST', `${way.replace(/\/games$/, '')}/bytes`, { files: { [n]: b64(files[n]) } })).status).toBe(200)
    return ask('POST', way, b)
  }
  const list = async () => (await ask('GET', '')).body.maps as { slug: string; live: number; newer: boolean; games: Record<string, string> }[]
  /** the names of a version, and then all of its files */
  const out = async (slug: string, version: number) => {
    const v = (await w.nobody().ask('GET', `/api/v1/maps/${slug}?v=${version}`)).body, all = [...Object.keys(v.files).map((n) => `map/${n}`), ...Object.keys(v.folder)]
    return buffers(Object.fromEntries(Object.entries((await ask('POST', `/${slug}/out`, { version, names: all })).body.files as Record<string, string>).map(([n, b]) => [n, { b64: b }])))
  }
  return { ...who, key, ask, send, list, out }
}
const idOf = async (slug: string) => (await w.site.db.one<{ id: string }>('select id from maps where slug = $1', [slug]))!.id
const putIn = async (owner: Somebody, id: string) => {
  const asked = await owner.ask('POST', `/api/maps/${id}/ask`, { what: 'game' })
  expect(asked.status).toBe(200)
  expect((await owner.ask('POST', `/api/reviews/${asked.body.review.id}/answer`, { answer: 'yes' })).status).toBe(200)
}

describe('the key of the game', () => {
  it('opens one group and nothing else', async () => {
    const a = await repo('key-a'), b = await repo('key-b')
    expect((await a.ask('GET', '', undefined, 'wrong')).status).toBe(401)
    expect((await w.nobody().ask('GET', '/api/v1/game')).status).toBe(401)
    expect((await a.send('/key-golf', island(), { title: 'Golf' })).body).toEqual({ version: 4 })
    expect((await a.list()).map((m) => m.slug)).toEqual(['key-golf'])
    expect(await b.list()).toEqual([])
    // somebody else's island stays theirs
    expect((await b.ask('POST', '/key-golf', { title: 'Golf', files: names(island()) })).status).toBeGreaterThanOrEqual(400)
    expect((await b.ask('POST', '/key-golf/out', { version: 4, names: ['paint.txt'] })).status).toBeGreaterThanOrEqual(400)
    expect((await b.ask('POST', '/key-golf/games', { files: {} })).status).toBeGreaterThanOrEqual(400)
  })
})

describe('an island out of the repo', () => {
  it('comes in once, is in the game with its own number, and comes out the same', async () => {
    const r = await repo('in'), files = island({ 'pictures/host.png': b64(plainPng(16, 16)) })
    expect((await r.send('/in-golf', files, { title: 'Golf' })).body).toEqual({ version: 4 })
    // once more is nothing new
    expect((await r.send('/in-golf', files, { title: 'Golf' })).body).toEqual({ version: 4 })
    const [m] = await r.list()
    expect(m).toMatchObject({ slug: 'in-golf', live: 4, newer: false })
    const got = await r.out('in-golf', 4)
    expect(Object.keys(got).sort()).toEqual(Object.keys(files).sort())
    for (const n in got) if (n !== 'map/map.json') expect(got[n].equals(files[n]), n).toBe(true)
    // what the game always called it is still in there, because python and saved games know it by that
    expect(JSON.parse(got['map/map.json'].toString('utf8'))).toMatchObject({ id: 'in-golf', version: 4, called: { id: 'golf-map', title: 'Golf' } })
    // a new picture is a new version
    expect((await r.send('/in-golf', { ...files, 'pictures/host.png': plainPng(16, 16, 90) }, { title: 'Golf' })).body).toEqual({ version: 5 })
  })

  it('keeps the drawing and the ground somebody made in MAPVIS when the game brings a newer one', async () => {
    const r = await repo('drawn'), files = island(), plan = { blocks: [{ kind: 'land', shape: [[0, 0], [8, 0], [8, 8]] }] }, island_ = { extras: { patches: [['sand', 1, 1, 9, 1, 9, 9]] } }
    await r.send('/drawn-golf', files, { title: 'Golf' })
    const id = await idOf('drawn-golf'), rev = (await r.owner.ask('GET', `/api/maps/${id}`)).body.map.rev
    expect((await r.owner.ask('POST', `/api/maps/${id}/save`, { base: rev, files: { 'plan.json': JSON.stringify(plan), 'island.json': JSON.stringify(island_), 'idea.json': '{"about":"Golf"}' } })).status).toBe(200)
    await putIn(r.owner, id)
    expect((await r.send('/drawn-golf', { ...files, 'pictures/host.png': plainPng(16, 16, 90) }, { title: 'Golf' })).body).toEqual({ version: 6 })
    const { map } = (await r.owner.ask('GET', `/api/maps/${id}`)).body, had = async (n: string) => JSON.parse((await w.site.files.get(`maps/${id}/${map.files[n].sha}`))!.toString('utf8'))
    expect(map).toMatchObject({ live: 6, works: false })
    expect([await had('plan.json'), await had('island.json'), await had('idea.json')]).toEqual([plan, island_, { about: 'Golf' }])
    // the factory may still have an older drawing, and what the game says about its ground is what counts
    const wood = { extras: { ground: 'wood' } }
    expect((await r.send('/drawn-golf', { ...files, 'plan.json': Buffer.from('{"blocks":[]}'), 'island.json': Buffer.from(JSON.stringify(wood)) }, { title: 'Golf' })).body).toEqual({ version: 7 })
    const now = (await r.owner.ask('GET', `/api/maps/${id}`)).body.map
    expect(now.files['plan.json'].sha).toBe(map.files['plan.json'].sha)
    expect(JSON.parse((await w.site.files.get(`maps/${id}/${now.files['island.json'].sha}`))!.toString('utf8'))).toEqual(wood)
  })

  it('never goes over something new in MAPVIS, and a member\'s island in the works never comes out', async () => {
    const r = await repo('newer'), files = island()
    await r.send('/newer-golf', files, { title: 'Golf' })
    const id = await idOf('newer-golf')
    expect((await r.owner.ask('POST', `/api/maps/${id}/save`, { base: (await r.owner.ask('GET', `/api/maps/${id}`)).body.map.rev, files: { 'paint.txt': WORDS.replace('red', 'green') } })).status).toBe(200)
    expect((await r.list())[0]).toMatchObject({ live: 4, newer: true })
    const no = await r.send('/newer-golf', { ...files, 'paint.txt': Buffer.from(WORDS.replace('red', 'blue')) }, { title: 'Golf' })
    expect([no.status, no.body.error]).toEqual([409, 'newer'])
    // what the game gets is still the version that's in it
    expect((await r.out('newer-golf', 4))['paint.txt'].toString('utf8')).toBe(WORDS)
    await putIn(r.owner, id)
    expect((await r.list())[0]).toMatchObject({ live: 5, newer: false })
    expect((await r.out('newer-golf', 5))['paint.txt'].toString('utf8')).toContain('green')

    const own = (await r.member.ask('POST', '/api/maps', { title: 'Chess', group: r.group })).body.map.id
    await r.member.ask('POST', `/api/maps/${own}/save`, { base: 1, files: finished() })
    const chess = (await r.list()).find((m) => m.slug.includes('chess'))!
    expect(chess.live).toBe(null)
    for (const version of [undefined, 1]) expect((await r.ask('POST', `/${chess.slug}/out`, { version, names: ['paint.txt'] })).status).toBe(404)
  })

  it('that only came in halfway starts over', async () => {
    const r = await repo('half'), files = island()
    expect((await r.ask('POST', '/half-golf', { title: 'Golf', files: names(files) })).body.need.length).toBe(Object.keys(files).length)
    expect(await r.list()).toEqual([])
    expect((await r.send('/half-golf', files, { title: 'Golf' })).body).toEqual({ version: 4 })
    expect((await r.list()).length).toBe(1)
  })
})

describe('the games of an island', () => {
  it('come in without a new version, never go out again, and stay when an old version comes back', async () => {
    const r = await repo('games'), files = island(), games = buffers({ 'games.json': '[{"year":1,"title":"Tryouts"}]', 'code/golf.py': 'on_talk = 1\n', 'games/1.webp': b64(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)])) })
    await r.send('/games-golf', files, { title: 'Golf' })
    expect((await r.send('/games-golf/games', games)).body).toEqual({ ok: true })
    const [m] = await r.list()
    expect(m).toMatchObject({ live: 4, newer: false })
    expect(m.games).toEqual(Object.fromEntries(Object.entries(games).map(([n, b]) => [n, sha256(b)])))
    expect(Object.keys(await r.out('games-golf', 4)).sort()).toEqual(Object.keys(files).sort())
    // python can't come in as part of the island
    expect((await r.ask('POST', '/games-golf', { title: 'Golf', files: names({ ...files, ...games }) })).status).toBeGreaterThanOrEqual(400)
    const id = await idOf('games-golf'), at = async () => (await r.owner.ask('GET', `/api/maps/${id}`)).body.map
    await r.owner.ask('POST', `/api/maps/${id}/save`, { base: (await at()).rev, files: { 'paint.txt': WORDS.replace('red', 'green') } })
    expect(Object.keys((await at()).files)).toEqual(expect.arrayContaining(Object.keys(games)))
    const old = (await r.owner.ask('GET', `/api/maps/${id}/versions`)).body.versions.at(-1)
    expect((await r.owner.ask('POST', `/api/maps/${id}/versions/${old.id}`, { base: (await at()).rev })).status).toBe(200)
    expect(Object.keys((await at()).files)).toEqual(expect.arrayContaining(Object.keys(games)))
  })
})
