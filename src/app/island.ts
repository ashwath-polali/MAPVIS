import type { Full, Spot } from '../../server/client.ts'

/** a map the way the server gives it, with everything that isn't saved yet already in it. a file's url works in an img right away */
export type MapData = Full
export type PageName = 'idea' | 'build' | 'paint' | 'finish' | 'spots' | 'ocean' | 'game' | 'code'

/** what every page of an island gets, and nothing else */
export type IslandPage = {
  map: MapData
  /** one file of the island, 'plan.json' or 'map/scene.png'. null when it isn't there */
  file(name: string): Promise<Blob | null>
  /** kept in the browser right away, and saved by itself. null takes a file away, and spots is always the whole list */
  change(files?: Record<string, string | Blob | null>, spots?: Spot[]): void
  /** everything that isn't on the server yet goes there now, before somebody asks for a yes or a painting starts. it throws the sentence when that doesn't work */
  save(): Promise<void>
  /** asks the server again, after somebody changed the map itself there, like its place on the ocean */
  look(): Promise<void>
  /** what this person may do, from the server. without 'build' nothing gets changed */
  may: string[]
  go(page: PageName): void
  /** an island that's in the game gets played right on this page */
  play(): void
}

/** every page and its name in a list, in the order somebody makes an island. steps.ts puts them into the two sides */
export const PAGES: [PageName, string][] = [['idea', 'Idea'], ['build', 'Build'], ['paint', 'Paint'], ['finish', 'Floor'], ['spots', 'People'], ['ocean', 'Ocean'], ['game', 'Scene'], ['code', 'Code']]
