import { describe, expect, it } from 'vitest'
import { finished, people, world, type Somebody } from './helper.ts'

const w = world()

const IDEA = { 'idea.json': JSON.stringify({ about: 'You learn to surf.', big: 'a wave', game: 'You stay on the board.' }) }
const OCEAN = { first: 'lighthouse', waters: [], places: [['surf', 'free'], ['chess', 'free'], ['band', 'ash']].map(([id, who], i) => ({ id, name: id, kind: 'club', water: 'x', x: i * 700, y: 0, about: '', who })) }
/** the way play.py asks: with its key, without a cookie, and it never says from which website */
async function python(p: Somebody) {
  const { go } = (await p.ask('POST', '/api/keys', { back: 'http://localhost:5555/', state: 'x' })).body, authorization = `Bearer ${new URL(go).searchParams.get('key')}`
  return async (method: string, way: string, body?: unknown) => { const r = await fetch(w.url + way, { method, headers: { authorization }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, body: await r.json() } }
}
const island = async (p: Somebody, title: string, group?: string, spot?: string) => (await p.ask('POST', '/api/maps', { title, group, spot })).body.map as { id: string; slug: string }

describe('the lighthouse', () => {
  it('play.py says how far it is, and the best one stays', async () => {
    const { member, other } = await people(w, 'best'), py = await python(member), far = async () => (await py('GET', '/api/v1/mine')).body.lighthouse
    const says = async (done: unknown, of: unknown) => (await py('POST', '/api/v1/lighthouse', { done, of })).status
    expect((await py('GET', '/api/v1/mine')).body).toEqual({ nick: 'member-best', lighthouse: null, islands: [] })
    expect(await py('POST', '/api/v1/lighthouse', { done: 0, of: 12 })).toEqual({ status: 200, body: { ok: true } })
    expect(await far()).toEqual({ done: 0, of: 12 })
    for (const [done, of, best] of [[7, 12, [7, 12]], [5, 12, [7, 12]], [12, 12, [12, 12]], [12, 13, [12, 12]], [0, 12, [12, 12]], [13, 13, [13, 13]]] as const) expect([await says(done, of), await far()]).toEqual([200, { done: best[0], of: best[1] }])
    for (const [done, of] of [[13, 12], [-1, 12], [0, 0], [1, 100], [1.5, 12], ['7', '12'], [null, 12], [undefined, undefined]]) expect(await says(done, of)).toBe(400)
    expect(await far()).toEqual({ done: 13, of: 13 })
    expect((await (await python(other))('GET', '/api/v1/mine')).body.lighthouse).toBeNull()
  })

  it('only with a key that works', async () => {
    const { member } = await people(w, 'nokey'), body = { done: 12, of: 12 }
    // being signed in isn't enough, or another website could say it for him
    for (const [method, way] of [['GET', '/api/v1/mine'], ['POST', '/api/v1/lighthouse']]) {
      for (const headers of [{}, { authorization: `Bearer ${'a'.repeat(43)}` }, { origin: 'https://evil.example' }] as Record<string, string>[]) expect((await member.ask(method, way, method === 'GET' ? undefined : body, headers)).status).toBe(401)
    }
    const py = await python(member), { keys } = (await member.ask('GET', '/api/keys')).body
    await member.ask('DELETE', `/api/keys/${keys[0].id}`, {})
    expect((await py('POST', '/api/v1/lighthouse', body)).body.error).toBe('key')
    expect((await w.site.db.one('select lighthouse from users where id = $1', [member.id]))!.lighthouse).toBeNull()
    // the key opens nothing else that changes something
    expect((await (await python(member))('POST', '/api/maps', { title: 'x' })).status).toBe(403)
  })

  it('play.py gets the islands he builds in a group, the newest first, and what somebody said about the idea', async () => {
    const { owner, member, other, group } = await people(w, 'mine'), py = await python(member), islands = async () => (await py('GET', '/api/v1/mine')).body.islands
    await owner.ask('PUT', `/api/groups/${group}/places`, OCEAN)
    const a = await island(member, 'Surf Club', group, 'surf'), theirs = await island(other, 'Chess', group, 'chess')
    await island(member, 'My own', undefined)
    const b = await island(member, 'Loose', group)
    await owner.ask('PUT', `/api/maps/${theirs.id}/people/${member.id}`, {})
    expect(await islands()).toEqual([{ slug: b.slug, title: 'Loose', spot: null, idea: null }, { slug: theirs.slug, title: 'Chess', spot: 'chess', idea: null }, { slug: a.slug, title: 'Surf Club', spot: 'surf', idea: null }])
    const idea = async () => (await islands()).find((i: { slug: string }) => i.slug === a.slug).idea
    await member.ask('POST', `/api/maps/${a.id}/save`, { base: 1, files: IDEA })
    for (const say of ['not yet', 'yes']) {
      const { review } = (await member.ask('POST', `/api/maps/${a.id}/ask`, { what: 'idea', says: '' })).body
      expect(await idea()).toBe('waits')
      await owner.ask('POST', `/api/reviews/${review.id}/answer`, { answer: say, words: 'x' })
      expect(await idea()).toBe(say)
    }
    // the small game he picked on the page of the code comes along, and anything that isn't a name doesn't
    const pick = async (base: number, said: string) => { await member.ask('POST', `/api/maps/${b.id}/save`, { base, files: { 'tool/start.json': said } }); return (await islands()).find((i: { slug: string }) => i.slug === b.slug).start }
    expect(await pick(1, '{"game":"find-it"}')).toBe('find-it')
    expect(await pick(2, '{"game":"../../tools"}')).toBeUndefined()
    expect(await pick(3, '{"game":7}')).toBeUndefined()
    await member.ask('DELETE', `/api/maps/${b.id}`, {})
    expect((await islands()).map((i: { title: string }) => i.title)).toEqual(['Chess', 'Surf Club'])
    await owner.ask('DELETE', `/api/groups/${group}/people/${member.id}`, {})
    expect(await islands()).toEqual([])
  })
})

describe('a group where everybody builds the lighthouse first', () => {
  it('its ocean keeps that and tells everybody how far he is', async () => {
    const { owner, member, group } = await people(w, 'first'), sea = async (p: Somebody) => (await p.ask('GET', `/api/groups/${group}/places`)).body
    await owner.ask('PUT', `/api/groups/${group}/places`, { ...OCEAN, first: undefined })
    expect(Object.keys(await sea(member)).sort()).toEqual(['places', 'waters'])
    await owner.ask('PUT', `/api/groups/${group}/places`, { ...OCEAN, first: 'something' })
    expect(Object.keys(await sea(member)).sort()).toEqual(['places', 'waters'])
    await owner.ask('PUT', `/api/groups/${group}/places`, OCEAN)
    expect(await sea(member)).toMatchObject({ first: 'lighthouse', lighthouse: null, places: [{ id: 'surf', free: true }, {}, {}] })
    await (await python(member))('POST', '/api/v1/lighthouse', { done: 7, of: 12 })
    expect((await sea(member)).lighthouse).toEqual({ done: 7, of: 12 })
    expect((await sea(owner)).lighthouse).toBeNull()
    // nothing is locked
    expect((await member.ask('POST', '/api/maps', { title: 'Surf', group, spot: 'surf' })).status).toBe(200)
  })

  it('whoever answers an idea sees it next to the name, and nobody else does', async () => {
    const { owner, helper, member, other, group } = await people(w, 'sees'), { id } = await island(member, 'Surf', group), py = await python(member)
    await member.ask('POST', `/api/maps/${id}/save`, { base: 1, files: { ...finished(), ...IDEA } })
    const ask = async (what: string) => (await member.ask('POST', `/api/maps/${id}/ask`, { what, says: '' })).body.review.id as string
    const [idea, paint] = [await ask('idea'), await ask('paint')]
    /** the same thing in all three places somebody sees it: the list, the request and the island */
    const seen = async (p: Somebody, review = idea) => [
      ...(await p.ask('GET', '/api/waiting')).body.list.filter((r: { id: string }) => r.id === review),
      (await p.ask('GET', `/api/reviews/${review}`)).body.review,
      (await p.ask('GET', `/api/maps/${id}`)).body.map.reviews.find((r: { id: string }) => r.id === review),
    ].map((r) => ('lighthouse' in r ? r.lighthouse : 'nothing'))
    // this group doesn't ask for one
    await owner.ask('PUT', `/api/groups/${group}/places`, { ...OCEAN, first: undefined })
    expect(await seen(owner)).toEqual(['nothing', 'nothing', 'nothing'])
    await owner.ask('PUT', `/api/groups/${group}/places`, OCEAN)
    for (const p of [owner, helper]) expect(await seen(p)).toEqual([null, null, null])
    await py('POST', '/api/v1/lighthouse', { done: 7, of: 12 })
    for (const p of [owner, helper]) expect(await seen(p)).toEqual([{ done: 7, of: 12 }, { done: 7, of: 12 }, { done: 7, of: 12 }])
    for (const p of [member, other]) expect(await seen(p)).toEqual(['nothing', 'nothing'])
    // only the idea is about it
    expect(await seen(owner, paint)).toEqual(['nothing', 'nothing', 'nothing'])
  })
})
