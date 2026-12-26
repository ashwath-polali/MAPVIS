const DAY = 86_400_000
/** only the day, for a list */
export const day = (iso: string, now = new Date()) => { const d = new Date(iso); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) }) }
/** when something was, the way people say it */
export function when(iso: string, now = new Date()): string {
  const d = new Date(iso), mid = (q: Date) => new Date(q.getFullYear(), q.getMonth(), q.getDate()).getTime(), days = Math.round((mid(now) - mid(d)) / DAY), clock = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  // what still comes, like the end of a link
  if (days < 0) return `on ${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}, ${clock}`
  if (d > now) return `today, ${clock}`
  if (now.getTime() - d.getTime() < 90_000) return 'just now'
  if (days === 0) return `today, ${clock}`
  if (days === 1) return `yesterday, ${clock}`
  if (days < 7) return `${d.toLocaleDateString('en-US', { weekday: 'long' })}, ${clock}`
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) })
}
/** only when, for something that was saved: the time today, and the day when it's longer ago */
export function saved(iso: string, now = new Date()): string {
  const d = new Date(iso), clock = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase()
  return d.toDateString() === now.toDateString() ? clock : `${day(iso, now)}, ${clock}`
}
