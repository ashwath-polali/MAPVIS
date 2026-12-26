// the code of an island is in a folder that play.py calls like the place on the ocean, and the map is called like its title
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const HANDED: Record<string, object> = {
  'ap-lit': { name: 'AP Literature', map: 'ap-literature' },
  calculus: { name: 'Calculus', map: 'calculus-2' },
  chess: { name: 'Chess' },
  'yearbook-island': { name: 'Yearbook', map: 'yearbook' },
}
const GAME = { islands: [{ folder: 'spanish', island: { name: 'Spanish', map: 'spanish-town' } }] }

beforeEach(() => {
  vi.stubGlobal('location', new URL('http://localhost:5460/map/x/game'))
  vi.stubGlobal('fetch', async (url: string) => {
    const code = /^\/code\/([^/]+)\/island\.json$/.exec(url), said = url === '/game/grapes/islands.json' ? GAME : url === '/game/grapes/spanish/island.json' ? GAME.islands[0].island : code ? HANDED[code[1]] : undefined
    return said ? new Response(JSON.stringify(said)) : new Response(null, { status: 404 })
  })
})
afterEach(() => { vi.unstubAllGlobals() })

it('finds the code when the folder is called like the place', async () => {
  const { codeOf } = await import('../../src/app/play.ts')
  const at = async (slug: string, spot: string | null) => (await codeOf({ slug, spot }))?.folder ?? null
  expect(await at('ap-literature', 'ap-lit')).toBe('ap-lit')
  expect(await at('chess', 'chess')).toBe('chess')
  expect(await at('yearbook', 'yearbook')).toBe('yearbook-island')
  // two people with a map called Calculus, and the code belongs to the second one
  expect([await at('calculus', 'calculus'), await at('calculus-2', 'calculus')]).toEqual([null, 'calculus'])
  // a map of somebody's own has no place, and nobody handed anything in for it
  expect(await at('ap-literature', null)).toBe(null)
})

it('takes the one in the game when nobody handed in anything newer', async () => {
  const { codeOf } = await import('../../src/app/play.ts')
  expect(await codeOf({ slug: 'spanish-town', spot: 'spanish' })).toMatchObject({ folder: 'spanish', at: 'http://localhost:5460/game/grapes/spanish/' })
})
