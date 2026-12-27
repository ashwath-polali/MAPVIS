// what's different on every computer: where the game runs, and where the islands folder lies

const KEY = 'mapvis.computer'
export interface Computer { /** the islands folder, like C:/Users/maya/blhs-islands. empty when nobody said it yet */ islands: string }
/** MAPVIS runs on somebody's own computer, and not on the internet */
export const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
const SITE = 'https://blhs-island-explorer.vercel.app'
/** on somebody's own computer MAPVIS has the game at the number after its own (server/run.ts), and everywhere else it's the website */
const GAME = LOCAL ? `http://localhost:${import.meta.env.DEV ? 5320 : Number(location.port) + 1}` : SITE
/** a file of the game. MAPVIS on a laptop has them at /game/ too, and on the internet they come from the website of the game */
export const ofGame = (file: string) => `${LOCAL ? '/game' : SITE}/${file}`

/** on his own computer MAPVIS looks for the islands folder itself, and says which islands are in it */
let told: { islands?: string; has?: string[] } = {}
if (LOCAL) void fetch('/computer.json').then((r) => (r.ok ? r.json() : {})).then((t) => { told = t }).catch(() => {})
/** true when it's sure that this one isn't in the folder, because that has an older state */
export const lacks = (path: string) => !!told.has && computer().islands === told.islands && !told.has.includes(path.split('/').slice(0, 2).join('/'))

export function computer(): Computer {
  let kept: Partial<Computer> = {}
  try { kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Computer> } catch { /* then it's the usual one */ }
  return { islands: (kept.islands || told.islands || '').replace(/\\/g, '/').replace(/\/+$/, '') }
}
export const setComputer = (more: Partial<Computer>) => { try { localStorage.setItem(KEY, JSON.stringify({ ...computer(), ...more })) } catch { /* then he says it again the next time */ } }

/** the game has words of its own for the two that aren't islands, and there's no minigame on them */
const CALLED: Record<string, string> = { hub: 'school', 'panther-maw': 'maw' }
export const isPlace = (slug: string) => slug in CALLED
/** opens the game right at an island. with a school year he stands next to the host already, because then it's about the minigame */
export const gameAt = (island: string, year?: number) => `${GAME}/?${new URLSearchParams({ look: CALLED[island] ?? island, ...(year && { year: String(year), at: 'host' }) })}`
/** the game in a tab of its own. on the internet it only takes a link like that inside of MAPVIS, so the tab opens a page of MAPVIS with the game in it */
export const openGame = (island: string, year?: number) => void window.open(LOCAL ? gameAt(island, year) : `/map/${island}/play?year=${year ?? 1}`, 'game')
/** he said himself where the folder is, so he can say something else too. MAPVIS on a laptop finds it without asking */
export const typedIn = () => !!computer().islands && computer().islands !== told.islands
/** a folder somebody copied out of the address line of a window: C:\Users\maya\blhs-islands. "Copy as path" puts quotes around it, and whoever stands in the folder of one island means the big one around it */
export const folderIn = (said: string) => said.trim().replace(/^"|"$/g, '').replace(/\\/g, '/').replace(/\/(?:islands|template|games)\/[^/]+(?:\/.*)?$/, '').replace(/\/+$/, '')
export const isFolder = (said: string) => /^(?:[A-Za-z]:\/|\/)\S/.test(folderIn(said))
/** opens a file of the islands folder in VS Code, at one line of it */
export const inCode = (path: string, line?: number) => `vscode://file/${encodeURI(`${computer().islands}/${path}`.replace(/^\//, ''))}${line ? `:${line}` : ''}`
