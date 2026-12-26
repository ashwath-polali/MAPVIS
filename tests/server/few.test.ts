import { expect, it } from 'vitest'
import { few } from '../../server/few.ts'

const later = () => new Promise((done) => setTimeout(done, 5))

it('does all of them in their order, and never more at once than it may', async () => {
  let now = 0, most = 0
  const got = await few(Array(50).keys(), async (n) => { most = Math.max(most, ++now); await later(); now--; return n * 2 }, 8)
  expect(got).toEqual([...Array(50).keys()].map((n) => n * 2))
  expect(most).toBe(8)
  expect(await few([], later)).toEqual([])
})

it('stops when one goes wrong', async () => {
  let began = 0
  await expect(few(Array(100).keys(), async (n) => { began++; await later(); if (n === 3) throw new Error('gone') }, 4)).rejects.toThrow('gone')
  await later()
  expect(began).toBeLessThan(12)
})
