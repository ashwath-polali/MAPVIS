// islands that got into the game since somebody was here the last time. it needs nothing else, so the frame around the pages can ask too

type Yes = { what: string; rev: number; answer: string | null; answeredAt: string | null }
type Of = { id: string; may: string[]; spot: string | null; reviews: Yes[] }

const SEEN = 'mapvis.up', DAYS = 14
const seen = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(SEEN) ?? '{}')
  } catch {
    return {}
  }
}

/** the yes that put this island into the game, as long as nobody saw it come up in this browser. it's only news for whoever builds on it or says yes, and not for weeks */
export function news({ id, may, spot, reviews }: Of): Yes | null {
  const yes = reviews.find((r) => r.what === 'game' && r.answer === 'yes')
  if (!yes?.answeredAt || !spot || !(may.includes('build') || may.includes('answer'))) return null
  return Date.now() - Date.parse(yes.answeredAt) < DAYS * 86_400_000 && seen()[id] !== yes.rev ? yes : null
}

/** it's in the game, and nothing about it has changed since. works is the server's word for that. one that nobody ever asked about came out of the game itself */
export function rests({ live, works, reviews }: { live: number | null; works?: boolean; reviews: { what: string; answer: string | null; still: boolean }[] }): boolean {
  const last = reviews.find((r) => r.what === 'game')
  // the game may have changed a little thing on it after the yes, and then that yes was about an older one
  return live !== null && (works === false || (last ? last.answer === 'yes' && last.still : !works))
}

/** he has seen this one now */
export const saw = (id: string, { rev }: Yes) => {
  try {
    localStorage.setItem(SEEN, JSON.stringify({ ...seen(), [id]: rev }))
  } catch { /* then he sees it again the next time */ }
}
