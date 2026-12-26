import { afterEach, expect, it, vi } from 'vitest'
import { held, words } from '../../src/app/held.ts'

afterEach(() => vi.restoreAllMocks())

it('reads its own files also when the browser lost them', async () => {
  const text = words('A wave made of blue stone, so big that the ñ fits under it.'), picture = await held(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' })), answer = await held(new Response('{"blocks":[]}', { headers: { 'content-type': 'application/json' } }))
  const gone = async () => { throw new DOMException('The requested file could not be read', 'NotReadableError') }
  vi.spyOn(Blob.prototype, 'text').mockImplementation(gone)
  vi.spyOn(Blob.prototype, 'arrayBuffer').mockImplementation(gone)
  expect(await text.text()).toBe('A wave made of blue stone, so big that the ñ fits under it.')
  expect([...new Uint8Array(await picture.arrayBuffer())]).toEqual([137, 80, 78, 71])
  expect([picture.type, picture.size, picture instanceof Blob]).toEqual(['image/png', 4, true])
  expect([await answer.text(), answer.type]).toEqual(['{"blocks":[]}', 'application/json'])
  expect(await held(text)).toBe(text)
})
