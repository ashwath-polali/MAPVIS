import { expect, it } from 'vitest'
import { addresses } from '../../server/app.ts'
import { finished, people, world } from './helper.ts'

const w = world()

/** what the network and other people's browsers may keep. everything else is about one person */
const OPEN = ['/api/file/*', '/api/show/:name', '/api/v1/maps', '/api/v1/maps/:slug', '/api/v1/maps/:slug/file/:version/*']

it('nothing that needs somebody to be signed in is ever kept on the way', async () => {
  const { member, group } = await people(w, 'kept'), { id: map, rev } = (await member.ask('POST', '/api/maps', { title: 'Kept', group })).body.map
  const files = (await member.ask('POST', `/api/maps/${map}/save`, { base: rev, files: finished() })).body.files
  const { id: version } = (await member.ask('GET', `/api/maps/${map}/versions`)).body.versions[0] ?? { id: map }
  const is: Record<string, string> = { ':map': map, ':id': version, ':code': 'nobody', ':job': map, ':slug': 'nobody', ':name': 'nobody', ':version': '1', '*': 'x' }
  for (const road of addresses(w.site).names().filter((n) => n.startsWith('GET '))) {
    const name = road.slice(4), way = name === '/api/file/*' ? files['map/scene.png'].url : name.replace('groups/:id', `groups/${group}`).replace(/:\w+|\*/g, (part) => is[part] ?? 'x')
    const got = await member.ask('GET', way), keep = got.headers.get('cache-control') ?? ''
    if (!OPEN.includes(name)) expect([name, keep]).toEqual([name, 'no-store'])
    // whatever the network keeps goes to everybody, so there's never a cookie on it
    if (/public/.test(keep)) expect([name, got.headers.get('set-cookie')]).toEqual([name, null])
  }
  expect((await member.ask('GET', files['map/scene.png'].url)).headers.get('cache-control')).toMatch(/^public, max-age=\d+, s-maxage=\d+, immutable$/)
})
