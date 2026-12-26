import { useEffect } from 'react'
import { go } from './way.tsx'

/** the old versions are on the page of the map now, so an old address leads there */
export function OldPage({ slug }: { slug: string }) {
  useEffect(() => go(`/map/${slug}?history`, true), [slug])
  return null
}
