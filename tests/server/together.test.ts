import { expect, it } from 'vitest'
import { finished, people, world } from './helper.ts'

const w = world()
const all = (...ways: string[]) => `/api/all?${new URLSearchParams(ways.map((way) => ['of', way]))}`
/** the time in how long somebody has been building changes with every question */
const still = (v: unknown) => JSON.parse(JSON.stringify(v).replace(/"quiet":\d+/g, '"quiet":0'))

it('several things in one call are the same as one after the other, and it takes fewer questions', async () => {
  const { member, group } = await people(w, 'together'), map = (await member.ask('POST', '/api/maps', { title: 'Kites', group })).body.map.id as string
  const ways = ['/api/home', `/api/groups/${group}`, `/api/maps/${map}`, `/api/maps/${map}/versions`], before = w.site.db.asked()
  const alone = await Promise.all(ways.map((way) => member.ask('GET', way))), between = w.site.db.asked()
  const got = await member.ask('GET', all(...ways)), after = w.site.db.asked()
  expect(got.status).toBe(200)
  expect(still(got.body.all)).toEqual(still(alone.map((a) => ({ status: 200, said: a.body }))))
  expect(after - between).toBe(between - before - 3)
  // it's about one person, so nothing in between may keep it
  expect(got.headers.get('cache-control')).toBe('no-store')
})

it('each one has its own no, and nobody gets more than alone', async () => {
  const { member, stranger, group } = await people(w, 'apart'), map = (await member.ask('POST', '/api/maps', { title: 'Tents', group })).body.map.id as string
  const said = async (who: typeof member, ...ways: string[]) => (await who.ask('GET', all(...ways))).body.all.map((a: { status: number }) => a.status)
  expect(await said(stranger, '/api/home', `/api/maps/${map}`, `/api/groups/${group}`)).toEqual([200, 404, 404])
  expect(await said(w.nobody(), '/api/home', `/api/maps/${map}`)).toEqual([200, 401])
  // files, zips and paintings aren't an answer for a page, and nothing goes deeper than one call
  expect(await said(member, `/api/maps/${map}/zip`, '/api/file/x', '/api/v1/maps', '/api/all?of=/api/home', 'https://example.com/api/nothing')).toEqual([404, 404, 404, 404, 404])
  expect((await member.ask('GET', '/api/all')).status).toBe(400)
  expect((await member.ask('GET', all(...Array(9).fill('/api/home')))).status).toBe(400)
})

it('the ocean comes with a picture of every island, so nobody has to open all of them for it', async () => {
  const { owner, member, group } = await people(w, 'sea')
  await owner.ask('PUT', `/api/groups/${group}/places`, { places: [{ id: 'one', name: 'One', kind: 'club', water: 'w', x: 1, y: 1, about: '' }, { id: 'two', name: 'Two', kind: 'club', water: 'w', x: 2, y: 2, about: '' }, { id: 'three', name: 'Three', kind: 'club', water: 'w', x: 3, y: 3, about: '' }], waters: [{ id: 'w', name: 'Water', x: 0, y: 0 }] })
  const make = async (title: string, spot: string) => (await member.ask('POST', '/api/maps', { title, group, spot })).body.map as { id: string; rev: number }
  const one = await make('One', 'one'), two = await make('Two', 'two')
  const painted = (await member.ask('POST', `/api/maps/${one.id}/save`, { base: one.rev, files: finished() })).body.files, drawn = (await member.ask('POST', `/api/maps/${two.id}/save`, { base: two.rev, files: { 'plan.json': '{"blocks":[]}' } })).body.files
  const { places } = (await member.ask('GET', `/api/groups/${group}/places`)).body as { places: { id: string; map: { files: Record<string, object> } | null }[] }, of = (id: string) => places.find((p) => p.id === id)!.map
  expect(of('one')!.files).toEqual({ 'map/scene.png': painted['map/scene.png'] })
  expect(of('two')!.files).toEqual({ 'plan.json': drawn['plan.json'] })
  expect(of('three')).toBe(null)
})
