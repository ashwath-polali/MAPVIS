import { beforeEach, expect, it, vi } from 'vitest'
import { mapvis, Nope } from '../../server/client.ts'

/** what the page asked for, and a server that says the address back */
let asked: string[] = [], server = (way: string): [number, object] => [200, { way }]
beforeEach(() => {
  asked = []
  server = (way) => [200, { way }]
  vi.stubGlobal('fetch', async (way: string) => {
    asked.push(way)
    if (!way.startsWith('/api/all')) { const [status, said] = server(way); return Response.json(said, { status }) }
    return Response.json({ all: new URL(way, 'http://here').searchParams.getAll('of').map((one) => { const [status, said] = server(one); return { status, said } }) })
  })
})
const wayOf = (v: unknown) => (v as { way: string }).way

it('what several parts of a page want in the same moment goes out as one call', async () => {
  const [home, map, again, group] = await Promise.all([mapvis.home(), mapvis.map('kites'), mapvis.map('kites'), mapvis.group('g1')])
  expect(asked).toEqual([`/api/all?${new URLSearchParams([['of', '/api/home'], ['of', '/api/maps/kites'], ['of', '/api/groups/g1']])}`])
  expect([home, map, again, group].map(wayOf)).toEqual(['/api/home', '/api/maps/kites', '/api/maps/kites', '/api/groups/g1'])
  // whoever changes his answer doesn't change it for the other one
  expect(map).not.toBe(again)
})

it('one alone is a normal call, and a painting that takes its time never waits together with something else', async () => {
  await mapvis.home()
  await Promise.all([mapvis.home(), mapvis.painting('p1')])
  expect(asked.sort()).toEqual(['/api/home', '/api/home', '/api/paint/p1'])
})

it('one that went wrong is only wrong for whoever asked for it', async () => {
  server = (way) => (way === '/api/maps/gone' ? [404, { error: 'missing', say: "That map isn't here." }] : [200, { way }])
  const [home, map] = await Promise.allSettled([mapvis.home(), mapvis.map('gone')])
  expect(home.status).toBe('fulfilled')
  expect((map as PromiseRejectedResult).reason).toBeInstanceOf(Nope)
  expect((map as PromiseRejectedResult).reason).toMatchObject({ status: 404, code: 'missing', message: "That map isn't here." })
})

it('what was too much for one answer is asked for alone', async () => {
  vi.stubGlobal('fetch', async (way: string) => { asked.push(way); return Response.json(way.startsWith('/api/all') ? { all: [{ status: 200, said: { way: 'home' } }, { status: 0 }] } : { way }) })
  expect((await Promise.all([mapvis.home(), mapvis.map('big')])).map(wayOf)).toEqual(['home', '/api/maps/big'])
  expect(asked.at(-1)).toBe('/api/maps/big')
})

it('the map a page opens with comes along with home, and only the first one who wants it takes that answer', async () => {
  mapvis.soon('maps', 'kites')
  await mapvis.home()
  expect(asked).toHaveLength(1)
  expect(wayOf(await mapvis.map('kites'))).toBe('/api/maps/kites')
  expect(asked).toHaveLength(1)
  await mapvis.map('kites')
  expect(asked).toHaveLength(2)
})

it('when Vercel wants to check the browser the page opens again, but not in a circle', async () => {
  const reload = vi.fn(), had = new Map<string, string>()
  vi.stubGlobal('location', { reload }); vi.stubGlobal('sessionStorage', { getItem: (k: string) => had.get(k) ?? null, setItem: (k: string, v: string) => had.set(k, v) })
  vi.stubGlobal('fetch', async () => new Response('<html>', { status: 403, headers: { 'x-vercel-mitigated': 'challenge' } }))
  // it counts like no internet, so nothing that isn't saved gets lost
  for (let i = 0; i < 3; i++) await expect(mapvis.home()).rejects.toMatchObject({ status: 0, code: 'offline' })
  expect(reload).toHaveBeenCalledTimes(1)
})
