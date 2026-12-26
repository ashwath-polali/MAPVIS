// every school year has a game, and a later one can have a place and things of its own. year 1 keeps the names everything had when there was only one,
// and what belongs to year 2 ends with a 2: art/stage.png and art/stage-2.png. nothing in here knows a page

export const LATER = [2, 3, 4]
/** a year that has its own names, and undefined for year 1 and for everything that's no year */
export const later = (v: unknown): number | undefined => LATER.find((y) => y === v)
/** the name something has in a year. it's a file, the name python has for the place, or what a painting is of */
export const inYear = <T extends string>(name: T, year?: number): T => (later(year) ? name.replace(/(\.\w+)?$/, (end) => `-${year}${end}`) : name) as T
/** and back: game-2 is the game in year 2 */
export function whose(name: string): { name: string; year?: number } {
  const [, bare, n] = /^(game|things)-([2-4])$/.exec(name) ?? []
  return bare ? { name: bare, year: Number(n) } : { name }
}
