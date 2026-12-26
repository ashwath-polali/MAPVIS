import type { FileInfo, Spot } from '../../server/client.ts'
import type { Sums } from './unsaved.ts'

/** how an island was on the server: the sum of every file, and its spots with the numbers the way the server keeps them */
export interface Was { files: Sums; spots: string }

/** the spots out of it again */
export const spotsOf = (w: Was) => (JSON.parse(w.spots || '[]') as [string, unknown][][]).map((s) => Object.fromEntries(s) as unknown as Spot)

export const was = (m: { files: Record<string, FileInfo>; spots: Spot[] }): Was => ({ files: Object.fromEntries(Object.entries(m.files).map(([name, f]) => [name, f.sha])), spots: JSON.stringify(m.spots.map((s) => Object.entries(s).filter(([, v]) => v !== undefined && v !== null && v !== '').sort()), (_, v) => (typeof v === 'number' ? Math.round(v) : v)) })

/** the parts of an island that don't need each other: the idea, the drawing, what the painter gets, the place of the game, and everything that got made out of the painting. small pictures of the drawing belong to nobody, because everybody can make them again */
const part = (file: string) => ({ 'idea.json': 'idea', 'plan.json': 'plan', 'tool/stage.json': 'game', 'small.webp': '', 'guide.png': '', 'guide.json': '' })[file] ?? (/^(paint\.txt|drafts\/|tool\/paint)/.test(file) ? 'paint' : 'map')

/** nobody else touched the parts that he changed, so the work of both can stay and nobody has to choose */
export function fits(mine: string[], before: Was, now: Was): boolean {
  const his = new Set(mine.map(part))
  his.delete('')
  return [...Object.keys(before.files), ...Object.keys(now.files)].every((name) => !his.has(part(name)) || before.files[name] === now.files[name])
}
