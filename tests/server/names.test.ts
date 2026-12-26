import { expect, it } from 'vitest'
import { rightName } from '../../server/names.ts'

it('a thing can have a space in its name, the way Math Club and AAPI Club have it', () => {
  for (const n of ['map/assets/brass light/south.png', 'map/assets/the beat.json', 'art/chalk hill.png', 'plan.json']) expect(rightName(n)).toBe(n)
  for (const n of ['map/assets/ light.png', 'map/light .png', 'map/../plan.json', 'map/a  /b.png', 'Map/A.png', 'a/b/c/d/e.png']) expect(() => rightName(n)).toThrow(/can't be called/)
})
