import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// nothing here has a browser, and a map that somebody only looks at doesn't need one
vi.mock('../../src/app/unsaved.ts', () => ({ unsaved: async () => null, keepUnsaved: async () => {}, forgetUnsaved: async () => {} }))
vi.mock('../../src/app/small.ts', () => ({ smallOf: async () => null }))

const sent: string[] = []
let map: Record<string, unknown>
beforeEach(() => {
  sent.length = 0
  map = { id: 'one', slug: 'golf', title: 'Golf', rev: 4, live: 1, works: false, files: {}, spots: [], people: [], reviews: [], hand: null, group: null, changed: { by: 'ash', at: '2026-12-25T10:00:00Z' }, may: ['look', 'build', 'paint', 'ask', 'people', 'copy'] }
  vi.stubGlobal('addEventListener', () => {})
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => {} })
  vi.stubGlobal('navigator', { sendBeacon: () => true })
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('fetch', async (way: string, how?: { method?: string }) => {
    const method = how?.method ?? 'GET'
    if (method !== 'GET') sent.push(`${method} ${way.split('/').at(-1)}`)
    if (way.endsWith('/save')) Object.assign(map, { rev: 5, works: true })
    if (way.endsWith('/draft')) Object.assign(map, { rev: 6, works: false })
    const said = way.endsWith('/hand') ? { hand: { nick: 'ash', mine: true, quiet: 0 } } : method === 'GET' ? { map } : { rev: map.rev, at: '2026-12-25T11:00:00Z', files: {} }
    return new Response(JSON.stringify(said), { headers: { 'Content-Type': 'application/json' } })
  })
})
afterEach(() => vi.unstubAllGlobals())
const open = async () => (await import('../../src/app/keeper.ts')).Keeper.open('golf', { id: 'me', nick: 'ash' } as never)

it("a map that's live only gets looked at, and nothing goes to the server", async () => {
  const k = await open()
  expect(k.looks).toBe(true)
  expect(k.map.may).toEqual(['look', 'people', 'copy'])
  k.change({ 'plan.json': '{}' }, [])
  await k.now()
  expect(k.waiting).toBe(false)
  expect(sent).toEqual([])
})

it('Make changes starts a draft, and throwing it away makes it a look again', async () => {
  const k = await open()
  k.begin()
  expect([k.looks, k.backs, k.map.may.includes('build')]).toEqual([false, true, true])
  k.change({ 'plan.json': '{}' })
  await k.save()
  expect(sent).toContain('POST save')
  expect([k.looks, k.map.works]).toEqual([false, true])
  await k.throwAway()
  expect(sent).toContain('DELETE draft')
  expect(k.looks).toBe(true)
  await k.end()
})

it('somebody who can only look never gets a draft', async () => {
  map.may = ['look']
  const k = await open()
  k.begin()
  expect(k.looks).toBe(true)
  k.change({ 'plan.json': '{}' })
  expect(k.waiting).toBe(false)
  expect(sent).toEqual([])
})
