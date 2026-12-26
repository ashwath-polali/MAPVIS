import type { Card, Review } from '../../server/client.ts'
import type { PageName } from './island.ts'

const KEY = 'mapvis.answers'
const seen = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}

/** somebody opened his island, so he knows the answer now */
export function sawAnswer(all: Review[]) {
  const r = all.filter((r) => r.answer).sort((a, b) => (a.answeredAt! < b.answeredAt! ? 1 : -1))[0]
  if (r && !seen().includes(r.id)) localStorage.setItem(KEY, JSON.stringify([r.id, ...seen()].slice(0, 100)))
}

/** the page where somebody goes on after an answer. nothing when he knows it already, or worked on the island since then on any computer, so the card goes to where he was */
export function toAnswer({ said }: Card): PageName | undefined {
  if (!said || said.since || seen().includes(said.id)) return undefined
  if (said.what === 'game') return 'ocean'
  if (said.what === 'idea') return said.yes ? 'build' : 'idea'
  // the giant thing gets painted where the island gets built
  if (said.thing) return 'build'
  // the notes lie on the drawing
  return !said.yes && said.drawing ? 'build' : 'paint'
}
