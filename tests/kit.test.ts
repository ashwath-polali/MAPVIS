import fs from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'

// one night a clean-up program took the fonts away, the next commit took them out of the repo, and every page was in Times
it('every font and every glass picture that a page asks for is really there', () => {
  const read = (at: string): string[] => fs.readdirSync(at, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? read(path.join(at, e.name)) : /\.(ts|tsx|css|html)$/.test(e.name) ? [path.join(at, e.name)] : []))
  const asked = new Set([...read('src'), 'index.html'].flatMap((f) => fs.readFileSync(f, 'utf8').match(/\/kit\/[\w./-]+\.(?:ttf|png|webp|woff2?)/g) ?? []))
  expect(asked.size).toBeGreaterThan(1)
  expect([...asked].filter((f) => !fs.existsSync(path.join('public', f)))).toEqual([])
})
