import { beforeEach, expect, test, vi } from 'vitest'

const kept: Record<string, string> = {}
const open = async (hostname: string, port = '') => {
  vi.resetModules()
  vi.stubGlobal('location', { hostname, port, origin: `https://${hostname}` })
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => { kept[k] = v } })
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ islands: 'C:/Users/ash/blhs-islands', has: ['islands/spanish'] })))
  const all = await import('../../src/app/computer.ts'); await new Promise((r) => setTimeout(r))
  return all
}
beforeEach(() => { for (const k of Object.keys(kept)) delete kept[k] })

test('a folder is right the way windows copies it, and the folder of one island means the big one', async () => {
  const { folderIn, isFolder } = await open('mapvis-csc.vercel.app')
  for (const said of ['C:\\Users\\maya\\blhs-islands', ' "C:\\Users\\maya\\blhs-islands" ', 'C:/Users/maya/blhs-islands/', 'C:\\Users\\maya\\blhs-islands\\islands\\spanish', 'C:\\Users\\maya\\blhs-islands\\games\\chess\\game.py']) {
    expect(folderIn(said)).toBe('C:/Users/maya/blhs-islands'); expect(isFolder(said)).toBe(true)
  }
  expect(isFolder('/Users/maya/blhs-islands')).toBe(true)
  for (const said of ['', 'blhs-islands', 'C:', 'https://github.com/islands', '""']) expect(isFolder(said)).toBe(false)
})
test('on the internet nobody knows the folder until he says it, and then he can say another one', async () => {
  const c = await open('mapvis-csc.vercel.app')
  expect(c.computer().islands).toBe(''); expect(c.typedIn()).toBe(false); expect(c.lacks('islands/chess/lines.py')).toBe(false)
  c.setComputer({ islands: 'C:/Users/maya/blhs-islands' })
  expect(c.typedIn()).toBe(true); expect(c.inCode('islands/chess/lines.py', 12)).toBe('vscode://file/C:/Users/maya/blhs-islands/islands/chess/lines.py:12')
})
test('on a laptop MAPVIS finds it alone', async () => {
  const c = await open('localhost', '5460')
  expect(c.computer().islands).toBe('C:/Users/ash/blhs-islands'); expect(c.typedIn()).toBe(false); expect(c.lacks('islands/chess/lines.py')).toBe(true)
})
test('a game is on its own website on the internet, and right next to MAPVIS on a laptop', async () => {
  expect((await open('mapvis-csc.vercel.app')).gameAt('track-field', 2)).toBe('https://blhs-island-explorer.vercel.app/?look=track-field&year=2&at=host')
  expect((await open('mapvis-csc.vercel.app')).gameAt('hub')).toBe('https://blhs-island-explorer.vercel.app/?look=school')
})
