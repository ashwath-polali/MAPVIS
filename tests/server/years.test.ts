import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Painter, Sent } from '../../server/painter.ts'
import { KINDS, OURS, type Order } from '../../src/paint/orders.ts'
import { H, W } from '../../src/paint/stage.ts'
import { body, put } from '../../src/paint/words.ts'
import { b64, people, plainPng, world, type Somebody } from './helper.ts'

const real = (name: string) => readFileSync(path.join(import.meta.dirname, '../paint/real/culinary-arts', name)), ONE = real('paint.txt').toString('utf8')
const HALL = 'A long market hall with a floor of gray stone. At the back stands a wide counter with a green roof over it, and three paper lanterns hang from the dark beams.'
const TWO = put(put(ONE, 'GAME', HALL, 2), 'THINGS', 'cash box: a small green cash box with a brass lock\nfish crate: a wooden crate full of silver fish', 2)
const FILES = { 'plan.json': real('plan.json').toString('utf8'), 'paint.txt': TWO, 'drafts/stage-guide.png': b64(real('stage-guide.png')), 'drafts/stage-guide-2.png': b64(plainPng(W, H, 90)), 'tool/stage-2.json': '{"things":[],"stage":2}', 'drafts/stage-2.json': '{}' }

/** stands in for PixelLab, so no test ever goes online */
const sent: Order[] = [], painter: Painter = {
  real: true,
  async send(_: string, order: Order) { sent.push(order); return { state: 'painting', job: `job-${sent.length}` } },
  look: async (_: string, __: Sent) => ({ state: 'done', pictures: [plainPng(W, H, 77)] }),
} as unknown as Painter
const w = world({ painter })
let p: Awaited<ReturnType<typeof people>>, map = ''
const paint = (what: string, year?: number, wish = '') => p.member.ask('POST', `/api/maps/${map}/paint`, { what, wish, ...(year && { year }) })
const rev = async (who: Somebody) => (await who.ask('GET', `/api/maps/${map}`)).body.map.rev, save = async (files: object) => p.member.ask('POST', `/api/maps/${map}/save`, { base: await rev(p.member), files })
const yes = async (tries: number) => { const r = (await p.member.ask('POST', `/api/maps/${map}/ask`, { what: 'paint' })).body.review; await p.owner.ask('POST', `/api/reviews/${r.id}/answer`, { answer: 'yes', words: '', tries }) }

beforeAll(async () => {
  for (const n of new Set(Object.values(OURS).flat())) await w.site.files.put(`style/${n}.png`, plainPng(64, 64, 90))
  p = await people(w, 'years')
  await p.owner.ask('PATCH', `/api/groups/${p.group}`, { most: 500 })
  await p.owner.ask('PUT', `/api/groups/${p.group}/key`, { key: 'made-up-key-for-the-tests-0123456789' })
})
beforeEach(async () => {
  sent.length = 0
  map = (await p.member.ask('POST', '/api/maps', { title: 'Kitchen', group: p.group })).body.map.id
  expect((await save(FILES)).status).toBe(200)
})

describe('a later school year', () => {
  it('gets its place painted out of its own words and its own drawing', async () => {
    await yes(2)
    const one = await paint('game'), two = await paint('game', 2), [a, b] = sent.map((o) => JSON.stringify(o))
    expect([one.status, two.status]).toEqual([200, 200])
    expect(two.body.job).toMatchObject({ what: 'game', year: 2 })
    expect(one.body.job).not.toHaveProperty('year')
    expect([a, b].map((s) => s.includes('market hall with a floor of gray stone'))).toEqual([false, true])
    expect([a, b].map((s) => s.includes(plainPng(W, H, 90).toString('base64')))).toEqual([false, true])
    // and what came back goes into a file of its own
    const job = (await p.member.ask('GET', `/api/paint/${two.body.job.id}`)).body.job, kept = await save({ 'art/stage-2.png': { paint: job.id, n: job.pictures[0].n } })
    expect(job).toMatchObject({ state: 'done', year: 2 })
    expect(kept.body.files).toHaveProperty(['art/stage-2.png'])
    expect((await p.owner.ask('GET', `/api/groups/${p.group}/painting`)).body.painting.lately.slice(0, 2).map((l: { what: string; year?: number }) => [l.what, l.year ?? 1])).toEqual([['game', 2], ['game', 1]])
  })

  it('has its own tries, and the ones of year 1 stay the way they were', async () => {
    await yes(1)
    expect((await paint('game')).status).toBe(200)
    expect((await paint('game', undefined, 'more light')).status).toBe(409)
    expect((await paint('game', 2)).status).toBe(200)
    expect((await paint('game', 2, 'more light')).status).toBe(409)
  })

  it('only the things of that year are on its sheet, and they cost what those cost', async () => {
    await yes(2)
    const { job } = (await paint('things', 2)).body
    expect(job).toMatchObject({ what: 'things', year: 2 })
    const all = JSON.stringify(sent)
    expect([all.includes('cash box'), all.includes('silver fish'), all.includes(body(ONE, 'THINGS').split(/[:,\n]/)[1].trim())]).toEqual([true, true, false])
  })

  it('needs a yes to its own words, and new ones for year 2 take nothing away from year 1', async () => {
    await yes(2)
    await save({ 'paint.txt': put(TWO, 'GAME', `${HALL} A gray cat sleeps on the counter.`, 2) })
    expect((await paint('game', 2)).status).toBe(409)
    expect((await paint('game')).status).toBe(200)
  })

  it('and nothing gets painted that nobody wrote or that has no years', async () => {
    await yes(2)
    expect(await paint('game', 3)).toMatchObject({ status: 422, body: { error: 'words' } })
    for (const what of KINDS.filter((k) => k !== 'game' && k !== 'things' && k !== 'moves')) expect((await paint(what, 2)).status).toBe(400)
    for (const year of [5, -1, 2.5]) expect((await paint('game', year)).status).toBe(400)
    expect(sent).toHaveLength(0)
  })
})
