import { describe, expect, it } from 'vitest'
import { b64, finished, people, plainPng, SPOTS, WORDS, world, type Somebody } from './helper.ts'

const w = world()
type V = { id: string; rev: number; why: string; number: number | null; by: string }

/** an island that's in the game as version 1 */
async function live(tag: string) {
  const who = await people(w, tag), { id } = (await who.member.ask('POST', '/api/maps', { title: 'Golf', group: who.group })).body.map
  expect((await who.member.ask('POST', `/api/maps/${id}/save`, { base: 1, files: finished(), spots: SPOTS })).status).toBe(200)
  await yes(who.member, who.owner, id)
  return { ...who, id: id as string }
}
async function yes(asks: Somebody, says: Somebody, id: string) {
  const { review } = (await asks.ask('POST', `/api/maps/${id}/ask`, { what: 'game', says: '' })).body
  expect((await says.ask('POST', `/api/reviews/${review.id}/answer`, { answer: 'yes', words: '' })).status).toBe(200)
}
const at = async (p: Somebody, id: string) => (await p.ask('GET', `/api/maps/${id}`)).body.map
const all = async (p: Somebody, id: string): Promise<V[]> => (await p.ask('GET', `/api/maps/${id}/versions`)).body.versions
const save = async (p: Somebody, id: string, files: object) => expect((await p.ask('POST', `/api/maps/${id}/save`, { base: (await at(p, id)).rev, files })).status).toBe(200)
const drop = async (p: Somebody, id: string) => p.ask('DELETE', `/api/maps/${id}/draft`, { base: (await at(p, id)).rev })

describe('a draft of a map that is in the game', () => {
  it('starts with the first change, and the game keeps its version', async () => {
    const { member, id } = await live('starts')
    expect(await at(member, id)).toMatchObject({ live: 1, works: false })
    expect(await all(member, id)).toMatchObject([{ why: 'live', number: 1 }])
    await save(member, id, { 'paint.txt': WORDS.replace('small', 'big') })
    expect(await at(member, id)).toMatchObject({ live: 1, works: true })
  })

  it('goes away again, the map is what is live, and the draft is still in the list', async () => {
    const { member, owner, id } = await live('away'), before = await at(member, id)
    await save(member, id, { 'paint.txt': WORDS.replace('small', 'big'), 'map/scene.png': b64(plainPng(64, 64, 9)) })
    await member.ask('POST', `/api/maps/${id}/ask`, { what: 'game', says: 'look' })
    expect((await drop(member, id)).status).toBe(200)
    const now = await at(member, id)
    expect(now).toMatchObject({ live: 1, works: false })
    expect(now.asks.game).toBe('yes')
    for (const n of Object.keys(before.files)) expect(now.files[n].sha, n).toBe(before.files[n].sha)
    expect((await owner.ask('GET', '/api/waiting')).body.list).toEqual([])
    const list = await all(member, id)
    expect(list.map((v) => v.why).sort()).toEqual(['live', 'thrown'])
    // he changes his mind, and it's a draft again
    const thrown = list.find((v) => v.why === 'thrown')!
    expect((await member.ask('POST', `/api/maps/${id}/versions/${thrown.id}`, { base: now.rev })).status).toBe(200)
    const again = await at(member, id)
    expect(again).toMatchObject({ live: 1, works: true })
    expect(again.files['paint.txt'].sha).not.toBe(before.files['paint.txt'].sha)
    // and once more, so nothing hangs on it being the first time
    expect((await drop(member, id)).status).toBe(200)
    expect((await at(member, id)).files['paint.txt'].sha).toBe(before.files['paint.txt'].sha)
    expect((await all(member, id)).filter((v) => v.number === 1)).toHaveLength(1)
  })

  it('only goes away when there is one, and never for somebody who only looks', async () => {
    const { member, viewer, id } = { viewer: undefined as Somebody | undefined, ...(await live('none')) }
    expect((await drop(member, id)).body.error).toBe('no draft')
    await save(member, id, { 'paint.txt': WORDS.replace('small', 'big') })
    expect((await member.ask('DELETE', `/api/maps/${id}/draft`, { base: 1 })).body.error).toBe('newer')
    if (viewer) expect((await drop(viewer, id)).status).toBe(403)
  })

  it('an old version of the game comes back as a draft, and a yes makes it a new one', async () => {
    const { member, owner, id } = await live('old'), first = (await at(member, id)).files['paint.txt'].sha
    await save(member, id, { 'paint.txt': WORDS.replace('small', 'big') })
    await yes(member, owner, id)
    expect(await at(member, id)).toMatchObject({ live: 2, works: false })
    const list = await all(member, id), one = list.find((v) => v.number === 1)!
    expect(list.filter((v) => v.number).map((v) => v.number)).toEqual([2, 1])
    expect((await member.ask('POST', `/api/maps/${id}/versions/${one.id}`, { base: (await at(member, id)).rev })).status).toBe(200)
    const now = await at(member, id)
    expect(now).toMatchObject({ live: 2, works: true })
    expect(now.files['paint.txt'].sha).toBe(first)
    await yes(member, owner, id)
    expect(await at(member, id)).toMatchObject({ live: 3, works: false })
  })
})
